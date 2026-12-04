/** Mediciones corporales: campos, rangos válidos (los mismos que en la base) e IMC. Funciones puras. */

export const CAMPOS_MEDICION = [
  { k: "peso", nombre: "Peso", unidad: "kg", min: 20, max: 400 },
  { k: "grasa", nombre: "Grasa corporal", unidad: "%", min: 2, max: 75 },
  { k: "musculo", nombre: "Masa muscular", unidad: "kg", min: 5, max: 150 },
  { k: "cintura", nombre: "Cintura", unidad: "cm", min: 30, max: 250 },
  { k: "cadera", nombre: "Cadera", unidad: "cm", min: 30, max: 250 },
  { k: "pecho", nombre: "Pecho", unidad: "cm", min: 30, max: 250 },
  { k: "brazo", nombre: "Brazo", unidad: "cm", min: 10, max: 100 },
  { k: "muslo", nombre: "Muslo", unidad: "cm", min: 20, max: 150 },
  { k: "altura", nombre: "Altura", unidad: "cm", min: 90, max: 250 },
] as const

export type CampoMedicion = (typeof CAMPOS_MEDICION)[number]["k"]

export type ValoresMedicion = Record<CampoMedicion, number | null>

export interface Medicion extends ValoresMedicion {
  id: string
  fecha: string
  notas: string
  origen: "personal" | "socio"
  /** Quién la cargó (personal del gimnasio); null si la cargó el socio. */
  cargadaPor: string | null
}

/** Índice de masa corporal con el peso de la medición y la última altura conocida. */
export function imc(peso: number | null, alturaCm: number | null): number | null {
  if (!peso || !alturaCm) return null
  const m = alturaCm / 100
  return Math.round((peso / (m * m)) * 10) / 10
}

/** "12,5" o "12.5" → 12.5; vacío → null. */
export function leerNumero(v: unknown): number | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim().replace(",", ".")
  if (s === "") return null
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}
