import "server-only"
import { subDays } from "date-fns"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { calcularEstado } from "@/lib/domain/cuota"
import { armarMensaje, cuandoCuota, PLANTILLA_POR_VENCER, PLANTILLA_VENCIDA, type TipoAviso } from "@/lib/whatsapp"
import { armarAviso, emailConfigurado, enviarEmail, firmaBaja } from "@/lib/email"
import type { TipoPlan } from "@/types/domain"

/** Como mucho por corrida (Gmail permite unos 500 por día). */
const MAX_POR_CORRIDA = 400
/** Días sin repetir el mismo tipo de aviso a un socio (por cualquier canal). */
export const SIN_REPETIR: Record<TipoAviso, number> = { por_vencer: 10, vencida: 20 }

/**
 * ¿Hay que mandarle hoy un aviso automático de cuota? "Vence en N días" (3 días antes o menos)
 * o "venció" (hasta 10 días después); en paquetes, cuando quedan pocas clases o se terminaron.
 */
export function avisoAutomatico(
  s: { activo: boolean; vencimiento: string | null; clases_restantes: number | null },
  plan: { tipo: string } | undefined,
  diasGracia: number,
) {
  const estado = calcularEstado({ activo: s.activo, vencimiento: s.vencimiento, clasesRestantes: s.clases_restantes }, plan ? { tipo: plan.tipo as TipoPlan } : undefined, { diasGracia })
  const aviso = cuandoCuota({ estado: estado.estado, dias: estado.dias, vencimiento: s.vencimiento, planTipo: plan?.tipo as TipoPlan | undefined, clases: s.clases_restantes })
  if (!aviso) return null
  const paquete = plan?.tipo === "paquete"
  if (aviso.tipo === "por_vencer" && !paquete && (estado.dias === null || estado.dias > 3)) return null
  if (aviso.tipo === "vencida" && !paquete && (estado.dias === null || estado.dias < -10)) return null
  return aviso
}

export interface ResumenAvisos {
  gimnasios: number
  enviados: number
  errores: number
  omitidoPorLimite: boolean
}

/**
 * Tarea diaria: a los socios con email de los gimnasios que activaron los avisos, les manda
 * "tu cuota vence en N días" (3 días antes o menos) y "tu cuota venció" (hasta 10 días después),
 * con el mensaje que el gimnasio configuró para WhatsApp. Nunca repite el mismo aviso seguido.
 */
export async function enviarAvisosDelDia(origen: string): Promise<ResumenAvisos> {
  const resumen: ResumenAvisos = { gimnasios: 0, enviados: 0, errores: 0, omitidoPorLimite: false }
  if (!emailConfigurado()) return resumen
  const sa = supabaseAdmin()
  const { data: gyms, error } = await sa
    .from("gyms")
    .select("id, nombre, email, logo_url, color_acento, msg_por_vencer, msg_vencida, dias_gracia")
    .eq("avisos_email", true)
    .eq("suspendido", false)
  if (error) throw error

  for (const g of gyms ?? []) {
    resumen.gimnasios++
    const [{ data: planes }, { data: socios }, { data: recientes }] = await Promise.all([
      sa.from("planes").select("id, nombre, tipo").eq("gym_id", g.id),
      sa
        .from("socios")
        .select("id, nombre, email, plan_id, vencimiento, clases_restantes, activo")
        .eq("gym_id", g.id)
        .eq("activo", true)
        .eq("avisos_email", true)
        .is("anonimizado_en", null)
        .neq("email", ""),
      sa.from("recordatorios").select("socio_id, tipo, fecha").eq("gym_id", g.id).gte("fecha", subDays(new Date(), 30).toISOString()),
    ])
    const planDe = new Map((planes ?? []).map((p) => [p.id, p]))
    const ultimo = new Map<string, number>()
    for (const r of recientes ?? []) {
      const k = `${r.socio_id}|${r.tipo}`
      ultimo.set(k, Math.max(ultimo.get(k) ?? 0, new Date(r.fecha).getTime()))
    }

    for (const s of socios ?? []) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) continue
      const plan = s.plan_id ? planDe.get(s.plan_id) : undefined
      const aviso = avisoAutomatico(s, plan, g.dias_gracia)
      if (!aviso) continue
      const previo = ultimo.get(`${s.id}|${aviso.tipo}`)
      if (previo && Date.now() - previo < SIN_REPETIR[aviso.tipo] * 86400e3) continue
      if (resumen.enviados >= MAX_POR_CORRIDA) {
        resumen.omitidoPorLimite = true
        return resumen
      }

      const nombre = s.nombre.split(" ")[0]
      const plantilla = aviso.tipo === "por_vencer" ? (g.msg_por_vencer ?? PLANTILLA_POR_VENCER) : (g.msg_vencida ?? PLANTILLA_VENCIDA)
      const mensaje = armarMensaje(plantilla, { nombre, gimnasio: g.nombre, plan: plan?.nombre ?? "", cuando: aviso.cuando, vence: aviso.vence })
      const enlaceBaja = `${origen}/avisos/baja?s=${s.id}&f=${firmaBaja(s.id)}`
      const { html, texto } = armarAviso({ gimnasio: g.nombre, logoUrl: g.logo_url, color: g.color_acento, mensaje, enlaceBaja })
      try {
        await enviarEmail({
          para: s.email,
          asunto: aviso.tipo === "por_vencer" ? `${nombre}, tu cuota ${aviso.cuando}` : `${nombre}, tu cuota venció`,
          html,
          texto,
          remitente: g.nombre,
          responderA: g.email,
          enlaceBaja,
        })
        await sa.from("recordatorios").insert({ gym_id: g.id, socio_id: s.id, tipo: aviso.tipo, canal: "email", usuario_id: null })
        resumen.enviados++
      } catch {
        resumen.errores++
      }
    }
  }
  return resumen
}
