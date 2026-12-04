"use server"
/**
 * Acciones del servidor (mutaciones). Validan con zod, escriben en Supabase con la
 * sesión del usuario y refrescan las pantallas. Las reglas de negocio de dinero y
 * stock (caja abierta, permisos, auditoría) viven en funciones de la base, así que
 * no se pueden saltear llamando a la API directamente.
 */
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { after } from "next/server"
import { avisarLugaresDeEspera } from "@/lib/avisos-push"
import type { z } from "zod"
import { supabaseServer } from "@/lib/supabase/server"
import { getSesion } from "@/lib/data"
import { qrSvg, urlIngreso } from "@/lib/qr"
import { analizarArchivo, type AnalisisImportacion } from "@/lib/importar-socios"
import { armarAviso, emailConfigurado, enviarEmail } from "@/lib/email"
import { armarMensaje, PLANTILLA_POR_VENCER } from "@/lib/whatsapp"
import { crearPreferencia, desconectarCuenta, mpConfigurado } from "@/lib/mercadopago"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { puede, type Permiso } from "@/lib/permissions"
import {
  ajusteStockSchema,
  importacionSchema,
  aumentoSchema,
  horarioClaseSchema,
  anulacionSchema,
  aperturaCajaSchema,
  cierreCajaSchema,
  cobroSchema,
  contrasenaSchema,
  ejercicioBibliotecaSchema,
  gimnasioSchema,
  loginSchema,
  marcaSchema,
  mensajesWhatsAppSchema,
  movimientoSchema,
  planSchema,
  productoSchema,
  reglasSchema,
  rutinaSchema,
  congelarSchema,
  descuentoSchema,
  tareaSchema,
  medicionSchema,
  socioSchema,
  ventaSchema,
  type ResultadoAccion,
} from "@/lib/schemas"

// ---------- Utilidades ----------
const ERRORES: Record<string, string> = {
  SIN_SESION: "Tu sesión venció. Volvé a ingresar.",
  GIMNASIO_SUSPENDIDO: "El acceso de tu gimnasio está suspendido.",
  ELEGI_SEDE: "Elegí una sede arriba (no “Todas”) para hacer esto.",
  MP_SIN_CONECTAR: "Conectá Mercado Pago en Configuración para generar links de pago.",
  PAGO_ONLINE_INVALIDO: "No se puede generar el link para ese plan.",
  SEDE_INVALIDA: "Revisá los datos de la sede.",
  SEDE_INEXISTENTE: "Esa sede no existe.",
  SOCIO_ANONIMIZADO: "Los datos de este socio ya fueron borrados.",
  CONFIRMACION_INVALIDA: "Escribí BORRAR para confirmar.",
  IMPORTACION_INVALIDA: "Hay datos inválidos en el archivo.",
  AUMENTO_INVALIDO: "Revisá los datos del aumento.",
  CLASE_INVALIDA: "Revisá los datos de la clase.",
  CLASE_INEXISTENTE: "Esa clase ya no existe.",
  CLASE_COMPLETA: "La clase está completa.",
  YA_RESERVADA: "Ese socio ya está anotado en la clase.",
  RESERVA_FUERA_DE_FECHA: "No se puede reservar esa clase.",
  RESERVA_SIN_CUOTA: "El socio no tiene la cuota al día.",
  RESERVA_LIMITE: "El socio ya tiene 7 clases reservadas.",
  RESERVA_INEXISTENTE: "Esa reserva ya no existe.",
  AUMENTO_INEXISTENTE: "Ese aumento ya no está pendiente.",
  SIN_CAJA: "No tenés una caja abierta. Abrí la caja antes de cobrar.",
  CAJA_YA_ABIERTA: "Ya tenés una caja abierta.",
  CAJA_INEXISTENTE: "La caja ya está cerrada o no existe.",
  SIN_PERMISO: "No tenés permiso para hacer esto.",
  SIN_STOCK: "No hay stock suficiente",
  SOCIO_INEXISTENTE: "No encontramos al socio.",
  PLAN_INEXISTENTE: "El plan no existe o está desactivado.",
  PRODUCTO_INEXISTENTE: "El producto no existe o está desactivado.",
  YA_ANULADO: "Ese movimiento ya estaba anulado.",
  RUTINA_INEXISTENTE: "La rutina no existe o está archivada.",
  ANULAR_ANTES_EL_ULTIMO_COBRO: "Ese socio tiene un cobro posterior. Anulá primero el último cobro y después este.",
  YA_TIENE_GIMNASIO: "Tu usuario ya pertenece a un gimnasio.",
  CUOTA_SOLO_POR_COBRO: "El vencimiento cambia solo al cobrar. Pedile al dueño si hay que corregirlo.",
  STOCK_SOLO_POR_MOVIMIENTO: "El stock se modifica con un movimiento de stock.",
  MONTO_INVALIDO: "El monto tiene que ser mayor a cero.",
  SOCIO_INACTIVO: "El socio está dado de baja.",
  DESCUENTO_NO_APLICA: "Ese descuento no se puede usar para este plan hoy (revisá su vigencia y planes).",
  DESCUENTO_INEXISTENTE: "Ese descuento no existe.",
  USUARIO_INEXISTENTE: "Esa persona no es del equipo.",
  CONGELAR_DIAS: "Se puede congelar de 1 a 90 días.",
  CONGELAR_FECHA: "El congelamiento puede empezar hoy o en los próximos 30 días.",
  CONGELAR_SIN_VENCIMIENTO: "Solo se congelan las cuotas con vencimiento (no los packs ni el pago por clase).",
  CONGELAR_VENCIDA: "La cuota tiene que estar vigente el día que empieza el congelamiento. Cobrala primero.",
  YA_CONGELADO: "El socio ya tiene un congelamiento vigente o programado.",
  NO_CONGELADO: "El socio no tiene un congelamiento vigente.",
  CONGELAR_SOLO_POR_FUNCION: "El congelamiento se cambia desde la ficha del socio.",
}

