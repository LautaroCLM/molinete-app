import "server-only"
/** Datos: rutinas, entrenamientos y biblioteca de ejercicios. */
import { esMusculo, type MusculoId } from "@/lib/catalogo-ejercicios"
import type { Rutina } from "@/types/domain"
import { db, todas, chequear } from "./base"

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
