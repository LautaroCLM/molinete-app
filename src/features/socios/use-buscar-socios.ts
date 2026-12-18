"use client"

import { useEffect, useState } from "react"
import { buscarSocios, socioParaAccion } from "@/lib/actions"
import type { SocioIndice } from "@/lib/data"
import { useAmbito } from "@/components/layout/estado-conexion"
import { useConexion, verificarConexion } from "@/lib/offline"
import { buscarSociosLocal, socioLocal } from "@/lib/offline/recepcion"

/** De dónde salieron los datos: el servidor, la copia guardada (sin conexión) o ninguna (sin conexión y sin copia). */
export type FuenteSocios = "servidor" | "copia" | "sin-copia"

/** Si el servidor no contesta en este tiempo se usa la copia (wifi conectado pero sin internet). */
const TOPE_SERVIDOR_MS = 4000

/** Pregunta al servidor; si no hay conexión o no contesta a tiempo devuelve null (y se confirma la conexión). */
async function delServidor<T>(pedido: () => Promise<T>): Promise<T | null> {
  try {
    return await Promise.race([
      pedido(),
      new Promise<never>((_, mal) => setTimeout(() => mal(new Error("TIEMPO_AGOTADO")), TOPE_SERVIDOR_MS)),
    ])
  } catch {
    void verificarConexion()
    return null
  }
}

/**
 * Busca socios mientras se escribe (espera 150 ms entre teclas). Sin conexión busca en la copia guardada.
 * Mientras llega la respuesta deja los resultados anteriores y avisa con `buscando`.
 */
export function useBuscarSocios(q: string, limite = 8) {
  const consulta = q.trim()
  const ambito = useAmbito()
  const enLinea = useConexion()
  const [ultima, setUltima] = useState<{ q: string; resultados: SocioIndice[]; fuente: FuenteSocios }>({
    q: "",
    resultados: [],
    fuente: "servidor",
  })

  useEffect(() => {
    if (!consulta) return
    let vigente = true
    const t = setTimeout(
      async () => {
        const remotos = enLinea ? await delServidor(() => buscarSocios(consulta, limite)) : null
        const locales = remotos ? null : await buscarSociosLocal(ambito, consulta, limite)
        if (!vigente) return
        if (remotos) setUltima({ q: consulta, resultados: remotos, fuente: "servidor" })
        else setUltima({ q: consulta, resultados: locales ?? [], fuente: locales ? "copia" : "sin-copia" })
      },
      enLinea ? 150 : 0,
    )
    return () => {
      vigente = false
      clearTimeout(t)
    }
  }, [consulta, limite, enLinea, ambito])

  return {
    resultados: consulta ? ultima.resultados : [],
    buscando: !!consulta && ultima.q !== consulta,
    fuente: consulta ? ultima.fuente : enLinea ? "servidor" : ("copia" as FuenteSocios),
  }
}

/** Datos de un socio puntual (cuando la llegada o el cobro se abren desde su ficha o desde Ctrl+K). */
export function useSocioInicial(id: string | undefined) {
  const ambito = useAmbito()
  const enLinea = useConexion()
  const [cargado, setCargado] = useState<{ id: string; socio: SocioIndice | null } | null>(null)

  useEffect(() => {
    if (!id) return
    let vigente = true
    ;(async () => {
      const remoto = enLinea ? await delServidor(() => socioParaAccion(id)) : null
      const socio = remoto ?? (await socioLocal(ambito, id))
      if (vigente) setCargado({ id, socio })
    })()
    return () => {
      vigente = false
    }
  }, [id, enLinea, ambito])

  return {
    socio: id && cargado?.id === id ? cargado.socio : null,
    cargando: !!id && cargado?.id !== id,
  }
}
