import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import nodemailer, { type Transporter } from "nodemailer"

/**
 * Envío de emails de la app (avisos de cuota). En producción usa la cuenta de Gmail de Molinete
 * (GMAIL_USER + GMAIL_APP_PASSWORD, las carga el dueño de la plataforma con scripts/configurar-avisos-email.ps1).
 * En desarrollo, sin esas variables, manda al buzón de prueba de Supabase local (Mailpit, puerto 55425).
 */
const enDesarrollo = process.env.NODE_ENV !== "production"

export function emailConfigurado() {
  return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) || enDesarrollo
}

let transporte: Transporter | null = null
function getTransporte(): Transporter {
  if (transporte) return transporte
  transporte =
    process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
      ? // Conexiones reutilizadas (pool): los envíos en tanda no abren una conexión por email.
        nodemailer.createTransport({ service: "gmail", pool: true, maxConnections: 3, auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } })
      : nodemailer.createTransport({ host: "127.0.0.1", port: 55425, secure: false })
  return transporte
}

export interface Email {
  para: string
  asunto: string
  html: string
  texto: string
  /** Nombre que ve el socio como remitente (el del gimnasio). */
  remitente: string
  responderA?: string | null
  enlaceBaja?: string
}

export async function enviarEmail(e: Email) {
  if (!emailConfigurado()) throw new Error("EMAIL_SIN_CONFIGURAR")
  const desde = process.env.GMAIL_USER ?? "avisos@molinete.test"
  await getTransporte().sendMail({
    from: { name: e.remitente.replace(/["<>]/g, "").slice(0, 60), address: desde },
    to: e.para,
    replyTo: e.responderA || undefined,
    subject: e.asunto,
    html: e.html,
    text: e.texto,
    headers: e.enlaceBaja ? { "List-Unsubscribe": `<${e.enlaceBaja}>` } : undefined,
  })
}

// ---------- Baja de avisos (enlace firmado, sin sesión) ----------
const secreto = () => process.env.SUPABASE_SECRET_KEY ?? "solo-desarrollo"
export const firmaBaja = (socioId: string) => createHmac("sha256", secreto()).update(`baja-avisos:${socioId}`).digest("hex").slice(0, 32)
export function firmaBajaValida(socioId: string, firma: string) {
  const esperada = firmaBaja(socioId)
  return firma.length === esperada.length && timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))
}

// ---------- Plantilla ----------
const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

/** Mail simple y legible en cualquier cliente: logo, mensaje del gimnasio y enlace para darse de baja. */
export function armarAviso(o: { gimnasio: string; logoUrl: string | null; color: string | null; mensaje: string; enlaceBaja: string }) {
  const color = o.color && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#16a34a"
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f5f4;font-family:Arial,Helvetica,sans-serif;color:#161a22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border-top:6px solid ${color}">
<tr><td style="padding:28px 28px 8px">
${o.logoUrl ? `<img src="${escapar(o.logoUrl)}" alt="" width="56" height="56" style="border-radius:12px;display:block;margin-bottom:12px">` : ""}
<p style="margin:0;font-size:20px;font-weight:bold">${escapar(o.gimnasio)}</p>
</td></tr>
<tr><td style="padding:8px 28px 24px;font-size:16px;line-height:1.5">${escapar(o.mensaje).replace(/\n/g, "<br>")}</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280">
Recibís este aviso porque sos socio de ${escapar(o.gimnasio)}. <a href="${escapar(o.enlaceBaja)}" style="color:#6b7280">No quiero recibir más avisos por email</a>.
</td></tr></table></td></tr></table></body></html>`
  const texto = `${o.gimnasio}\n\n${o.mensaje}\n\n—\nPara no recibir más avisos por email: ${o.enlaceBaja}`
  return { html, texto }
}
