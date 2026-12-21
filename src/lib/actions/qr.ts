"use server"
/**
 * Ingreso con QR (público, sin login). Llama a las funciones públicas de la base
 * y traduce la respuesta a lo que se muestra en el celular del socio:
 * nombre de pila y estado de la cuota. Con el PIN del socio (perfil) devuelve además sus datos enmascarados, asistencias y pagos sin montos.
 */
import { createHmac } from "node:crypto"
import { format, parseISO } from "date-fns"
import { supabaseServer } from "@/lib/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { crearPreferencia } from "@/lib/mercadopago"
import { clavePublicaPush } from "@/lib/push"
import { avisarLugaresDeEspera } from "@/lib/avisos-push"
import type { TotalesProgreso } from "@/lib/domain/logros"
import { after } from "next/server"
import { headers } from "next/headers"
import { calcularEstado, congelamiento } from "@/lib/domain/cuota"
import { medicionSchema, rutinaSchema } from "@/lib/schemas"
import { CAMPOS_MEDICION, type Medicion } from "@/lib/domain/mediciones"
import { esMusculo } from "@/lib/catalogo-ejercicios"
import type { MusculoPropio } from "@/lib/musculos"
import { revalidatePath } from "next/cache"
import type { EstadoCuota, TipoPlan } from "@/types/domain"

export type ResultadoQR =
  | {
      ok: true
      dispositivo: string
      nombre: string
      estado: EstadoCuota
      titulo: string
      detalle: string
      recordatorio: string | null
      yaRegistrado: boolean
      hora: string
    }
  | { ok: false; codigo: string; mensaje: string; nombre?: string }

const MENSAJES: Record<string, string> = {
  QR_INVALIDO: "Este QR ya no funciona. Pedí el nuevo en recepción.",
  QR_INACTIVO: "El ingreso con QR está pausado. Avisá en recepción que llegaste.",
  QR_VENCIDO: "Este QR ya cambió. Escaneá de nuevo el que está en la pantalla del gimnasio.",
  NO_ENCONTRADO: "No encontramos ese DNI. Revisalo o, si es tu primera vez, registrate.",
  YA_REGISTRADO: "Ese DNI ya está registrado en el gimnasio. Volvé e ingresá con tu DNI.",
  DATOS_INVALIDOS: "Completá tu nombre y tu apellido.",
  EMERGENCIA_INVALIDA: "Revisá el contacto de emergencia: nombre y celular con código de área (o dejalo vacío).",
  TELEFONO_INVALIDO: "Revisá el celular: con código de área, sin el 0 ni el 15 (por ejemplo 1123456789).",
  EMAIL_INVALIDO: "El email no parece válido.",
  DEMASIADAS_ALTAS: "Ya se hicieron varios registros desde este celular. Pedí ayuda en recepción.",
  DEMASIADOS_INTENTOS: "Hubo demasiados intentos. Esperá unos minutos o avisá en recepción.",
  DISPOSITIVO_DESCONOCIDO: "Necesitamos tu DNI de nuevo.",
  INACTIVO: "Tu cuenta no está activa. Pasá por recepción.",
  SIN_PIN: "Todavía no elegiste un PIN.",
  YA_TIENE_PIN: "Ya elegiste un PIN. Ingresalo para entrar.",
  PIN_INVALIDO: "El PIN son 4 números.",
  CODIGO_INVALIDO: "El código son 6 números.",
  CLASE_INEXISTENTE: "Esa clase ya no está disponible.",
  CLASE_COMPLETA: "La clase se completó. Probá con otro horario.",
  YA_RESERVADA: "Ya tenés reservada esta clase.",
  RESERVA_INEXISTENTE: "No tenías reservada esta clase.",
  MP_SIN_CONECTAR: "Tu gimnasio todavía no acepta pagos con Mercado Pago. Pagá en recepción.",
  SIN_PLAN: "Todavía no tenés un plan asignado. Pasá por recepción.",
  PLAN_INEXISTENTE: "Tu plan ya no está disponible. Consultá en recepción.",
  CANCELACION_TARDE: "Falta menos de una hora: ya no se puede cancelar desde la app. Avisá en recepción.",
  SIN_CODIGO: "Para elegir tu PIN necesitás un código. Pedilo en recepción (vale 48 horas).",
  CODIGO_INCORRECTO: "El código no es correcto. Revisalo.",
  CODIGO_BLOQUEADO: "Hubo demasiados intentos con ese código. Pedí uno nuevo en recepción.",
  CLASE_CON_LUGAR: "Se liberó un lugar: ya podés reservarla.",
  YA_EN_ESPERA: "Ya estás en la lista de espera de esta clase.",
  ESPERA_LIMITE: "Podés estar en hasta 5 listas de espera a la vez.",
  NO_EN_ESPERA: "No estabas en la lista de espera.",
}

interface Crudo {
  ok: boolean
  error?: string
  dispositivo?: string
  nombre?: string
  plan_tipo?: TipoPlan | null
  vencimiento?: string | null
  clases_restantes?: number | null
  dias_gracia?: number
  ya_registrado?: boolean
  hora?: string
}

