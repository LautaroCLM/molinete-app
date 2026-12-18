"use server"
/** Acciones: cobros, asistencias y links de pago de Mercado Pago. */
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { crearPreferencia, desconectarCuenta, mpConfigurado } from "@/lib/mercadopago"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { cobroDiferidoSchema, llegadaDiferidaSchema, type ResultadoAccion, type ResultadoDiferido } from "@/lib/schemas"
import { traducir, exigir, refrescar, origen, rechazoDiferido, datosInvalidos } from "./comun"

// ---------- Cobros y asistencias ----------
// Cobros y llegadas de recepción. Se envían en el momento o, si se hicieron sin conexión, desde la cola de
// pendientes al volver internet (ver src/lib/offline). `clienteId` evita aplicarlos dos veces si se reenvían;
// `fecha`, la caja y la sede son las del momento en que se hicieron.

export async function enviarCobro(datos: unknown): Promise<ResultadoDiferido<{ vencimientoHasta: string | null }>> {
  const r = cobroDiferidoSchema.safeParse(datos)
  if (!r.success) return datosInvalidos(r.error)
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("cobrar", {
    p_socio: r.data.socioId,
    p_plan: r.data.planId,
    p_monto: r.data.monto,
    p_medio: r.data.medio,
    p_descuento: r.data.descuentoId ?? undefined,
    p_fecha: r.data.fecha,
    p_caja: r.data.cajaId ?? undefined,
    p_cliente_id: r.data.clienteId,
  })
  if (error) return rechazoDiferido(error)
  refrescar()
  return { ok: true, datos: { vencimientoHasta: (data as { vencimiento_hasta: string | null } | null)?.vencimiento_hasta ?? null } }
}

export async function enviarLlegada(datos: unknown): Promise<ResultadoDiferido> {
  const r = llegadaDiferidaSchema.safeParse(datos)
  if (!r.success) return datosInvalidos(r.error)
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_asistencia_diferida", { p_socio: r.data.socioId, p_fecha: r.data.fecha, p_cliente_id: r.data.clienteId, p_sede: r.data.sedeId })
  if (error) return rechazoDiferido(error)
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
