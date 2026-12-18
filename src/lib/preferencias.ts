/** Preferencias de interfaz del panel, guardadas por navegador en cookies (sin "use client": las lee el layout del servidor). */

export const COOKIE_TAMANO = "tamano-interfaz"

export const TAMANOS = [
  { valor: "chico", label: "Chico", escala: 90 },
  { valor: "normal", label: "Normal", escala: 100 },
  { valor: "grande", label: "Grande", escala: 112.5 },
  { valor: "muy-grande", label: "Muy grande", escala: 125 },
] as const

export type Tamano = (typeof TAMANOS)[number]["valor"]

export function tamanoValido(valor: string | undefined): Tamano {
  return TAMANOS.find((t) => t.valor === valor)?.valor ?? "normal"
}

/** Porcentaje para el font-size de <html>: todo el panel está en rem, así que escala completo. */
export function escalaDe(tamano: Tamano): number {
  return TAMANOS.find((t) => t.valor === tamano)!.escala
}