/** Estado de la cuota con las frases que ve el socio. */
function describirCuota(r: Pick<Crudo, "plan_tipo" | "vencimiento" | "clases_restantes" | "dias_gracia">) {
  const { estado, resumen, dias } = calcularEstado(
    { activo: true, vencimiento: r.vencimiento ?? null, clasesRestantes: r.clases_restantes ?? null },
    r.plan_tipo ? { tipo: r.plan_tipo } : undefined,
    { diasGracia: r.dias_gracia ?? 0 },
  )
  let titulo = "Al día"
  let detalle = resumen
  let recordatorio: string | null = null
  // Recién registrado desde el QR (o sin plan): todavía no eligió plan ni pagó.
  if (!r.plan_tipo && !r.vencimiento) return { estado, titulo: "Falta tu plan", detalle: "Todavía no tenés un plan.", recordatorio: "Pasá por recepción para elegir tu plan y pagar la cuota." }

  if (estado === "al_dia") {
    titulo = "Al día"
    detalle = r.plan_tipo === "paquete" ? resumen : `Te quedan ${dias} días de cuota.`
  } else if (estado === "por_vencer") {
    titulo = "Por vencer"
    detalle = r.plan_tipo === "paquete" ? resumen : `${resumen}.`
    recordatorio = "Podés renovarla en recepción."
  } else if (estado === "en_gracia" || estado === "vencido") {
    titulo = "Cuota vencida"
    detalle = r.plan_tipo === "paquete" ? "No te quedan clases." : `${resumen}.`
    recordatorio = "Pasá por recepción para renovarla."
  } else if (estado === "por_clase") {
    titulo = "Clase suelta"
    detalle = "Pagás por clase."
    recordatorio = "Acordate de abonar en recepción."
  }
  return { estado, titulo, detalle, recordatorio }
}

function traducir(r: Crudo | null): ResultadoQR {
  if (!r || !r.ok) {
    const codigo = r?.error ?? "ERROR"
    return { ok: false, codigo, mensaje: MENSAJES[codigo] ?? "No pudimos registrar tu ingreso. Avisá en recepción.", nombre: r?.nombre }
  }
  const nombre = r.nombre ?? ""
  const { estado, titulo, detalle, recordatorio } = describirCuota(r)

  return {
    ok: true,
    dispositivo: r.dispositivo ?? "",
    nombre,
    estado,
    titulo,
    detalle,
    recordatorio,
    yaRegistrado: !!r.ya_registrado,
    hora: r.hora ? format(parseISO(r.hora), "HH:mm") : "",
  }
}

/** Código del QR rotativo (viene en la URL de la pantalla del gimnasio); en modo cartel fijo no hace falta. */
const codigoQR = (c?: string | null) => (c && /^[0-9a-f]{10}$/.test(c) ? c : undefined)

/**
 * Origen del pedido para frenar a quien prueba DNIs: hash de la IP (nunca la IP en claro).
 * En Vercel, x-real-ip / x-forwarded-for los pone la plataforma. IPv6 se agrupa por /64 (una conexión
 * hogareña tiene miles de direcciones). Con la clave secreta como sal el hash no se puede revertir.
 */
async function origenDelPedido(): Promise<string | undefined> {
  const h = await headers()
  const ip = (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "").trim()
  if (!ip) return undefined
  const clave = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "molinete").update(clave).digest("hex").slice(0, 32)
}

export async function ingresarConDni(token: string, dni: string, codigo?: string | null): Promise<ResultadoQR> {
  const limpio = dni.replace(/\D/g, "")
  if (limpio.length < 7 || limpio.length > 8) return { ok: false, codigo: "DNI", mensaje: "Ingresá tu DNI sin puntos (7 u 8 números)." }
  // Solo el servidor puede vincular (sabe la IP); la base frena por origen y, de respaldo, por gimnasio.
  const { data, error } = await supabaseAdmin().rpc("qr_vincular", { p_token: token, p_dni: limpio, p_codigo: codigoQR(codigo), p_origen: await origenDelPedido() })
  if (error) return traducir(null)
  revalidatePath("/", "layout")
  return traducir(data as unknown as Crudo)
}

/** Socio nuevo: se registra desde el QR (queda sin plan hasta que recepción le cobre) y registra su ingreso. */
export async function registrarSocioQR(
  token: string,
  datos: {
    nombre: string
    apellido: string
    dni: string
    telefono: string
    email: string
    pin: string
    aceptaPrivacidad: boolean
    emergenciaNombre?: string
    emergenciaTelefono?: string
  },
  codigo?: string | null,
): Promise<ResultadoQR> {
  const dni = datos.dni.replace(/\D/g, "")
  if (datos.nombre.trim().length < 2 || datos.apellido.trim().length < 2) return { ok: false, codigo: "DATOS_INVALIDOS", mensaje: MENSAJES.DATOS_INVALIDOS }
  if (dni.length < 7 || dni.length > 8) return { ok: false, codigo: "DNI", mensaje: "Ingresá tu DNI sin puntos (7 u 8 números)." }
  if (!/^\d{4}$/.test(datos.pin)) return { ok: false, codigo: "PIN_INVALIDO", mensaje: MENSAJES.PIN_INVALIDO }
  if (!datos.aceptaPrivacidad) return { ok: false, codigo: "PRIVACIDAD", mensaje: "Para registrarte tenés que aceptar la política de privacidad." }
  const { data, error } = await supabaseAdmin().rpc("qr_registrar_socio", {
    p_token: token,
    p_nombre: datos.nombre,
    p_apellido: datos.apellido,
    p_dni: dni,
    p_telefono: datos.telefono,
    p_email: datos.email,
    p_pin: datos.pin,
    p_codigo: codigoQR(codigo),
    p_origen: await origenDelPedido(),
    p_emergencia_nombre: datos.emergenciaNombre ?? "",
    p_emergencia_telefono: datos.emergenciaTelefono ?? "",
  })
  if (error) return traducir(null)
  revalidatePath("/", "layout")
  return traducir(data as unknown as Crudo)
}

