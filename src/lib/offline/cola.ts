/**
 * Cola de pendientes: lo que se hace sin conexión se guarda acá y se envía cuando vuelve internet.
 *
 * Reglas:
 * - Cada pendiente tiene un id único que viaja con el envío: el servidor lo usa para no aplicar dos veces
 *   la misma operación aunque se reintente (p. ej. se cortó la conexión justo después de enviarla).
 * - Se envían en el orden en que se hicieron. Si falla la red, se corta y se reintenta después, sin saltear.
 * - Si el servidor la rechaza por una razón que no se arregla reintentando (sin stock, socio dado de baja),
 *   queda "con problema" para revisarla a mano: nunca se descarta sola.
 * - Cada pendiente pertenece a un ámbito (gimnasio + usuario): solo lo envía quien lo creó.
 *
 * Este módulo no sabe dónde se guarda (ver almacen-idb.ts) ni qué hace cada tipo (manejadores): así se prueba solo.
 */

export type EstadoPendiente = "pendiente" | "con-problema"

export interface Pendiente<D = unknown> {
  /** Id único (UUID): también es la clave para que el servidor no la aplique dos veces. */
  id: string
  /** Qué operación es (p. ej. "asistencia"); define qué manejador la envía. */
  tipo: string
  datos: D
  /** Qué fue, en palabras, para mostrarlo en la lista de pendientes (p. ej. "Cobro · Juan Pérez · $ 30.000"). */
  resumen?: string
  /** Gimnasio y usuario que la hicieron ("gymId:usuarioId"). */
  ambito: string
  /** Momento en que se hizo (ms), no cuando se envió. */
  creado: number
  intentos: number
  estado: EstadoPendiente
  /** Motivo del último rechazo o fallo, para mostrar. */
  error?: string
}

/** Dónde se guardan los pendientes. */
export interface Almacen {
  todos(): Promise<Pendiente[]>
  guardar(p: Pendiente): Promise<void>
  quitar(id: string): Promise<void>
}

/**
 * Resultado de enviar un pendiente. `reintentar`: el problema es pasajero (servidor caído), se vuelve a intentar.
 * `datos`: lo que devolvió el servidor (p. ej. hasta cuándo quedó paga la cuota).
 */
export type ResultadoEnvio = { ok: true; datos?: unknown } | { ok: false; reintentar: boolean; error: string }

/** Envía un pendiente al servidor. Si tira una excepción se toma como falta de conexión. */
export type Manejador = (datos: unknown, id: string) => Promise<ResultadoEnvio>

export interface ResumenEnvio {
  enviados: number
  conProblema: number
  /** Quedaron pendientes sin enviar (sin conexión o error pasajero). */
  quedan: number
  /** Se cortó por falta de conexión o un error pasajero. */
  cortado: boolean
}

/** Después de tantos intentos fallidos por errores pasajeros, el pendiente pasa a "con problema". */
export const MAX_INTENTOS = 8

const porOrden = (a: Pendiente, b: Pendiente) => a.creado - b.creado || a.id.localeCompare(b.id)

export function crearCola(almacen: Almacen, opciones: { ahora?: () => number; nuevoId?: () => string } = {}) {
  const ahora = opciones.ahora ?? (() => Date.now())
  const nuevoId = opciones.nuevoId ?? (() => crypto.randomUUID())
  let enCurso: Promise<ResumenEnvio> | null = null

  async function delAmbito(ambito: string) {
    return (await almacen.todos()).filter((p) => p.ambito === ambito).sort(porOrden)
  }

  return {
    /** Agrega una operación hecha ahora. Devuelve el pendiente (su id sirve como clave anti-duplicado). */
    /** `id`: opcional, para reusar la clave de un envío que ya se intentó (así nunca se aplica dos veces). */
    async agregar<D>(ambito: string, tipo: string, datos: D, { id = nuevoId(), resumen }: { id?: string; resumen?: string } = {}): Promise<Pendiente<D>> {
      const p: Pendiente<D> = { id, tipo, resumen, datos, ambito, creado: ahora(), intentos: 0, estado: "pendiente" }
      await almacen.guardar(p)
      return p
    },

    /** Pendientes del ámbito, en el orden en que se hicieron. */
    listar: delAmbito,

    async contar(ambito: string) {
      const lista = await delAmbito(ambito)
      return { pendientes: lista.filter((p) => p.estado === "pendiente").length, conProblema: lista.filter((p) => p.estado === "con-problema").length }
    },

    /** Descarta un pendiente (decisión del usuario, p. ej. uno con problema que ya resolvió a mano). */
    descartar: (id: string) => almacen.quitar(id),

    /** Vuelve a poner en la fila uno con problema (p. ej. después de reponer stock). */
    async reintentar(id: string) {
      const p = (await almacen.todos()).find((x) => x.id === id)
      if (p) await almacen.guardar({ ...p, estado: "pendiente", intentos: 0, error: undefined })
    },

    /**
     * Envía los pendientes del ámbito, en orden. Si ya hay un envío en curso, devuelve ese mismo
     * (nunca se envía dos veces en paralelo desde la misma página).
     */
    sincronizar(ambito: string, manejadores: Record<string, Manejador>): Promise<ResumenEnvio> {
      if (enCurso) return enCurso
      enCurso = (async () => {
        const resumen: ResumenEnvio = { enviados: 0, conProblema: 0, quedan: 0, cortado: false }
        const lista = (await delAmbito(ambito)).filter((p) => p.estado === "pendiente")
        for (let i = 0; i < lista.length; i++) {
          const p = lista[i]
          const manejador = manejadores[p.tipo]
          if (!manejador) {
            await almacen.guardar({ ...p, estado: "con-problema", error: "Esta operación no se puede enviar desde esta versión de la app." })
            resumen.conProblema++
            continue
          }
          let r: ResultadoEnvio
          try {
            r = await manejador(p.datos, p.id)
          } catch {
            r = { ok: false, reintentar: true, error: "Sin conexión" }
          }
          if (r.ok) {
            await almacen.quitar(p.id)
            resumen.enviados++
          } else if (r.reintentar && p.intentos + 1 < MAX_INTENTOS) {
            // Error pasajero: se corta acá para no alterar el orden; se reintenta en el próximo envío.
            await almacen.guardar({ ...p, intentos: p.intentos + 1, error: r.error })
            resumen.cortado = true
            resumen.quedan = lista.length - i
            break
          } else {
            await almacen.guardar({ ...p, intentos: p.intentos + 1, estado: "con-problema", error: r.error })
            resumen.conProblema++
          }
        }
        return resumen
      })().finally(() => {
        enCurso = null
      })
      return enCurso
    },
  }
}

export type Cola = ReturnType<typeof crearCola>

/** Almacén en memoria (pruebas, o navegadores sin IndexedDB: los pendientes viven mientras la pestaña esté abierta). */
export function almacenEnMemoria(inicial: Pendiente[] = []): Almacen {
  const mapa = new Map(inicial.map((p) => [p.id, structuredClone(p)]))
  return {
    todos: async () => [...mapa.values()].map((p) => structuredClone(p)),
    guardar: async (p) => {
      mapa.set(p.id, structuredClone(p))
    },
    quitar: async (id) => {
      mapa.delete(id)
    },
  }
}
