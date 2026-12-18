/** Finanzas del gimnasio para Reportes: renovación de cuotas y cobros esperados. Lógica pura, sin base. */
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns"
import type { GymConfig, TipoPlan } from "@/types/domain"
import { calcularNuevoVencimiento } from "./cuota"

/** Pago no anulado, tal como sirve para medir renovaciones. */
export interface PagoRenovacion {
  socioId: string
  /** ISO con hora. */
  fecha: string
  /** YYYY-MM-DD; null en planes sin vencimiento (por clase). */
  vencimientoHasta: string | null
}

export interface SocioRenovacion {
  id: string
  activo: boolean
  /** Vencimiento actual (YYYY-MM-DD): puede haberse corrido por un congelamiento. */
  vencimiento: string | null
}

export interface RenovacionMes {
  /** yyyy-MM */
  mes: string
  renovaron: number
  noRenovaron: number
  /** Todavía están a tiempo (vencimiento + días de gracia no pasó). */
  pendientes: number
}

/**
 * Por cada cuota que vencía en el mes: ¿el socio volvió a pagar después?
 * - Renovó: tiene un pago posterior a esa cuota (aunque haya pagado antes de que venza).
 * - Pendiente: no pagó, pero sigue en término (la cuota o su vencimiento actual + gracia no pasó).
 * - No renovó: el resto (incluye a los dados de baja).
 */
export function renovacionPorMes(
  pagos: readonly PagoRenovacion[],
  socios: readonly SocioRenovacion[],
  meses: readonly string[],
  hoy: string,
  diasGracia: number,
): RenovacionMes[] {
  const porSocio = new Map<string, number>()
  for (const p of pagos) {
    const t = parseISO(p.fecha).getTime()
    porSocio.set(p.socioId, Math.max(porSocio.get(p.socioId) ?? 0, t))
  }
  const socio = new Map(socios.map((s) => [s.id, s]))
  const enTermino = (venc: string | null) => !!venc && differenceInCalendarDays(parseISO(hoy), parseISO(venc)) <= diasGracia

  const res = new Map(meses.map((m) => [m, { mes: m, renovaron: 0, noRenovaron: 0, pendientes: 0 }]))
  for (const p of pagos) {
    if (!p.vencimientoHasta) continue
    const fila = res.get(p.vencimientoHasta.slice(0, 7))
    if (!fila) continue
    if ((porSocio.get(p.socioId) ?? 0) > parseISO(p.fecha).getTime()) fila.renovaron++
    else {
      const s = socio.get(p.socioId)
      if (enTermino(p.vencimientoHasta) || (s?.activo && enTermino(s.vencimiento))) fila.pendientes++
      else fila.noRenovaron++
    }
  }
  return meses.map((m) => res.get(m)!)
}

/** Porcentaje de renovación de un mes (null si no hubo cuotas ya definidas). */
export function tasaRenovacion(r: RenovacionMes): number | null {
  const definidas = r.renovaron + r.noRenovaron
  return definidas ? Math.round((r.renovaron / definidas) * 100) : null
}

export interface SocioCobro {
  activo: boolean
  anonimizado?: boolean
  vencimiento: string | null
  plan: { tipo: TipoPlan; precio: number; duracionDias: number | null } | null
}

export interface TramoCobro {
  desde: string
  hasta: string
  monto: number
  cantidad: number
}

export interface CobrosEsperados {
  /** Cuotas que vencen en los próximos `dias` días, a precio de lista. */
  total: number
  cantidad: number
  tramos: TramoCobro[]
  /** Vencieron en los últimos `dias` días y no renovaron todavía. */
  porRecuperar: { monto: number; cantidad: number }
}

/** Solo los planes que se renuevan por tiempo: un paquete o una clase suelta no tienen fecha previsible. */
const RENUEVAN = new Set<TipoPlan>(["mensual", "semanal"])

/**
 * Cuánto debería entrar por cuotas en los próximos días, por semana. Un plan semanal puede vencer
 * varias veces en el período: se cuenta cada renovación.
 */
export function cobrosEsperados(
  socios: readonly SocioCobro[],
  config: Pick<GymConfig, "vencimiento">,
  hoy: string,
  dias = 30,
): CobrosEsperados {
  const inicio = parseISO(hoy)
  const fin = addDays(inicio, dias - 1)
  const tramos: TramoCobro[] = []
  for (let d = 0; d < dias; d += 7) {
    tramos.push({ desde: format(addDays(inicio, d), "yyyy-MM-dd"), hasta: format(addDays(inicio, Math.min(d + 6, dias - 1)), "yyyy-MM-dd"), monto: 0, cantidad: 0 })
  }
  const porRecuperar = { monto: 0, cantidad: 0 }

  for (const s of socios) {
    if (!s.activo || s.anonimizado || !s.plan || !s.vencimiento || !RENUEVAN.has(s.plan.tipo)) continue
    let venc = parseISO(s.vencimiento)
    const atraso = differenceInCalendarDays(inicio, venc)
    if (atraso > 0) {
      if (atraso <= dias) {
        porRecuperar.monto += s.plan.precio
        porRecuperar.cantidad++
      }
      continue
    }
    while (venc <= fin) {
      const tramo = tramos[Math.floor(differenceInCalendarDays(venc, inicio) / 7)]
      tramo.monto += s.plan.precio
      tramo.cantidad++
      // El siguiente vencimiento, con la misma regla que al cobrar (día fijo o días desde el pago).
      const sig = calcularNuevoVencimiento(s.plan, config, null, venc)
      if (!sig || sig <= venc) break
      venc = sig
    }
  }
  return {
    total: tramos.reduce((t, x) => t + x.monto, 0),
    cantidad: tramos.reduce((t, x) => t + x.cantidad, 0),
    tramos,
    porRecuperar,
  }
}