export async function ingresarConDispositivo(token: string, dispositivo: string, codigo?: string | null): Promise<ResultadoQR> {
  if (!/^[0-9a-f-]{36}$/i.test(dispositivo)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_ingresar", { p_token: token, p_dispositivo: dispositivo, p_codigo: codigoQR(codigo) })
  if (error) return traducir(null)
  revalidatePath("/", "layout")
  return traducir(data as unknown as Crudo)
}

export async function desvincularDispositivo(dispositivo: string) {
  if (!/^[0-9a-f-]{36}$/i.test(dispositivo)) return
  const sb = await supabaseServer()
  await sb.rpc("qr_desvincular", { p_dispositivo: dispositivo })
}

// ---------- Perfil del socio (con PIN) ----------
export interface RutinaPerfil {
  id: string
  nombre: string
  descripcion: string
  /** true si la armó el propio socio (privada); false si se la asignó el gimnasio. */
  propia: boolean
  /** true si es una rutina del gimnasio abierta a todos los socios (no se la asignaron a este en particular). */
  del_gimnasio: boolean
  /** Índice (desde 0) del día que le toca hoy, por rotación. */
  hoy: number
  dias: { nombre: string; ejercicios: { nombre: string; series: string; repeticiones: string; descanso: string; nota: string; video: string }[] }[]
}

export interface EntrenamientoResumen {
  fecha: string
  rutina: string
  dia: string
  series: number
  volumen: number
  records: number
}

export interface PerfilSocio {
  socioId: string
  nombre: string
  apellido: string
  plan: string | null
  estado: EstadoCuota
  titulo: string
  detalle: string
  recordatorio: string | null
  vencimiento: string | null
  /** "Congelada hasta el 20/12" o "Se congela del …": null si no hay congelamiento. */
  congelada: string | null
  /** Hoy es su cumpleaños (en la fecha del gimnasio). */
  cumpleHoy: boolean
  fechaAlta: string
  /** Fechas de las asistencias de los últimos 120 días. */
  asistencias: string[]
  /** Cuántas veces vino en los últimos 30 días. */
  ultimos30: number
  /** Rutinas asignadas (las más recientes primero). */
  rutinas: RutinaPerfil[]
  /** Últimos entrenamientos registrados. */
  entrenamientos: EntrenamientoResumen[]
  /** Cuántos entrenamientos registró en los últimos 30 días. */
  entrenamientos30: number
  /** Semanas seguidas (lunes a domingo) con al menos una asistencia. */
  rachaSemanas: number
  /** Músculo de los ejercicios propios del gimnasio (no están en el catálogo de la app). */
  bibliotecaMusculos: MusculoPropio[]
  /** Últimos pagos, sin montos. */
  pagos: { fecha: string; plan: string | null; hasta: string | null }[]
  dni: string | null
  telefono: string | null
  email: string | null
  /** Contacto de emergencia (nombre y vínculo, teléfono); null si no lo dejó. */
  emergencia: { nombre: string; telefono: string } | null
}

export type ResultadoPerfil =
  | { ok: true; perfil: PerfilSocio }
  | { ok: false; codigo: string; mensaje: string; restantes?: number; bloqueadoHasta?: string }

export type EstadoPerfil =
  | { ok: true; tienePin: boolean; bloqueadoHasta: string | null }
  | { ok: false; codigo: string; mensaje: string }

interface CrudoPerfil extends Crudo {
  socio_id?: string
  apellido?: string
  plan?: string | null
  fecha_alta?: string
  congelado_desde?: string | null
  congelado_hasta?: string | null
  cumple_hoy?: boolean
  asistencias?: string[]
  pagos?: { fecha: string; plan: string | null; hasta: string | null }[]
  rutinas?: RutinaPerfil[]
  entrenamientos?: EntrenamientoResumen[]
  entrenamientos_30?: number
  racha_semanas?: number
  biblioteca_musculos?: { nombre: string; musculo: string }[]
  dni?: string | null
  telefono?: string | null
  email?: string | null
  emergencia_nombre?: string | null
  emergencia_telefono?: string | null
  restantes?: number
  bloqueado_hasta?: string
  tiene_pin?: boolean
}

const esDispositivo = (d: string) => /^[0-9a-f-]{36}$/i.test(d)

function mensajeBloqueo(hasta?: string) {
  if (!hasta) return "Demasiados intentos. Probá de nuevo más tarde."
  const min = Math.max(1, Math.ceil((new Date(hasta).getTime() - Date.now()) / 60000))
  const espera = min >= 120 ? `${Math.ceil(min / 60)} horas` : min >= 60 ? "1 hora" : `${min} ${min === 1 ? "minuto" : "minutos"}`
  return `Demasiados intentos. Probá de nuevo en ${espera} o pedí en recepción que restablezcan tu PIN.`
}

function aPerfil(r: CrudoPerfil | null): ResultadoPerfil {
  if (!r || !r.ok) {
    const codigo = r?.error ?? "ERROR"
    let mensaje = MENSAJES[codigo] ?? "No pudimos abrir tu perfil. Avisá en recepción."
    if (codigo === "PIN_INCORRECTO") mensaje = `PIN incorrecto. Te quedan ${r?.restantes ?? 0} ${r?.restantes === 1 ? "intento" : "intentos"}.`
    if (codigo === "BLOQUEADO") mensaje = mensajeBloqueo(r?.bloqueado_hasta)
    return { ok: false, codigo, mensaje, restantes: r?.restantes, bloqueadoHasta: r?.bloqueado_hasta }
  }
  const { estado, titulo, detalle, recordatorio } = describirCuota(r)
  return {
    ok: true,
    perfil: {
      socioId: r.socio_id ?? "",
      nombre: r.nombre ?? "",
      apellido: r.apellido ?? "",
      plan: r.plan ?? null,
      estado,
      titulo,
      detalle,
      recordatorio,
      vencimiento: r.vencimiento ?? null,
      congelada: congelamiento({ congeladoDesde: r.congelado_desde, congeladoHasta: r.congelado_hasta })?.texto ?? null,
      cumpleHoy: r.cumple_hoy === true,
      fechaAlta: r.fecha_alta ?? "",
      asistencias: r.asistencias ?? [],
      ultimos30: (r.asistencias ?? []).filter((a) => new Date(a).getTime() >= Date.now() - 30 * 24 * 3600e3).length,
      pagos: r.pagos ?? [],
      rutinas: r.rutinas ?? [],
      entrenamientos: r.entrenamientos ?? [],
      entrenamientos30: r.entrenamientos_30 ?? 0,
      rachaSemanas: r.racha_semanas ?? 0,
      bibliotecaMusculos: (r.biblioteca_musculos ?? []).flatMap((b) => (esMusculo(b.musculo) ? [{ nombre: b.nombre, musculo: b.musculo }] : [])),
      dni: r.dni ?? null,
      telefono: r.telefono ?? null,
      email: r.email ?? null,
      emergencia: r.emergencia_telefono ? { nombre: r.emergencia_nombre ?? "", telefono: r.emergencia_telefono } : null,
    },
  }
}

/** ¿Ya eligió un PIN? ¿Está bloqueado? */
export async function estadoPerfil(token: string, dispositivo: string): Promise<EstadoPerfil> {
  if (!esDispositivo(dispositivo)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_perfil_estado", { p_token: token, p_dispositivo: dispositivo })
  const r = data as unknown as CrudoPerfil | null
  if (error || !r || !r.ok) {
    const codigo = r?.error ?? "ERROR"
    return { ok: false, codigo, mensaje: MENSAJES[codigo] ?? "No pudimos abrir tu perfil. Avisá en recepción." }
  }
  return { ok: true, tienePin: !!r.tiene_pin, bloqueadoHasta: r.bloqueado_hasta ?? null }
}

/** Primera vez: con el código de alta que le dio recepción, elige su PIN y entra. */
export async function crearPin(token: string, dispositivo: string, pin: string, codigo: string): Promise<ResultadoPerfil> {
  if (!esDispositivo(dispositivo)) return aPerfil({ ok: false, error: "DISPOSITIVO_DESCONOCIDO" })
  if (!/^\d{4}$/.test(pin)) return aPerfil({ ok: false, error: "PIN_INVALIDO" })
  if (!/^\d{6}$/.test(codigo)) return aPerfil({ ok: false, error: "CODIGO_INVALIDO" })
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_pin_crear", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_codigo: codigo })
  return aPerfil(error ? null : (data as unknown as CrudoPerfil))
}

/** Entra a su perfil con el PIN. */
export async function abrirPerfil(token: string, dispositivo: string, pin: string): Promise<ResultadoPerfil> {
  if (!esDispositivo(dispositivo)) return aPerfil({ ok: false, error: "DISPOSITIVO_DESCONOCIDO" })
  if (!/^\d{4}$/.test(pin)) return aPerfil({ ok: false, error: "PIN_INVALIDO" })
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_perfil", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  return aPerfil(error ? null : (data as unknown as CrudoPerfil))
}

// ---------- Registro de entrenamientos ----------
export interface HistorialEjercicio {
  fecha: string
  series: { peso: number | null; reps: number | null }[]
  mejorE1rm: number | null
  mejorPeso: number | null
}
/** Historial por ejercicio (clave: nombre en minúsculas): la última vez y las mejores marcas. */
export type Historial = Record<string, HistorialEjercicio>

export type ResultadoHistorial = { ok: true; historial: Historial } | { ok: false; codigo: string; mensaje: string }

export interface DatosEntrenamiento {
  clienteId: string
  rutinaId: string | null
  rutinaNombre: string
  diaNombre: string
  iniciadoEn: string
  ejercicios: { nombre: string; series: { peso: number | null; reps: number | null }[] }[]
}

export type ResultadoGuardado =
  | { ok: true; series: number; volumen: number; records: string[] }
  | { ok: false; codigo: string; mensaje: string }

const MSG_ENTRENO: Record<string, string> = {
  DATOS_INVALIDOS: "Revisá los pesos y las repeticiones: hay valores que no se pueden guardar.",
}

function falloEntreno(r: CrudoPerfil | null): { ok: false; codigo: string; mensaje: string } {
  const f = aPerfil(r ?? { ok: false, error: "ERROR" })
  const codigo = r?.error ?? "ERROR"
  if (!f.ok && MSG_ENTRENO[codigo]) return { ok: false, codigo, mensaje: MSG_ENTRENO[codigo] }
  return f.ok ? { ok: false, codigo, mensaje: "No pudimos guardar tu entrenamiento." } : { ok: false, codigo: f.codigo, mensaje: f.mensaje }
}

/** Trae la última vez y las mejores marcas de cada ejercicio (para precargar y detectar récords). */
export async function cargarHistorial(token: string, dispositivo: string, pin: string): Promise<ResultadoHistorial> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_entrenamiento_datos", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { ejercicios?: Record<string, { fecha: string; series: { peso: number | null; reps: number | null }[]; mejor_e1rm: number | null; mejor_peso: number | null }> }) | null
  if (error || !r || !r.ok) return falloEntreno(error ? null : r)
  const historial: Historial = {}
  for (const [k, v] of Object.entries(r.ejercicios ?? {})) {
    historial[k] = { fecha: v.fecha, series: v.series ?? [], mejorE1rm: v.mejor_e1rm, mejorPeso: v.mejor_peso }
  }
  return { ok: true, historial }
}

/** Guarda un entrenamiento terminado. Es seguro reintentar: el mismo clienteId no se duplica. */
export async function guardarEntrenamiento(token: string, dispositivo: string, pin: string, datos: DatosEntrenamiento): Promise<ResultadoGuardado> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_entrenamiento_guardar", {
    p_token: token,
    p_dispositivo: dispositivo,
    p_pin: pin,
    p_datos: {
      cliente_id: datos.clienteId,
      rutina_id: datos.rutinaId,
      rutina_nombre: datos.rutinaNombre,
      dia_nombre: datos.diaNombre,
      iniciado_en: datos.iniciadoEn,
      ejercicios: datos.ejercicios,
    },
  })
  const r = data as unknown as (CrudoPerfil & { series?: number; volumen?: number; records?: string[] }) | null
  if (error || !r || !r.ok) return falloEntreno(error ? null : r)
  return { ok: true, series: r.series ?? 0, volumen: Number(r.volumen ?? 0), records: r.records ?? [] }
}

