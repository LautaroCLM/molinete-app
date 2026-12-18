/**
 * Sonidos del panel del gimnasio (la app del socio no los usa). Se sintetizan con Web Audio:
 * sin archivos, tonos cortos y suaves con ataque rápido y cola exponencial.
 * Preferencias por navegador en localStorage; solo funcionan en el cliente.
 */

export type Sonido = "tic" | "abrir" | "cerrar" | "exito" | "cobro" | "aviso" | "error"

const CLAVE_ACTIVO = "sonidos-activos"
const CLAVE_VOLUMEN = "sonidos-volumen"
/** Volumen por defecto (0–1): bajo, pensado para una recepción con el sistema abierto todo el día. */
export const VOLUMEN_INICIAL = 0.5
/** Ganancia máxima real: aun al 100 % los sonidos quedan discretos. */
const TOPE = 0.32

let ctx: AudioContext | null = null
let salida: GainNode | null = null
/** Momento del último sonido "especial" (cobro, llegada…): evita que el aviso genérico suene encima. */
let ultimoEspecial = 0
/** Último sonido (salvo el tic): el "cerrar" de un diálogo no se suma a un aviso que acaba de sonar. */
let ultimoSonido = 0

export function sonidosActivos(): boolean {
  return localStorage.getItem(CLAVE_ACTIVO) !== "0"
}

export function volumenSonidos(): number {
  const v = Number(localStorage.getItem(CLAVE_VOLUMEN))
  return localStorage.getItem(CLAVE_VOLUMEN) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : VOLUMEN_INICIAL
}

export function guardarSonidos(activo: boolean, volumen: number) {
  localStorage.setItem(CLAVE_ACTIVO, activo ? "1" : "0")
  localStorage.setItem(CLAVE_VOLUMEN, String(volumen))
  if (salida && ctx) salida.gain.setTargetAtTime(volumen * TOPE, ctx.currentTime, 0.02)
}

function contexto(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null
  if (!ctx) {
    ctx = new AudioContext()
    // Filtro suave + compresor: redondea los agudos y evita picos al sumar notas.
    const filtro = ctx.createBiquadFilter()
    filtro.type = "lowpass"
    filtro.frequency.value = 5200
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 4
    salida = ctx.createGain()
    salida.gain.value = volumenSonidos() * TOPE
    salida.connect(filtro).connect(comp).connect(ctx.destination)
  }
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

type Nota = {
  frec: number
  /** Segundos desde el inicio del sonido. */
  en?: number
  dur: number
  ganancia: number
  forma?: OscillatorType
  /** Frecuencia final (deslizamiento). */
  hasta?: number
  /** Armónico suave una octava arriba (brillo tipo campana). */
  brillo?: number
}

function tocar(notas: Nota[]) {
  const c = contexto()
  if (!c || !salida) return
  const t0 = c.currentTime + 0.005
  for (const n of notas) {
    const inicio = t0 + (n.en ?? 0)
    const parciales: [number, number][] = [[1, 1]]
    if (n.brillo) parciales.push([2.01, n.brillo])
    for (const [mult, peso] of parciales) {
      const osc = c.createOscillator()
      const env = c.createGain()
      osc.type = n.forma ?? "sine"
      osc.frequency.setValueAtTime(n.frec * mult, inicio)
      if (n.hasta) osc.frequency.exponentialRampToValueAtTime(n.hasta * mult, inicio + n.dur * 0.6)
      env.gain.setValueAtTime(0.0001, inicio)
      env.gain.exponentialRampToValueAtTime(n.ganancia * peso, inicio + 0.006)
      env.gain.exponentialRampToValueAtTime(0.0001, inicio + n.dur)
      osc.connect(env).connect(salida)
      osc.start(inicio)
      osc.stop(inicio + n.dur + 0.02)
    }
  }
}

const SONIDOS: Record<Sonido, Nota[]> = {
  // Navegación: un toque mínimo, casi táctil.
  tic: [{ frec: 1650, dur: 0.045, ganancia: 0.22, forma: "triangle" }],
  // Diálogos y menús: "pop" que sube al abrir y baja al cerrar.
  abrir: [{ frec: 480, hasta: 760, dur: 0.11, ganancia: 0.35 }],
  cerrar: [{ frec: 640, hasta: 420, dur: 0.09, ganancia: 0.22 }],
  // Éxito: quinta ascendente (Sol → Re).
  exito: [
    { frec: 784, dur: 0.32, ganancia: 0.38, brillo: 0.12 },
    { frec: 1175, en: 0.085, dur: 0.45, ganancia: 0.34, brillo: 0.12 },
  ],
  // Cobro y ventas: arpegio mayor brillante (Do – Mi – Sol).
  cobro: [
    { frec: 1047, dur: 0.3, ganancia: 0.3, brillo: 0.18 },
    { frec: 1319, en: 0.07, dur: 0.34, ganancia: 0.3, brillo: 0.18 },
    { frec: 1568, en: 0.14, dur: 0.6, ganancia: 0.32, brillo: 0.2 },
  ],
  aviso: [
    { frec: 660, dur: 0.22, ganancia: 0.3, forma: "triangle" },
    { frec: 660, en: 0.14, dur: 0.28, ganancia: 0.24, forma: "triangle" },
  ],
  // Error: dos notas graves que bajan, sin estridencia.
  error: [
    { frec: 330, dur: 0.18, ganancia: 0.42, forma: "triangle" },
    { frec: 247, en: 0.11, dur: 0.3, ganancia: 0.42, forma: "triangle" },
  ],
}

/** Reproduce un sonido si están activados. `especial` marca los que reemplazan al de un aviso genérico. */
export function sonar(sonido: Sonido, { especial = false, forzar = false } = {}) {
  if (typeof window === "undefined") return
  if (!forzar && (!sonidosActivos() || document.visibilityState === "hidden")) return
  const ahora = performance.now()
  if (sonido === "cerrar" && ahora - ultimoSonido < 450) return
  if (especial) ultimoEspecial = ahora
  if (sonido !== "tic") ultimoSonido = ahora
  tocar(SONIDOS[sonido])
}

/** Para los avisos genéricos: true si recién sonó uno especial (no hay que pisarlo). */
export function recienSonoEspecial() {
  return performance.now() - ultimoEspecial < 600
}
