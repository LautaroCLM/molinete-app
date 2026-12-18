import "server-only"
/** Datos: base compartida (cliente de Supabase, paginado, sesión y equipo). */
import { cache } from "react"
import { redirect } from "next/navigation"
import { supabaseServer } from "@/lib/supabase/server"
import { mapGym, mapUsuario } from "./mappers"
import type { Sesion, Usuario } from "@/types/domain"
import { normalizarPermisos, pantallaInicial, puede, type Permiso, type Permisos } from "@/lib/permissions"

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

  const { data: perfil } = await sb.from("perfiles").select("*, gym:gyms(*), rol_def:roles(nombre, permisos)").eq("id", uid).maybeSingle()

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

/** Pantalla que exige un permiso: sin él, lleva a la primera que pueda ver (o a Inicio, que explica que no tiene módulos). */
export async function exigirPermiso(permiso: Permiso) {
  const sesion = await getSesion()
  if (!puede(sesion.usuario, permiso)) redirect(pantallaInicial(sesion.usuario) ?? "/")
  return sesion
}

// ---------- Usuarios ----------
export const getUsuarios = cache(async (): Promise<Usuario[]> => {
  const sb = await db()
  return chequear(await sb.from("perfiles").select("*, rol_def:roles(nombre, permisos)").order("created_at")).map(mapUsuario)
})

// ---------- Roles ----------
export interface RolGimnasio {
  id: string
  nombre: string
  /** Roles de fábrica: "recepcionista" o "profesor" (no se borran y se pueden restablecer). */
  clave: "recepcionista" | "profesor" | null
  permisos: Permisos
  /** Personas con este rol (activas o no). */
  usuarios: number
}

/** Roles del gimnasio: primero los de fábrica, después los propios por nombre. */
export const getRoles = cache(async (): Promise<RolGimnasio[]> => {
  const sb = await db()
  const [roles, perfiles] = await Promise.all([
    sb.from("roles").select("id, nombre, clave, permisos").order("nombre").then(chequear),
    sb.from("perfiles").select("rol_id").then(chequear),
  ])
  return roles
    .map((r) => ({
      id: r.id,
      nombre: r.nombre,
      clave: r.clave as RolGimnasio["clave"],
      permisos: normalizarPermisos(r.permisos),
      usuarios: perfiles.filter((p) => p.rol_id === r.id).length,
    }))
    .sort((a, b) => Number(!a.clave) - Number(!b.clave))
})

export interface Invitacion {
  id: string
  email: string
  rolNombre: string
  creada: string
  vence: string
  /** 5 códigos equivocados: ya no sirve. */
  bloqueada: boolean
}

/** Invitaciones abiertas (sin usar, sin cancelar y vigentes). Solo las ve el dueño. */
export async function getInvitaciones(): Promise<Invitacion[]> {
  const sb = await db()
  const filas = chequear(
    await sb
      .from("invitaciones")
      .select("id, email, rol, created_at, vence_en, intentos, rol_def:roles(nombre)")
      .is("usada_en", null)
      .is("cancelada_en", null)
      .gt("vence_en", new Date().toISOString())
      .order("created_at", { ascending: false }),
  )
  return filas.map((f) => ({ id: f.id, email: f.email, rolNombre: f.rol_def?.nombre ?? "Sin rol", creada: f.created_at, vence: f.vence_en, bloqueada: f.intentos >= 5 }))
}

export async function usuariosPorId() {
  return new Map((await getUsuarios()).map((u) => [u.id, u]))
}
