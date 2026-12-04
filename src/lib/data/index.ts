import "server-only"
/**
 * Capa de acceso a datos (Supabase).
 *
 * Las pantallas SOLO importan desde acá. Todas las consultas usan la sesión del
 * usuario, así que la base (RLS) filtra por gimnasio y por rol: un gimnasio nunca
 * ve datos de otro, y recepción no ve totales ni movimientos ajenos.
 */
import { cache } from "react"
import { redirect } from "next/navigation"
import { differenceInCalendarDays, format, getDay, parseISO, startOfDay, startOfMonth, subDays } from "date-fns"
import { supabaseServer } from "@/lib/supabase/server"
import { emailConfigurado } from "@/lib/email"
import { mpConfigurado } from "@/lib/mercadopago"
import { calcularEstado, congelamiento, type EstadoSocio } from "@/lib/domain/cuota"
import { proximoCumple } from "@/lib/domain/cumpleanos"
import { CAMPOS_MEDICION, type Medicion, type ValoresMedicion } from "@/lib/domain/mediciones"
import { normalizar } from "@/lib/format"
import { esMusculo, type MusculoId } from "@/lib/catalogo-ejercicios"
import {
  mapCaja,
  mapDescuento,
  mapGym,
  mapMovimiento,
  mapMovimientoStock,
  mapPlan,
  mapProducto,
  mapSocio,
  mapUsuario,
} from "./mappers"
import type {
  Caja,
  CategoriaMovimiento,
  Descuento,
  EstadoCuota,
  Gym,
  MedioPago,
  Movimiento,
  Plan,
  Producto,
  RegistroAuditoria,
  Sesion,
  Socio,
  Usuario,
  Rutina,
} from "@/types/domain"

export type { EstadoSocio }

const db = cache(supabaseServer)

/** PostgREST devuelve hasta 1000 filas por pedido: esto pagina hasta traer todo. */
async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  const PAGINA = 1000
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await pedir(desde, desde + PAGINA - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < PAGINA) return out
  }
}

/** Lanza si la consulta falló; las listas vacías llegan como []. */
function chequear<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error
  return (r.data ?? []) as T
}