// ---------- Progreso por ejercicio ----------
export interface ProgresoEjercicio {
  nombre: string
  puntos: { fecha: string; peso: number | null; e1rm: number | null }[]
}
export type ResultadoProgreso = { ok: true; ejercicios: ProgresoEjercicio[] } | { ok: false; codigo: string; mensaje: string }

/** Evolución de cada ejercicio entrenado: por sesión, mejor peso y 1RM estimado. */
export async function cargarProgreso(token: string, dispositivo: string, pin: string): Promise<ResultadoProgreso> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_progreso", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { ejercicios?: ProgresoEjercicio[] }) | null
  if (error || !r || !r.ok) return falloEntreno(error ? null : r)
  return { ok: true, ejercicios: r.ejercicios ?? [] }
}

// ---------- Rutinas propias del socio ----------
export type ResultadoRutinaPropia = { ok: true; id?: string } | { ok: false; codigo: string; mensaje: string }

export interface EjercicioBibliotecaSocio {
  nombre: string
  grupo: string
  video: string
}
export type ResultadoBiblioteca = { ok: true; ejercicios: EjercicioBibliotecaSocio[] } | { ok: false; codigo: string; mensaje: string }

export interface RecordEjercicio {
  nombre: string
  e1rm: number | null
  pesoE1rm: number | null
  repsE1rm: number | null
  fechaE1rm: string
  mejorPeso: number | null
  repsMejorPeso: number | null
  fechaMejorPeso: string
  records: number
  sesiones: number
}
export type ResultadoRecords = { ok: true; ejercicios: RecordEjercicio[] } | { ok: false; codigo: string; mensaje: string }

