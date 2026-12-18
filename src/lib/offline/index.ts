"use client"
/**
 * Uso sin conexión desde la app: estado de la conexión, cola de pendientes compartida y envío automático.
 *
 * - `useConexion()`: true/false según el navegador y si el servidor responde (ver más abajo).
 * - `encolar(ambito, tipo, datos)`: guarda una operación para enviar cuando haya conexión.
 * - `registrarManejador(tipo, fn)`: cómo se envía cada tipo de operación (lo define cada módulo).
 * - `enviarPendientes(ambito)`: envía ahora; también se llama sola al volver la conexión (ver EstadoConexion).
 * - `useCola(ambito)`: cantidad de pendientes y con problema, para mostrar.
 *
 * Varias pestañas abiertas: el envío se hace de a una (Web Locks) y todas se enteran de los cambios (BroadcastChannel).
 */
import { useEffect, useState, useSyncExternalStore } from "react"
import { almacenEnMemoria, crearCola, type Manejador, type Pendiente, type ResumenEnvio } from "./cola"
import { almacenIndexedDB, hayIndexedDB } from "./almacen-idb"

export type { Pendiente, ResultadoEnvio, ResumenEnvio, Manejador } from "./cola"

// ---------- Conexión ----------
/*
 * "Hay conexión" = el navegador dice que sí Y el servidor responde. Lo segundo importa: con el wifi
 * conectado pero sin internet (se cayó el proveedor), el navegador sigue diciendo que hay conexión.
 * Se confirma con /api/version (liviano): al cargar, al recuperar el navegador la red, al volver a la
 * pestaña, cuando falla una acción y cada tanto (seguido mientras no hay conexión, para enterarse rápido).
 */
const PING_SIN_CONEXION_MS = 10_000
const PING_CON_CONEXION_MS = 60_000
const TOPE_PING_MS = 6000

let conectado = true
const oyentesConexion = new Set<() => void>()
let vigilando = false
let temporizador: ReturnType<typeof setTimeout> | null = null

function fijarConexion(valor: boolean) {
  if (valor === conectado) return
  conectado = valor
  oyentesConexion.forEach((f) => f())
}

/** Consulta al servidor si hay conexión de verdad y actualiza el estado. */
export async function verificarConexion(): Promise<boolean> {
  if (!navigator.onLine) {
    fijarConexion(false)
  } else {
    try {
      const r = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(TOPE_PING_MS) })
      fijarConexion(r.ok)
    } catch {
      fijarConexion(false)
    }
  }
  programarPing()
  return conectado
}

function programarPing() {
  if (temporizador) clearTimeout(temporizador)
  temporizador = setTimeout(() => void verificarConexion(), conectado ? PING_CON_CONEXION_MS : PING_SIN_CONEXION_MS)
}

function empezarVigilancia() {
  if (vigilando || typeof window === "undefined") return
  vigilando = true
  conectado = navigator.onLine
  window.addEventListener("offline", () => fijarConexion(false))
  window.addEventListener("online", () => void verificarConexion())
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void verificarConexion())
  void verificarConexion()
}

function suscribirConexion(avisar: () => void) {
  empezarVigilancia()
  oyentesConexion.add(avisar)
  return () => {
    oyentesConexion.delete(avisar)
  }
}

/** Último estado conocido de la conexión (sin esperar al servidor). */
export const hayConexion = () => conectado

/** true si hay conexión con el servidor. En el servidor se asume que sí. */
export function useConexion() {
  return useSyncExternalStore(
    suscribirConexion,
    () => conectado,
    () => true,
  )
}

// ---------- Cola ----------
let instancia: ReturnType<typeof crearCola> | null = null
const cola = () => (instancia ??= crearCola(hayIndexedDB() ? almacenIndexedDB() : almacenEnMemoria()))

const manejadores: Record<string, Manejador> = {}
/** Define cómo se envía al servidor un tipo de operación. El id del pendiente es la clave anti-duplicado. */
export function registrarManejador(tipo: string, manejador: Manejador) {
  manejadores[tipo] = manejador
}

const oyentes = new Set<() => void>()
const canal = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("molinete-cola") : null
canal?.addEventListener("message", () => oyentes.forEach((f) => f()))
/** Avisa a esta pestaña y a las demás que la cola cambió. */
function avisarCambio() {
  oyentes.forEach((f) => f())
  canal?.postMessage("cambio")
}

