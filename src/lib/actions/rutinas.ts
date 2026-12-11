"use server"
/** Acciones: rutinas y biblioteca de ejercicios. */
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { ejercicioBibliotecaSchema, rutinaSchema, type ResultadoAccion } from "@/lib/schemas"
import { traducir, invalido, refrescar } from "./comun"

// ---------- Rutinas (dueño y recepción) ----------
export async function guardarRutina(datos: unknown, id?: string): Promise<ResultadoAccion<{ id: string }>> {
  const r = rutinaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("guardar_rutina", { p_rutina: { ...r.data, id: id ?? null } })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { id: data as string } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function archivarRutina(id: string, activo: boolean): Promise<ResultadoAccion> {
  return llamarRutina("archivar_rutina", { p_rutina: id, p_activo: activo })
}

export async function duplicarRutina(id: string): Promise<ResultadoAccion<{ id: string }>> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("duplicar_rutina", { p_rutina: id })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { id: data as string } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function asignarRutina(socioId: string, rutinaId: string): Promise<ResultadoAccion> {
  return llamarRutina("asignar_rutina", { p_socio: socioId, p_rutina: rutinaId })
}

export async function quitarRutina(socioId: string, rutinaId: string): Promise<ResultadoAccion> {
  return llamarRutina("quitar_rutina", { p_socio: socioId, p_rutina: rutinaId })
}

async function llamarRutina(fn: "archivar_rutina" | "asignar_rutina" | "quitar_rutina", args: Record<string, unknown>): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc(fn as never, args as never)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Biblioteca de ejercicios ----------
export async function guardarEjercicioBiblioteca(datos: unknown): Promise<ResultadoAccion> {
  const r = ejercicioBibliotecaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("guardar_ejercicio_biblioteca", { p_nombre: r.data.nombre, p_grupo: r.data.grupo, p_video: r.data.video, p_musculo: r.data.musculo || undefined })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function eliminarEjercicioBiblioteca(id: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("eliminar_ejercicio_biblioteca", { p_id: id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
