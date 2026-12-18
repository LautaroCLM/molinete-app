"use client"
/**
 * App del socio sin conexión.
 *
 * - Perfil: cada vez que se abre con el PIN y hay conexión, se guarda una copia en el celular junto con una
 *   huella del PIN (nunca el PIN). Sin conexión, el mismo PIN abre esa copia. La huella solo traba la pantalla:
 *   los datos ya están en el celular, igual que en cualquier app que funciona sin internet.
 * - Lecturas (progreso, clases, mediciones…): `conCopia` guarda la última respuesta buena y la usa sin conexión.
 * - Entrenamientos: si no hay conexión quedan en la cola y se envían cuando vuelve y el perfil está abierto
 *   (hace falta el PIN, que solo vive en memoria). La clave anti-duplicado es el clienteId del entrenamiento.
 * - Cambios (reservas, mediciones, rutinas, pagos, avisos): necesitan conexión; sin ella `conConexion` avisa.
 * - El ingreso con QR necesita conexión siempre (lo valida el servidor): sin ella, el socio avisa en recepción,
 *   que puede registrar la llegada sin conexión.
 */
import { borrarCopiasConPrefijo, guardarCopia, hayIndexedDB, leerCopia } from "./almacen-idb"
import { descartarPendiente, ejecutarOEncolar, hayConexion, listarPendientes, registrarManejador, verificarConexion } from "./index"
import { guardarEntrenamiento, type DatosEntrenamiento, type PerfilSocio, type ResultadoGuardado } from "@/lib/actions/qr"

/** Una respuesta que no llega en este tiempo se toma como falta de conexión (se usa la copia). */
const TOPE_MS = 8000

export const SIN_CONEXION = {
  ok: false as const,
  codigo: "SIN_CONEXION",
  mensaje: "No hay conexión. Probá de nuevo cuando vuelva internet.",
}

const prefijo = (gymId: string) => `socio:${gymId}:`
export const ambitoSocio = (gymId: string, dispositivo: string) => `socio:${gymId}:${dispositivo}`

function conTope<T>(p: Promise<T>, ms = TOPE_MS): Promise<T> {
  return new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error("TIEMPO")), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        ok(v)
      },
      (e) => {
        clearTimeout(t)
        mal(e)
      },
    )
  })
}

async function leer<T>(clave: string): Promise<T | null> {
  if (!hayIndexedDB()) return null
  return leerCopia<T>(clave).catch(() => null)
}
function guardar(clave: string, valor: unknown) {
  if (hayIndexedDB()) void guardarCopia(clave, valor).catch(() => {})
}

// ---------- Sesión abierta (para enviar los entrenamientos pendientes) ----------
export interface SesionSocio {
  token: string
  gymId: string
  dispositivo: string
  pin: string
}
let sesion: SesionSocio | null = null
/** El perfil abierto (con su PIN en memoria) o null. Solo con sesión se envían los pendientes. */
export function fijarSesionSocio(s: SesionSocio | null) {
  sesion = s
}

interface EntrenoPendiente {
  dispositivo: string
  entrenamiento: DatosEntrenamiento
}

registrarManejador("entrenamiento", async (datos, id) => {
  const d = datos as EntrenoPendiente
  if (!sesion || sesion.dispositivo !== d.dispositivo) return { ok: false, reintentar: true, error: "Abrí tu perfil para enviarlo." }
  const r = await guardarEntrenamiento(sesion.token, sesion.dispositivo, sesion.pin, { ...d.entrenamiento, clienteId: id })
  return r.ok ? { ok: true, datos: r } : { ok: false, reintentar: false, error: r.mensaje }
})

// ---------- Lecturas y cambios ----------
/**
 * Pide algo al servidor y guarda la respuesta buena. Sin conexión (o si no responde a tiempo) devuelve
 * la última copia guardada; si no hay, el aviso de sin conexión.
 */
export async function conCopia<T extends { ok: boolean }>(gymId: string, nombre: string, pedir: () => Promise<T>): Promise<T> {
  const clave = prefijo(gymId) + "lectura:" + nombre
  if (hayConexion()) {
    try {
      const r = await conTope(pedir())
      if (r.ok) guardar(clave, r)
      return r
    } catch {
      void verificarConexion()
    }
  }
  return (await leer<T>(clave)) ?? (SIN_CONEXION as unknown as T)
}

