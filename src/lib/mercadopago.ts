import "server-only"
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { supabaseAdmin } from "@/lib/supabase/admin"

/**
 * Integración con Mercado Pago (Checkout Pro + OAuth). Cada gimnasio conecta SU cuenta: la plata le llega directo.
 * Necesita la aplicación de Molinete en el panel de desarrolladores de Mercado Pago
 * (MP_CLIENT_ID y MP_CLIENT_SECRET, cargadas con scripts/configurar-mercadopago.ps1).
 */
const API = "https://api.mercadopago.com"
const AUTH = "https://auth.mercadopago.com/authorization"

export function mpConfigurado() {
  return !!(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET)
}

// ---------- Tokens cifrados (AES-256-GCM) ----------
const clave = () => createHash("sha256").update(`mercadopago:${process.env.SUPABASE_SECRET_KEY ?? "solo-desarrollo"}`).digest()
function cifrar(texto: string) {
  const iv = randomBytes(12)
  const c = createCipheriv("aes-256-gcm", clave(), iv)
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()])
  return [iv, c.getAuthTag(), datos].map((b) => b.toString("base64")).join(".")
}
function descifrar(valor: string) {
  const [iv, tag, datos] = valor.split(".").map((p) => Buffer.from(p, "base64"))
  const d = createDecipheriv("aes-256-gcm", clave(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(datos), d.final()]).toString("utf8")
}

// ---------- OAuth: conectar la cuenta del gimnasio ----------
const firmar = (t: string) => createHmac("sha256", clave()).update(t).digest("hex").slice(0, 32)

/** "state" firmado con el gimnasio y la hora: el callback sólo acepta lo que generamos nosotros (30 minutos). */
export function stateConexion(gymId: string) {
  const base = `${gymId}.${Date.now()}`
  return `${base}.${firmar(base)}`
}
export function gymDeState(state: string): string | null {
  const [gym, ts, firma] = state.split(".")
  if (!gym || !ts || !firma) return null
  const esperada = firmar(`${gym}.${ts}`)
  if (firma.length !== esperada.length || !timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null
  if (Date.now() - Number(ts) > 30 * 60e3) return null
  return gym
}

export function urlAutorizacion(gymId: string, redirectUri: string) {
  const q = new URLSearchParams({ client_id: process.env.MP_CLIENT_ID!, response_type: "code", platform_id: "mp", state: stateConexion(gymId), redirect_uri: redirectUri })
  return `${AUTH}?${q}`
}

type TokenMP = { access_token: string; refresh_token: string; user_id?: number | string; expires_in?: number }

async function pedirToken(cuerpo: Record<string, string>): Promise<TokenMP> {
  const r = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: process.env.MP_CLIENT_ID, client_secret: process.env.MP_CLIENT_SECRET, ...cuerpo }),
    signal: AbortSignal.timeout(15000),
  })
  const d = (await r.json().catch(() => ({}))) as Partial<TokenMP> & { message?: string }
  if (!r.ok || !d.access_token || !d.refresh_token) throw new Error(`MP_OAUTH: ${d.message ?? r.status}`)
  return d as TokenMP
}

async function guardarCuenta(gymId: string, t: TokenMP, usuarioId?: string) {
  const vence = new Date(Date.now() + (t.expires_in ?? 180 * 86400) * 1000).toISOString()
  const { error } = await supabaseAdmin()
    .from("mp_cuentas")
    .upsert({
      gym_id: gymId,
      mp_user_id: String(t.user_id ?? ""),
      token_cifrado: cifrar(t.access_token),
      refresh_cifrado: cifrar(t.refresh_token),
      expira_en: vence,
      ...(usuarioId ? { conectado_por: usuarioId, conectado_en: new Date().toISOString() } : {}),
    })
  if (error) throw error
}

export async function conectarCuenta(gymId: string, code: string, redirectUri: string, usuarioId: string) {
  await guardarCuenta(gymId, await pedirToken({ grant_type: "authorization_code", code, redirect_uri: redirectUri }), usuarioId)
}

export async function desconectarCuenta(gymId: string) {
  await supabaseAdmin().from("mp_cuentas").delete().eq("gym_id", gymId)
}