// ---------- Sesión ----------
export const getSesion = cache(async (): Promise<Sesion> => {
  const sb = await db()
  const { data: claims } = await sb.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) redirect("/login")

  const { data: perfil } = await sb.from("perfiles").select("*, gym:gyms(*)").eq("id", uid).maybeSingle()

  if (!perfil || !perfil.gym) {
    // El administrador de la plataforma no tiene gimnasio: va a su panel.
    const { data: esAdmin } = await sb.rpc("es_superadmin")
    if (esAdmin === true) redirect("/admin")
    // Gimnasio suspendido por la plataforma: la base ya no le muestra nada; se explica en el login.
    const { data: suspendido } = await sb.rpc("gimnasio_suspendido")
    redirect(suspendido === true ? "/auth/salir?motivo=suspendido" : "/auth/salir?motivo=singym")
  }
  if (!perfil.activo) redirect("/auth/salir?motivo=inactivo")

  const { gym, ...resto } = perfil
  return { usuario: mapUsuario(resto), gym: mapGym(gym) }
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
const sedeFiltro = async () => (await getSedes()).actual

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

// ---------- Clases con cupo ----------
export interface HorarioClase {
  id: string
  actividad: string
  instructor: string
  diaSemana: number // 1 = lunes … 7 = domingo
  hora: string // HH:MM
  duracionMin: number
  cupo: number
  activo: boolean
}

const aHorario = (h: { id: string; actividad: string; instructor: string; dia_semana: number; hora: string; duracion_min: number; cupo: number; activo: boolean }): HorarioClase => ({
  id: h.id,
  actividad: h.actividad,
  instructor: h.instructor,
  diaSemana: h.dia_semana,
  hora: h.hora.slice(0, 5),
  duracionMin: h.duracion_min,
  cupo: h.cupo,
  activo: h.activo,
})

export async function getHorariosClases(): Promise<HorarioClase[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  const q = sb.from("clases_horarios").select("*").order("dia_semana").order("hora")
  return chequear(await (sede ? q.eq("sede_id", sede) : q)).map(aHorario)
}

export interface ClaseDelDia extends HorarioClase {
  reservas: { id: string; socioId: string; nombre: string; origen: "socio" | "personal" | "espera" }[]
  /** Lista de espera, en orden de llegada. */
  espera: { id: string; socioId: string; nombre: string }[]
}

/** Clases de una fecha (aaaa-mm-dd) con quiénes reservaron. */
export async function getClasesDelDia(fechaIso: string): Promise<ClaseDelDia[]> {
  const sb = await db()
  const diaSemana = ((parseISO(fechaIso).getDay() + 6) % 7) + 1
  const [horarios, reservas, espera, socios] = await Promise.all([
    sedeFiltro().then((sede) => {
      const q = sb.from("clases_horarios").select("*").eq("activo", true).eq("dia_semana", diaSemana).order("hora")
      return (sede ? q.eq("sede_id", sede) : q).then(chequear)
    }),
    sb.from("clases_reservas").select("id, horario_id, socio_id, origen").eq("fecha", fechaIso).order("created_at").then(chequear),
    sb.from("clases_espera").select("id, horario_id, socio_id").eq("fecha", fechaIso).order("created_at").order("id").then(chequear),
    getSociosBase(),
  ])
  const socioDe = new Map(socios.map((s) => [s.id, s]))
  const nombre = (id: string) => {
    const s = socioDe.get(id)
    return s ? `${s.nombre} ${s.apellido}` : "Socio"
  }
  return horarios.map((h) => ({
    ...aHorario(h),
    reservas: reservas
      .filter((r) => r.horario_id === h.id)
      .map((r) => ({ id: r.id, socioId: r.socio_id, nombre: nombre(r.socio_id), origen: r.origen as ClaseDelDia["reservas"][number]["origen"] })),
    espera: espera.filter((e) => e.horario_id === h.id).map((e) => ({ id: e.id, socioId: e.socio_id, nombre: nombre(e.socio_id) })),
  }))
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

// ---------- Socios ----------
export interface SocioConEstado extends Socio {
  plan: Plan | undefined
  estado: EstadoSocio
}

export type FiltroSocios = "todos" | "activos" | "por_vencer" | "vencidos" | "inactivos"

const getSociosBase = cache(async (): Promise<SocioConEstado[]> => {
  const sb = await db()
  const [{ gym }, planes, filas] = await Promise.all([
    getSesion(),
    getPlanes(),
    todas((d, h) => sb.from("socios").select("*").order("apellido").order("nombre").range(d, h)),
  ])
  const planDe = new Map(planes.map((p) => [p.id, p]))
  return filas.map((f) => {
    const s = mapSocio(f)
    const plan = planDe.get(s.planId)
    return { ...s, plan, estado: calcularEstado(s, plan, gym.config) }
  })
})

export async function getSocios(filtro: FiltroSocios = "todos", busqueda = ""): Promise<SocioConEstado[]> {
  const q = normalizar(busqueda)
  return (await getSociosBase()).filter((s) => {
    const e = s.estado.estado
    if (filtro === "activos" && !s.activo) return false
    if (filtro === "por_vencer" && e !== "por_vencer") return false
    if (filtro === "vencidos" && !(e === "vencido" || e === "en_gracia")) return false
    if (filtro === "inactivos" && s.activo) return false
    if (q && !normalizar(`${s.nombre} ${s.apellido} ${s.apellido} ${s.nombre} ${s.dni}`).includes(q)) return false
    return true
  })
}

/** Índice liviano para la búsqueda rápida en el cliente (Ctrl+K y registro de llegada). */
export interface SocioIndice {
  id: string
  nombre: string
  apellido: string
  dni: string
  plan: string
  planId: string
  planTipo: Plan["tipo"] | undefined
  precioPlan: number
  estado: EstadoCuota
  resumen: string
  dias: number | null
  vinoHoy: boolean
  vencimiento: string | null
  descuentoId: string | null
}

export async function getIndiceSocios(): Promise<SocioIndice[]> {
  const hoy = startOfDay(new Date())
  return (await getSociosBase()).filter((s) => !s.anonimizado).map((s) => ({
    id: s.id,
    nombre: s.nombre,
    apellido: s.apellido,
    dni: s.dni,
    plan: s.plan?.nombre ?? "Sin plan",
    planId: s.planId,
    planTipo: s.plan?.tipo,
    precioPlan: s.plan?.precio ?? 0,
    estado: s.estado.estado,
    resumen: s.estado.resumen,
    dias: s.estado.dias,
    vinoHoy: !!s.ultimaAsistencia && parseISO(s.ultimaAsistencia) >= hoy,
    vencimiento: s.vencimiento,
    descuentoId: s.descuentoId ?? null,
  }))
}

// ---------- Tareas del equipo ----------
export interface Tarea {
  id: string
  texto: string
  para: string | null
  socio: { id: string; nombre: string } | null
  asignadaA: { id: string; nombre: string } | null
  creadaPor: { id: string; nombre: string } | null
  creadaEn: string
  hechaEn: string | null
  hechaPor: string | null
}

/** Mediciones corporales de un socio, de la más vieja a la más nueva. */
export async function getMediciones(socioId: string): Promise<(Medicion & { cargadaPorId: string | null })[]> {
  const sb = await db()
  const [filas, usuarios] = await Promise.all([
    sb.from("mediciones").select("*").eq("socio_id", socioId).order("fecha").order("created_at").limit(200).then(chequear),
    usuariosPorId(),
  ])
  const n = (v: number | null) => (v === null ? null : Number(v))
  return filas.map((m) => {
    const u = m.cargada_por ? usuarios.get(m.cargada_por) : undefined
    return {
      id: m.id,
      fecha: m.fecha,
      notas: m.notas,
      origen: m.origen as Medicion["origen"],
      cargadaPor: u ? `${u.nombre} ${u.apellido}`.trim() : null,
      cargadaPorId: m.cargada_por,
      ...(Object.fromEntries(CAMPOS_MEDICION.map((c) => [c.k, n(m[c.k])])) as ValoresMedicion),
    }
  })
}

/** Pendientes (todas) y hechas en los últimos 2 días; del gimnasio o de un socio. */
export async function getTareas(socioId?: string): Promise<Tarea[]> {
  const sb = await db()
  const desde = subDays(new Date(), 2).toISOString()
  let q = sb.from("tareas").select("*, socio:socios(id, nombre, apellido)").or(`hecha_en.is.null,hecha_en.gte.${desde}`)
  if (socioId) q = q.eq("socio_id", socioId)
  const [filas, usuarios] = await Promise.all([q.order("creada_en", { ascending: false }).limit(200).then(chequear), getUsuarios()])
  const persona = (id: string | null) => {
    const u = usuarios.find((x) => x.id === id)
    return u ? { id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim() } : null
  }
  return filas.map((t) => {
    const s = t.socio as { id: string; nombre: string; apellido: string } | null
    return {
      id: t.id,
      texto: t.texto,
      para: t.para,
      socio: s ? { id: s.id, nombre: `${s.nombre} ${s.apellido}`.trim() } : null,
      asignadaA: persona(t.asignada_a),
      creadaPor: persona(t.creada_por),
      creadaEn: t.creada_en,
      hechaEn: t.hecha_en,
      hechaPor: persona(t.hecha_por)?.nombre ?? null,
    }
  })
}

// ---------- Línea de tiempo del socio ----------
export type CategoriaEvento = "pagos" | "asistencias" | "cuota" | "avisos" | "clases" | "entrenamiento"

export interface EventoSocio {
  id: string
  fecha: string
  categoria: CategoriaEvento
  tipo: "alta" | "pago" | "cambio_plan" | "asistencia" | "congelamiento" | "aviso" | "contacto" | "reserva" | "link_pago" | "rutina" | "entrenamiento"
  titulo: string
  detalle?: string
  usuario?: string
  anulado?: boolean
}

const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"]

export async function getSocio(id: string) {
  const sb = await db()
  const socio = (await getSociosBase()).find((s) => s.id === id)
  if (!socio) return null
  const [pagosR, asistR, usuarios, planes, congR, recR, resR, linkR, rutR, entR] = await Promise.all([
    sb.from("pagos").select("*, movimiento:movimientos(anulado_at)").eq("socio_id", id).order("fecha", { ascending: false }).limit(100),
    sb.from("asistencias").select("*").eq("socio_id", id).order("fecha", { ascending: false }).limit(400),
    getUsuarios(),
    getPlanes(),
    sb.from("congelamientos").select("*").eq("socio_id", id).order("creado_en", { ascending: false }).limit(20),
    sb.from("recordatorios").select("*").eq("socio_id", id).order("fecha", { ascending: false }).limit(100),
    sb.from("clases_reservas").select("id, fecha, origen, usuario_id, created_at, horario:clases_horarios(actividad, hora)").eq("socio_id", id).order("created_at", { ascending: false }).limit(100),
    sb.from("pagos_online").select("id, monto, estado, origen, creado_por, created_at, acreditado_en").eq("socio_id", id).order("created_at", { ascending: false }).limit(50),
    sb.from("socio_rutinas").select("id, asignada_en, asignada_por, rutina:rutinas(nombre)").eq("socio_id", id).order("asignada_en", { ascending: false }).limit(50),
    sb.from("entrenamientos").select("id, finalizado_en, rutina_nombre, dia_nombre").eq("socio_id", id).not("finalizado_en", "is", null).order("finalizado_en", { ascending: false }).limit(100),
  ])
  const congelamientos = chequear(congR).map((c) => ({
    id: c.id,
    desde: c.desde,
    hasta: c.hasta,
    dias: c.dias,
    motivo: c.motivo,
    creadoEn: c.creado_en,
    terminadoEn: c.terminado_en,
    usuario: usuarios.find((u) => u.id === c.usuario_id),
  }))
  const pagos = chequear(pagosR).map((p) => ({
    id: p.id,
    monto: Number(p.monto),
    medio: p.medio as MedioPago,
    fecha: p.fecha,
    vencimientoHasta: p.vencimiento_hasta,
    descuento: p.descuento_nombre,
    montoLista: p.monto_lista === null ? null : Number(p.monto_lista),
    anulado: !!p.movimiento?.anulado_at,
    plan: planes.find((x) => x.id === p.plan_id),
    usuario: usuarios.find((u) => u.id === p.usuario_id),
  }))
  const asistencias = chequear(asistR).map((a) => ({
    id: a.id,
    fecha: a.fecha,
    origen: a.origen as "recepcion" | "qr",
    usuarioId: a.usuario_id,
  }))
  const hace30 = subDays(new Date(), 30)
  const ultimos30 = asistencias.filter((a) => parseISO(a.fecha) >= hace30).length

  // Línea de tiempo: todo lo que le pasó al socio, del más nuevo al más viejo.
  const quien = (uid: string | null | undefined) => {
    const u = usuarios.find((x) => x.id === uid)
    return u ? `${u.nombre} ${u.apellido}`.trim() : undefined
  }
  const nombrePlan = (pid: string | null | undefined) => planes.find((x) => x.id === pid)?.nombre ?? "otro plan"
  const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
  const linea: EventoSocio[] = []
  linea.push({ id: `alta-${socio.id}`, fecha: `${socio.fechaAlta}T12:00:00`, categoria: "cuota", tipo: "alta", titulo: "Se dio de alta en el gimnasio" })
  for (const p of chequear(pagosR)) {
    const plan = nombrePlan(p.plan_id)
    const extras = [p.descuento_nombre, p.vencimiento_hasta ? `al día hasta el ${ddmm(p.vencimiento_hasta)}` : null].filter(Boolean).join(" · ")
    linea.push({
      id: `pago-${p.id}`,
      fecha: p.fecha,
      categoria: "pagos",
      tipo: "pago",
      titulo: `Pagó ${plan}: ${new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(p.monto))}`,
      detalle: extras || undefined,
      usuario: quien(p.usuario_id),
      anulado: !!p.movimiento?.anulado_at,
    })
    if (p.snapshot && p.plan_anterior && p.plan_anterior !== p.plan_id && !p.movimiento?.anulado_at)
      linea.push({ id: `plan-${p.id}`, fecha: p.fecha, categoria: "cuota", tipo: "cambio_plan", titulo: `Cambió de plan: ${nombrePlan(p.plan_anterior)} → ${plan}` })
  }
  for (const a of asistencias)
    linea.push({ id: `asis-${a.id}`, fecha: a.fecha, categoria: "asistencias", tipo: "asistencia", titulo: "Vino al gimnasio", detalle: a.origen === "qr" ? "Entró con QR" : undefined, usuario: a.origen === "qr" ? undefined : quien(a.usuarioId) })
  for (const c of congelamientos) {
    const titulo = c.terminadoEn && c.dias === 0 ? `Congelamiento cancelado (era desde el ${ddmm(c.desde)})` : `Congeló la cuota ${c.dias} ${c.dias === 1 ? "día" : "días"}, del ${ddmm(c.desde)} al ${ddmm(c.hasta)}`
    linea.push({ id: `cong-${c.id}`, fecha: c.creadoEn, categoria: "cuota", tipo: "congelamiento", titulo, detalle: [c.motivo, c.terminadoEn && c.dias > 0 ? "lo terminó antes" : null].filter(Boolean).join(" · ") || undefined, usuario: c.usuario ? `${c.usuario.nombre} ${c.usuario.apellido}`.trim() : undefined })
  }
  for (const r of chequear(recR)) {
    const canal = r.canal === "email" ? "por email" : r.canal === "otro" ? "en persona o por teléfono" : "por WhatsApp"
    if (r.tipo === "riesgo") linea.push({ id: `rec-${r.id}`, fecha: r.fecha, categoria: "avisos", tipo: "contacto", titulo: `Lo contactaron ${canal} por estar en riesgo de irse`, usuario: quien(r.usuario_id) })
    else linea.push({ id: `rec-${r.id}`, fecha: r.fecha, categoria: "avisos", tipo: "aviso", titulo: `Aviso de cuota ${r.tipo === "por_vencer" ? "por vencer" : "vencida"} ${canal}`, usuario: r.canal === "email" ? "Automático" : quien(r.usuario_id) })
  }
  for (const r of chequear(resR)) {
    const h = r.horario as { actividad: string; hora: string } | null
    const dia = DIAS_CORTOS[parseISO(r.fecha).getDay()]
    linea.push({ id: `res-${r.id}`, fecha: r.created_at, categoria: "clases", tipo: "reserva", titulo: `Reservó ${h?.actividad ?? "una clase"}`, detalle: `Para el ${dia} ${ddmm(r.fecha)}${h ? ` a las ${h.hora.slice(0, 5)}` : ""}${r.origen === "socio" ? " · desde la app" : r.origen === "espera" ? " · entró desde la lista de espera" : ""}`, usuario: r.origen === "personal" ? quien(r.usuario_id) : undefined })
  }
  for (const l of chequear(linkR)) {
    const estado = l.estado === "aprobado" ? "pagado" : l.estado === "pendiente" ? "esperando el pago" : l.estado
    linea.push({ id: `link-${l.id}`, fecha: l.created_at, categoria: "pagos", tipo: "link_pago", titulo: `Link de pago de Mercado Pago (${estado})`, detalle: l.origen === "socio" ? "Lo pidió desde la app" : undefined, usuario: l.origen === "socio" ? undefined : quien(l.creado_por) })
  }
  for (const r of chequear(rutR)) {
    const nombre = (r.rutina as { nombre: string } | null)?.nombre ?? "una rutina"
    linea.push({ id: `rut-${r.id}`, fecha: r.asignada_en, categoria: "entrenamiento", tipo: "rutina", titulo: `Le asignaron la rutina ${nombre}`, usuario: quien(r.asignada_por) })
  }
  for (const e of chequear(entR))
    linea.push({ id: `ent-${e.id}`, fecha: e.finalizado_en!, categoria: "entrenamiento", tipo: "entrenamiento", titulo: `Registró su entrenamiento: ${e.rutina_nombre}`, detalle: e.dia_nombre || undefined })
  linea.sort((a, b) => b.fecha.localeCompare(a.fecha))

  return { socio, pagos, asistencias, ultimos30, congelamientos, linea }
}

/** ¿El socio ya eligió su PIN? (solo personal del gimnasio) */
export async function socioTienePin(id: string): Promise<boolean> {
  const sb = await db()
  const { data } = await sb.rpc("socio_tiene_pin", { p_socio: id })
  return data === true
}

// ---------- Rutinas ----------
export interface RutinaResumen {
  id: string
  nombre: string
  descripcion: string
  activo: boolean
  paraTodos: boolean
  dias: number
  ejercicios: number
  socios: number
}

type FilaRutina = {
  id: string
  nombre: string
  descripcion: string
  activo: boolean
  para_todos: boolean
  rutina_dias: { orden: number; nombre: string; rutina_ejercicios: { orden: number; nombre: string; series: string; repeticiones: string; descanso: string; nota: string; video_url: string }[] }[]
}

function mapRutina(r: FilaRutina): Rutina {
  return {
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion,
    activo: r.activo,
    paraTodos: r.para_todos,
    dias: [...r.rutina_dias]
      .sort((a, b) => a.orden - b.orden)
      .map((d) => ({
        nombre: d.nombre,
        ejercicios: [...d.rutina_ejercicios]
          .sort((a, b) => a.orden - b.orden)
          .map((e) => ({ nombre: e.nombre, series: e.series, repeticiones: e.repeticiones, descanso: e.descanso, nota: e.nota, video: e.video_url })),
      })),
  }
}

const SELECT_RUTINA = "id, nombre, descripcion, activo, para_todos, rutina_dias(orden, nombre, rutina_ejercicios(orden, nombre, series, repeticiones, descanso, nota, video_url))"

export async function getRutinas(): Promise<RutinaResumen[]> {
  const sb = await db()
  const [filas, asignadas] = await Promise.all([
    sb.from("rutinas").select(SELECT_RUTINA).order("created_at", { ascending: false }).then(chequear),
    sb.from("socio_rutinas").select("rutina_id").then(chequear),
  ])
  const cuenta = new Map<string, number>()
  for (const a of asignadas) cuenta.set(a.rutina_id, (cuenta.get(a.rutina_id) ?? 0) + 1)
  return (filas as unknown as FilaRutina[]).map((f) => {
    const r = mapRutina(f)
    return {
      id: r.id,
      nombre: r.nombre,
      descripcion: r.descripcion,
      activo: r.activo,
      paraTodos: r.paraTodos,
      dias: r.dias.length,
      ejercicios: r.dias.reduce((s, d) => s + d.ejercicios.length, 0),
      socios: cuenta.get(r.id) ?? 0,
    }
  })
}

export async function getRutina(id: string): Promise<Rutina | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const sb = await db()
  const { data, error } = await sb.from("rutinas").select(SELECT_RUTINA).eq("id", id).maybeSingle()
  if (error) throw error
  return data ? mapRutina(data as unknown as FilaRutina) : null
}

/** Rutinas asignadas a un socio (las más recientes primero). */
export async function getRutinasDeSocio(socioId: string): Promise<{ id: string; nombre: string; asignadaEn: string; activo: boolean }[]> {
  const sb = await db()
  const filas = await sb
    .from("socio_rutinas")
    .select("asignada_en, rutina:rutinas(id, nombre, activo)")
    .eq("socio_id", socioId)
    .order("asignada_en", { ascending: false })
    .then(chequear)
  return (filas as unknown as { asignada_en: string; rutina: { id: string; nombre: string; activo: boolean } | null }[])
    .filter((f) => f.rutina)
    .map((f) => ({ id: f.rutina!.id, nombre: f.rutina!.nombre, asignadaEn: f.asignada_en, activo: f.rutina!.activo }))
}

// ---------- Entrenamientos del socio (lectura para el personal) ----------
export interface DatosEntrenamientos {
  resumen: { sesiones30: number; volumen30: number; records: number; total: number }
  sesiones: { id: string; fecha: string; rutina: string; dia: string; series: number; volumen: number; records: number }[]
  /** Evolución por ejercicio (el más entrenado primero): por sesión, mejor peso y 1RM estimado. */
  progreso: { nombre: string; puntos: { fecha: string; peso: number | null; e1rm: number | null }[] }[]
}

export async function getEntrenamientosSocio(socioId: string): Promise<DatosEntrenamientos> {
  const sb = await db()
  const [sesiones, series] = await Promise.all([
    todas((d, h) =>
      sb.from("entrenamientos").select("id, finalizado_en, rutina_nombre, dia_nombre").eq("socio_id", socioId).order("finalizado_en", { ascending: false }).order("id").range(d, h),
    ),
    todas((d, h) =>
      sb.from("entrenamiento_series").select("id, entrenamiento_id, ejercicio, peso, repeticiones, e1rm, es_record").eq("socio_id", socioId).order("id").range(d, h),
    ),
  ])
  const fechaDe = new Map(sesiones.map((s) => [s.id, s.finalizado_en]))
  const porSesion = new Map<string, { series: number; volumen: number; records: number }>()
  const ejercicios = new Map<string, { nombre: string; sesiones: Map<string, { fecha: string; peso: number | null; e1rm: number | null }> }>()
  for (const f of series) {
    const a = porSesion.get(f.entrenamiento_id) ?? { series: 0, volumen: 0, records: 0 }
    a.series += 1
    a.volumen += Number(f.peso ?? 0) * Number(f.repeticiones ?? 0)
    if (f.es_record) a.records += 1
    porSesion.set(f.entrenamiento_id, a)

    const fecha = fechaDe.get(f.entrenamiento_id)
    if (!fecha) continue
    const clave = f.ejercicio.trim().toLowerCase()
    const ej = ejercicios.get(clave) ?? { nombre: f.ejercicio, sesiones: new Map() }
    const p = ej.sesiones.get(f.entrenamiento_id) ?? { fecha, peso: null, e1rm: null }
    if (f.peso !== null && (p.peso === null || Number(f.peso) > p.peso)) p.peso = Number(f.peso)
    if (f.e1rm !== null && (p.e1rm === null || Number(f.e1rm) > p.e1rm)) p.e1rm = Number(f.e1rm)
    ej.sesiones.set(f.entrenamiento_id, p)
    ejercicios.set(clave, ej)
  }
  const hace30 = Date.now() - 30 * 86400e3
  const lista = sesiones.map((s) => ({
    id: s.id,
    fecha: s.finalizado_en,
    rutina: s.rutina_nombre,
    dia: s.dia_nombre,
    ...(porSesion.get(s.id) ?? { series: 0, volumen: 0, records: 0 }),
  }))
  const recientes = lista.filter((s) => new Date(s.fecha).getTime() >= hace30)
  return {
    resumen: {
      sesiones30: recientes.length,
      volumen30: recientes.reduce((t, s) => t + s.volumen, 0),
      records: lista.reduce((t, s) => t + s.records, 0),
      total: lista.length,
    },
    sesiones: lista.map((s) => ({ ...s, volumen: Math.round(s.volumen) })),
    progreso: [...ejercicios.values()]
      .sort((a, b) => b.sesiones.size - a.sesiones.size || a.nombre.localeCompare(b.nombre))
      .slice(0, 30)
      .map((e) => ({ nombre: e.nombre, puntos: [...e.sesiones.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-40) })),
  }
}

// ---------- Avisos de cuota por WhatsApp ----------
/** Último aviso enviado a cada socio (últimos 45 días): { socioId: fecha ISO }. */
export async function getUltimosAvisos(): Promise<Record<string, string>> {
  const sb = await db()
  const desde = new Date(Date.now() - 45 * 86400e3).toISOString()
  const filas = await todas((d, h) => sb.from("recordatorios").select("id, socio_id, fecha").in("tipo", ["por_vencer", "vencida"]).gte("fecha", desde).order("fecha", { ascending: false }).order("id").range(d, h))
  const mapa: Record<string, string> = {}
  for (const f of filas) if (!mapa[f.socio_id]) mapa[f.socio_id] = f.fecha
  return mapa
}

// ---------- Socios en riesgo de irse ----------
export type MotivoRiesgo = "no_renovo" | "dejo_de_venir" | "viene_menos" | "nuevo_sin_arrancar"

export interface SocioRiesgo {
  id: string
  nombre: string
  apellido: string
  telefono: string
  plan: string
  estado: EstadoCuota
  cuota: string
  motivo: MotivoRiesgo
  detalle: string
  vencimiento: string | null
  ultimaAsistencia: string | null
  /** Último contacto por estar en riesgo (últimos 60 días). */
  contactadoEn: string | null
  /** Vino al gimnasio después de ese contacto. */
  volvio: boolean
}

/** Tras un contacto, el socio sale de la lista de pendientes por estos días. */
export const DIAS_SIN_INSISTIR = 14

/** Socios activos que cumplen años hoy o en los próximos 7 días (los de hoy primero). */
export async function getCumpleanos() {
  const hoy = startOfDay(new Date())
  return (await getSociosBase())
    .filter((s) => s.activo && !s.anonimizado && s.fechaNacimiento)
    .map((s) => ({ socio: s, ...proximoCumple(s.fechaNacimiento!, hoy) }))
    .filter((c) => c.dias <= 7)
    .sort((a, b) => a.dias - b.dias || a.socio.apellido.localeCompare(b.socio.apellido))
}

/**
 * Socios activos con señales de que se pueden ir: no renovaron hace poco, dejaron de venir,
 * vienen mucho menos que antes o se anotaron y no arrancaron. Un motivo por socio (el más grave).
 */
export async function getSociosEnRiesgo() {
  const sb = await db()
  const desdeContactos = subDays(new Date(), 60).toISOString()
  const [{ gym }, socios, frecuencia, contactos] = await Promise.all([
    getSesion(),
    getSociosBase(),
    sb.rpc("frecuencia_socios").then(chequear),
    todas((d, h) =>
      sb.from("recordatorios").select("id, socio_id, fecha").eq("tipo", "riesgo").gte("fecha", desdeContactos).order("fecha", { ascending: false }).order("id").range(d, h),
    ),
  ])
  const ahora = new Date()
  const hoy = startOfDay(ahora)
  const frec = new Map((frecuencia ?? []).map((f) => [f.socio_id, f]))
  const ultimoContacto = new Map<string, string>()
  for (const c of contactos) if (!ultimoContacto.has(c.socio_id)) ultimoContacto.set(c.socio_id, c.fecha)
  const diasDesde = (iso: string) => differenceInCalendarDays(hoy, startOfDay(parseISO(iso)))
  const veces = (n: number) => (n === 1 ? "1 vez" : `${n} veces`)

  const lista: (SocioRiesgo & { orden: number })[] = []
  for (const s of socios) {
    if (!s.activo || s.anonimizado || congelamiento(s)?.estado === "congelada") continue
    const f = frec.get(s.id)
    const e = s.estado
    const sinVenir = s.ultimaAsistencia ? diasDesde(s.ultimaAsistencia) : null
    const antiguedad = diasDesde(s.fechaAlta)
    let motivo: MotivoRiesgo | null = null
    let detalle = ""
    let orden = 0

    if (e.estado === "vencido" && (e.dias === null ? sinVenir !== null && sinVenir <= 45 : e.dias >= -45)) {
      motivo = "no_renovo"
      detalle = e.dias !== null ? `${e.resumen} y no renovó` : s.plan?.tipo === "paquete" ? "Se le terminaron las clases y no renovó" : e.resumen
      orden = 400 - (e.dias === null ? 0 : -e.dias)
    } else if (e.estado !== "vencido" && sinVenir !== null && sinVenir >= gym.config.diasInactividad && sinVenir <= 90) {
      motivo = "dejo_de_venir"
      detalle = `No viene hace ${sinVenir} días`
      orden = 300 + Math.min(sinVenir, 90)
    } else if (e.estado !== "vencido" && antiguedad >= 7 && antiguedad <= 30 && (f?.ultimos30 ?? 0) <= 1) {
      motivo = "nuevo_sin_arrancar"
      detalle = `Se anotó hace ${antiguedad} días y vino ${veces(f?.ultimos30 ?? 0)}`
      orden = 200 + antiguedad
    } else if (e.estado !== "vencido" && f && f.previas >= 9 && f.recientes * 3 <= f.previas / 2) {
      // previas = 6 semanas; recientes = 2 semanas → se compara contra el promedio de 2 semanas.
      motivo = "viene_menos"
      detalle = `Vino ${veces(f.recientes)} en 2 semanas (antes, unas ${Math.round(f.previas / 3)})`
      orden = 100 + Math.round(f.previas / 3) - f.recientes
    }
    if (!motivo) continue
    if (e.estado === "por_vencer" && motivo !== "no_renovo") {
      detalle += ` · ${e.resumen.toLowerCase()}`
      orden += 50
    }

    const contactadoEn = ultimoContacto.get(s.id) ?? null
    lista.push({
      id: s.id,
      nombre: s.nombre,
      apellido: s.apellido,
      telefono: s.telefono,
      plan: s.plan?.nombre ?? "Sin plan",
      estado: e.estado,
      cuota: e.resumen,
      motivo,
      detalle,
      vencimiento: s.vencimiento,
      ultimaAsistencia: s.ultimaAsistencia,
      contactadoEn,
      volvio: !!contactadoEn && !!s.ultimaAsistencia && s.ultimaAsistencia > contactadoEn,
      orden,
    })
  }
  lista.sort((a, b) => b.orden - a.orden)
  const limite = subDays(ahora, DIAS_SIN_INSISTIR).toISOString()
  const sinOrden = (s: SocioRiesgo & { orden: number }): SocioRiesgo => {
    const { orden, ...r } = s
    void orden
    return r
  }
  const pendientes = lista.filter((s) => !s.contactadoEn || s.contactadoEn < limite).map(sinOrden)
  const contactados = lista.filter((s) => s.contactadoEn && s.contactadoEn >= limite).map(sinOrden)

  // Efecto de los contactos de los últimos 30 días: cuántos volvieron a venir después.
  const hace30 = subDays(ahora, 30).toISOString()
  const ultimaDe = new Map(socios.map((s) => [s.id, s.ultimaAsistencia]))
  const contactados30 = [...ultimoContacto.entries()].filter(([, fecha]) => fecha >= hace30)
  const volvieron30 = contactados30.filter(([id, fecha]) => (ultimaDe.get(id) ?? "") > fecha).length

  return { pendientes, contactados, contactados30: contactados30.length, volvieron30, diasInactividad: gym.config.diasInactividad }
}

// ---------- Biblioteca de ejercicios del gimnasio ----------
export interface EjercicioBiblioteca {
  id: string
  nombre: string
  grupo: string
  /** Músculo principal asignado por el gimnasio; null = sin asignar. */
  musculo: MusculoId | null
  video: string
}

export async function getBiblioteca(): Promise<EjercicioBiblioteca[]> {
  const sb = await db()
  const filas = await sb.from("biblioteca_ejercicios").select("id, nombre, grupo, video_url, musculo").order("nombre").then(chequear)
  return filas.map((f) => ({ id: f.id, nombre: f.nombre, grupo: f.grupo, musculo: esMusculo(f.musculo) ? f.musculo : null, video: f.video_url }))
}

// ---------- Usuarios ----------
export const getUsuarios = cache(async (): Promise<Usuario[]> => {
  const sb = await db()
  return chequear(await sb.from("perfiles").select("*").order("created_at")).map(mapUsuario)
})

async function usuariosPorId() {
  return new Map((await getUsuarios()).map((u) => [u.id, u]))
}

// ---------- Asistencias ----------
export async function getAsistencias(opciones: { desde?: Date; hasta?: Date; limite?: number; completo?: boolean } = {}) {
  const sb = await db()
  const desde = opciones.desde ?? startOfDay(new Date())
  const sede = await sedeFiltro()
  const pedir = () => {
    let q = sb.from("asistencias").select("*").gte("fecha", desde.toISOString()).order("fecha", { ascending: false })
    if (sede) q = q.eq("sede_id", sede)
    return opciones.hasta ? q.lte("fecha", opciones.hasta.toISOString()) : q
  }
  const filasP = opciones.completo ? todas((d, h) => pedir().range(d, h)) : pedir().limit(opciones.limite ?? 500).then(chequear)
  const [filas, socios, usuarios] = await Promise.all([filasP, getSociosBase(), usuariosPorId()])
  const socioDe = new Map(socios.map((s) => [s.id, s]))
  return filas
    .filter((a) => socioDe.has(a.socio_id))
    .map((a) => ({
      id: a.id,
      socioId: a.socio_id,
      fecha: a.fecha,
      origen: a.origen as "recepcion" | "qr",
      usuarioId: a.usuario_id,
      socio: socioDe.get(a.socio_id)!,
      usuario: a.usuario_id ? usuarios.get(a.usuario_id) : undefined,
    }))
}

export type AsistenciaDetalle = Awaited<ReturnType<typeof getAsistencias>>[number]

export async function contarAsistencias(desde: Date, hasta?: Date) {
  const sb = await db()
  let q = sb.from("asistencias").select("id", { count: "exact", head: true }).gte("fecha", desde.toISOString())
  const sede = await sedeFiltro()
  if (sede) q = q.eq("sede_id", sede)
  if (hasta) q = q.lte("fecha", hasta.toISOString())
  const { count, error } = await q
  if (error) throw error
  return count ?? 0
}

// ---------- Caja ----------
export interface ResumenCaja {
  caja: Caja
  usuario: Usuario | undefined
  ingresos: number
  egresos: number
  efectivoEsperado: number
  porMedio: Record<MedioPago, number>
  cantidad: number
}

const medioCero = (): Record<MedioPago, number> => ({ efectivo: 0, transferencia: 0, mercado_pago: 0, tarjeta: 0 })

async function resumirCajas(cajas: Caja[]): Promise<ResumenCaja[]> {
  if (cajas.length === 0) return []
  const sb = await db()
  const [movs, usuarios] = await Promise.all([
    todas((d, h) =>
      sb
        .from("movimientos")
        .select("*")
        .in(
          "caja_id",
          cajas.map((c) => c.id),
        )
        .is("anulado_at", null)
        .range(d, h),
    ),
    usuariosPorId(),
  ])
  return cajas.map((c) => {
    const propios = movs.filter((m) => m.caja_id === c.id).map(mapMovimiento)
    const porMedio = medioCero()
    let ingresos = 0,
      egresos = 0
    for (const m of propios) {
      porMedio[m.medio] += m.tipo === "ingreso" ? m.monto : -m.monto
      if (m.tipo === "ingreso") ingresos += m.monto
      else egresos += m.monto
    }
    return {
      caja: c,
      usuario: usuarios.get(c.usuarioId),
      ingresos,
      egresos,
      efectivoEsperado: c.montoInicial + porMedio.efectivo,
      porMedio,
      cantidad: propios.length,
    }
  })
}

export async function getCajaAbierta(usuarioId: string): Promise<ResumenCaja | null> {
  const sb = await db()
  const { data: fila, error } = await sb.from("cajas").select("*").eq("usuario_id", usuarioId).is("cierre", null).maybeSingle()
  if (error) throw error
  if (!fila) return null
  return (await resumirCajas([mapCaja(fila)]))[0]
}

export async function getCajasAbiertas(): Promise<ResumenCaja[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  let q = sb.from("cajas").select("*").is("cierre", null).order("apertura")
  if (sede) q = q.eq("sede_id", sede)
  const filas = chequear(await q)
  return resumirCajas(filas.map(mapCaja))
}

export async function getCajasCerradas(limite = 12): Promise<ResumenCaja[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  let q = sb.from("cajas").select("*").not("cierre", "is", null).order("apertura", { ascending: false }).limit(limite)
  if (sede) q = q.eq("sede_id", sede)
  const filas = chequear(await q)
  return resumirCajas(filas.map(mapCaja))
}

export interface MovimientoDetalle extends Movimiento {
  usuario: Usuario | undefined
  anuladoPor: Usuario | undefined
}

export async function getMovimientos(opciones: { cajaId?: string; desde?: Date; hasta?: Date; limite?: number; completo?: boolean } = {}): Promise<MovimientoDetalle[]> {
  const sb = await db()
  const sede = opciones.cajaId ? null : await sedeFiltro()
  const pedir = () => {
    let q = sb.from("movimientos").select("*").order("fecha", { ascending: false })
    if (opciones.cajaId) q = q.eq("caja_id", opciones.cajaId)
    if (sede) q = q.eq("sede_id", sede)
    if (opciones.desde) q = q.gte("fecha", opciones.desde.toISOString())
    if (opciones.hasta) q = q.lte("fecha", opciones.hasta.toISOString())
    return q
  }
  const filasP = opciones.completo ? todas((d, h) => pedir().range(d, h)) : pedir().limit(opciones.limite ?? 500).then(chequear)
  const [filas, usuarios] = await Promise.all([filasP, usuariosPorId()])
  return filas.map((f) => {
    const m = mapMovimiento(f)
    return { ...m, usuario: usuarios.get(m.usuarioId), anuladoPor: m.anulacion ? usuarios.get(m.anulacion.usuarioId) : undefined }
  })
}

export interface Totales {
  ingresos: number
  egresos: number
  porMedio: Record<MedioPago, number>
  porCategoria: Partial<Record<CategoriaMovimiento, number>>
}

export async function getTotales(desde: Date, hasta: Date = new Date()): Promise<Totales> {
  const sb = await db()
  const filas = chequear(await sb.rpc("resumen_movimientos", { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() }))
  const t: Totales = { ingresos: 0, egresos: 0, porMedio: medioCero(), porCategoria: {} }
  for (const f of filas ?? []) {
    const total = Number(f.total)
    const cat = f.categoria as CategoriaMovimiento
    if (f.tipo === "ingreso") {
      t.ingresos += total
      t.porMedio[f.medio as MedioPago] += total
    } else t.egresos += total
    t.porCategoria[cat] = (t.porCategoria[cat] ?? 0) + total
  }
  return t
}

// ---------- Inventario ----------
/** Columnas legibles por todo el personal; el costo solo lo trae el dueño con `productos_costos` (recepción lo ve en 0). */
const COLUMNAS_PRODUCTO = "id, gym_id, nombre, categoria, precio, stock, stock_minimo, activo, created_at, visible_socios, ubicacion"

export const getProductos = cache(async (): Promise<Producto[]> => {
  const sb = await db()
  const [{ usuario }, filas, sede, stocks] = await Promise.all([
    getSesion(),
    sb.from("productos").select(COLUMNAS_PRODUCTO).order("nombre").then(chequear),
    sedeFiltro(),
    sb.from("stock_sedes").select("producto_id, sede_id, stock").then(chequear),
  ])
  const costos = new Map<string, number>()
  if (usuario.rol === "dueno") for (const c of chequear(await sb.rpc("productos_costos"))) costos.set(c.id, Number(c.costo))
  // Stock de la sede elegida; con "Todas", la suma de las sedes.
  const stock = new Map<string, number>()
  for (const s of stocks) if (!sede || s.sede_id === sede) stock.set(s.producto_id, (stock.get(s.producto_id) ?? 0) + s.stock)
  return filas.map((f) => mapProducto({ ...f, stock: stock.get(f.id) ?? 0, costo: costos.get(f.id) ?? 0 }))
})

export async function getMovimientosStock(limite = 200) {
  const sb = await db()
  const [filas, productos, usuarios] = await Promise.all([
    sedeFiltro().then((sede) => {
      const q = sb.from("movimientos_stock").select("*").order("fecha", { ascending: false }).limit(limite)
      return (sede ? q.eq("sede_id", sede) : q).then(chequear)
    }),
    getProductos(),
    usuariosPorId(),
  ])
  const prod = new Map(productos.map((p) => [p.id, p]))
  return filas
    .map(mapMovimientoStock)
    .filter((m) => prod.has(m.productoId))
    .map((m) => ({ ...m, producto: prod.get(m.productoId)!, usuario: usuarios.get(m.usuarioId) }))
}

// ---------- Auditoría ----------
export async function getAuditoria(limite = 100): Promise<(RegistroAuditoria & { usuario: Usuario | undefined })[]> {
  const sb = await db()
  const [filas, usuarios] = await Promise.all([
    sb.from("auditoria").select("*").order("fecha", { ascending: false }).limit(limite).then(chequear),
    usuariosPorId(),
  ])
  return filas.map((a) => ({
    id: a.id,
    gym_id: a.gym_id,
    usuarioId: a.usuario_id ?? "",
    accion: a.accion,
    detalle: a.detalle,
    fecha: a.fecha,
    usuario: a.usuario_id ? usuarios.get(a.usuario_id) : undefined,
  }))
}

// ---------- Dashboard ----------
export async function getDashboard() {
  const sb = await db()
  const { usuario } = await getSesion()
  const esDueno = usuario.rol === "dueno"
  const ahora = new Date()
  const hoy = startOfDay(ahora)
  const inicioMes = startOfMonth(ahora)
  const hace28 = subDays(hoy, 28)

  const vacio: Totales = { ingresos: 0, egresos: 0, porMedio: medioCero(), porCategoria: {} }
  const [dia, mes, total, socios, asistHoy, asistAyer, porDiaR, ultimas4, productos, cajasAbiertas] = await Promise.all([
    esDueno ? getTotales(hoy) : vacio,
    esDueno ? getTotales(inicioMes) : vacio,
    esDueno ? getTotales(new Date(0)) : vacio,
    getSociosBase(),
    contarAsistencias(hoy),
    contarAsistencias(subDays(hoy, 1), subDays(ahora, 1)),
    esDueno ? sb.rpc("movimientos_por_dia", { p_desde: inicioMes.toISOString() }).then(chequear) : [],
    sedeFiltro().then((sede) =>
      todas((d, h) => {
        const q = sb.from("asistencias").select("fecha").gte("fecha", hace28.toISOString())
        return (sede ? q.eq("sede_id", sede) : q).range(d, h)
      }),
    ),
    getProductos(),
    esDueno ? getCajasAbiertas() : Promise.resolve([] as ResumenCaja[]),
  ])

  const porDiaMap = new Map((porDiaR ?? []).map((r) => [r.dia, Number(r.ingresos)]))
  const diasMes = differenceInCalendarDays(hoy, inicioMes) + 1
  const ingresosPorDia = Array.from({ length: diasMes }, (_, i) => {
    const d = new Date(inicioMes)
    d.setDate(d.getDate() + i)
    const clave = format(d, "yyyy-MM-dd")
    return { dia: d.getDate(), fecha: clave, ingresos: porDiaMap.get(clave) ?? 0, domingo: getDay(d) === 0 }
  })

  // Asistencias por hora: hoy vs promedio del mismo día de la semana (últimas 4 semanas)
  const dow = getDay(ahora)
  const fechas = ultimas4.map((a) => parseISO(a.fecha))
  const porHora = Array.from({ length: 16 }, (_, i) => i + 7).map((h) => {
    const hoyN = fechas.filter((f) => f >= hoy && f.getHours() === h).length
    const previas = fechas.filter((f) => f < hoy && getDay(f) === dow && f.getHours() === h).length
    return { hora: `${h}`, hoy: h <= ahora.getHours() ? hoyN : null, promedio: Math.round((previas / 4) * 10) / 10 }
  })

  const porVencer = socios
    .filter((s) => s.estado.estado === "por_vencer" && s.estado.dias !== null)
    .sort((a, b) => (a.estado.dias ?? 0) - (b.estado.dias ?? 0))
  const vencidos = socios.filter((s) => s.estado.estado === "vencido" || s.estado.estado === "en_gracia")

  return {
    ingresos: { dia: dia.ingresos, mes: mes.ingresos, total: total.ingresos, mesEgresos: mes.egresos, diaPorMedio: dia.porMedio },
    asistenciasHoy: asistHoy,
    asistenciasAyer: asistAyer,
    sociosActivos: socios.filter((s) => s.activo).length,
    porVencer,
    vencidos,
    ingresosPorDia,
    porHora,
    stockBajo: productos.filter((p) => p.activo && p.stock <= p.stockMinimo),
    cajasViejas: cajasAbiertas.filter((c) => parseISO(c.caja.apertura) < hoy),
    efectivoEnCaja: cajasAbiertas.reduce((t, c) => t + c.efectivoEsperado, 0),
    cantidadCajasAbiertas: cajasAbiertas.length,
  }
}

// ---------- Reportes ----------
export async function getReportes(dias = 30) {
  const sb = await db()
  const { gym } = await getSesion()
  const ahora = new Date()
  const desde = startOfDay(subDays(ahora, dias - 1))
  const anteriorDesde = subDays(desde, dias)

  const [actual, anterior, porDiaR, calorR, totalAsistencias, socios, ventasR, productos] = await Promise.all([
    getTotales(desde),
    getTotales(anteriorDesde, desde),
    sb.rpc("movimientos_por_dia", { p_desde: desde.toISOString() }).then(chequear),
    sb.rpc("asistencias_dia_hora", { p_desde: desde.toISOString() }).then(chequear),
    contarAsistencias(desde),
    getSociosBase(),
    sb.rpc("ventas_por_producto", { p_desde: desde.toISOString() }).then(chequear),
    getProductos(),
  ])

  const porDiaMap = new Map((porDiaR ?? []).map((r) => [r.dia, r]))
  const porDia = Array.from({ length: dias }, (_, i) => {
    const clave = format(subDays(startOfDay(ahora), dias - 1 - i), "yyyy-MM-dd")
    const r = porDiaMap.get(clave)
    return { fecha: clave, ingresos: Number(r?.ingresos ?? 0), egresos: Number(r?.egresos ?? 0) }
  })

  const semanas = Math.max(1, dias / 7)
  const calor: { dia: number; hora: number; promedio: number }[] = []
  for (let d = 1; d <= 6; d++) {
    for (let h = 7; h <= 22; h++) {
      const n = (calorR ?? []).find((r) => r.dow === d && r.hora === h)?.cantidad ?? 0
      calor.push({ dia: d, hora: h, promedio: Math.round((n / semanas) * 10) / 10 })
    }
  }

  const limite = subDays(ahora, gym.config.diasInactividad)
  const dejaronDeVenir = socios
    .filter((s) => s.activo && s.ultimaAsistencia && parseISO(s.ultimaAsistencia) < limite)
    .sort((a, b) => (b.ultimaAsistencia ?? "").localeCompare(a.ultimaAsistencia ?? ""))

  const prod = new Map(productos.map((p) => [p.id, p]))
  const ganancias = (ventasR ?? [])
    .filter((v) => prod.has(v.producto_id))
    .map((v) => {
      const p = prod.get(v.producto_id)!
      const u = v.unidades
      return { producto: p, unidades: u, ingresos: u * p.precio, costo: u * p.costo, ganancia: u * (p.precio - p.costo) }
    })
    .filter((g) => g.unidades > 0)
    .sort((a, b) => b.ganancia - a.ganancia)

  return { dias, actual, anterior, porDia, calor, dejaronDeVenir, ganancias, totalAsistencias }
}

export type { Gym }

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
