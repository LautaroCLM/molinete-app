"use server"
/** Acciones: roles del gimnasio y sus permisos por módulo. Solo el dueño; la base vuelve a verificarlo. */
import { supabaseServer } from "@/lib/supabase/server"
import { rolSchema, type ResultadoAccion } from "@/lib/schemas"
import { exigir, invalido, refrescar, traducir } from "./comun"

export async function guardarRol(datos: unknown): Promise<ResultadoAccion<{ id: string }>> {
  const r = rolSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  // Reportes solo se puede ver: si llega "editar", queda en "ver".
  const permisos = { ...r.data.permisos, ...(r.data.permisos.reportes === "editar" ? { reportes: "ver" as const } : {}) }
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("guardar_rol", { p_id: r.data.id as string, p_nombre: r.data.nombre, p_permisos: permisos })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { id: data } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function borrarRol(id: string): Promise<ResultadoAccion> {
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("borrar_rol", { p_id: id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
