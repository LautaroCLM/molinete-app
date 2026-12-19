"use server"
/** Acciones: socios (búsqueda rápida, alta y edición, importación, avisos, tareas, mediciones y congelamiento). */
import { supabaseServer } from "@/lib/supabase/server"
import { buscarSociosIndice, getIndiceOffline, getSesion, getSocioIndice, type IndiceOffline, type SocioIndice } from "@/lib/data"
import { analizarArchivo, type AnalisisImportacion } from "@/lib/importar-socios"
import { importacionSchema, congelarSchema, tareaSchema, medicionSchema, socioSchema, aptoSchema, masivoSchema, type ResultadoAccion } from "@/lib/schemas"
import { traducir, invalido, exigir, refrescar } from "./comun"

// ---------- Búsqueda rápida de socios (lectura) ----------
// Acciones de solo lectura: el navegador las llama mientras se escribe en Ctrl+K, llegada y cobro.
export async function buscarSocios(consulta: string, limite = 8): Promise<SocioIndice[]> {
  if (typeof consulta !== "string") return []
  try {
    return await buscarSociosIndice(consulta, Math.min(Math.max(limite, 1), 20))
  } catch {
    return []
  }
}

/** Copia de los socios para buscarlos y ver su estado sin conexión (la guarda la computadora de recepción). */
export async function indiceSociosOffline(): Promise<IndiceOffline | null> {
  try {
    return await getIndiceOffline()
  } catch {
    return null
  }
}

export async function socioParaAccion(id: string): Promise<SocioIndice | null> {
  if (typeof id !== "string") return null
  try {
    return await getSocioIndice(id)
  } catch {
    return null
  }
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
    emergencia_nombre: r.data.emergenciaNombre,
    emergencia_telefono: r.data.emergenciaTelefono,
    apto_vence: r.data.aptoVence || null,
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
      emergencia_nombre: f.emergenciaNombre,
      emergencia_telefono: f.emergenciaTelefono,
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

/** Ficha del socio: actualizar el vencimiento del apto físico (vacío = sacarlo). */
export async function guardarApto(datos: unknown): Promise<ResultadoAccion> {
  const r = aptoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("socios.editar")
    const sb = await supabaseServer()
    const { data, error } = await sb.from("socios").update({ apto_vence: r.data.vence || null }).eq("id", r.data.socioId).is("anonimizado_en", null).select("id")
    if (error) return { ok: false, error: traducir(error) }
    if (!data?.length) return { ok: false, error: "No se encontró al socio." }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}

/** Lista de Socios: cambiar el plan, dar de baja o reactivar a varios a la vez. Devuelve cuántos cambiaron. */
export async function accionMasivaSocios(datos: unknown): Promise<ResultadoAccion<{ cambiados: number }>> {
  const r = masivoSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("socios.editar")
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("socios_masivo", { p_socios: r.data.ids, p_accion: r.data.accion, p_plan: r.data.planId as string })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { cambiados: data ?? 0 } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}
