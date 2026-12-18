import "server-only"
/** Datos: base compartida (cliente de Supabase, paginado, sesión y equipo). */
import { cache } from "react"
import { redirect } from "next/navigation"
import { supabaseServer } from "@/lib/supabase/server"
import { mapGym, mapUsuario } from "./mappers"
import type { Sesion, Usuario } from "@/types/domain"

export const db = cache(supabaseServer)

/** PostgREST devuelve hasta 1000 filas por pedido: esto pagina hasta traer todo. */
export async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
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
export function chequear<T>(r: { data: T | null; error: unknown }): T {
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

/** Pantallas de mostrador (plata, caja, stock, llegadas, alta y edición de socios): el profesor va a Clases. */
export async function exigirMostrador() {
  const sesion = await getSesion()
  if (sesion.usuario.rol === "profesor") redirect("/clases")
  return sesion
}

// ---------- Usuarios ----------
export const getUsuarios = cache(async (): Promise<Usuario[]> => {
  const sb = await db()
  return chequear(await sb.from("perfiles").select("*").order("created_at")).map(mapUsuario)
})

export async function usuariosPorId() {
  return new Map((await getUsuarios()).map((u) => [u.id, u]))
}
