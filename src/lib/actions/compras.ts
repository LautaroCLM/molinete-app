"use server"
/** Acciones: proveedores y compras de mercadería. Solo el dueño; la base vuelve a verificarlo y mueve stock y caja. */
import { supabaseServer } from "@/lib/supabase/server"
import { anularCompraSchema, compraSchema, proveedorSchema, type ResultadoAccion } from "@/lib/schemas"
import { exigir, invalido, refrescar, traducir } from "./comun"

export async function guardarProveedor(datos: unknown): Promise<ResultadoAccion<{ id: string }>> {
  const r = proveedorSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const { id, ...resto } = r.data
  try {
    await exigir("compras.gestionar")
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("guardar_proveedor", { p_id: id as string, p_datos: resto })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { id: data } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function registrarCompra(datos: unknown): Promise<ResultadoAccion<{ id: string }>> {
  const r = compraSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  const c = r.data
  try {
    await exigir("compras.gestionar")
    const sb = await supabaseServer()
    const { data, error } = await sb.rpc("registrar_compra", {
      p_compra: {
        proveedor_id: c.proveedorId,
        items: c.items.map((i) => ({ producto_id: i.productoId, cantidad: i.cantidad, costo: i.costo })),
        pago: c.pago,
        medio: c.medio,
        nota: c.nota,
      },
    })
    if (error) return { ok: false, error: traducir(error) }
    refrescar()
    return { ok: true, data: { id: data } }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
}

export async function anularCompra(datos: unknown): Promise<ResultadoAccion> {
  const r = anularCompraSchema.safeParse(datos)
  if (!r.success) return invalido(r)!
  try {
    await exigir("compras.gestionar")
    const sb = await supabaseServer()
    const { error } = await sb.rpc("anular_compra", { p_compra: r.data.compraId, p_motivo: r.data.motivo })
    if (error) return { ok: false, error: traducir(error) }
  } catch (e) {
    return { ok: false, error: traducir(e as Error) }
  }
  refrescar()
  return { ok: true }
}