/** Token vigente del gimnasio; lo renueva si vence en menos de 15 días. */
async function tokenDe(gymId: string): Promise<string> {
  const { data } = await supabaseAdmin().from("mp_cuentas").select("token_cifrado, refresh_cifrado, expira_en").eq("gym_id", gymId).maybeSingle()
  if (!data) throw new Error("MP_SIN_CONECTAR")
  if (new Date(data.expira_en).getTime() - Date.now() > 15 * 86400e3) return descifrar(data.token_cifrado)
  const nuevo = await pedirToken({ grant_type: "refresh_token", refresh_token: descifrar(data.refresh_cifrado) })
  await guardarCuenta(gymId, nuevo)
  return nuevo.access_token
}

async function api<T>(gymId: string, ruta: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${ruta}`, {
    ...init,
    headers: { Authorization: `Bearer ${await tokenDe(gymId)}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(15000),
  })
  const d = (await r.json().catch(() => ({}))) as T & { message?: string }
  if (!r.ok) throw new Error(`MP_API ${r.status}: ${d.message ?? ""}`)
  return d
}

// ---------- Links de pago (Checkout Pro) ----------
export async function crearPreferencia(
  gymId: string,
  p: { id: string; titulo: string; monto: number; venceEn: string; email?: string | null; gimnasio: string },
  origen: string,
): Promise<{ id: string; link: string }> {
  const d = await api<{ id: string; init_point: string }>(gymId, "/checkout/preferences", {
    method: "POST",
    body: JSON.stringify({
      items: [{ id: p.id, title: p.titulo.slice(0, 250), quantity: 1, unit_price: p.monto, currency_id: "ARS" }],
      ...(p.email ? { payer: { email: p.email } } : {}),
      external_reference: p.id,
      notification_url: `${origen}/api/mercadopago/webhook?g=${gymId}`,
      back_urls: { success: `${origen}/pago?r=${p.id}`, pending: `${origen}/pago?r=${p.id}`, failure: `${origen}/pago?r=${p.id}` },
      auto_return: "approved",
      expires: true,
      expiration_date_to: p.venceEn,
      statement_descriptor: p.gimnasio.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 22) || "MOLINETE",
    }),
  })
  return { id: d.id, link: d.init_point }
}

type PagoMP = { id: number | string; status: string; external_reference?: string; transaction_amount?: number; currency_id?: string }

/**
 * Consulta el pago a Mercado Pago (nunca confía en el aviso) y lo acredita si está aprobado.
 * Devuelve el estado de nuestro lado. Idempotente: se puede llamar muchas veces.
 */
export async function procesarPago(gymId: string, paymentId: string): Promise<string> {
  const pago = await api<PagoMP>(gymId, `/v1/payments/${encodeURIComponent(paymentId)}`)
  return aplicarPago(gymId, pago)
}

/** Para la vuelta del socio a /pago: busca un pago de esa referencia por si el aviso todavía no llegó. */
export async function buscarPorReferencia(gymId: string, referencia: string): Promise<string | null> {
  const d = await api<{ results?: PagoMP[] }>(gymId, `/v1/payments/search?external_reference=${encodeURIComponent(referencia)}&sort=date_created&criteria=desc`)
  const aprobado = d.results?.find((p) => p.status === "approved") ?? d.results?.[0]
  return aprobado ? aplicarPago(gymId, aprobado) : null
}

async function aplicarPago(gymId: string, pago: PagoMP): Promise<string> {
  const ref = pago.external_reference
  if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) return "SIN_REFERENCIA"
  const sa = supabaseAdmin()
  const { data: po } = await sa.from("pagos_online").select("id, gym_id").eq("id", ref).maybeSingle()
  if (!po || po.gym_id !== gymId) return "AJENO"
  if (pago.status === "approved") {
    if (pago.currency_id && pago.currency_id !== "ARS") return "MONEDA"
    const { data, error } = await sa.rpc("acreditar_pago_online", { p_id: ref, p_mp_payment_id: String(pago.id), p_monto: Number(pago.transaction_amount ?? 0) })
    if (error) throw error
    return String(data)
  }
  if (pago.status === "rejected" || pago.status === "cancelled") await sa.rpc("rechazar_pago_online", { p_id: ref })
  return pago.status
}
