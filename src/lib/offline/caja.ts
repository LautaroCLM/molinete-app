"use client"
/**
 * Cobros, ventas y movimientos de caja que pueden hacerse sin conexión.
 *
 * Cada operación lleva la hora real y la caja abierta en ese momento. Con conexión se envía en el momento;
 * sin conexión queda en la cola y se envía sola al volver (ver ejecutarOEncolar). El servidor la valida igual
 * que siempre (caja del usuario y abierta, stock, descuentos) y nunca la aplica dos veces.
 *
 * Abrir y cerrar la caja necesitan conexión: el arqueo tiene que ver todo lo cobrado.
 */
import { enviarCobro, enviarMovimiento, enviarVenta } from "@/lib/actions"
import { pesos } from "@/lib/format"
import { MEDIOS_PAGO } from "@/lib/labels"
import type { MedioPago } from "@/types/domain"
import { ejecutarOEncolar, enviarPendientes, hayConexion, listarPendientes, registrarManejador, type ResultadoOperacion } from "./index"
import { anotarCobroEnCopia } from "./recepcion"
import type { EfectoCobro } from "./socios-local"

const TIPO = { cobro: "cobro", venta: "venta", movimiento: "movimiento" } as const

const conClave = (datos: unknown, id: string) => ({ ...(datos as object), clienteId: id })
registrarManejador(TIPO.cobro, (datos, id) => enviarCobro(conClave(datos, id)))
registrarManejador(TIPO.venta, (datos, id) => enviarVenta(conClave(datos, id)))
registrarManejador(TIPO.movimiento, (datos, id) => enviarMovimiento(conClave(datos, id)))

/** Quién opera y en qué caja (la abierta al momento de hacerlo). */
export interface Operador {
  ambito: string
  cajaId: string | null
}

const SIN_CAJA = "No tenés una caja abierta. Abrí la caja antes de cobrar."

/** Hora real y caja de la operación. Sin conexión hace falta saber en qué caja anotarla. */
function sello(op: Operador): { fecha: string; cajaId: string | null } | null {
  if (!op.cajaId && !hayConexion()) return null
  return { fecha: new Date().toISOString(), cajaId: op.cajaId }
}

export interface DatosCobro {
  socioId: string
  planId: string
  monto: string | number
  medio: MedioPago
  descuentoId: string | null
}

/**
 * Cobra una cuota o clase. `efecto`: cómo queda el socio (lo que muestra el formulario), para verlo al día
 * en la recepción aunque no haya conexión. Devuelve hasta cuándo quedó paga si respondió el servidor.
 */
export async function cobrar(
  op: Operador,
  datos: DatosCobro,
  contexto: { socio: string; efecto: EfectoCobro },
): Promise<ResultadoOperacion<{ vencimientoHasta: string | null }>> {
  const s = sello(op)
  if (!s) return { ok: false, error: SIN_CAJA }
  const resumen = `Cobro · ${contexto.socio} · ${pesos(Number(datos.monto))} en ${MEDIOS_PAGO[datos.medio]}`
  const r = await ejecutarOEncolar<{ vencimientoHasta: string | null }>(op.ambito, TIPO.cobro, { ...datos, ...s }, resumen)
  if (r.ok) {
    const vencimiento = r.sinConexion ? contexto.efecto.vencimiento : (r.datos?.vencimientoHasta ?? null)
    await anotarCobroEnCopia({ ...contexto.efecto, vencimiento })
  }
  return r
}

export async function vender(
  op: Operador,
  datos: { items: { productoId: string; cantidad: number }[]; medio: MedioPago },
  contexto: { detalle: string; total: number },
): Promise<ResultadoOperacion> {
  const s = sello(op)
  if (!s) return { ok: false, error: SIN_CAJA }
  const resumen = `Venta · ${contexto.detalle} · ${pesos(contexto.total)} en ${MEDIOS_PAGO[datos.medio]}`
  return ejecutarOEncolar(op.ambito, TIPO.venta, { ...datos, ...s }, resumen)
}

export async function registrarMovimiento(
  op: Operador,
  datos: { tipo: "ingreso" | "egreso"; categoria: string; monto: string | number; medio: MedioPago; descripcion: string; sinCaja: boolean },
): Promise<ResultadoOperacion> {
  // Los movimientos del dueño "sin caja" (administración) no van a ninguna caja.
  const s = datos.sinCaja ? { fecha: new Date().toISOString(), cajaId: null } : sello(op)
  if (!s) return { ok: false, error: SIN_CAJA }
  const resumen = `${datos.tipo === "ingreso" ? "Ingreso" : "Egreso"} · ${datos.descripcion} · ${pesos(Number(datos.monto))}`
  return ejecutarOEncolar(op.ambito, TIPO.movimiento, { ...datos, ...s }, resumen)
}

/**
 * Antes de cerrar la caja: envía lo pendiente de esa caja. Devuelve cuántas operaciones de la caja
 * quedan sin enviar (si quedan, no se puede cerrar: el arqueo no las incluiría y después serían rechazadas).
 */
export async function pendientesDeCaja(ambito: string, cajaId: string): Promise<number> {
  const deLaCaja = async () =>
    (await listarPendientes(ambito)).filter((p) => p.estado === "pendiente" && (p.datos as { cajaId?: string | null } | null)?.cajaId === cajaId).length
  if ((await deLaCaja()) === 0) return 0
  await enviarPendientes(ambito)
  return deLaCaja()
}