/** Un cambio que necesita conexión: sin ella (o si se corta) devuelve el aviso en lugar de fallar. */
export async function conConexion<T extends { ok: boolean }>(pedir: () => Promise<T>): Promise<T> {
  if (!hayConexion()) return SIN_CONEXION as unknown as T
  try {
    return await pedir()
  } catch {
    void verificarConexion()
    return SIN_CONEXION as unknown as T
  }
}

/** Corre una consulta con tope de tiempo; null si no hay conexión o no respondió (para decidir qué mostrar). */
export async function siHayConexion<T>(pedir: () => Promise<T>): Promise<T | null> {
  if (!navigator.onLine) return null
  try {
    return await conTope(pedir())
  } catch {
    void verificarConexion()
    return null
  }
}

// ---------- Perfil guardado ----------
interface CopiaPerfil {
  dispositivo: string
  huella: string
  perfil: PerfilSocio
  guardado: number
}
const clavePerfil = (gymId: string) => prefijo(gymId) + "perfil"

async function huella(dispositivo: string, pin: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`molinete:${dispositivo}:${pin}`))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")
}

/** Guarda el perfil recién abierto con el PIN (para poder abrirlo sin conexión). */
export async function guardarPerfilLocal(gymId: string, dispositivo: string, pin: string, perfil: PerfilSocio) {
  const copia: CopiaPerfil = { dispositivo, huella: await huella(dispositivo, pin), perfil, guardado: Date.now() }
  guardar(clavePerfil(gymId), copia)
}

/** ¿Hay un perfil guardado de este celular para abrir sin conexión? */
export async function hayPerfilLocal(gymId: string, dispositivo: string) {
  return (await leer<CopiaPerfil>(clavePerfil(gymId)))?.dispositivo === dispositivo
}

export type AperturaLocal = { ok: true; perfil: PerfilSocio; guardado: number } | { ok: false; codigo: "SIN_COPIA" | "PIN"; mensaje: string }

/** Abre la copia del perfil sin conexión, con el mismo PIN. */
export async function abrirPerfilLocal(gymId: string, dispositivo: string, pin: string): Promise<AperturaLocal> {
  const c = await leer<CopiaPerfil>(clavePerfil(gymId))
  if (!c || c.dispositivo !== dispositivo)
    return { ok: false, codigo: "SIN_COPIA", mensaje: "No hay conexión. Para usar la app sin internet, abrí tu perfil una vez con conexión." }
  if (c.huella !== (await huella(dispositivo, pin))) return { ok: false, codigo: "PIN", mensaje: "El PIN no es correcto." }
  return { ok: true, perfil: c.perfil, guardado: c.guardado }
}

/** Cierre de sesión o celular desvinculado: borra lo guardado de este socio y sus entrenamientos sin enviar. */
export async function olvidarSocioLocal(gymId: string, dispositivo: string | null) {
  if (!hayIndexedDB()) return
  await borrarCopiasConPrefijo(prefijo(gymId)).catch(() => {})
  if (!dispositivo) return
  const pendientes = await listarPendientes(ambitoSocio(gymId, dispositivo)).catch(() => [])
  await Promise.all(pendientes.map((p) => descartarPendiente(p.id)))
}

// ---------- Entrenamientos ----------
export type ResultadoEntreno = ResultadoGuardado | { ok: true; series: number; volumen: number; records: string[]; sinConexion: true }

/**
 * Guarda un entrenamiento terminado: con conexión se envía en el momento; sin conexión (o si se corta) queda
 * en el celular con su clave y se envía solo después. Sin conexión no se calculan récords (los da el servidor).
 */
export async function guardarEntrenamientoSocio(gymId: string, dispositivo: string, datos: DatosEntrenamiento): Promise<ResultadoEntreno> {
  const r = await ejecutarOEncolar<Extract<ResultadoGuardado, { ok: true }>>(
    ambitoSocio(gymId, dispositivo),
    "entrenamiento",
    { dispositivo, entrenamiento: datos } satisfies EntrenoPendiente,
    datos.rutinaNombre === datos.diaNombre ? datos.rutinaNombre : `${datos.rutinaNombre} · ${datos.diaNombre}`,
    datos.clienteId,
  )
  if (!r.ok) return { ok: false, codigo: "RECHAZADO", mensaje: r.error }
  if (!r.sinConexion && r.datos) return r.datos
  const series = datos.ejercicios.reduce((n, e) => n + e.series.length, 0)
  const volumen = datos.ejercicios.reduce((v, e) => v + e.series.reduce((x, s) => x + (s.peso ?? 0) * (s.reps ?? 0), 0), 0)
  return { ok: true, series, volumen, records: [], sinConexion: true }
}
