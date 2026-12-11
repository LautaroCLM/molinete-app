"use server"
/** Acciones: autenticación (ingresar, recuperar y definir contraseña, salir). */
import { redirect } from "next/navigation"
import { supabaseServer } from "@/lib/supabase/server"
import { rutaInterna } from "@/lib/utils"
import { contrasenaSchema, loginSchema, type ResultadoAccion } from "@/lib/schemas"
import { invalido, origen } from "./comun"

// ---------- Autenticación ----------
export async function iniciarSesion(datos: unknown, volver = "/"): Promise<ResultadoAccion> {
  const r = loginSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.auth.signInWithPassword(r.data)
  if (error) return { ok: false, error: "El email o la contraseña no son correctos." }
  await sb.rpc("registrar_acceso")
  redirect(rutaInterna(volver))
}

export async function recuperarContrasena(email: string): Promise<ResultadoAccion> {
  const sb = await supabaseServer()
  await sb.auth.resetPasswordForEmail(email, { redirectTo: `${await origen()}/auth/confirmar?next=/bienvenida` })
  // Siempre OK: no revelamos si el email existe.
  return { ok: true }
}

export async function definirContrasena(datos: unknown): Promise<ResultadoAccion> {
  const r = contrasenaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.auth.updateUser({ password: r.data.password })
  if (error) {
    if (error.code === "same_password") return { ok: false, error: "Elegí una contraseña distinta a la anterior." }
    return { ok: false, error: "El enlace venció. Pedí uno nuevo." }
  }
  await sb.rpc("registrar_acceso")
  redirect("/")
}

export async function cerrarSesion() {
  const sb = await supabaseServer()
  await sb.auth.signOut()
  redirect("/login")
}
