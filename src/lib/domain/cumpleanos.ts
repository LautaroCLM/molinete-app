/** Cumpleaños del socio: cuántos días faltan y qué edad cumple. Funciones puras. */
import { differenceInCalendarDays, isLeapYear } from "date-fns"

/** Fecha del cumpleaños en un año dado (el 29/2 se festeja el 28/2 los años no bisiestos). */
function cumpleEn(anio: number, mes: number, dia: number): Date {
  if (mes === 2 && dia === 29 && !isLeapYear(new Date(anio, 0, 1))) return new Date(anio, 1, 28)
  return new Date(anio, mes - 1, dia)
}

/** Edad cumplida a la fecha `hoy`. */
export function edad(nacimiento: string, hoy: Date): number {
  const [a, m, d] = nacimiento.split("-").map(Number)
  const anios = hoy.getFullYear() - a
  return differenceInCalendarDays(cumpleEn(hoy.getFullYear(), m, d), hoy) > 0 ? anios - 1 : anios
}

/** Próximo cumpleaños desde `hoy` (inclusive): en cuántos días y cuántos años cumple. */
export function proximoCumple(nacimiento: string, hoy: Date): { dias: number; cumple: number; fecha: Date } {
  const [a, m, d] = nacimiento.split("-").map(Number)
  let fecha = cumpleEn(hoy.getFullYear(), m, d)
  if (differenceInCalendarDays(fecha, hoy) < 0) fecha = cumpleEn(hoy.getFullYear() + 1, m, d)
  return { dias: differenceInCalendarDays(fecha, hoy), cumple: fecha.getFullYear() - a, fecha }
}
