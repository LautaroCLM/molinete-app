"use server"
/**
 * Acciones: invitaciones con código. El dueño invita (email + rol) y le pasa el código a la persona,
 * que se une sola en /unirse. La validación del código y el alta viven en funciones de la base que
 * solo puede llamar el servidor (clave secreta).
 */
import { redirect } from "next/navigation"
import { supabaseServer } from "@/lib/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { invitacionSchema, unirseSchema, type ResultadoAccion } from "@/lib/schemas"
import { ERRORES, exigir, invalido, refrescar, traducir } from "./comun"

export async function crearInvitacion(datos: unknown): Promise<ResultadoAccion<{ codigo: string }>> {
  const r = invitacionSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("crear_invitacion", { p_email: r.data.email, p_rol: r.data.rol })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { codigo: data } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function cancelarInvitacion(id: string): Promise<ResultadoAccion> {
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("cancelar_invitacion", { p_id: id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** /unirse: valida email + código, crea el usuario, lo suma al gimnasio y lo deja con la sesión iniciada. */
export async function unirseConCodigo(datos: unknown): Promise<ResultadoAccion> {
  const r = unirseSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const { email, codigo, nombre, apellido, password } = r.data
  const sa = supabaseAdmin()

  const { data: inv } = await sa.rpc("validar_invitacion", { p_email: email, p_codigo: codigo })
  const invitacion = inv?.[0]
  if (!invitacion) return { ok: false, error: ERRORES.INVITACION_INVALIDA }

  const { data: creado, error: errAlta } = await sa.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nombre } })
  if (errAlta) {
    if (errAlta.code === "email_exists") return { ok: false, error: ERRORES.EMAIL_EN_USO }
    if (errAlta.code === "weak_password") return { ok: false, error: "La contraseña es muy débil. Usá una más larga." }
    return { ok: false, error: "No pudimos crear tu usuario. Probá de nuevo." }
  }
  const { error: errUso } = await sa.rpc("usar_invitacion", { p_invitacion: invitacion.id, p_usuario: creado.user.id, p_nombre: nombre, p_apellido: apellido })
  if (errUso) {
    // No queda un usuario suelto sin gimnasio.
    await sa.auth.admin.deleteUser(creado.user.id)
    return { ok: false, error: ERRORES.INVITACION_INVALIDA }
  }

  const sb = await supabaseServer()
  const { error: errIngreso } = await sb.auth.signInWithPassword({ email, password })
  if (errIngreso) redirect("/login")
  await sb.rpc("registrar_acceso")
  redirect("/")
}
