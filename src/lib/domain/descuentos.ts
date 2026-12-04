/** Reglas de descuentos: funciones puras, compartidas por el cobro (cliente) y las pantallas. */
import type { Descuento } from "@/types/domain"

/** ¿Se puede usar este descuento para cobrar ese plan en esa fecha (YYYY-MM-DD)? */
export function descuentoAplica(d: Descuento, planId: string, hoy: string): boolean {
  if (!d.activo) return false
  if (d.desde && hoy < d.desde) return false
  if (d.hasta && hoy > d.hasta) return false
  return !d.planes || d.planes.includes(planId)
}

/** Precio final con el descuento, en pesos enteros y nunca menor a cero. */
export function precioConDescuento(precio: number, d: Pick<Descuento, "tipo" | "valor">): number {
  const final = d.tipo === "porcentaje" ? precio * (1 - d.valor / 100) : precio - d.valor
  return Math.max(0, Math.round(final))
}

/** "20 %" o "$ 2.000 menos". */
export function textoDescuento(d: Pick<Descuento, "tipo" | "valor">): string {
  if (d.tipo === "porcentaje") return `${d.valor} %`
  return `$ ${new Intl.NumberFormat("es-AR").format(d.valor)} menos`
}
