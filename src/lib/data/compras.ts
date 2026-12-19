import "server-only"

import { cache } from "react"
import type { Producto } from "@/types/domain"
import { db, chequear, todas, usuariosPorId } from "./base"
import { getProductos } from "./caja"
import { sedeFiltro } from "./config"

// ---------- Compras a proveedores (solo el dueño: la base no le muestra estas tablas a nadie más) ----------

export interface Proveedor {
  id: string
  nombre: string
  telefono: string
  email: string
  cuit: string
  notas: string
  activo: boolean
  /** Compras no anuladas. */
  compras: number
  totalComprado: number
  ultimaCompra: string | null
}

export interface CompraItem {
  productoId: string
  producto: string
  cantidad: number
  costo: number
  costoAnterior: number
}

export interface Compra {
  id: string
  fecha: string
  proveedorId: string | null
  proveedor: string | null
  total: number
  pago: "caja" | "sin_caja" | "ninguno"
  nota: string
  usuario: string
  anulada: boolean
  motivoAnulacion: string | null
  items: CompraItem[]
}

export interface Reposicion {
  producto: Producto
  /** Unidades vendidas en los últimos 30 días (en la sede elegida). */
  ventas30: number
  sugerido: number
  ultimoCosto: number | null
  ultimoProveedorId: string | null
}

const filasCompras = cache(async () => {
  const sb = await db()
  const [compras, items] = await Promise.all([
    todas((d, h) => sb.from("compras").select("id, fecha, proveedor_id, total, pago, nota, usuario_id, anulada_at, motivo_anulacion, sede_id").order("fecha", { ascending: false }).range(d, h)),
    todas((d, h) => sb.from("compras_items").select("compra_id, producto_id, cantidad, costo, costo_anterior").range(d, h)),
  ])
  return { compras, items }
})

export const getProveedores = cache(async (): Promise<Proveedor[]> => {
  const sb = await db()
  const [filas, { compras }] = await Promise.all([sb.from("proveedores").select("*").order("nombre").then(chequear), filasCompras()])
  return filas.map((p) => {
    const suyas = compras.filter((c) => c.proveedor_id === p.id && !c.anulada_at)
    return {
      id: p.id,
      nombre: p.nombre,
      telefono: p.telefono,
      email: p.email,
      cuit: p.cuit,
      notas: p.notas,
      activo: p.activo,
      compras: suyas.length,
      totalComprado: suyas.reduce((s, c) => s + Number(c.total), 0),
      ultimaCompra: suyas[0]?.fecha ?? null,
    }
  })
})

export async function getCompras(limite = 200): Promise<Compra[]> {
  const [{ compras, items }, proveedores, productos, usuarios, sede] = await Promise.all([filasCompras(), getProveedores(), getProductos(), usuariosPorId(), sedeFiltro()])
  const prov = new Map(proveedores.map((p) => [p.id, p.nombre]))
  const prod = new Map(productos.map((p) => [p.id, p.nombre]))
  const porCompra = new Map<string, CompraItem[]>()
  for (const i of items) {
    const lista = porCompra.get(i.compra_id) ?? []
    lista.push({ productoId: i.producto_id, producto: prod.get(i.producto_id) ?? "Producto borrado", cantidad: i.cantidad, costo: Number(i.costo), costoAnterior: Number(i.costo_anterior) })
    porCompra.set(i.compra_id, lista)
  }
  return compras
    .filter((c) => !sede || c.sede_id === sede)
    .slice(0, limite)
    .map((c) => ({
      id: c.id,
      fecha: c.fecha,
      proveedorId: c.proveedor_id,
      proveedor: c.proveedor_id ? (prov.get(c.proveedor_id) ?? null) : null,
      total: Number(c.total),
      pago: c.pago as Compra["pago"],
      nota: c.nota,
      usuario: usuarios.get(c.usuario_id)?.nombre ?? "",
      anulada: !!c.anulada_at,
      motivoAnulacion: c.motivo_anulacion,
      items: (porCompra.get(c.id) ?? []).sort((a, b) => a.producto.localeCompare(b.producto)),
    }))
}

/**
 * Productos activos con stock en el mínimo o por debajo, con una cantidad sugerida: cubrir 30 días de ventas o el
 * doble del mínimo (lo que sea mayor), menos lo que hay. Trae el último costo y proveedor de cada uno.
 */
export async function getReposicion(): Promise<Reposicion[]> {
  const sb = await db()
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [productos, sede, ventas, { compras, items }] = await Promise.all([
    getProductos(),
    sedeFiltro(),
    todas((d, h) => sb.from("movimientos_stock").select("producto_id, cantidad, sede_id").eq("tipo", "venta").gte("fecha", desde).range(d, h)),
    filasCompras(),
  ])
  const vendidas = new Map<string, number>()
  for (const v of ventas) if (!sede || v.sede_id === sede) vendidas.set(v.producto_id, (vendidas.get(v.producto_id) ?? 0) - v.cantidad)
  // Última compra no anulada de cada producto (las compras vienen de la más nueva a la más vieja).
  const compra = new Map(compras.filter((c) => !c.anulada_at).map((c, i) => [c.id, { orden: i, proveedor: c.proveedor_id }]))
  const ultima = new Map<string, { orden: number; costo: number; proveedor: string | null }>()
  for (const i of items) {
    const c = compra.get(i.compra_id)
    if (!c) continue
    const previa = ultima.get(i.producto_id)
    if (!previa || c.orden < previa.orden) ultima.set(i.producto_id, { orden: c.orden, costo: Number(i.costo), proveedor: c.proveedor })
  }
  return productos
    .filter((p) => p.activo && p.stock <= p.stockMinimo)
    .map((p) => {
      const ventas30 = vendidas.get(p.id) ?? 0
      return {
        producto: p,
        ventas30,
        sugerido: Math.max(1, Math.max(p.stockMinimo * 2, ventas30) - p.stock),
        ultimoCosto: ultima.get(p.id)?.costo ?? null,
        ultimoProveedorId: ultima.get(p.id)?.proveedor ?? null,
      }
    })
    .sort((a, b) => a.producto.stock - a.producto.stockMinimo - (b.producto.stock - b.producto.stockMinimo) || a.producto.nombre.localeCompare(b.producto.nombre))
}