const MSG_RUTINA: Record<string, string> = {
  LIMITE_RUTINAS: "Ya tenés 10 rutinas propias. Borrá alguna para crear otra.",
  RUTINA_INEXISTENTE: "No encontramos esa rutina. Puede que ya la hayas borrado.",
  MEDICION_LIMITE: "Cargaste muchas mediciones hoy. Probá mañana.",
  MEDICION_INVALIDA: "Revisá los valores: alguno está fuera de rango.",
  MEDICION_INEXISTENTE: "No encontramos esa medición. Puede que ya la hayas borrado.",
}

function falloGeneral(r: (CrudoPerfil & { detalle?: string }) | null): { ok: false; codigo: string; mensaje: string } {
  const codigo = r?.error ?? "ERROR"
  if (codigo === "RUTINA_INVALIDA" && r?.detalle) return { ok: false, codigo, mensaje: r.detalle }
  if (MSG_RUTINA[codigo]) return { ok: false, codigo, mensaje: MSG_RUTINA[codigo] }
  const f = aPerfil(r ?? { ok: false, error: "ERROR" })
  return f.ok ? { ok: false, codigo, mensaje: "No pudimos completar la acción. Probá de nuevo." } : { ok: false, codigo: f.codigo, mensaje: f.mensaje }
}

/** Crea (o edita, con id) una rutina propia del socio. Es privada: el gimnasio no la ve. */
export async function guardarRutinaPropia(token: string, dispositivo: string, pin: string, datos: unknown, id?: string): Promise<ResultadoRutinaPropia> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const r = rutinaSchema.safeParse(datos)
  if (!r.success) return { ok: false, codigo: "RUTINA_INVALIDA", mensaje: r.error.issues[0]?.message ?? "Revisá los datos de la rutina." }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_rutina_guardar", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_rutina: { ...r.data, id: id ?? null } })
  const res = data as unknown as (CrudoPerfil & { id?: string; detalle?: string }) | null
  if (error || !res || !res.ok) return falloGeneral(error ? null : res)
  return { ok: true, id: res.id }
}

export async function eliminarRutinaPropia(token: string, dispositivo: string, pin: string, id: string): Promise<ResultadoRutinaPropia> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_rutina_eliminar", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_id: id })
  const res = data as unknown as CrudoPerfil | null
  if (error || !res || !res.ok) return falloGeneral(error ? null : res)
  return { ok: true }
}

export type ProductoSocio = { nombre: string; categoria: string; precio: number; ubicacion: "heladera" | "mostrador" }
export type ResultadoProductos = { ok: true; productos: ProductoSocio[] } | { ok: false; codigo: string; mensaje: string }

// ---------- Pagar la cuota con Mercado Pago ----------
export type ResultadoPagar = { ok: true; link: string } | { ok: false; codigo: string; mensaje: string }

