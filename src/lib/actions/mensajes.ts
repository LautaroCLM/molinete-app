"use server"
/** Acciones: mensajes del gimnasio a sus socios (solo el dueño). */
import { after } from "next/server"
import { supabaseServer } from "@/lib/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { getSociosBase } from "@/lib/data/socios"
import { correspondeA } from "@/lib/domain/mensajes"
import { enviarPushASocios } from "@/lib/push"
import { mandarEmailsDeMensajes } from "@/lib/mensajes-email"
import { mensajeSchema, type ResultadoAccion } from "@/lib/schemas"
import { exigir, invalido, origen, refrescar, traducir } from "./comun"

export interface EnvioMensaje {
  destinatarios: number
  push: number
  emails: number
}

/**
 * Crea el mensaje (queda en la app de cada socio), manda las notificaciones y deja los emails
 * saliendo después de responder: si el envío se corta, la tarea diaria completa los que falten.
 */
export async function enviarMensaje(datos: unknown): Promise<ResultadoAccion<EnvioMensaje>> {
  const r = mensajeSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const m = r.data
  try {
    await exigir("mensajes.editar")
    const socios = await getSociosBase()
    const elegidos = m.publico === "elegidos" ? new Set(m.socios) : null
    const ids = socios
      .filter((s) => (!elegidos || elegidos.has(s.id)) && correspondeA({ activo: s.activo, anonimizado: s.anonimizado, estado: s.estado.estado, planId: s.planId ?? null }, m.publico, m.planId))
      .map((s) => s.id)
    if (!ids.length) return { ok: false, error: "No hay socios para ese público." }

    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("enviar_mensaje", {
      p_titulo: m.titulo,
      p_cuerpo: m.cuerpo,
      p_publico: m.publico,
      // null = sin plan (los tipos generados no reflejan que el parámetro admite null).
      p_plan: m.planId as string,
      p_push: m.push,
      p_email: m.email,
      p_socios: ids,
    })
    if (error || !data) return { ok: false, error: traducir(error) }
    const res = data as { id: string; destinatarios: number; emails: number }

    let push = 0
    if (m.push) {
      const llegaron = await enviarPushASocios(ids, { titulo: m.titulo, cuerpo: m.cuerpo.length > 180 ? `${m.cuerpo.slice(0, 177)}…` : m.cuerpo, etiqueta: `mensaje-${res.id}` })
      push = llegaron.size
      if (push) await supabaseAdmin().from("mensajes").update({ enviados_push: push }).eq("id", res.id)
    }
    if (res.emails > 0) {
      const base = (process.env.NEXT_PUBLIC_SITE_URL ?? (await origen())).replace(/\/$/, "")
      after(() => mandarEmailsDeMensajes(base, res.id).then(() => undefined, () => undefined))
    }
    refrescar()
    return { ok: true, data: { destinatarios: res.destinatarios, push, emails: res.emails } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

/** Borra el mensaje: deja de verse en la app de los socios (lo ya mandado por notificación o email no vuelve). */
export async function borrarMensaje(id: string): Promise<ResultadoAccion> {
  try {
    await exigir("mensajes.editar")
    const sb = await supabaseServer()
    const { data, error } = await sb.from("mensajes").delete().eq("id", id).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: "Ese mensaje ya no existe." }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
