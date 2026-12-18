import "server-only"
import { subDays } from "date-fns"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { armarAviso, emailConfigurado, enviarEmail, firmaBaja } from "@/lib/email"

/** Envíos a la vez: Gmail corta si se abren muchas conexiones juntas. */
const EN_PARALELO = 3
/** Tope por corrida (el resto queda pendiente para la próxima). */
const MAX_POR_CORRIDA = 300

export interface ResumenEmailsMensajes {
  enviados: number
  errores: number
}

/**
 * Manda los emails pendientes de los mensajes a socios: los de un mensaje (al enviarlo) o, sin `mensajeId`,
 * los que hayan quedado de los últimos 3 días (la tarea diaria completa los que se cortaron).
 * Cada email se marca al mandarse, así nunca sale dos veces; si el socio se dio de baja mientras tanto, no se manda.
 */
export async function mandarEmailsDeMensajes(origen: string, mensajeId?: string): Promise<ResumenEmailsMensajes> {
  const resumen: ResumenEmailsMensajes = { enviados: 0, errores: 0 }
  if (!emailConfigurado()) return resumen
  const sa = supabaseAdmin()
  let q = sa
    .from("mensajes_destinatarios")
    .select(
      "mensaje_id, socio_id, socio:socios(email, avisos_email, anonimizado_en), mensaje:mensajes!inner(titulo, cuerpo, fecha, gym:gyms(nombre, email, logo_url, color_acento, suspendido))",
    )
    .eq("email_pendiente", true)
    .gte("mensaje.fecha", subDays(new Date(), 3).toISOString())
    .limit(MAX_POR_CORRIDA)
  if (mensajeId) q = q.eq("mensaje_id", mensajeId)
  const { data, error } = await q
  if (error) throw error

  const tocados = new Set<string>()
  const pendientes = [...(data ?? [])]
  async function trabajar() {
    for (let d = pendientes.shift(); d; d = pendientes.shift()) {
      // Se marca antes de mandar: un email de menos se tolera, uno repetido no.
      const { data: marcado } = await sa
        .from("mensajes_destinatarios")
        .update({ email_pendiente: false })
        .eq("mensaje_id", d.mensaje_id)
        .eq("socio_id", d.socio_id)
        .eq("email_pendiente", true)
        .select("socio_id")
      if (!marcado?.length) continue
      const g = d.mensaje.gym
      if (!d.socio || !d.socio.avisos_email || d.socio.anonimizado_en || !d.socio.email || !g || g.suspendido) continue
      const enlaceBaja = `${origen}/avisos/baja?s=${d.socio_id}&f=${firmaBaja(d.socio_id)}`
      const { html, texto } = armarAviso({
        gimnasio: g.nombre,
        logoUrl: g.logo_url,
        color: g.color_acento,
        mensaje: `${d.mensaje.titulo}\n\n${d.mensaje.cuerpo}`,
        enlaceBaja,
      })
      try {
        await enviarEmail({ para: d.socio.email, asunto: d.mensaje.titulo, html, texto, remitente: g.nombre, responderA: g.email, enlaceBaja })
        await sa.from("mensajes_destinatarios").update({ email_enviado_en: new Date().toISOString() }).eq("mensaje_id", d.mensaje_id).eq("socio_id", d.socio_id)
        tocados.add(d.mensaje_id)
        resumen.enviados++
      } catch {
        resumen.errores++
      }
    }
  }
  await Promise.all(Array.from({ length: EN_PARALELO }, trabajar))

  // Contador del mensaje: lo que efectivamente salió.
  for (const id of tocados) {
    const { count } = await sa.from("mensajes_destinatarios").select("socio_id", { count: "exact", head: true }).eq("mensaje_id", id).not("email_enviado_en", "is", null)
    await sa.from("mensajes").update({ enviados_email: count ?? 0 }).eq("id", id)
  }
  return resumen
}
