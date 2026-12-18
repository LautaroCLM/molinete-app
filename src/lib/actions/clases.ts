"use server"
/** Acciones: clases con cupo y reservas. */
import { after } from "next/server"
import { avisarLugaresDeEspera } from "@/lib/avisos-push"
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { horarioClaseSchema, type ResultadoAccion } from "@/lib/schemas"
import { traducir, invalido, exigir, refrescar } from "./comun"

// ---------- Clases con cupo ----------
export async function guardarHorarioClase(datos: unknown, id?: string): Promise<ResultadoAccion> {
  const r = horarioClaseSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("guardar_horario_clase", {
      p_horario: { id: id ?? "", actividad: r.data.actividad, instructor: r.data.instructor, profesor_id: r.data.profesorId, dia_semana: r.data.diaSemana, hora: r.data.hora, duracion_min: r.data.duracionMin, cupo: r.data.cupo },
    })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  // Con más cupo pueden haber entrado los de la lista de espera: avisarles por push.
  after(() => avisarLugaresDeEspera().catch(() => undefined))
  refrescar()
  return { ok: true }
}

export async function archivarHorarioClase(id: string, activo: boolean): Promise<ResultadoAccion> {
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("archivar_horario_clase", { p_id: id, p_activo: activo })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  if (activo) after(() => avisarLugaresDeEspera().catch(() => undefined))
  refrescar()
  return { ok: true }
}

export async function reservarClase(horarioId: string, fecha: string, socioId: string): Promise<ResultadoAccion> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Fecha inválida." }
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("reservar_clase", { p_horario: horarioId, p_fecha: fecha, p_socio: socioId })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function cancelarReserva(reservaId: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("cancelar_reserva", { p_reserva: reservaId })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  // Si había lista de espera, el primero ya entró: avisarle por push sin demorar la respuesta.
  after(() => avisarLugaresDeEspera().catch(() => undefined))
  refrescar()
  return { ok: true }
}

/** Marca quién vino o faltó a una clase (estado null: la desmarca). Solo clases ya empezadas, hasta 30 días atrás. */
export async function marcarAsistenciaClase(reservaIds: string[], estado: "presente" | "ausente" | null): Promise<ResultadoAccion> {
  if (!reservaIds.length || reservaIds.length > 200 || !reservaIds.every((id) => /^[0-9a-f-]{36}$/i.test(id))) return { ok: false, error: "Revisá la selección." }
  if (estado !== null && estado !== "presente" && estado !== "ausente") return { ok: false, error: "Revisá la selección." }
  try {
    await getSesion()
    const sb = await supabaseServer()
    // null = desmarcar (los tipos generados no reflejan que el parámetro admite null).
    const { error } = await sb.rpc("marcar_asistencia_clase", { p_reservas: reservaIds, p_estado: estado as string })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function quitarDeEspera(esperaId: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("quitar_de_espera", { p_espera: esperaId })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
