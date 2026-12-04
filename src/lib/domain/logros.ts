/** Logros del socio en su app ("Mi progreso"): hitos por visitas, constancia, antigüedad y entrenamiento. Funciones puras. */
import { differenceInCalendarMonths, parseISO } from "date-fns"

export interface TotalesProgreso {
  fechaAlta: string
  visitas: number
  visitasMes: number
  visitasMesAnterior: number
  mejorRachaSemanas: number
  entrenamientos: number
  kilos: number
  records: number
  clases: number
}

export type CategoriaLogro = "visitas" | "racha" | "antiguedad" | "entrenamientos" | "records" | "kilos" | "clases"

export interface Logro {
  id: string
  categoria: CategoriaLogro
  meta: number
  titulo: string
  detalle: string
}

const L = (categoria: CategoriaLogro, meta: number, titulo: string, detalle: string): Logro => ({ id: `${categoria}-${meta}`, categoria, meta, titulo, detalle })

/** En orden de dificultad dentro de cada categoría. */
export const LOGROS: Logro[] = [
  L("visitas", 1, "Primer día", "Viniste por primera vez"),
  L("visitas", 10, "En marcha", "10 visitas"),
  L("visitas", 50, "Constante", "50 visitas"),
  L("visitas", 100, "Centenario", "100 visitas"),
  L("visitas", 250, "Imparable", "250 visitas"),
  L("visitas", 500, "Leyenda", "500 visitas"),
  L("racha", 4, "Un mes sin aflojar", "4 semanas seguidas viniendo"),
  L("racha", 12, "Tres meses firme", "12 semanas seguidas"),
  L("racha", 26, "Medio año seguido", "26 semanas seguidas"),
  L("racha", 52, "Un año entero", "52 semanas seguidas"),
  L("antiguedad", 6, "Seis meses", "6 meses como socio"),
  L("antiguedad", 12, "Un año juntos", "1 año como socio"),
  L("antiguedad", 24, "De la casa", "2 años como socio"),
  L("entrenamientos", 1, "Primer registro", "Registraste tu primer entrenamiento"),
  L("entrenamientos", 10, "Anotador", "10 entrenamientos registrados"),
  L("entrenamientos", 50, "Disciplinado", "50 entrenamientos registrados"),
  L("records", 1, "Primer récord", "Superaste tu mejor marca"),
  L("records", 10, "Rompe récords", "10 récords personales"),
  L("records", 50, "Sin techo", "50 récords personales"),
  L("kilos", 10_000, "10 toneladas", "10.000 kg levantados en total"),
  L("kilos", 100_000, "100 toneladas", "100.000 kg levantados en total"),
  L("clases", 1, "Primera clase", "Fuiste a tu primera clase reservada"),
  L("clases", 10, "Habitué de las clases", "10 clases reservadas"),
  L("clases", 50, "Fan de las clases", "50 clases reservadas"),
]

export function valorCategoria(t: TotalesProgreso, c: CategoriaLogro, hoy: Date): number {
  switch (c) {
    case "visitas":
      return t.visitas
    case "racha":
      return t.mejorRachaSemanas
    case "antiguedad":
      return Math.max(0, differenceInCalendarMonths(hoy, parseISO(t.fechaAlta)) - (hoy.getDate() < parseISO(t.fechaAlta).getDate() ? 1 : 0))
    case "entrenamientos":
      return t.entrenamientos
    case "records":
      return t.records
    case "kilos":
      return t.kilos
    case "clases":
      return t.clases
  }
}

export interface ProximoLogro {
  logro: Logro
  actual: number
  /** 0 a 1 */
  avance: number
}

/**
 * Logros conseguidos (el último de cada categoría primero) y los próximos más cercanos.
 * Las categorías de entrenamiento y clases solo proponen metas si el socio ya las usa.
 */
export function calcularLogros(t: TotalesProgreso, hoy: Date): { logrados: Logro[]; proximos: ProximoLogro[] } {
  const logrados: Logro[] = []
  const proximos: ProximoLogro[] = []
  const categorias = [...new Set(LOGROS.map((l) => l.categoria))]
  for (const c of categorias) {
    const actual = valorCategoria(t, c, hoy)
    const deCat = LOGROS.filter((l) => l.categoria === c)
    logrados.push(...deCat.filter((l) => actual >= l.meta).reverse())
    const siguiente = deCat.find((l) => actual < l.meta)
    const usa = !["entrenamientos", "records", "kilos", "clases"].includes(c) || actual > 0
    if (siguiente && usa) proximos.push({ logro: siguiente, actual, avance: Math.min(1, actual / siguiente.meta) })
  }
  proximos.sort((a, b) => b.avance - a.avance)
  return { logrados, proximos: proximos.slice(0, 3) }
}
