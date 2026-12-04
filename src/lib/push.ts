import "server-only"
import { sendNotification, WebPushError } from "web-push"
import { supabaseAdmin } from "@/lib/supabase/admin"

/**
 * Notificaciones push a la app del socio (Web Push con claves VAPID).
 * Las claves las carga el usuario con scripts/configurar-push.ps1; sin ellas, push queda apagado.
 */
export function clavePublicaPush(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null
}

export function pushConfigurado() {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

export interface AvisoPush {
  titulo: string
  cuerpo: string
  /** Agrupa: un aviso nuevo con la misma etiqueta reemplaza al anterior en el celular. */
  etiqueta?: string
}

interface Suscripcion {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  qr_token: string
}

/** Manda un aviso a una suscripción; si el navegador la dio de baja (404/410), la borra. */
async function enviarA(s: Suscripcion, aviso: AvisoPush): Promise<boolean> {
  const payload = JSON.stringify({ titulo: aviso.titulo, cuerpo: aviso.cuerpo, etiqueta: aviso.etiqueta, url: `/q/${s.qr_token}` })
  try {
    await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
      TTL: 12 * 3600,
      urgency: "normal",
      timeout: 10_000,
      vapidDetails: {
        subject: process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_SITE_URL || "https://molinete-pi.vercel.app",
        publicKey: process.env.VAPID_PUBLIC_KEY!,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
    })
    return true
  } catch (e) {
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
      await supabaseAdmin().from("push_suscripciones").delete().eq("id", s.id)
    }
    return false
  }
}

/** Manda el aviso a todos los celulares de los socios indicados. Devuelve a cuántos socios les llegó. */
export async function enviarPushASocios(socioIds: string[], aviso: AvisoPush | ((socioId: string) => AvisoPush)): Promise<Set<string>> {
  const llegaron = new Set<string>()
  if (!pushConfigurado() || socioIds.length === 0) return llegaron
  // De a tandas: la lista de ids va en la URL del pedido.
  for (let i = 0; i < socioIds.length; i += 100) {
    const { data } = await supabaseAdmin()
      .from("push_suscripciones")
      .select("id, socio_id, endpoint, p256dh, auth, qr_token")
      .in("socio_id", socioIds.slice(i, i + 100))
    await Promise.all(
      (data ?? []).map(async (s) => {
        if (await enviarA(s, typeof aviso === "function" ? aviso(s.socio_id) : aviso)) llegaron.add(s.socio_id)
      }),
    )
  }
  return llegaron
}
