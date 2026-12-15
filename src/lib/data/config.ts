import "server-only"
/** Datos: configuración del gimnasio (Mercado Pago, sedes, avisos, aumentos, planes, QR y primeros pasos). */
import { cache } from "react"
import { startOfDay, subDays } from "date-fns"
import { emailConfigurado } from "@/lib/email"
import { mpConfigurado } from "@/lib/mercadopago"
import { mapDescuento, mapPlan } from "./mappers"
import type { Descuento, Plan } from "@/types/domain"
import { db, todas, chequear, getSesion } from "./base"
import { getSociosBase } from "./socios"
import { supabaseAdmin } from "@/lib/supabase/admin"

// ---------- Lista pública de gimnasios (app del socio) ----------
export interface GimnasioPublico {
  id: string
  nombre: string
  localidad: string | null
  logoUrl: string | null
  color: string | null
}

/**
 * Gimnasios no suspendidos, para "Elegí tu gimnasio" en la app del socio (página pública).
 * Solo nombre, localidad, logo y color: nunca el token del QR (con él se registra asistencia).
 */
export const getGimnasiosPublicos = cache(async (): Promise<GimnasioPublico[]> => {
  const { data } = await supabaseAdmin().from("gyms").select("id, nombre, localidad, logo_url, color_acento").eq("suspendido", false).order("nombre")
  return (data ?? []).map((g) => ({ id: g.id, nombre: g.nombre, localidad: g.localidad, logoUrl: g.logo_url, color: g.color_acento }))
})

// ---------- Mercado Pago ----------
export interface PagoOnline {
  id: string
  socio: string
  socioId: string
  monto: number
  estado: "pendiente" | "aprobado" | "rechazado" | "vencido"
  origen: "personal" | "socio"
  fecha: string
  acreditadoEn: string | null
}

/** ¿El gimnasio tiene Mercado Pago conectado? (para mostrar los botones de pago) */
export const getMpConectado = cache(async () => {
  if (!mpConfigurado()) return false
  const sb = await db()
  return !!((await sb.rpc("mp_conectado")).data as { conectado?: boolean } | null)?.conectado
})

/** Estado de la conexión con Mercado Pago y los últimos links de pago. */
export async function getMercadoPago(): Promise<{ configurado: boolean; conectado: boolean; desde: string | null; pagos: PagoOnline[] }> {
  const sb = await db()
  const [estado, filas, socios] = await Promise.all([
    sb.rpc("mp_conectado"),
    sb.from("pagos_online").select("id, socio_id, monto, estado, origen, created_at, acreditado_en").order("created_at", { ascending: false }).limit(30).then(chequear),
    getSociosBase(),
  ])
  const e = (estado.data ?? {}) as { conectado?: boolean; desde?: string | null }
  const socioDe = new Map(socios.map((s) => [s.id, `${s.nombre} ${s.apellido}`]))
  return {
    configurado: mpConfigurado(),
    conectado: !!e.conectado,
    desde: e.desde ?? null,
    pagos: filas.map((p) => ({
      id: p.id,
      socio: socioDe.get(p.socio_id) ?? "Socio",
      socioId: p.socio_id,
      monto: Number(p.monto),
      estado: p.estado as PagoOnline["estado"],
      origen: p.origen as PagoOnline["origen"],
      fecha: p.created_at,
      acreditadoEn: p.acreditado_en,
    })),
  }
}

// ---------- Sedes ----------
export interface SedesSesion {
  sedes: { id: string; nombre: string }[]
  /** Sede con la que mira y registra el usuario; null = todas (dueño con varias sedes). */
  actual: string | null
  /** El usuario está asignado a una sede y no puede cambiarla. */
  fija: boolean
}

export const getSedes = cache(async (): Promise<SedesSesion> => {
  const sb = await db()
  const { usuario } = await getSesion()
  const [sedes, actual, perfil] = await Promise.all([
    sb.from("sedes").select("id, nombre").eq("activo", true).order("created_at").then(chequear),
    sb.rpc("mi_sede"),
    sb.from("perfiles").select("sede_id").eq("id", usuario.id).single(),
  ])
  return { sedes, actual: actual.data ?? null, fija: !!perfil.data?.sede_id }
})

/** Sede para filtrar lecturas (null = todas). */
export const sedeFiltro = async () => (await getSedes()).actual

/** Todas las sedes (también archivadas) para Configuración, con cuántos usuarios tiene asignados cada una. */
export async function getSedesConfig() {
  const sb = await db()
  const [sedes, perfiles] = await Promise.all([
    sb.from("sedes").select("id, nombre, direccion, activo, created_at").order("created_at").then(chequear),
    sb.from("perfiles").select("sede_id").then(chequear),
  ])
  return sedes.map((s) => ({ id: s.id, nombre: s.nombre, direccion: s.direccion, activo: s.activo, usuarios: perfiles.filter((p) => p.sede_id === s.id).length }))
}

// ---------- Avisos automáticos por email ----------
/** Estado de los avisos por email del gimnasio: activados, si el envío está configurado y cuántos salieron en 30 días. */
export async function getAvisosEmail(): Promise<{ activos: boolean; configurado: boolean; enviados30: number; sinEmail: number }> {
  const sb = await db()
  const { gym } = await getSesion()
  const [g, enviados, socios] = await Promise.all([
    sb.from("gyms").select("avisos_email").eq("id", gym.id).single(),
    sb.from("recordatorios").select("id", { count: "exact", head: true }).eq("canal", "email").gte("fecha", subDays(new Date(), 30).toISOString()),
    getSociosBase(),
  ])
  return {
    activos: !!g.data?.avisos_email,
    configurado: emailConfigurado(),
    enviados30: enviados.count ?? 0,
    sinEmail: socios.filter((s) => s.activo && !s.anonimizado && !s.email).length,
  }
}

