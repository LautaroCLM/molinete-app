/** Apto físico (certificado médico): estado según la fecha en que vence. */
import { differenceInCalendarDays, parseISO, startOfDay } from "date-fns"

/** Con cuántos días de anticipación se avisa que está por vencer. */
export const DIAS_AVISO_APTO = 30

export type EstadoApto = "vigente" | "por_vencer" | "vencido" | "falta"

export interface Apto {
  estado: EstadoApto
  /** Días hasta el vencimiento (negativo si ya venció); null si no hay apto cargado. */
  dias: number | null
  vence: string | null
}

/** Vence el mismo día indicado (vale hasta ese día inclusive). */
export function estadoApto(vence: string | null | undefined, hoy: Date = new Date()): Apto {
  if (!vence) return { estado: "falta", dias: null, vence: null }
  const dias = differenceInCalendarDays(parseISO(vence), startOfDay(hoy))
  return { estado: dias < 0 ? "vencido" : dias <= DIAS_AVISO_APTO ? "por_vencer" : "vigente", dias, vence }
}

/** Le falta o se le venció: no tiene apto válido hoy. */
export const sinApto = (a: Apto) => a.estado === "falta" || a.estado === "vencido"