/**
 * Guarda una operación para enviar cuando haya conexión. Devuelve su id (clave anti-duplicado).
 * `id`: el de un envío que ya se intentó y no se sabe si llegó; el servidor lo reconoce y no lo repite.
 */
export async function encolar<D>(ambito: string, tipo: string, datos: D, opciones?: { id?: string; resumen?: string }) {
  const p = await cola().agregar(ambito, tipo, datos, opciones)
  avisarCambio()
  return p.id
}

export type ResultadoOperacion<R = unknown> = { ok: true; sinConexion: false; datos?: R } | { ok: true; sinConexion: true } | { ok: false; error: string }

/**
 * Hace una operación que puede guardarse sin conexión (cobro, venta, llegada...), con el mismo manejador que la cola:
 * - Con conexión se envía en el momento; si el servidor la rechaza se informa y no se guarda.
 * - Sin conexión, o si la conexión se corta en el envío (no se sabe si llegó), se guarda con la misma clave:
 *   el servidor la reconoce y nunca la aplica dos veces.
 * `id`: clave anti-duplicado propia (p. ej. la de un entrenamiento que ya se intentó guardar); si no, una nueva.
 */
export async function ejecutarOEncolar<R = unknown>(ambito: string, tipo: string, datos: unknown, resumen: string, id: string = crypto.randomUUID()): Promise<ResultadoOperacion<R>> {
  const manejador = manejadores[tipo]
  if (!manejador) throw new Error(`No hay manejador para "${tipo}"`)
  if (conectado) {
    try {
      const r = await manejador(datos, id)
      return r.ok ? { ok: true, sinConexion: false, datos: r.datos as R } : { ok: false, error: r.error }
    } catch {
      void verificarConexion()
    }
  }
  await encolar(ambito, tipo, datos, { id, resumen })
  return { ok: true, sinConexion: true }
}

export async function descartarPendiente(id: string) {
  await cola().descartar(id)
  avisarCambio()
}

export async function reintentarPendiente(id: string) {
  await cola().reintentar(id)
  avisarCambio()
}

export const listarPendientes = (ambito: string) => cola().listar(ambito)
export const contarPendientes = (ambito: string) => cola().contar(ambito)

const SIN_ENVIO: ResumenEnvio = { enviados: 0, conProblema: 0, quedan: 0, cortado: false }

/** Envía los pendientes del ámbito. Entre pestañas se hace de a una: si otra ya está enviando, esta no hace nada. */
export async function enviarPendientes(ambito: string): Promise<ResumenEnvio> {
  if (typeof navigator !== "undefined" && !conectado) return { ...SIN_ENVIO, cortado: true }
  const enviar = async () => {
    const r = await cola().sincronizar(ambito, manejadores)
    if (r.enviados || r.conProblema || r.cortado) avisarCambio()
    // Se cortó: puede ser que se haya ido la conexión. Se confirma para mostrarlo.
    if (r.cortado) void verificarConexion()
    return r
  }
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("molinete-cola", { ifAvailable: true }, async (lock) => (lock ? enviar() : SIN_ENVIO))
  }
  return enviar()
}

/** Lee algo de la cola y lo vuelve a leer cada vez que cambia (en esta pestaña o en otra). */
function useLecturaCola<T>(leer: () => Promise<T>, inicial: T, clave: string): T {
  const [valor, setValor] = useState(inicial)
  useEffect(() => {
    let vivo = true
    const actualizar = () => {
      leer()
        .then((v) => vivo && setValor(v))
        .catch(() => {})
    }
    actualizar()
    oyentes.add(actualizar)
    return () => {
      vivo = false
      oyentes.delete(actualizar)
    }
    // `leer` depende solo de `clave` (el ámbito).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return valor
}

const SIN_PENDIENTES = { pendientes: 0, conProblema: 0 }

/** Cantidad de pendientes del ámbito, actualizada cuando cambia la cola. */
export function useCola(ambito: string) {
  return useLecturaCola(() => cola().contar(ambito), SIN_PENDIENTES, ambito)
}

/** Los pendientes del ámbito en el orden en que se hicieron, actualizados cuando cambia la cola. */
export function usePendientes(ambito: string): Pendiente[] {
  return useLecturaCola(() => cola().listar(ambito), [] as Pendiente[], ambito)
}