function traducir(error: { message?: string; code?: string; details?: string | null } | null | undefined): string {
  if (!error) return "Algo salió mal. Probá de nuevo."
  const msg = error.message ?? ""
  if (error.code === "23505") {
    if (msg.includes("dni")) return "Ya hay un socio con ese DNI."
    return "Ese dato ya existe."
  }
  if (error.code === "42501") return ERRORES.SIN_PERMISO
  if ((msg.includes("RUTINA_INVALIDA") || msg.includes("EJERCICIO_INVALIDO") || msg.includes("IMPORTACION_INVALIDA") || msg.includes("AUMENTO_INVALIDO") || msg.includes("CLASE_INVALIDA") || msg.includes("RESERVA_") || msg.includes("SEDE_INVALIDA") || msg.includes("ELEGI_SEDE") || msg.includes("PAGO_ONLINE_INVALIDO")) && error.details) return error.details
  const clave = Object.keys(ERRORES).find((k) => msg.includes(k))
  if (clave === "SIN_STOCK" && error.details) return `${ERRORES.SIN_STOCK} de ${error.details}.`
  return clave ? ERRORES[clave] : "Algo salió mal. Probá de nuevo."
}

function invalido<T extends z.ZodType>(r: z.ZodSafeParseResult<z.output<T>>): ResultadoAccion<never> | null {
  return r.success ? null : { ok: false, error: r.error.issues[0]?.message ?? "Revisá los datos ingresados." }
}

async function exigir(permiso: Permiso) {
  const sesion = await getSesion()
  if (!puede(sesion.usuario.rol, permiso)) throw new Error("SIN_PERMISO")
  return sesion
}

function refrescar() {
  revalidatePath("/", "layout")
}

async function origen() {
  const h = await headers()
  return h.get("origin") ?? `http://${h.get("host") ?? "localhost:3000"}`
}

