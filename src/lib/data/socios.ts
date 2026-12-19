import "server-only"
/** Datos: socios (lista, búsqueda, ficha e historia, tareas, mediciones, avisos, riesgo y cumpleaños). */
import { cache } from "react"
import { differenceInCalendarDays, format, parseISO, startOfDay, subDays } from "date-fns"
import { calcularEstado, congelamiento, type EstadoSocio } from "@/lib/domain/cuota"
import { proximoCumple } from "@/lib/domain/cumpleanos"
import { ordenarBusqueda } from "@/lib/domain/busqueda-socios"
import { CAMPOS_MEDICION, type Medicion, type ValoresMedicion } from "@/lib/domain/mediciones"
import { normalizar } from "@/lib/format"
import { mapSocio } from "./mappers"
import type { EstadoCuota, MedioPago, Plan, Socio } from "@/types/domain"
import { db, todas, chequear, getSesion, getUsuarios, usuariosPorId } from "./base"
import { getPlanes } from "./config"

// ---------- Socios ----------
export interface SocioConEstado extends Socio {
  plan: Plan | undefined
  estado: EstadoSocio
}

export type FiltroSocios = "todos" | "activos" | "por_vencer" | "vencidos" | "inactivos"

export const getSociosBase = cache(async (): Promise<SocioConEstado[]> => {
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

/** Datos livianos de un socio para la búsqueda rápida (Ctrl+K, registrar llegada y cobrar). */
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
  /** Solo si el gimnasio pide apto físico: hasta cuándo vale el del socio (null = no lo trajo). */
  apto?: { vence: string | null }
}

type FilaSocio = Parameters<typeof mapSocio>[0]

/** Arma los datos livianos de cada socio (estado de la cuota incluido) a partir de las filas de la base. */
async function aIndice(filas: FilaSocio[]): Promise<SocioIndice[]> {
  const [{ gym }, planes] = await Promise.all([getSesion(), getPlanes()])
  const planDe = new Map(planes.map((p) => [p.id, p]))
  const hoy = startOfDay(new Date())
  return filas.map((f) => {
    const s = mapSocio(f)
    const plan = planDe.get(s.planId)
    const estado = calcularEstado(s, plan, gym.config)
    return {
      id: s.id,
      nombre: s.nombre,
      apellido: s.apellido,
      dni: s.dni,
      plan: plan?.nombre ?? "Sin plan",
      planId: s.planId,
      planTipo: plan?.tipo,
      precioPlan: plan?.precio ?? 0,
      estado: estado.estado,
      resumen: estado.resumen,
      dias: estado.dias,
      vinoHoy: !!s.ultimaAsistencia && parseISO(s.ultimaAsistencia) >= hoy,
      vencimiento: s.vencimiento,
      descuentoId: s.descuentoId ?? null,
      ...(gym.config.exigirApto ? { apto: { vence: s.aptoVence ?? null } } : {}),
    }
  })
}

/** Busca en la base por nombre, apellido o DNI (sin acentos) y devuelve los mejores primero. */
export async function buscarSociosIndice(consulta: string, limite = 8): Promise<SocioIndice[]> {
  const q = consulta.trim().slice(0, 60)
  if (!q) return []
  const { data, error } = await (await db()).rpc("buscar_socios", { p_q: q, p_limite: 30 })
  if (error) throw error
  return ordenarBusqueda(await aIndice(data ?? []), q, limite)
}

/** Un socio por id (para abrir la llegada o el cobro de alguien puntual). Null si no existe o fue anonimizado. */
export async function getSocioIndice(id: string): Promise<SocioIndice | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data } = await (await db()).from("socios").select("*").eq("id", id).is("anonimizado_en", null).maybeSingle()
  return data ? ((await aIndice([data]))[0] ?? null) : null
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
    sb.from("clases_reservas").select("id, fecha, origen, usuario_id, created_at, asistencia, horario:clases_horarios(actividad, hora)").eq("socio_id", id).order("created_at", { ascending: false }).limit(100),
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
    linea.push({ id: `res-${r.id}`, fecha: r.created_at, categoria: "clases", tipo: "reserva", titulo: `Reservó ${h?.actividad ?? "una clase"}`, detalle: `Para el ${dia} ${ddmm(r.fecha)}${h ? ` a las ${h.hora.slice(0, 5)}` : ""}${r.origen === "socio" ? " · desde la app" : r.origen === "espera" ? " · entró desde la lista de espera" : ""}${r.asistencia === "presente" ? " · vino" : r.asistencia === "ausente" ? " · faltó" : ""}`, usuario: r.origen === "personal" ? quien(r.usuario_id) : undefined })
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

  // Asistencia a las clases que reservó en los últimos 60 días (solo las ya marcadas).
  const desde60 = format(subDays(new Date(), 60), "yyyy-MM-dd")
  const marcadas = chequear(resR).filter((r) => r.fecha >= desde60 && r.asistencia)
  const clases = { vino: marcadas.filter((r) => r.asistencia === "presente").length, falto: marcadas.filter((r) => r.asistencia === "ausente").length }
  return { socio, pagos, asistencias, ultimos30, congelamientos, linea, clases }
}

/** ¿El socio ya eligió su PIN? (solo personal del gimnasio) */
export async function socioTienePin(id: string): Promise<boolean> {
  const sb = await db()
  const { data } = await sb.rpc("socio_tiene_pin", { p_socio: id })
  return data === true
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

// ---------- Copia para usar sin conexión (recepción) ----------
/** Datos mínimos de un socio para buscarlo y calcular su estado de cuota en la computadora, sin conexión. */
export interface SocioOffline {
  id: string
  nombre: string
  apellido: string
  dni: string
  planId: string
  activo: boolean
  vencimiento: string | null
  clasesRestantes: number | null
  ultimaAsistencia: string | null
  descuentoId: string | null
}
export interface IndiceOffline {
  gymId: string
  /** Momento en que se armó (ISO). */
  generado: string
  diasGracia: number
  planes: { id: string; nombre: string; tipo: Plan["tipo"]; precio: number }[]
  socios: SocioOffline[]
}

/** Todos los socios del gimnasio (sin los datos borrados a pedido) con lo justo para la recepción sin conexión. */
export async function getIndiceOffline(): Promise<IndiceOffline> {
  const sb = await db()
  const [{ gym }, planes, filas] = await Promise.all([
    getSesion(),
    getPlanes(),
    todas((desde, hasta) =>
      sb
        .from("socios")
        .select("id, nombre, apellido, dni, plan_id, activo, vencimiento, clases_restantes, ultima_asistencia, descuento_id")
        .is("anonimizado_en", null)
        .order("id")
        .range(desde, hasta),
    ),
  ])
  return {
    gymId: gym.id,
    generado: new Date().toISOString(),
    diasGracia: gym.config.diasGracia,
    planes: planes.map((p) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, precio: p.precio })),
    socios: filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      apellido: f.apellido,
      dni: f.dni,
      planId: f.plan_id ?? "",
      activo: f.activo,
      vencimiento: f.vencimiento,
      clasesRestantes: f.clases_restantes,
      ultimaAsistencia: f.ultima_asistencia,
      descuentoId: f.descuento_id,
    })),
  }
}
