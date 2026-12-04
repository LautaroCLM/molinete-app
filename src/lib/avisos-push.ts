import "server-only"
import { format, subDays } from "date-fns"
import { es } from "date-fns/locale"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { avisoAutomatico, SIN_REPETIR } from "@/lib/avisos-email"
import { enviarPushASocios, pushConfigurado } from "@/lib/push"

export interface ResumenPush {
  cuotas: number
  clases: number
}

/**
 * Tarea diaria (junto con los emails): a los socios que activaron los avisos en su celular les manda
 * "tu cuota vence / venció" (mismo criterio que el email, sin repetir) y "hoy tenés clase" si reservaron.
 */
export async function enviarPushDelDia(): Promise<ResumenPush> {
  const resumen: ResumenPush = { cuotas: 0, clases: 0 }
  if (!pushConfigurado()) return resumen
  const sa = supabaseAdmin()
  const { data: subs, error } = await sa.from("push_suscripciones").select("socio_id, gym_id")
  if (error) throw error
  const porGym = new Map<string, Set<string>>()
  for (const s of subs ?? []) (porGym.get(s.gym_id) ?? porGym.set(s.gym_id, new Set()).get(s.gym_id)!).add(s.socio_id)
  if (porGym.size === 0) return resumen

  const { data: gyms } = await sa.from("gyms").select("id, nombre, dias_gracia").in("id", [...porGym.keys()]).eq("suspendido", false)
  const hoy = format(new Date(), "yyyy-MM-dd")

  for (const g of gyms ?? []) {
    const ids = [...porGym.get(g.id)!]
    const [{ data: planes }, { data: socios }, { data: recientes }, { data: reservas }] = await Promise.all([
      sa.from("planes").select("id, tipo").eq("gym_id", g.id),
      sa.from("socios").select("id, nombre, plan_id, vencimiento, clases_restantes, activo").in("id", ids).eq("activo", true).is("anonimizado_en", null),
      sa.from("recordatorios").select("socio_id, tipo, fecha").eq("gym_id", g.id).eq("canal", "push").gte("fecha", subDays(new Date(), 30).toISOString()),
      sa.from("clases_reservas").select("socio_id, horario:clases_horarios(actividad, hora)").eq("gym_id", g.id).eq("fecha", hoy).in("socio_id", ids),
    ])
    const planDe = new Map((planes ?? []).map((p) => [p.id, p]))
    const ultimo = new Map<string, number>()
    for (const r of recientes ?? []) {
      const k = `${r.socio_id}|${r.tipo}`
      ultimo.set(k, Math.max(ultimo.get(k) ?? 0, new Date(r.fecha).getTime()))
    }

    // Cuota por vencer o vencida
    const cuotas = new Map<string, { tipo: "por_vencer" | "vencida"; cuerpo: string }>()
    for (const s of socios ?? []) {
      const aviso = avisoAutomatico(s, s.plan_id ? planDe.get(s.plan_id) : undefined, g.dias_gracia)
      if (!aviso) continue
      const previo = ultimo.get(`${s.id}|${aviso.tipo}`)
      if (previo && Date.now() - previo < SIN_REPETIR[aviso.tipo] * 86400e3) continue
      const nombre = s.nombre.split(" ")[0]
      const cuerpo =
        aviso.tipo === "por_vencer"
          ? `${nombre}, tu cuota ${aviso.cuando}. Renovala en recepción y seguí entrenando.`
          : `${nombre}, tu cuota ${aviso.cuando}. Pasá por recepción para renovarla.`
      cuotas.set(s.id, { tipo: aviso.tipo, cuerpo })
    }
    if (cuotas.size) {
      const llegaron = await enviarPushASocios([...cuotas.keys()], (id) => ({ titulo: g.nombre, cuerpo: cuotas.get(id)!.cuerpo, etiqueta: "cuota" }))
      if (llegaron.size) {
        await sa.from("recordatorios").insert([...llegaron].map((id) => ({ gym_id: g.id, socio_id: id, tipo: cuotas.get(id)!.tipo, canal: "push", usuario_id: null })))
      }
      resumen.cuotas += llegaron.size
    }

    // Clases reservadas para hoy (de socios activos)
    const activos = new Set((socios ?? []).map((s) => s.id))
    const clasesDe = new Map<string, { actividad: string; hora: string }[]>()
    for (const r of reservas ?? []) {
      if (!r.horario || !activos.has(r.socio_id)) continue
      ;(clasesDe.get(r.socio_id) ?? clasesDe.set(r.socio_id, []).get(r.socio_id)!).push(r.horario)
    }
    if (clasesDe.size) {
      const texto = (id: string) =>
        clasesDe
          .get(id)!
          .sort((a, b) => a.hora.localeCompare(b.hora))
          .map((c) => `${c.actividad} a las ${c.hora.slice(0, 5)}`)
          .join(" y ")
      const llegaron = await enviarPushASocios([...clasesDe.keys()], (id) => ({ titulo: g.nombre, cuerpo: `Hoy tenés ${texto(id)}. ¡Te esperamos!`, etiqueta: `clase-${hoy}` }))
      resumen.clases += llegaron.size
    }
  }
  return resumen
}

/**
 * Avisa por push a quienes entraron a una clase desde la lista de espera (reservas con aviso pendiente).
 * Se llama después de cada cancelación y en la tarea diaria, por si alguno quedó sin avisar.
 */
export async function avisarLugaresDeEspera(): Promise<number> {
  const sa = supabaseAdmin()
  const { data } = await sa
    .from("clases_reservas")
    .select("id, socio_id, fecha, gym:gyms(nombre), horario:clases_horarios(actividad, hora)")
    .eq("aviso_pendiente", true)
    .limit(200)
  if (!data?.length) return 0
  // Se marca antes de mandar: un aviso de más no, uno de menos se tolera.
  await sa.from("clases_reservas").update({ aviso_pendiente: false }).in("id", data.map((r) => r.id))
  const por = new Map(data.map((r) => [r.socio_id, r]))
  const llegaron = await enviarPushASocios([...por.keys()], (id) => {
    const r = por.get(id)!
    const cuando = format(new Date(`${r.fecha}T12:00:00`), "EEEE d/M", { locale: es })
    return {
      titulo: r.gym?.nombre ?? "Molinete",
      cuerpo: `¡Se liberó un lugar! Quedaste anotado en ${r.horario?.actividad ?? "la clase"} del ${cuando} a las ${r.horario?.hora.slice(0, 5) ?? ""}. Si no podés ir, cancelalo desde la app.`,
      etiqueta: `espera-${r.id}`,
    }
  })
  return llegaron.size
}
