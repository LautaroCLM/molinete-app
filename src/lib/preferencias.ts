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

/** Orden de los módulos del menú lateral: ids separados por coma (ver `idNav`). */
export const COOKIE_ORDEN_MENU = "orden-menu"

export function ordenMenuValido(valor: string | undefined): string[] {
  if (!valor) return []
  return decodeURIComponent(valor)
    .split(",")
    .filter((id) => /^[a-z-]{1,30}$/.test(id))
    .slice(0, 30)
}

/** Paleta del tema del panel (claro y oscuro) (los colores viven en globals.css; acá solo la muestra para elegir). */
export const COOKIE_PALETA = "paleta-oscura"

export const PALETAS = [
  { valor: "verde", label: "Verde", desde: "#3be8a4", hasta: "#11a66b" },
  { valor: "naranja", label: "Naranja", desde: "#ffa65e", hasta: "#e5621c" },
  { valor: "azul", label: "Azul", desde: "#70b8ff", hasta: "#2f6be0" },
  { valor: "violeta", label: "Violeta", desde: "#c1aaff", hasta: "#7a4fe2" },
  { valor: "amarillo", label: "Amarillo", desde: "#ffd96a", hasta: "#dc9b0c" },
  { valor: "rojo", label: "Rojo", desde: "#ff7391", hasta: "#d01f4d" },
] as const

export type Paleta = (typeof PALETAS)[number]["valor"]

export function paletaValida(valor: string | undefined): Paleta {
  return PALETAS.find((p) => p.valor === valor)?.valor ?? "verde"
}

/** Paleta que elige el socio en su app (menú ☰). "gimnasio" = el color que configuró el gimnasio. */
export const COOKIE_PALETA_SOCIO = "paleta-socio"

export type PaletaSocio = Paleta | "gimnasio"

export function paletaSocioValida(valor: string | undefined): PaletaSocio {
  return valor === "gimnasio" || !valor ? "gimnasio" : paletaValida(valor)
}