/** Genera (o reusa) el link de Mercado Pago por el plan actual del socio. */
export async function pagarCuota(token: string, dispositivo: string, pin: string): Promise<ResultadoPagar> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_pago_online", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { detalle?: string; pago?: { id: string; link: string | null; monto: number; vence_en: string; titulo: string; email: string | null } }) | null
  if (error || !r) return { ok: false, codigo: "ERROR", mensaje: "No se pudo generar el pago. Probá de nuevo." }
  if (!r.ok || !r.pago) {
    const codigo = r.error ?? "ERROR"
    return { ok: false, codigo, mensaje: MENSAJES[codigo] ?? r.detalle ?? falloGeneral(r).mensaje }
  }
  if (r.pago.link) return { ok: true, link: r.pago.link }
  try {
    const gym = ((await sb.rpc("qr_gimnasio", { p_token: token })).data ?? [])[0]
    if (!gym) return { ok: false, codigo: "QR_INVALIDO", mensaje: MENSAJES.QR_INVALIDO }
    const h = await headers()
    const origen = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`
    const pref = await crearPreferencia(gym.id, { id: r.pago.id, titulo: r.pago.titulo, monto: Number(r.pago.monto), venceEn: r.pago.vence_en, email: r.pago.email, gimnasio: gym.nombre }, origen.replace(/\/$/, ""))
    await supabaseAdmin().rpc("guardar_link_pago_online", { p_id: r.pago.id, p_preference: pref.id, p_link: pref.link })
    return { ok: true, link: pref.link }
  } catch {
    return { ok: false, codigo: "MP", mensaje: "Mercado Pago no respondió. Probá de nuevo en un momento o pagá en recepción." }
  }
}

// ---------- Clases con cupo ----------
export type ClaseSocio = {
  horarioId: string
  fecha: string
  hora: string
  duracion: number
  actividad: string
  instructor: string
  /** Nombre de la sede (vacío si el gimnasio tiene una sola). */
  sede: string
  cupo: number
  ocupados: number
  reservada: boolean
  cancelable: boolean
  /** Cuántos esperan un lugar y en qué lugar de la fila está el socio (null si no espera). */
  esperando: number
  posicionEspera: number | null
}
export type ResultadoClases = { ok: true; clases: ClaseSocio[] } | { ok: false; codigo: string; mensaje: string }
export type ResultadoSimple = { ok: true } | { ok: false; codigo: string; mensaje: string }

const esUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v)
const esFecha = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Clases de los próximos 7 días con lugares libres y si ya las reservó. */
export async function cargarClases(token: string, dispositivo: string, pin: string): Promise<ResultadoClases> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_clases", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { clases?: Record<string, unknown>[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return {
    ok: true,
    clases: (r.clases ?? []).map((c) => ({
      horarioId: String(c.horario_id),
      fecha: String(c.fecha),
      hora: String(c.hora),
      duracion: Number(c.duracion),
      actividad: String(c.actividad),
      instructor: String(c.instructor ?? ""),
      sede: String(c.sede ?? ""),
      cupo: Number(c.cupo),
      ocupados: Number(c.ocupados),
      reservada: c.reservada === true,
      cancelable: c.cancelable === true,
      esperando: Number(c.esperando ?? 0),
      posicionEspera: c.posicion_espera == null ? null : Number(c.posicion_espera),
    })),
  }
}

/** Reserva o cancela una clase desde la app del socio. */
export async function cambiarReservaClase(token: string, dispositivo: string, pin: string, horarioId: string, fecha: string, reservar: boolean): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin) || !esUuid(horarioId) || !esFecha(fecha))
    return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const args = { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_horario: horarioId, p_fecha: fecha }
  const { data, error } = reservar ? await sb.rpc("qr_clase_reservar", args) : await sb.rpc("qr_clase_cancelar", args)
  const r = data as unknown as (CrudoPerfil & { detalle?: string }) | null
  if (error || !r) return { ok: false, codigo: "ERROR", mensaje: "No se pudo. Probá de nuevo." }
  if (r.ok) {
    // Si se liberó un lugar, el primero de la espera ya entró: avisarle por push sin demorar la respuesta.
    if (!reservar) after(() => avisarLugaresDeEspera().catch(() => undefined))
    return { ok: true }
  }
  const codigo = r.error ?? "ERROR"
  return { ok: false, codigo, mensaje: r.detalle ?? MENSAJES[codigo] ?? falloGeneral(r).mensaje }
}

/** Se anota en la lista de espera de una clase llena, o sale de ella. */
export async function cambiarEsperaClase(token: string, dispositivo: string, pin: string, horarioId: string, fecha: string, esperar: boolean): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin) || !esUuid(horarioId) || !esFecha(fecha))
    return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const args = { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_horario: horarioId, p_fecha: fecha }
  const { data, error } = esperar ? await sb.rpc("qr_clase_esperar", args) : await sb.rpc("qr_clase_salir_espera", args)
  const r = data as unknown as (CrudoPerfil & { detalle?: string }) | null
  if (error || !r) return { ok: false, codigo: "ERROR", mensaje: "No se pudo. Probá de nuevo." }
  if (r.ok) return { ok: true }
  const codigo = r.error ?? "ERROR"
  return { ok: false, codigo, mensaje: r.detalle ?? MENSAJES[codigo] ?? falloGeneral(r).mensaje }
}

/** Precios de los productos que el gimnasio decidió mostrar (solo consulta). */
export async function cargarProductos(token: string, dispositivo: string, pin: string): Promise<ResultadoProductos> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_productos", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { productos?: Record<string, unknown>[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return {
    ok: true,
    productos: (r.productos ?? []).map((p) => ({
      nombre: String(p.nombre),
      categoria: String(p.categoria),
      precio: Number(p.precio),
      ubicacion: p.ubicacion === "heladera" ? "heladera" : "mostrador",
    })),
  }
}

/** Biblioteca del gimnasio: sugiere ejercicios y trae sus videos al armar una rutina propia. */
export async function cargarBiblioteca(token: string, dispositivo: string, pin: string): Promise<ResultadoBiblioteca> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_biblioteca", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { ejercicios?: EjercicioBibliotecaSocio[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return { ok: true, ejercicios: r.ejercicios ?? [] }
}

export type ResultadoMusculos = { ok: true; ejercicios: { nombre: string; series: number }[] } | { ok: false; codigo: string; mensaje: string }

/** Series hechas por ejercicio en los últimos días: la app las cruza con el catálogo para saber qué músculos trabajó. */
export async function cargarMusculos(token: string, dispositivo: string, pin: string, dias: 7 | 30 | 90): Promise<ResultadoMusculos> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin) || ![7, 30, 90].includes(dias)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_series_por_ejercicio", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_dias: dias })
  const r = data as unknown as (CrudoPerfil & { ejercicios?: { nombre: string; series: number }[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return { ok: true, ejercicios: (r.ejercicios ?? []).map((e) => ({ nombre: String(e.nombre), series: Number(e.series) })) }
}

/** Mejor marca de cada ejercicio: fuerza estimada y mayor peso, con su fecha. */
export async function cargarRecords(token: string, dispositivo: string, pin: string): Promise<ResultadoRecords> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_records", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { ejercicios?: Record<string, unknown>[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    ok: true,
    ejercicios: (r.ejercicios ?? []).map((e) => ({
      nombre: String(e.nombre),
      e1rm: num(e.e1rm),
      pesoE1rm: num(e.peso_e1rm),
      repsE1rm: num(e.reps_e1rm),
      fechaE1rm: String(e.fecha_e1rm),
      mejorPeso: num(e.mejor_peso),
      repsMejorPeso: num(e.reps_mejor_peso),
      fechaMejorPeso: String(e.fecha_mejor_peso),
      records: Number(e.records ?? 0),
      sesiones: Number(e.sesiones ?? 0),
    })),
  }
}

// ---------- Notificaciones push ----------
/** Clave pública VAPID para suscribirse; null si el sistema todavía no tiene push configurado. */
export async function clavePush(): Promise<string | null> {
  return clavePublicaPush()
}

/** Activa los avisos en este celular (el navegador ya dio permiso y generó la suscripción). */
export async function activarPush(token: string, dispositivo: string, pin: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  if (!clavePublicaPush()) return { ok: false, codigo: "PUSH_NO_CONFIGURADO", mensaje: "Los avisos todavía no están disponibles." }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_push_suscribir", {
    p_token: token,
    p_dispositivo: dispositivo,
    p_pin: pin,
    p_endpoint: String(sub.endpoint ?? ""),
    p_p256dh: String(sub.keys?.p256dh ?? ""),
    p_auth: String(sub.keys?.auth ?? ""),
  })
  const r = data as unknown as CrudoPerfil | null
  if (error || !r) return { ok: false, codigo: "ERROR", mensaje: "No se pudieron activar los avisos. Probá de nuevo." }
  if (r.ok) return { ok: true }
  if (r.error === "SUSCRIPCION_INVALIDA") return { ok: false, codigo: r.error, mensaje: "Este navegador no permite avisos. Probá desde Chrome o instalando la app." }
  return falloGeneral(r)
}

/** Apaga los avisos en este celular. */
export async function desactivarPush(token: string, dispositivo: string, pin: string, endpoint: string): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_push_desuscribir", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_endpoint: endpoint })
  const r = data as unknown as CrudoPerfil | null
  if (error || !r) return { ok: false, codigo: "ERROR", mensaje: "No se pudo. Probá de nuevo." }
  return r.ok ? { ok: true } : falloGeneral(r)
}

// ---------- Mi progreso ----------
export type ResultadoMiProgreso = { ok: true; totales: TotalesProgreso } | { ok: false; codigo: string; mensaje: string }

/** Totales de toda su historia (visitas, mejor racha, entrenamientos, kilos, récords, clases) para los logros. */
export async function cargarMiProgreso(token: string, dispositivo: string, pin: string): Promise<ResultadoMiProgreso> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_mi_progreso", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & Record<string, unknown>) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  const n = (v: unknown) => Number(v ?? 0) || 0
  return {
    ok: true,
    totales: {
      fechaAlta: String(r.fecha_alta ?? ""),
      visitas: n(r.visitas),
      visitasMes: n(r.visitas_mes),
      visitasMesAnterior: n(r.visitas_mes_anterior),
      mejorRachaSemanas: n(r.mejor_racha_semanas),
      entrenamientos: n(r.entrenamientos),
      kilos: n(r.kilos),
      records: n(r.records),
      clases: n(r.clases),
    },
  }
}

// ---------- Progreso por mes ----------
export interface ProgresoMensual {
  /** Los últimos 12 meses, del más viejo al actual. `mes` es el primer día ("2026-07-01"). */
  meses: { mes: string; visitas: number; entrenamientos: number; volumen: number }[]
  /** Mayor peso de cada mes en sus ejercicios más hechos (solo los meses en que lo hizo). */
  ejercicios: { nombre: string; meses: { mes: string; peso: number }[] }[]
}
export type ResultadoProgresoMensual = { ok: true; datos: ProgresoMensual } | { ok: false; codigo: string; mensaje: string }

export async function cargarProgresoMensual(token: string, dispositivo: string, pin: string): Promise<ResultadoProgresoMensual> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_progreso_mensual", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { meses?: Record<string, unknown>[]; ejercicios?: { nombre: string; meses: { mes: string; peso: unknown }[] }[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  const n = (v: unknown) => Number(v ?? 0) || 0
  return {
    ok: true,
    datos: {
      meses: (r.meses ?? []).map((m) => ({ mes: String(m.mes), visitas: n(m.visitas), entrenamientos: n(m.entrenamientos), volumen: n(m.volumen) })),
      ejercicios: (r.ejercicios ?? []).map((e) => ({ nombre: e.nombre, meses: e.meses.map((m) => ({ mes: String(m.mes), peso: n(m.peso) })) })),
    },
  }
}

// ---------- Novedades (mensajes del gimnasio) ----------
export interface Novedad {
  id: string
  titulo: string
  cuerpo: string
  fecha: string
}
export type ResultadoNovedades = { ok: true; mensajes: Novedad[] } | { ok: false; codigo: string; mensaje: string }

export async function cargarNovedades(token: string, dispositivo: string, pin: string): Promise<ResultadoNovedades> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_mensajes", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { mensajes?: Record<string, unknown>[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return {
    ok: true,
    mensajes: (r.mensajes ?? []).map((m) => ({ id: String(m.id), titulo: String(m.titulo), cuerpo: String(m.cuerpo), fecha: String(m.fecha) })),
  }
}

// ---------- Mediciones corporales ----------
export type ResultadoMediciones = { ok: true; mediciones: Medicion[] } | { ok: false; codigo: string; mensaje: string }

export async function cargarMediciones(token: string, dispositivo: string, pin: string): Promise<ResultadoMediciones> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_mediciones", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as (CrudoPerfil & { mediciones?: Record<string, unknown>[] }) | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    ok: true,
    mediciones: (r.mediciones ?? []).map((m) => ({
      id: String(m.id),
      fecha: String(m.fecha),
      notas: String(m.notas ?? ""),
      origen: m.origen === "socio" ? "socio" : "personal",
      cargadaPor: null,
      ...(Object.fromEntries(CAMPOS_MEDICION.map((c) => [c.k, num(m[c.k])])) as Omit<Medicion, "id" | "fecha" | "notas" | "origen" | "cargadaPor">),
    })),
  }
}

/** El socio carga su propia medición (validada acá: la base recibe números, no textos con coma). */
export async function guardarMedicionSocio(token: string, dispositivo: string, pin: string, datos: unknown): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const v = medicionSchema.safeParse(datos)
  if (!v.success) return { ok: false, codigo: "MEDICION_INVALIDA", mensaje: v.error.issues[0]?.message ?? MSG_RUTINA.MEDICION_INVALIDA }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_medicion_guardar", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_datos: v.data })
  const r = data as unknown as CrudoPerfil | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return { ok: true }
}

export async function borrarMedicionSocio(token: string, dispositivo: string, pin: string, id: string): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin) || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_medicion_borrar", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_id: id })
  const r = data as unknown as CrudoPerfil | null
  if (error || !r || !r.ok) return falloGeneral(error ? null : r)
  return { ok: true }
}

// ---------- Comunidad del gimnasio ----------
// Solo datos públicos de socios del mismo gimnasio que eligieron mostrarse (ver la migración de comunidad).
export type PerfilComunidadResumen = { id: string; nombre: string; claseComun: string | null; rachaSemanas: number; visitas30: number; socioDesde: string }
export type EstadoComunidad = { activa: false } | { activa: true; visible: boolean; menor: boolean; edadConocida: boolean; perfiles: PerfilComunidadResumen[] }
export type ResultadoComunidad = ({ ok: true } & EstadoComunidad) | { ok: false; codigo: string; mensaje: string }
export type PerfilComunidad = {
  id: string
  nombre: string
  socioDesde: string
  rachaSemanas: number
  visitasMes: number
  entrenamientosMes: number
  clases: string[]
  marcas: { ejercicio: string; peso: number; reps: number | null }[]
}
export type ResultadoPerfilComunidad = { ok: true; perfil: PerfilComunidad } | { ok: false; codigo: string; mensaje: string }

const MSG_COMUNIDAD: Record<string, string> = {
  NO_DISPONIBLE: "Este perfil ya no está disponible.",
  MENOR: "La comunidad es solo para mayores de 18 años.",
  CONFIRMAR_MAYOR: "Confirmá que tenés 18 años o más.",
}
type CrudoComunidad = CrudoPerfil & Record<string, unknown>
const falloComunidad = (r: CrudoComunidad | null) =>
  r?.error && MSG_COMUNIDAD[r.error] ? { ok: false as const, codigo: r.error, mensaje: MSG_COMUNIDAD[r.error] } : falloGeneral(r)

export async function cargarComunidad(token: string, dispositivo: string, pin: string): Promise<ResultadoComunidad> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_comunidad", { p_token: token, p_dispositivo: dispositivo, p_pin: pin })
  const r = data as unknown as CrudoComunidad | null
  if (error || !r || !r.ok) return falloComunidad(error ? null : r)
  if (!r.activa) return { ok: true, activa: false }
  return {
    ok: true,
    activa: true,
    visible: r.visible === true,
    menor: r.menor === true,
    edadConocida: r.edad_conocida === true,
    perfiles: ((r.perfiles as Record<string, unknown>[] | undefined) ?? []).map((p) => ({
      id: String(p.id),
      nombre: String(p.nombre),
      claseComun: p.clase_comun ? String(p.clase_comun) : null,
      rachaSemanas: Number(p.racha_semanas ?? 0),
      visitas30: Number(p.visitas_30 ?? 0),
      socioDesde: String(p.socio_desde),
    })),
  }
}

export async function cargarPerfilComunidad(token: string, dispositivo: string, pin: string, socioId: string): Promise<ResultadoPerfilComunidad> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  if (!esDispositivo(socioId)) return { ok: false, codigo: "NO_DISPONIBLE", mensaje: MSG_COMUNIDAD.NO_DISPONIBLE }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_comunidad_perfil", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_socio: socioId })
  const r = data as unknown as CrudoComunidad | null
  if (error || !r || !r.ok) return falloComunidad(error ? null : r)
  return {
    ok: true,
    perfil: {
      id: String(r.id),
      nombre: String(r.nombre),
      socioDesde: String(r.socio_desde),
      rachaSemanas: Number(r.racha_semanas ?? 0),
      visitasMes: Number(r.visitas_mes ?? 0),
      entrenamientosMes: Number(r.entrenamientos_mes ?? 0),
      clases: ((r.clases as unknown[] | undefined) ?? []).map(String),
      marcas: ((r.marcas as Record<string, unknown>[] | undefined) ?? []).map((m) => ({
        ejercicio: String(m.ejercicio),
        peso: Number(m.peso),
        reps: m.reps === null || m.reps === undefined ? null : Number(m.reps),
      })),
    },
  }
}

/** El socio elige aparecer (o no) en la comunidad de su gimnasio. Sin fecha de nacimiento, declara ser mayor. */
export async function cambiarVisibilidadComunidad(token: string, dispositivo: string, pin: string, visible: boolean, mayor: boolean): Promise<ResultadoSimple> {
  if (!esDispositivo(dispositivo) || !/^\d{4}$/.test(pin)) return { ok: false, codigo: "DISPOSITIVO_DESCONOCIDO", mensaje: MENSAJES.DISPOSITIVO_DESCONOCIDO }
  const sb = await supabaseServer()
  const { data, error } = await sb.rpc("qr_comunidad_visible", { p_token: token, p_dispositivo: dispositivo, p_pin: pin, p_visible: visible === true, p_mayor: mayor === true })
  const r = data as unknown as CrudoComunidad | null
  if (error || !r || !r.ok) return falloComunidad(error ? null : r)
  return { ok: true }
}
