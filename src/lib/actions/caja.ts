"use server"
/** Acciones: caja, ventas e inventario. */
import { supabaseServer } from "@/lib/supabase/server"
import { ajusteStockSchema, anulacionSchema, aperturaCajaSchema, cierreCajaSchema, movimientoDiferidoSchema, productoSchema, ventaDiferidaSchema, type ResultadoAccion, type ResultadoDiferido } from "@/lib/schemas"
import { traducir, invalido, exigir, refrescar, rechazoDiferido, datosInvalidos } from "./comun"

// ---------- Ventas e inventario ----------
/** Venta de productos: en el momento o desde la cola de pendientes (sin conexión). Ver enviarCobro. */
export async function enviarVenta(datos: unknown): Promise<ResultadoDiferido> {
  const r = ventaDiferidaSchema.safeParse(datos)
  if (!r.success) return datosInvalidos(r.error)
  const sb = await supabaseServer()
  const { error } = await sb.rpc("vender", {
    p_items: r.data.items,
    p_medio: r.data.medio,
    p_fecha: r.data.fecha,
    p_caja: r.data.cajaId ?? undefined,
    p_cliente_id: r.data.clienteId,
  })
  if (error) return rechazoDiferido(error)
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

/** Ingreso o egreso a mano: en el momento o desde la cola de pendientes (sin conexión). Ver enviarCobro. */
export async function enviarMovimiento(datos: unknown): Promise<ResultadoDiferido> {
  const r = movimientoDiferidoSchema.safeParse(datos)
  if (!r.success) return datosInvalidos(r.error)
  const sb = await supabaseServer()
  const { error } = await sb.rpc("registrar_movimiento", {
    p_tipo: r.data.tipo,
    p_categoria: r.data.categoria,
    p_monto: r.data.monto,
    p_medio: r.data.medio,
    p_descripcion: r.data.descripcion,
    p_sin_caja: r.data.sinCaja,
    p_fecha: r.data.fecha,
    p_caja: r.data.sinCaja ? undefined : (r.data.cajaId ?? undefined),
    p_cliente_id: r.data.clienteId,
  })
  if (error) return rechazoDiferido(error)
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
