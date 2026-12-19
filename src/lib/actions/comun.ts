import "server-only"
/** Acciones: utilidades compartidas (traducir errores, exigir permisos, refrescar). No son acciones del servidor. */
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { getSesion } from "@/lib/data"
import { puede, type Permiso } from "@/lib/permissions"
import type { ResultadoAccion, ResultadoDiferido } from "@/lib/schemas"

// ---------- Utilidades ----------
export const ERRORES: Record<string, string> = {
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
  ASISTENCIA_INVALIDA: "Revisá la selección.",
  ASISTENCIA_FUERA_DE_FECHA: "Solo se marca la asistencia de clases que ya empezaron, hasta 30 días atrás.",
  AUMENTO_INEXISTENTE: "Ese aumento ya no está pendiente.",
  SIN_CAJA: "No tenés una caja abierta. Abrí la caja antes de cobrar.",
  CAJA_YA_ABIERTA: "Ya tenés una caja abierta.",
  CAJA_INEXISTENTE: "La caja ya está cerrada o no existe.",
  SIN_PERMISO: "No tenés permiso para hacer esto.",
  SIN_STOCK: "No hay stock suficiente",
  SOCIO_INEXISTENTE: "No encontramos al socio.",
  CAJA_CERRADA: "La caja en la que se hizo ya estaba cerrada. Registralo de nuevo en tu caja actual.",
  OPERACION_EN_CURSO: "Se está registrando en este momento. Probá de nuevo en unos segundos.",
  FECHA_INVALIDA: "La fecha de la operación no es válida (tiene que ser de los últimos 30 días).",
  PLAN_INEXISTENTE: "El plan no existe o está desactivado.",
  PRODUCTO_INEXISTENTE: "El producto no existe o está desactivado.",
  YA_ANULADO: "Ese movimiento ya estaba anulado.",
  PROVEEDOR_REPETIDO: "Ya hay un proveedor con ese nombre.",
  MOTIVO_REQUERIDO: "Escribí el motivo.",
  PREFERENCIAS_INVALIDAS: "No se pudieron guardar tus preferencias.",
  MASIVO_INVALIDO: "Revisá los socios elegidos y la acción.",
  META_INVALIDA: "Revisá la meta: tiene que ser mayor a cero.",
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
  EMAIL_INVALIDO: "Ingresá un email válido.",
  EMAIL_EN_USO: "Ese email ya tiene una cuenta en Molinete. Si es de otro gimnasio, pedile a Molinete que lo pase.",
  DEMASIADAS_INVITACIONES: "Ya hiciste 20 invitaciones hoy. Probá mañana.",
  INVITACION_INVALIDA: "El email o el código no son correctos, o la invitación venció.",
  ROL_INVALIDO: "Ese cambio de rol no se puede hacer (al dueño y a vos mismo no se les cambia el rol).",
  ROL_NOMBRE_INVALIDO: "El nombre del rol tiene que tener entre 2 y 40 caracteres.",
  PERMISOS_INVALIDOS: "Los permisos no son válidos. Recargá la página y probá de nuevo.",
  ROL_REPETIDO: "Ya hay un rol con ese nombre.",
  DEMASIADOS_ROLES: "Llegaste al máximo de 20 roles.",
  ROL_DE_FABRICA: "Recepción y Profesor no se borran. Podés cambiarles los permisos o volverlos a los de fábrica.",
  ROL_EN_USO: "Hay personas con este rol. Pasalas a otro rol antes de borrarlo.",
  CONGELAR_DIAS: "Se puede congelar de 1 a 90 días.",
  CONGELAR_FECHA: "El congelamiento puede empezar hoy o en los próximos 30 días.",
  CONGELAR_SIN_VENCIMIENTO: "Solo se congelan las cuotas con vencimiento (no los packs ni el pago por clase).",
  CONGELAR_VENCIDA: "La cuota tiene que estar vigente el día que empieza el congelamiento. Cobrala primero.",
  YA_CONGELADO: "El socio ya tiene un congelamiento vigente o programado.",
  NO_CONGELADO: "El socio no tiene un congelamiento vigente.",
  CONGELAR_SOLO_POR_FUNCION: "El congelamiento se cambia desde la ficha del socio.",
}

export function traducir(error: { message?: string; code?: string; details?: string | null } | null | undefined): string {
  if (!error) return "Algo salió mal. Probá de nuevo."
  const msg = error.message ?? ""
  if (error.code === "23505") {
    if (msg.includes("dni")) return "Ya hay un socio con ese DNI."
    return "Ese dato ya existe."
  }
  if (error.code === "42501") return ERRORES.SIN_PERMISO
  if ((msg.includes("RUTINA_INVALIDA") || msg.includes("EJERCICIO_INVALIDO") || msg.includes("IMPORTACION_INVALIDA") || msg.includes("AUMENTO_INVALIDO") || msg.includes("CLASE_INVALIDA") || msg.includes("RESERVA_") || msg.includes("SEDE_INVALIDA") || msg.includes("ELEGI_SEDE") || msg.includes("PAGO_ONLINE_INVALIDO") || msg.includes("MENSAJE_INVALIDO") || msg.includes("PROVEEDOR_INVALIDO") || msg.includes("COMPRA_INVALIDA")) && error.details) return error.details
  if (msg.includes("COMPRA_SIN_STOCK")) return `No se puede anular: ya no queda stock suficiente de ${error.details ?? "un producto"} (se vendió o se ajustó después de la compra).`
  const clave = Object.keys(ERRORES).find((k) => msg.includes(k))
  if (clave === "SIN_STOCK" && error.details) return `${ERRORES.SIN_STOCK} de ${error.details}.`
  return clave ? ERRORES[clave] : "Algo salió mal. Probá de nuevo."
}

/** Rechazo de una operación que puede venir de la cola: pasajero (se reintenta sola) o definitivo (queda para revisar). */
export function rechazoDiferido(error: { message?: string; code?: string; details?: string | null }): ResultadoDiferido<never> {
  const msg = error.message ?? ""
  // Sin código: no llegó a la base (falla de red o del servidor). 08: conexión; 53: recursos; 57: base reiniciándose.
  const pasajero =
    msg.includes("SIN_SESION") || msg.includes("OPERACION_EN_CURSO") || !error.code || /^(08|53|57)/.test(error.code)
  return { ok: false, reintentar: pasajero, error: traducir(error) }
}

/** Datos inválidos de una operación de la cola: no se arregla reintentando. */
export function datosInvalidos(error: z.ZodError): ResultadoDiferido<never> {
  return { ok: false, reintentar: false, error: error.issues[0]?.message ?? "Revisá los datos ingresados." }
}

export function invalido<T extends z.ZodType>(r: z.ZodSafeParseResult<z.output<T>>): ResultadoAccion<never> | null {
  return r.success ? null : { ok: false, error: r.error.issues[0]?.message ?? "Revisá los datos ingresados." }
}

export async function exigir(permiso: Permiso) {
  const sesion = await getSesion()
  if (!puede(sesion.usuario, permiso)) throw new Error("SIN_PERMISO")
  return sesion
}

export function refrescar() {
  revalidatePath("/", "layout")
}

export async function origen() {
  const h = await headers()
  return h.get("origin") ?? `http://${h.get("host") ?? "localhost:3000"}`
}
