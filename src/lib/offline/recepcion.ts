"use client"
/**
 * Recepción sin conexión: buscar socios, ver el estado de su cuota y registrar llegadas.
 *
 * - La computadora guarda una copia de los socios del gimnasio (IndexedDB) y la renueva cada tanto
 *   mientras hay conexión (`actualizarCopiaSocios`, la llama EstadoConexion). Se borra al cerrar sesión.
 * - Sin conexión, la búsqueda y la ficha de llegada usan esa copia, con las llegadas sin enviar ya sumadas.
 * - `registrarLlegada`: con conexión la envía en el momento; sin conexión (o si se corta en el medio) la deja
 *   en la cola con la misma clave, así el servidor nunca la anota dos veces.
 */
import { useEffect, useState } from "react"
import { enviarAsistenciaDiferida, indiceSociosOffline } from "@/lib/actions"
import type { IndiceOffline, SocioIndice } from "@/lib/data"
import { borrarCopias, guardarCopia, hayIndexedDB, leerCopia } from "./almacen-idb"
import { encolar, hayConexion, listarPendientes, registrarManejador, verificarConexion } from "./index"
import { anotarLlegada, armarSocios, buscarEnSocios, type LlegadaLocal } from "./socios-local"

const TIPO_LLEGADA = "asistencia"
const CLAVE_COPIA = "socios"
/** Cada cuánto se renueva la copia mientras hay conexión. */
const FRESCURA_MS = 10 * 60_000

registrarManejador(TIPO_LLEGADA, (datos, id) => enviarAsistenciaDiferida({ ...(datos as LlegadaLocal), clienteId: id }))

// ---------- Copia de socios ----------
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

async function leer(): Promise<IndiceOffline | null> {
  if (!hayIndexedDB()) return null
  try {
    return await leerCopia<IndiceOffline>(CLAVE_COPIA)
  } catch {
    return null
  }
}

let descargando: Promise<void> | null = null

/** Descarga la copia de socios si está vieja (o siempre, con `forzar`). Sin conexión no hace nada. */
export function actualizarCopiaSocios({ forzar = false } = {}): Promise<void> {
  if (!hayIndexedDB() || !hayConexion()) return Promise.resolve()
  descargando ??= (async () => {
    try {
      const actual = await leer()
      if (!forzar && actual && Date.now() - Date.parse(actual.generado) < FRESCURA_MS) return
      const nueva = await indiceSociosOffline()
      if (!nueva) return
      await guardarCopia(CLAVE_COPIA, nueva)
      avisar()
    } catch {
      // Sin conexión o falla del servidor: queda la copia anterior.
    } finally {
      descargando = null
    }
  })()
  return descargando
}

/** Borra la copia (tiene datos personales de los socios). Se llama al cerrar sesión. */
export async function borrarCopiaSocios(): Promise<void> {
  if (!hayIndexedDB()) return
  await borrarCopias().catch(() => {})
}

/** Llegadas de este usuario que todavía no se enviaron (las rechazadas no cuentan: no se registraron). */
async function llegadasSinEnviar(ambito: string): Promise<LlegadaLocal[]> {
  const pendientes = await listarPendientes(ambito).catch(() => [])
  return pendientes.filter((p) => p.tipo === TIPO_LLEGADA && p.estado === "pendiente").map((p) => p.datos as LlegadaLocal)
}

/** Socios de la copia con su estado al día de hoy, o null si no hay copia de este gimnasio. */
async function sociosDeLaCopia(ambito: string): Promise<SocioIndice[] | null> {
  const copia = await leer()
  if (!copia || !ambito.startsWith(`${copia.gymId}:`)) return null
  return armarSocios(copia, await llegadasSinEnviar(ambito))
}

/** Búsqueda en la copia. null si todavía no hay copia guardada. */
export async function buscarSociosLocal(ambito: string, consulta: string, limite: number): Promise<SocioIndice[] | null> {
  const socios = await sociosDeLaCopia(ambito)
  return socios && buscarEnSocios(socios, consulta, limite)
}

export async function socioLocal(ambito: string, id: string): Promise<SocioIndice | null> {
  return (await sociosDeLaCopia(ambito))?.find((s) => s.id === id) ?? null
}

/** Hora de la copia de socios guardada (null si no hay), actualizada cuando se renueva. */
export function useHoraCopiaSocios(): Date | null {
  const [hora, setHora] = useState<Date | null>(null)
  useEffect(() => {
    let vivo = true
    const leerHora = () => void leer().then((c) => vivo && setHora(c ? new Date(c.generado) : null))
    leerHora()
    oyentes.add(leerHora)
    return () => {
      vivo = false
      oyentes.delete(leerHora)
    }
  }, [])
  return hora
}

// ---------- Llegadas ----------
export type ResultadoLlegada = { ok: true; sinConexion: boolean } | { ok: false; error: string }

/**
 * Registra la llegada de un socio en la sede elegida. Con conexión responde el servidor (y si la rechaza
 * se informa); sin conexión, o si la conexión se corta en el envío, queda guardada para enviarse sola.
 */
export async function registrarLlegada(ambito: string, socioId: string, sedeId: string | null): Promise<ResultadoLlegada> {
  if (!sedeId) return { ok: false, error: "Elegí una sede arriba (no “Todas”) para registrar esto." }
  const id = crypto.randomUUID()
  const llegada: LlegadaLocal = { socioId, fecha: new Date().toISOString(), sedeId }

  if (hayConexion()) {
    try {
      const r = await enviarAsistenciaDiferida({ ...llegada, clienteId: id })
      if (!r.ok) return { ok: false, error: r.error }
      await anotarEnCopia(llegada)
      return { ok: true, sinConexion: false }
    } catch {
      // No se sabe si llegó: se guarda con la misma clave y el servidor descarta el repetido.
      void verificarConexion()
    }
  }
  await encolar(ambito, TIPO_LLEGADA, llegada, id)
  return { ok: true, sinConexion: true }
}

/** Refleja en la copia una llegada ya registrada, para que "ya vino hoy" se vea aunque se corte después. */
async function anotarEnCopia(llegada: LlegadaLocal) {
  const copia = await leer()
  if (!copia) return
  await guardarCopia(CLAVE_COPIA, anotarLlegada(copia, llegada)).catch(() => {})
}
