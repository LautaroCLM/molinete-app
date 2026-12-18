import "server-only"
/** Datos: mensajes del gimnasio a sus socios (solo el dueño). */
import { supabaseAdmin } from "@/lib/supabase/admin"
import { emailConfigurado } from "@/lib/email"
import { pushConfigurado } from "@/lib/push"
import type { PublicoMensaje, SocioPublico } from "@/lib/domain/mensajes"
import { db, chequear, getSesion } from "./base"
import { getPlanes } from "./config"
import { getSociosBase } from "./socios"

export interface MensajeEnviado {
  id: string
  titulo: string
  cuerpo: string
  publico: PublicoMensaje
  planNombre: string | null
  porPush: boolean
  porEmail: boolean
  destinatarios: number
  enviadosPush: number
  enviadosEmail: number
  /** Emails que todavía no salieron (se están mandando o los completa la tarea diaria). */
  emailsPendientes: number
  autor: string
  fecha: string
}

/** Socio para la vista previa: solo lo necesario para contar (sin datos personales). */
export interface SocioAlcance extends SocioPublico {
  push: boolean
  email: boolean
}

export async function getMensajes() {
  const sb = await db()
  const { gym } = await getSesion()
  const [filas, pendientes, planes, socios, subs] = await Promise.all([
    sb
      .from("mensajes")
      .select("id, titulo, cuerpo, publico, plan_id, por_push, por_email, destinatarios, enviados_push, enviados_email, fecha, autor:perfiles(nombre)")
      .order("fecha", { ascending: false })
      .limit(30)
      .then(chequear),
    sb.from("mensajes_destinatarios").select("mensaje_id").eq("email_pendiente", true).then(chequear),
    getPlanes(),
    getSociosBase(),
    // Las suscripciones no se leen con la sesión (no tienen políticas): solo se cuentan las del gimnasio.
    pushConfigurado() ? supabaseAdmin().from("push_suscripciones").select("socio_id").eq("gym_id", gym.id).then(chequear) : Promise.resolve([]),
  ])

  const nombrePlan = new Map(planes.map((p) => [p.id, p.nombre]))
  const pendientesDe = new Map<string, number>()
  for (const p of pendientes) pendientesDe.set(p.mensaje_id, (pendientesDe.get(p.mensaje_id) ?? 0) + 1)
  const conPush = new Set(subs.map((s) => s.socio_id))
  const emailValido = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

  const mensajes: MensajeEnviado[] = filas.map((m) => ({
    id: m.id,
    titulo: m.titulo,
    cuerpo: m.cuerpo,
    publico: m.publico as PublicoMensaje,
    planNombre: m.plan_id ? (nombrePlan.get(m.plan_id) ?? "Plan borrado") : null,
    porPush: m.por_push,
    porEmail: m.por_email,
    destinatarios: m.destinatarios,
    enviadosPush: m.enviados_push,
    enviadosEmail: m.enviados_email,
    emailsPendientes: pendientesDe.get(m.id) ?? 0,
    autor: m.autor?.nombre ?? "",
    fecha: m.fecha,
  }))

  const alcance: SocioAlcance[] = socios
    .filter((s) => s.activo && !s.anonimizado)
    .map((s) => ({
      activo: true,
      estado: s.estado.estado,
      planId: s.planId ?? null,
      push: conPush.has(s.id),
      email: s.avisosEmail !== false && emailValido.test(s.email),
    }))

  return {
    mensajes,
    alcance,
    planes: planes.filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre })),
    pushActivo: pushConfigurado(),
    emailActivo: emailConfigurado(),
  }
}
