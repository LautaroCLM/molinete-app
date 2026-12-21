"use server"
/** Acciones: configuración del gimnasio (datos, sedes, avisos, aumentos, usuarios e ingreso con QR). */
import { revalidatePath } from "next/cache"
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { qrSvg, urlIngreso } from "@/lib/qr"
import { armarAviso, emailConfigurado, enviarEmail } from "@/lib/email"
import { armarMensaje, PLANTILLA_POR_VENCER } from "@/lib/whatsapp"
import { aumentoSchema, gimnasioSchema, marcaSchema, mensajesWhatsAppSchema, planSchema, reglasSchema, descuentoSchema, metaSchema, inicioSchema, type ResultadoAccion } from "@/lib/schemas"
import { ERRORES, traducir, invalido, exigir, refrescar } from "./comun"

// ---------- Configuración ----------
export async function guardarGimnasio(datos: unknown): Promise<ResultadoAccion> {
  const r = gimnasioSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.from("gyms").update(r.data).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

const LOGO_TIPOS = ["image/png", "image/jpeg", "image/webp"]
const LOGO_MAX = 1024 * 1024

/** Sube (o reemplaza) el logo del gimnasio. Solo el dueño; las políticas de Storage lo vuelven a exigir. */
export async function subirLogo(formData: FormData): Promise<ResultadoAccion> {
  const archivo = formData.get("logo")
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Elegí una imagen." }
  if (!LOGO_TIPOS.includes(archivo.type)) return { ok: false, error: "La imagen tiene que ser PNG, JPG o WebP." }
  if (archivo.size > LOGO_MAX) return { ok: false, error: "La imagen pesa más de 1 MB." }
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const ruta = `${gym.id}/logo.webp`
    const { error } = await sb.storage.from("logos").upload(ruta, archivo, { upsert: true, contentType: archivo.type, cacheControl: "31536000" })
    if (error) return { ok: false, error: traducir(error) }
    const { data } = sb.storage.from("logos").getPublicUrl(ruta)
    const { error: e2 } = await sb.from("gyms").update({ logo_url: `${data.publicUrl}?v=${Date.now()}` }).eq("id", gym.id)
    if (e2) return { ok: false, error: traducir(e2) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function quitarLogo(): Promise<ResultadoAccion> {
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    await sb.storage.from("logos").remove([`${gym.id}/logo.webp`])
    const { error } = await sb.from("gyms").update({ logo_url: null }).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Sedes ----------
/** Sede con la que trabaja el usuario (null = "Todas"). */
async function sedeActual(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await sb.rpc("mi_sede")
  return (data as string | null) ?? null
}

/** El dueño (o quien no tenga sede fija) elige con qué sede trabaja; null = todas, solo para mirar. */
export async function elegirSede(sedeId: string | null): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("elegir_sede", { p_sede: sedeId as string })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  revalidatePath("/", "layout")
  return { ok: true }
}

export async function guardarSede(datos: { nombre: string; direccion: string }, id?: string): Promise<ResultadoAccion> {
  const nombre = String(datos?.nombre ?? "").trim()
  if (nombre.length < 2 || nombre.length > 60) return { ok: false, error: "El nombre de la sede tiene que tener entre 2 y 60 letras." }
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("guardar_sede", { p_sede: { id: id ?? "", nombre, direccion: String(datos?.direccion ?? "").trim() } })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function archivarSede(id: string, activo: boolean): Promise<ResultadoAccion> {
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("archivar_sede", { p_id: id, p_activo: activo })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Asigna un usuario a una sede (null = todas las sedes). Solo el dueño. */
export async function asignarSedeUsuario(usuarioId: string, sedeId: string | null): Promise<ResultadoAccion> {
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { error } = await sb.from("perfiles").update({ sede_id: sedeId }).eq("id", usuarioId)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Avisos automáticos por email ----------
export async function cambiarAvisosEmail(activos: boolean): Promise<ResultadoAccion> {
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.from("gyms").update({ avisos_email: activos }).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Comunidad del gimnasio en la app del socio: los socios que eligen mostrarse se ven entre ellos. */
export async function cambiarComunidad(activa: boolean): Promise<ResultadoAccion> {
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.from("gyms").update({ comunidad_activa: activa === true }).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Le manda al dueño un aviso de ejemplo a su email, para ver cómo le llega a los socios. */
export async function enviarMailPrueba(): Promise<ResultadoAccion<{ para: string }>> {
  try {
    const { usuario, gym } = await exigir("configuracion.ver")
    if (!emailConfigurado()) return { ok: false, error: "El envío de emails todavía no está configurado en el servidor." }
    const mensaje = armarMensaje(gym.msgPorVencer ?? PLANTILLA_POR_VENCER, { nombre: usuario.nombre, gimnasio: gym.nombre, plan: "Mensual", cuando: "vence en 3 días", vence: "" })
    const { html, texto } = armarAviso({ gimnasio: gym.nombre, logoUrl: gym.logoUrl, color: gym.colorAcento, mensaje, enlaceBaja: "https://molinete-pi.vercel.app/privacidad" })
    await enviarEmail({ para: usuario.email, asunto: `Prueba: así les llega el aviso de cuota a tus socios`, html, texto, remitente: gym.nombre, responderA: gym.email })
    return { ok: true, data: { para: usuario.email } }
  } catch {
    return { ok: false, error: "No se pudo enviar el email de prueba. Revisá la configuración del envío." }
  }
}

export async function cambiarAvisosEmailSocio(socioId: string, activos: boolean): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.from("socios").update({ avisos_email: activos }).eq("id", socioId)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Aumento masivo de precios (solo el dueño) ----------
export async function programarAumento(datos: unknown): Promise<ResultadoAccion> {
  const r = aumentoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("programar_aumento", {
      p_porcentaje: r.data.porcentaje,
      p_redondeo: r.data.redondeo,
      p_planes: r.data.planes,
      p_categorias: r.data.categorias,
      p_desde: r.data.desde,
    })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function cancelarAumento(id: string): Promise<ResultadoAccion> {
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("cancelar_aumento", { p_id: id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Usuarios ----------
export async function cambiarEstadoUsuario(usuarioId: string, activo: boolean): Promise<ResultadoAccion> {
  try {
    const { usuario } = await exigir("usuarios.gestionar")
    if (usuarioId === usuario.id) return { ok: false, error: "No podés desactivarte a vos mismo." }
    const sb = await supabaseServer()
    const { error } = await sb.from("perfiles").update({ activo }).eq("id", usuarioId)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Cambia el rol de alguien del equipo (id del rol; la base no deja tocar dueños ni a uno mismo). */
export async function cambiarRolUsuario(usuarioId: string, rol: string): Promise<ResultadoAccion> {
  if (!rol || rol.length > 40) return { ok: false, error: "Ese rol no existe." }
  try {
    await exigir("usuarios.gestionar")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("cambiar_rol_usuario", { p_usuario: usuarioId, p_rol: rol })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Ingreso con QR ----------
export async function cambiarEstadoQR(activo: boolean): Promise<ResultadoAccion> {
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const sede = await sedeActual(sb)
    if (!sede) return { ok: false, error: ERRORES.ELEGI_SEDE }
    const { error } = await sb.from("sedes").update({ qr_activo: activo }).eq("id", sede)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Cartel impreso (QR fijo) o pantalla con QR que cambia cada 30 s. Solo el dueño. */
export async function cambiarModoQR(modo: "fijo" | "pantalla"): Promise<ResultadoAccion> {
  if (modo !== "fijo" && modo !== "pantalla") return { ok: false, error: "Modo inválido." }
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const sede = await sedeActual(sb)
    if (!sede) return { ok: false, error: ERRORES.ELEGI_SEDE }
    const { error } = await sb.from("sedes").update({ qr_modo: modo }).eq("id", sede)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export type PantallaQR = { svg: string; restan: number; modo: "fijo" | "pantalla"; activo: boolean }

/** QR vigente para la pantalla del gimnasio (cualquier usuario del personal). */
export async function pantallaQR(): Promise<ResultadoAccion<PantallaQR>> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("qr_codigo_pantalla")
    if (error || !data) return { ok: false, error: error ? traducir(error) : "No se pudo generar el QR." }
    const d = data as { token: string; codigo: string; restan: number; modo: "fijo" | "pantalla"; activo: boolean }
    const url = `${await urlIngreso(d.token)}?c=${d.codigo}`
    return { ok: true, data: { svg: await qrSvg(url), restan: Number(d.restan), modo: d.modo, activo: d.activo } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function regenerarQR(): Promise<ResultadoAccion> {
  const sb = await supabaseServer()
  const { error } = await sb.rpc("qr_regenerar")
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

// ---------- Planes, descuentos, marca, reglas y mensajes ----------
/** Dueño: mensajes de WhatsApp del gimnasio. Vacío = texto por defecto. */
export async function guardarMensajesWhatsApp(datos: unknown): Promise<ResultadoAccion> {
  const r = mensajesWhatsAppSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.from("gyms").update({ msg_por_vencer: r.data.msgPorVencer || null, msg_vencida: r.data.msgVencida || null }).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Dueño: color y frase de bienvenida de la app del socio. Vacío = sin personalizar. */
export async function guardarMarca(datos: unknown): Promise<ResultadoAccion> {
  const r = marcaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.from("gyms").update({ color_acento: r.data.colorAcento || null, msg_bienvenida: r.data.msgBienvenida || null }).eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function guardarReglas(datos: unknown): Promise<ResultadoAccion> {
  const r = reglasSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb
      .from("gyms")
      .update({
        venc_tipo: r.data.vencTipo,
        venc_dias: r.data.vencDias,
        venc_dia: r.data.vencDia,
        dias_gracia: r.data.diasGracia,
        dias_inactividad: r.data.diasInactividad,
        exigir_apto: r.data.exigirApto,
      })
      .eq("id", gym.id)
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function guardarPlan(datos: unknown, id?: string): Promise<ResultadoAccion> {
  const r = planSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const fila = {
      nombre: r.data.nombre,
      tipo: r.data.tipo,
      precio: r.data.precio,
      duracion_dias: r.data.tipo === "mensual" ? 30 : (r.data.duracionDias ?? null),
      cantidad_clases: r.data.cantidadClases ?? null,
    }
    const { error } = id ? await sb.from("planes").update(fila).eq("id", id) : await sb.from("planes").insert({ ...fila, gym_id: gym.id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function guardarDescuento(datos: unknown, id?: string): Promise<ResultadoAccion> {
  const r = descuentoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const fila = { nombre: r.data.nombre, tipo: r.data.tipo, valor: r.data.valor, planes: r.data.planes, desde: r.data.desde || null, hasta: r.data.hasta || null }
    const { error } = id ? await sb.from("descuentos").update(fila).eq("id", id) : await sb.from("descuentos").insert({ ...fila, gym_id: gym.id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function cambiarEstadoDescuento(id: string, activo: boolean): Promise<ResultadoAccion> {
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { data, error } = await sb.from("descuentos").update({ activo }).eq("id", id).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: ERRORES.SIN_PERMISO }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function cambiarEstadoPlan(id: string, activo: boolean): Promise<ResultadoAccion> {
  const sb = await supabaseServer()
  const { error } = await sb.from("planes").update({ activo }).eq("id", id)
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

export async function guardarMeta(datos: unknown): Promise<ResultadoAccion> {
  const r = metaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("guardar_meta", { p_ingresos: r.data.ingresos as number, p_altas: r.data.altas as number })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Personalizar inicio: las preferencias de quien lo usa (null = volver a como viene). */
export async function guardarInicio(datos: unknown): Promise<ResultadoAccion> {
  const r = inicioSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("guardar_inicio", { p_orden: (r.data?.orden ?? null) as string[], p_ocultas: (r.data?.ocultas ?? null) as string[] })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}
