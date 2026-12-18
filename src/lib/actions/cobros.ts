"use server"
/** Acciones: cobros, asistencias y links de pago de Mercado Pago. */
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { crearPreferencia, desconectarCuenta, mpConfigurado } from "@/lib/mercadopago"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { cobroSchema, type ResultadoAccion } from "@/lib/schemas"
import { z } from "zod"
import { traducir, invalido, exigir, refrescar, origen } from "./comun"

// ---------- Cobros y asistencias ----------
export async function registrarCobro(datos: unknown): Promise<ResultadoAccion<{ vencimientoHasta: string | null }>> {
  const r = cobroSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("cobrar", {
    p_socio: r.data.socioId,
    p_plan: r.data.planId,
    p_monto: r.data.monto,
    p_medio: r.data.medio,
    p_descuento: r.data.descuentoId ?? undefined,
  })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  const venc = (data as { vencimiento_hasta: string | null } | null)?.vencimiento_hasta ?? null
  return { ok: true, data: { vencimientoHasta: venc } }
}

export async function registrarAsistencia(socioId: string): Promise<ResultadoAccion> {
  if (!socioId) return { ok: false, error: "Elegí un socio." }
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_asistencia", { p_socio: socioId })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

/** Respuesta para la cola de pendientes: `reintentar` si el problema es pasajero (sesión vencida, falla del servidor). */
export type ResultadoDiferido = { ok: true } | { ok: false; reintentar: boolean; error: string }

const asistenciaDiferidaSchema = z.object({
  socioId: z.uuid(),
  fecha: z.iso.datetime({ offset: true }),
  clienteId: z.uuid(),
  sedeId: z.uuid(),
})

/**
 * Llegada de recepción, enviada en el momento o al volver internet (cola de pendientes).
 * `clienteId` evita duplicados si se reenvía; `fecha` y `sedeId` son los del momento de la llegada.
 */
export async function enviarAsistenciaDiferida(datos: unknown): Promise<ResultadoDiferido> {
  const r = asistenciaDiferidaSchema.safeParse(datos)
  if (!r.success) return { ok: false, reintentar: false, error: "Los datos de la llegada no son válidos." }
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_asistencia_diferida", { p_socio: r.data.socioId, p_fecha: r.data.fecha, p_cliente_id: r.data.clienteId, p_sede: r.data.sedeId })
  if (error) {
    const pasajero = (error.message ?? "").includes("SIN_SESION") || !error.code || error.code.startsWith("08") || error.code.startsWith("57")
    return { ok: false, reintentar: pasajero, error: traducir(error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Mercado Pago ----------
export type LinkPago = { link: string; monto: number; montoLista: number; descuento: string | null; socio: string; telefono: string; venceEn: string }

/** Link de pago de Mercado Pago por el plan elegido (reusa uno pendiente y vigente si ya existe). */
export async function crearLinkPago(socioId: string, planId: string): Promise<ResultadoAccion<LinkPago>> {
  try {
    const { gym } = await getSesion()
    if (!mpConfigurado()) return { ok: false, error: "Mercado Pago todavía no está configurado en el servidor." }
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("crear_pago_online", { p_socio: socioId, p_plan: planId })
    if (error || !data) return { ok: false, error: error ? traducir(error) : "No se pudo generar el link." }
    const p = data as { id: string; link: string | null; monto: number; monto_lista: number; descuento: string | null; vence_en: string; titulo: string; socio: string; email: string | null; telefono: string }
    let link = p.link
    if (!link) {
      const pref = await crearPreferencia(gym.id, { id: p.id, titulo: p.titulo, monto: Number(p.monto), venceEn: p.vence_en, email: p.email, gimnasio: gym.nombre }, process.env.NEXT_PUBLIC_SITE_URL ?? (await origen()))
      await supabaseAdmin().rpc("guardar_link_pago_online", { p_id: p.id, p_preference: pref.id, p_link: pref.link })
      link = pref.link
    }
    refrescar()
    return { ok: true, data: { link, monto: Number(p.monto), montoLista: Number(p.monto_lista), descuento: p.descuento, socio: p.socio, telefono: p.telefono, venceEn: p.vence_en } }
  } catch (e) {
    const m = (e as Error).message ?? ""
    return { ok: false, error: m.startsWith("MP_") ? "Mercado Pago no respondió. Probá de nuevo en un momento o reconectá la cuenta." : traducir(e as Error) }
  }
}

export async function desconectarMercadoPago(): Promise<ResultadoAccion> {
  try {
    const { gym } = await exigir("configuracion.ver")
    await desconectarCuenta(gym.id)
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