// ---------- Aumentos de precios ----------
/** Aplica los aumentos programados que ya llegaron a su fecha (una vez por pedido; sin nada pendiente no hace nada). */
export const ponerPreciosAlDia = cache(async () => {
  const sb = await db()
  await sb.rpc("aplicar_aumentos_pendientes")
})

export interface AumentoPrecios {
  id: string
  porcentaje: number
  redondeo: number
  planes: string[]
  categorias: string[]
  desde: string
  estado: "pendiente" | "aplicado" | "cancelado"
  resumen: string | null
  aplicadoEn: string | null
}

/** Aumentos pendientes y los últimos aplicados o cancelados (solo el dueño los ve). */
export async function getAumentos(): Promise<AumentoPrecios[]> {
  const sb = await db()
  const filas = chequear(await sb.from("aumentos_precios").select("*").order("created_at", { ascending: false }).limit(20))
  return filas.map((a) => ({
    id: a.id,
    porcentaje: Number(a.porcentaje),
    redondeo: a.redondeo,
    planes: a.planes,
    categorias: a.categorias,
    desde: a.aplicar_desde,
    estado: a.estado as AumentoPrecios["estado"],
    resumen: a.resumen,
    aplicadoEn: a.aplicado_en,
  }))
}

// ---------- Planes ----------
export const getDescuentos = cache(async (): Promise<Descuento[]> => {
  const sb = await db()
  const data = chequear(await sb.from("descuentos").select("*").order("created_at"))
  return data.map(mapDescuento)
})

/** Por descuento: cobros y pesos descontados en los últimos 30 días (sin cobros anulados). */
export async function getUsoDescuentos(): Promise<Record<string, { cobros: number; descontado: number }>> {
  const sb = await db()
  const filas = await todas((d, h) =>
    sb
      .from("pagos")
      .select("id, descuento_id, monto, monto_lista, movimiento:movimientos(anulado_at)")
      .not("descuento_id", "is", null)
      .gte("fecha", subDays(new Date(), 30).toISOString())
      .order("id")
      .range(d, h),
  )
  const uso: Record<string, { cobros: number; descontado: number }> = {}
  for (const f of filas) {
    if (!f.descuento_id || f.movimiento?.anulado_at) continue
    const u = (uso[f.descuento_id] ??= { cobros: 0, descontado: 0 })
    u.cobros++
    u.descontado += Math.max(0, Number(f.monto_lista ?? f.monto) - Number(f.monto))
  }
  return uso
}

export const getPlanes = cache(async (): Promise<Plan[]> => {
  const sb = await db()
  const data = chequear(await sb.from("planes").select("*").order("created_at"))
  return data.map(mapPlan)
})

// ---------- Ingreso con QR ----------
export async function getConfigQR() {
  const sb = await db()
  const { actual, sedes } = await getSedes()
  if (!actual) return null // dueño mirando "Todas": cada sede tiene su QR
  const { data, error } = await sb.from("sedes").select("qr_token, qr_activo, qr_modo, nombre").eq("id", actual).single()
  if (error) throw error
  const hoy = startOfDay(new Date())
  const { count } = await sb
    .from("asistencias")
    .select("id", { count: "exact", head: true })
    .eq("origen", "qr")
    .eq("sede_id", actual)
    .gte("fecha", hoy.toISOString())
  return {
    token: data.qr_token,
    activo: data.qr_activo,
    modo: data.qr_modo as "fijo" | "pantalla",
    ingresosHoy: count ?? 0,
    sede: sedes.length > 1 ? data.nombre : null,
  }
}

// ---------- Primeros pasos ----------
export type PasoId =
  | "datos"
  | "planes"
  | "socios"
  | "cobro"
  | "qr"
  | "avisos"
  | "clases"
  | "productos"
  | "rutinas"
  | "descuentos"
  | "mercadopago"

/** Qué pasos de la puesta en marcha ya hizo el gimnasio (lo deduce de sus datos; nada se guarda aparte). */
export async function getPrimerosPasos(): Promise<Record<PasoId, boolean>> {
  const { gym } = await getSesion()
  const sb = await db()
  const hay = async (q: PromiseLike<{ count: number | null }>) => ((await q).count ?? 0) > 0
  const [g, planes, socios, cobro, qr, clases, productos, rutinas, descuentos, mercadopago] = await Promise.all([
    sb.from("gyms").select("logo_url, telefono, avisos_email, msg_por_vencer").eq("id", gym.id).maybeSingle(),
    hay(sb.from("planes").select("id", { count: "exact", head: true })),
    hay(sb.from("socios").select("id", { count: "exact", head: true }).is("anonimizado_en", null)),
    hay(sb.from("pagos").select("id", { count: "exact", head: true })),
    hay(sb.from("asistencias").select("id", { count: "exact", head: true }).eq("origen", "qr")),
    hay(sb.from("clases_horarios").select("id", { count: "exact", head: true })),
    hay(sb.from("productos").select("id", { count: "exact", head: true })),
    hay(sb.from("rutinas").select("id", { count: "exact", head: true })),
    hay(sb.from("descuentos").select("id", { count: "exact", head: true })),
    getMpConectado(),
  ])
  const d = g.data
  return {
    datos: !!d?.logo_url && !!d.telefono,
    planes,
    socios,
    cobro,
    qr,
    avisos: !!d?.avisos_email || !!d?.msg_por_vencer,
    clases,
    productos,
    rutinas,
    descuentos,
    mercadopago,
  }
}
