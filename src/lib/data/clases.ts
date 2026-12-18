import "server-only"
/** Datos: clases con cupo y reservas. */
import { parseISO } from "date-fns"
import { db, chequear } from "./base"
import { sedeFiltro } from "./config"
import { getSociosBase } from "./socios"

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
  /** Usuario profesor a cargo, si se asignó. */
  profesorId: string | null
}

const aHorario = (h: { id: string; actividad: string; instructor: string; dia_semana: number; hora: string; duracion_min: number; cupo: number; activo: boolean; profesor_id: string | null }): HorarioClase => ({
  id: h.id,
  actividad: h.actividad,
  instructor: h.instructor,
  diaSemana: h.dia_semana,
  hora: h.hora.slice(0, 5),
  duracionMin: h.duracion_min,
  cupo: h.cupo,
  activo: h.activo,
  profesorId: h.profesor_id,
})

export async function getHorariosClases(): Promise<HorarioClase[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  const q = sb.from("clases_horarios").select("*").order("dia_semana").order("hora")
  return chequear(await (sede ? q.eq("sede_id", sede) : q)).map(aHorario)
}

export interface ClaseDelDia extends HorarioClase {
  reservas: {
    id: string
    socioId: string
    nombre: string
    origen: "socio" | "personal" | "espera"
    /** Vino o faltó (null: sin marcar). */
    asistencia: "presente" | "ausente" | null
    /** "Vino" lo marcó sola la llegada al gimnasio. */
    automatica: boolean
  }[]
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
    sb.from("clases_reservas").select("id, horario_id, socio_id, origen, asistencia, asistencia_por").eq("fecha", fechaIso).order("created_at").then(chequear),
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
      .map((r) => ({
        id: r.id,
        socioId: r.socio_id,
        nombre: nombre(r.socio_id),
        origen: r.origen as ClaseDelDia["reservas"][number]["origen"],
        asistencia: r.asistencia as ClaseDelDia["reservas"][number]["asistencia"],
        automatica: r.asistencia === "presente" && !r.asistencia_por,
      })),
    espera: espera.filter((e) => e.horario_id === h.id).map((e) => ({ id: e.id, socioId: e.socio_id, nombre: nombre(e.socio_id) })),
  }))
}
