import { enviarAvisosDelDia } from "@/lib/avisos-email"
import { avisarLugaresDeEspera, enviarPushDelDia } from "@/lib/avisos-push"
import { mandarEmailsDeMensajes } from "@/lib/mensajes-email"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Tarea diaria de Vercel (vercel.json → crons, 9 de la mañana de Argentina): manda los avisos de cuota por email
 * y las notificaciones push (cuota y clases de hoy) a quienes las activaron. También completa los emails
 * de mensajes a socios que hayan quedado sin mandar.
 * Vercel firma el pedido con CRON_SECRET; en desarrollo, sin CRON_SECRET, se puede llamar a mano.
 */
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET
  if (secreto) {
    if (request.headers.get("authorization") !== `Bearer ${secreto}`) return new Response("No autorizado", { status: 401 })
  } else if (process.env.NODE_ENV === "production") {
    return new Response("Falta CRON_SECRET", { status: 503 })
  }
  const origen = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin
  const base = origen.replace(/\/$/, "")
  const [email, push, espera, mensajes] = await Promise.allSettled([enviarAvisosDelDia(base), enviarPushDelDia(), avisarLugaresDeEspera(), mandarEmailsDeMensajes(base)])
  const valor = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : { error: String(r.reason) })
  return Response.json({ ...valor(email), push: valor(push), espera: valor(espera), mensajes: valor(mensajes) })
}