// ---------- Autenticación ----------
export async function iniciarSesion(datos: unknown, volver = "/"): Promise<ResultadoAccion> {
  const r = loginSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.auth.signInWithPassword(r.data)
  if (error) return { ok: false, error: "El email o la contraseña no son correctos." }
  await sb.rpc("registrar_acceso")
  redirect(volver.startsWith("/") && !volver.startsWith("//") ? volver : "/")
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

// ---------- Socios ----------
export async function guardarSocio(datos: unknown, id?: string): Promise<ResultadoAccion<{ id: string }>> {
  const r = socioSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const { gym } = await getSesion()
  const sb = await supabaseServer()
  const fila = {
    nombre: r.data.nombre,
    apellido: r.data.apellido,
    dni: r.data.dni,
    telefono: r.data.telefono,
    email: r.data.email,
    fecha_alta: r.data.fechaAlta,
    plan_id: r.data.planId,
    observaciones: r.data.observaciones,
    descuento_id: r.data.descuentoId,
    fecha_nacimiento: r.data.fechaNacimiento || null,
  }
  const res = id
    ? await sb.from("socios").update(fila).eq("id", id).select("id").single()
    : await sb.from("socios").insert({ ...fila, gym_id: gym.id }).select("id").single()
  if (res.error) return { ok: false, error: traducir(res.error) }
  refrescar()
  return { ok: true, data: { id: res.data.id } }
}

export async function cambiarEstadoSocio(id: string, activo: boolean): Promise<ResultadoAccion> {
  const sb = await supabaseServer()
  const { error } = await sb.from("socios").update({ activo }).eq("id", id)
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

// ---------- Cobros y asistencias ----------
export async function registrarCobro(datos: unknown): Promise<ResultadoAccion<{ vencimientoHasta: string | null }>> {
  const r = cobroSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("cobrar", {
    p_socio: r.data.socioId,
    p_plan: r.data.planId,
    p_monto: r.data.monto,
    p_medio: r.data.medio,
    p_descuento: r.data.descuentoId ?? undefined,
  })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  const venc = (data as { vencimiento_hasta: string | null } | null)?.vencimiento_hasta ?? null
  return { ok: true, data: { vencimientoHasta: venc } }
}

export async function registrarAsistencia(socioId: string): Promise<ResultadoAccion> {
  if (!socioId) return { ok: false, error: "Elegí un socio." }
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_asistencia", { p_socio: socioId })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

// ---------- Ventas e inventario ----------
export async function registrarVenta(datos: unknown): Promise<ResultadoAccion> {
  const r = ventaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("vender", { p_items: r.data.items, p_medio: r.data.medio })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

export async function guardarProducto(datos: unknown, id?: string): Promise<ResultadoAccion> {
  const r = productoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await exigir("productos.editar")
    const sb = await supabaseServer()
    const fila = {
      nombre: r.data.nombre,
      categoria: r.data.categoria,
      costo: r.data.costo,
      precio: r.data.precio,
      stock_minimo: r.data.stockMinimo,
      visible_socios: r.data.visibleSocios,
      ubicacion: r.data.ubicacion,
    }
    if (id) {
      const { error } = await sb.from("productos").update(fila).eq("id", id)
      if (error) return { ok: false, error: traducir(error) }
    } else {
      const { data, error } = await sb.from("productos").insert({ ...fila, gym_id: gym.id, stock: 0 }).select("id").single()
      if (error) return { ok: false, error: traducir(error) }
      if (r.data.stock > 0) {
        const { error: e2 } = await sb.rpc("ajustar_stock", { p_producto: data.id, p_tipo: "entrada", p_cantidad: r.data.stock, p_nota: "Stock inicial" })
        if (e2) return { ok: false, error: traducir(e2) }
      }
    }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function ajustarStock(datos: unknown): Promise<ResultadoAccion> {
  const r = ajusteStockSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("ajustar_stock", {
    p_producto: r.data.productoId,
    p_tipo: r.data.tipo,
    p_cantidad: r.data.cantidad,
    p_nota: r.data.nota,
  })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

// ---------- Caja ----------
export async function abrirCaja(datos: unknown): Promise<ResultadoAccion> {
  const r = aperturaCajaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("abrir_caja", { p_monto_inicial: r.data.montoInicial, p_observaciones: r.data.observaciones ?? "" })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

export async function cerrarCaja(datos: unknown): Promise<ResultadoAccion<{ diferencia: number }>> {
  const r = cierreCajaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("cerrar_caja", {
    p_caja: r.data.cajaId,
    p_monto_contado: r.data.montoContado,
    p_observaciones: r.data.observaciones ?? "",
  })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true, data: { diferencia: Number(data) } }
}

export async function registrarMovimiento(datos: unknown): Promise<ResultadoAccion> {
  const r = movimientoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_movimiento", {
    p_tipo: r.data.tipo,
    p_categoria: r.data.categoria,
    p_monto: r.data.monto,
    p_medio: r.data.medio,
    p_descripcion: r.data.descripcion,
    p_sin_caja: r.data.sinCaja,
  })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

export async function anularMovimiento(datos: unknown): Promise<ResultadoAccion> {
  const r = anulacionSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const sb = await supabaseServer()
  const { error } = await sb.rpc("anular_movimiento", { p_movimiento: r.data.movimientoId, p_motivo: r.data.motivo })
  if (error) return { ok: false, error: traducir(error) }
  refrescar()
  return { ok: true }
}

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

/** Dueño y recepción: borra el PIN del perfil del socio (y cierra su sesión en los celulares). */
// ---------- Mercado Pago ----------
export type LinkPago = { link: string; monto: number; montoLista: number; descuento: string | null; socio: string; telefono: string; venceEn: string }

/** Link de pago de Mercado Pago por el plan elegido (reusa uno pendiente y vigente si ya existe). */
export async function crearLinkPago(socioId: string, planId: string): Promise<ResultadoAccion<LinkPago>> {
  try {
    const { gym } = await getSesion()
    if (!mpConfigurado()) return { ok: false, error: "Mercado Pago todavía no está configurado en el servidor." }
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("crear_pago_online", { p_socio: socioId, p_plan: planId })
    if (error || !data) return { ok: false, error: error ? traducir(error) : "No se pudo generar el link." }
    const p = data as { id: string; link: string | null; monto: number; monto_lista: number; descuento: string | null; vence_en: string; titulo: string; socio: string; email: string | null; telefono: string }
    let link = p.link
    if (!link) {
      const pref = await crearPreferencia(gym.id, { id: p.id, titulo: p.titulo, monto: Number(p.monto), venceEn: p.vence_en, email: p.email, gimnasio: gym.nombre }, process.env.NEXT_PUBLIC_SITE_URL ?? (await origen()))
      await supabaseAdmin().rpc("guardar_link_pago_online", { p_id: p.id, p_preference: pref.id, p_link: pref.link })
      link = pref.link
    }
    refrescar()
    return { ok: true, data: { link, monto: Number(p.monto), montoLista: Number(p.monto_lista), descuento: p.descuento, socio: p.socio, telefono: p.telefono, venceEn: p.vence_en } }
  } catch (e) {
    const m = (e as Error).message ?? ""
    return { ok: false, error: m.startsWith("MP_") ? "Mercado Pago no respondió. Probá de nuevo en un momento o reconectá la cuenta." : traducir(e as Error) }
  }
}

export async function desconectarMercadoPago(): Promise<ResultadoAccion> {
  try {
    const { gym } = await exigir("configuracion.ver")
    await desconectarCuenta(gym.id)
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

// ---------- Clases con cupo ----------
export async function guardarHorarioClase(datos: unknown, id?: string): Promise<ResultadoAccion> {
  const r = horarioClaseSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("configuracion.ver")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("guardar_horario_clase", {
      p_horario: { id: id ?? "", actividad: r.data.actividad, instructor: r.data.instructor, dia_semana: r.data.diaSemana, hora: r.data.hora, duracion_min: r.data.duracionMin, cupo: r.data.cupo },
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

// ---------- Importar socios desde Excel (solo el dueño) ----------
const IMPORTAR_MAX_BYTES = 3 * 1024 * 1024

/** Lee el archivo y devuelve la vista previa: qué filas se importan, cuáles ya existen y cuáles tienen errores. */
export async function analizarImportacion(formData: FormData): Promise<ResultadoAccion<AnalisisImportacion>> {
  const archivo = formData.get("archivo")
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Elegí un archivo." }
  if (archivo.size > IMPORTAR_MAX_BYTES) return { ok: false, error: "El archivo pesa más de 3 MB." }
  try {
    await exigir("socios.importar")
    const sb = await supabaseServer()
    const [planes, dnis] = await Promise.all([
      sb.from("planes").select("id, nombre").eq("activo", true),
      sb.from("socios").select("dni").range(0, 99999),
    ])
    const r = await analizarArchivo(archivo.name, await archivo.arrayBuffer(), new Set((dnis.data ?? []).map((s) => s.dni)), planes.data ?? [])
    if ("error" in r) return { ok: false, error: r.error }
    return { ok: true, data: r }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

/** Importa las filas válidas de la vista previa. La base vuelve a validar todo y saltea los DNI que ya existen. */
export async function confirmarImportacion(datos: unknown, planPorDefecto: string | null): Promise<ResultadoAccion<{ creados: number; existentes: number }>> {
  const r = importacionSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("socios.importar")
    const sb = await supabaseServer()
    const filas = r.data.map((f) => ({
      nombre: f.nombre,
      apellido: f.apellido,
      dni: f.dni,
      telefono: f.telefono,
      email: f.email,
      observaciones: f.observaciones,
      fecha_alta: f.fechaAlta,
      vencimiento: f.vencimiento,
      fecha_nacimiento: f.fechaNacimiento,
      plan_id: f.planId ?? planPorDefecto,
    }))
    const { data, error } = await sb.rpc("importar_socios", { p_filas: filas })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: data as unknown as { creados: number; existentes: number } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

/** Borra los datos personales de un socio a pedido suyo (Ley 25.326). Solo el dueño; irreversible. */
export async function borrarDatosSocio(socioId: string, confirmacion: string): Promise<ResultadoAccion> {
  try {
    await exigir("socios.eliminar")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("socio_anonimizar", { p_socio: socioId, p_confirmacion: confirmacion })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Código de alta (6 números, 48 h) para que el socio elija su PIN. Si ya tenía PIN, se lo restablece. */
export async function generarCodigoApp(socioId: string): Promise<ResultadoAccion<{ codigo: string }>> {
  let codigo: string
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("socio_codigo_alta", { p_socio: socioId })
    if (error || !data) return { ok: false, error: error ? traducir(error) : "No se pudo generar el código." }
    codigo = data
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true, data: { codigo } }
}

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

// ---------- Avisos de cuota por WhatsApp ----------
/** Deja registrado que se avisó a un socio (el mensaje se abre en WhatsApp desde el navegador). */
export async function registrarAviso(socioId: string, tipo: "por_vencer" | "vencida"): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("registrar_aviso", { p_socio: socioId, p_tipo: tipo })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Tareas del equipo ----------
export async function crearTarea(datos: unknown): Promise<ResultadoAccion> {
  const r = tareaSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym } = await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.from("tareas").insert({ gym_id: gym.id, texto: r.data.texto, para: r.data.para || null, asignada_a: r.data.asignadaA ?? null, socio_id: r.data.socioId ?? null })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function marcarTarea(id: string, hecha: boolean): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.from("tareas").update({ hecha_en: hecha ? new Date().toISOString() : null }).eq("id", id).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: "Esa tarea ya no existe." }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function borrarTarea(id: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.from("tareas").delete().eq("id", id).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: "Solo quien la creó o el dueño pueden borrarla." }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Mediciones corporales ----------
export async function guardarMedicion(socioId: string, datos: unknown): Promise<ResultadoAccion> {
  const r = medicionSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    const { gym, usuario } = await getSesion()
    const sb = await supabaseServer()
    const { fecha, notas, ...valores } = r.data
    const { error } = await sb.from("mediciones").insert({ gym_id: gym.id, socio_id: socioId, fecha, notas, ...valores, origen: "personal", cargada_por: usuario.id })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

export async function borrarMedicion(id: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { data, error } = await sb.from("mediciones").delete().eq("id", id).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: "Solo la puede borrar quien la cargó o el dueño." }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

// ---------- Congelar la cuota ----------
/** Pausa la cuota N días: el vencimiento se corre esos días. */
export async function congelarCuota(datos: unknown): Promise<ResultadoAccion> {
  const r = congelarSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("congelar_cuota", { p_socio: r.data.socioId, p_desde: r.data.desde, p_dias: r.data.dias, p_motivo: r.data.motivo })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Termina antes (o cancela) el congelamiento y descuenta los días que no se usaron. */
export async function terminarCongelamiento(socioId: string): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("terminar_congelamiento", { p_socio: socioId })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Deja registrado que se contactó a un socio en riesgo de irse (por WhatsApp o en persona). */
export async function registrarContactoRiesgo(socioId: string, canal: "whatsapp" | "otro"): Promise<ResultadoAccion> {
  try {
    await getSesion()
    const sb = await supabaseServer()
    const { error } = await sb.rpc("registrar_contacto_riesgo", { p_socio: socioId, p_canal: canal })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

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
