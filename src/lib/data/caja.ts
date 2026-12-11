import "server-only"
/** Datos: caja, movimientos, inventario y auditoría. */
import { cache } from "react"
import { mapCaja, mapMovimiento, mapMovimientoStock, mapProducto } from "./mappers"
import type { Caja, CategoriaMovimiento, MedioPago, Movimiento, Producto, RegistroAuditoria, Usuario } from "@/types/domain"
import { db, todas, chequear, getSesion, usuariosPorId } from "./base"
import { sedeFiltro } from "./config"

// ---------- Caja ----------
export interface ResumenCaja {
  caja: Caja
  usuario: Usuario | undefined
  ingresos: number
  egresos: number
  efectivoEsperado: number
  porMedio: Record<MedioPago, number>
  cantidad: number
}

export const medioCero = (): Record<MedioPago, number> => ({ efectivo: 0, transferencia: 0, mercado_pago: 0, tarjeta: 0 })

async function resumirCajas(cajas: Caja[]): Promise<ResumenCaja[]> {
  if (cajas.length === 0) return []
  const sb = await db()
  const [movs, usuarios] = await Promise.all([
    todas((d, h) =>
      sb
        .from("movimientos")
        .select("*")
        .in(
          "caja_id",
          cajas.map((c) => c.id),
        )
        .is("anulado_at", null)
        .range(d, h),
    ),
    usuariosPorId(),
  ])
  return cajas.map((c) => {
    const propios = movs.filter((m) => m.caja_id === c.id).map(mapMovimiento)
    const porMedio = medioCero()
    let ingresos = 0,
      egresos = 0
    for (const m of propios) {
      porMedio[m.medio] += m.tipo === "ingreso" ? m.monto : -m.monto
      if (m.tipo === "ingreso") ingresos += m.monto
      else egresos += m.monto
    }
    return {
      caja: c,
      usuario: usuarios.get(c.usuarioId),
      ingresos,
      egresos,
      efectivoEsperado: c.montoInicial + porMedio.efectivo,
      porMedio,
      cantidad: propios.length,
    }
  })
}

export async function getCajaAbierta(usuarioId: string): Promise<ResumenCaja | null> {
  const sb = await db()
  const { data: fila, error } = await sb.from("cajas").select("*").eq("usuario_id", usuarioId).is("cierre", null).maybeSingle()
  if (error) throw error
  if (!fila) return null
  return (await resumirCajas([mapCaja(fila)]))[0]
}

export async function getCajasAbiertas(): Promise<ResumenCaja[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  let q = sb.from("cajas").select("*").is("cierre", null).order("apertura")
  if (sede) q = q.eq("sede_id", sede)
  const filas = chequear(await q)
  return resumirCajas(filas.map(mapCaja))
}

export async function getCajasCerradas(limite = 12): Promise<ResumenCaja[]> {
  const sb = await db()
  const sede = await sedeFiltro()
  let q = sb.from("cajas").select("*").not("cierre", "is", null).order("apertura", { ascending: false }).limit(limite)
  if (sede) q = q.eq("sede_id", sede)
  const filas = chequear(await q)
  return resumirCajas(filas.map(mapCaja))
}

export interface MovimientoDetalle extends Movimiento {
  usuario: Usuario | undefined
  anuladoPor: Usuario | undefined
}

export async function getMovimientos(opciones: { cajaId?: string; desde?: Date; hasta?: Date; limite?: number; completo?: boolean } = {}): Promise<MovimientoDetalle[]> {
  const sb = await db()
  const sede = opciones.cajaId ? null : await sedeFiltro()
  const pedir = () => {
    let q = sb.from("movimientos").select("*").order("fecha", { ascending: false })
    if (opciones.cajaId) q = q.eq("caja_id", opciones.cajaId)
    if (sede) q = q.eq("sede_id", sede)
    if (opciones.desde) q = q.gte("fecha", opciones.desde.toISOString())
    if (opciones.hasta) q = q.lte("fecha", opciones.hasta.toISOString())
    return q
  }
  const filasP = opciones.completo ? todas((d, h) => pedir().range(d, h)) : pedir().limit(opciones.limite ?? 500).then(chequear)
  const [filas, usuarios] = await Promise.all([filasP, usuariosPorId()])
  return filas.map((f) => {
    const m = mapMovimiento(f)
    return { ...m, usuario: usuarios.get(m.usuarioId), anuladoPor: m.anulacion ? usuarios.get(m.anulacion.usuarioId) : undefined }
  })
}

export interface Totales {
  ingresos: number
  egresos: number
  porMedio: Record<MedioPago, number>
  porCategoria: Partial<Record<CategoriaMovimiento, number>>
}

export async function getTotales(desde: Date, hasta: Date = new Date()): Promise<Totales> {
  const sb = await db()
  const filas = chequear(await sb.rpc("resumen_movimientos", { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() }))
  const t: Totales = { ingresos: 0, egresos: 0, porMedio: medioCero(), porCategoria: {} }
  for (const f of filas ?? []) {
    const total = Number(f.total)
    const cat = f.categoria as CategoriaMovimiento
    if (f.tipo === "ingreso") {
      t.ingresos += total
      t.porMedio[f.medio as MedioPago] += total
    } else t.egresos += total
    t.porCategoria[cat] = (t.porCategoria[cat] ?? 0) + total
  }
  return t
}

// ---------- Inventario ----------
/** Columnas legibles por todo el personal; el costo solo lo trae el dueño con `productos_costos` (recepción lo ve en 0). */
const COLUMNAS_PRODUCTO = "id, gym_id, nombre, categoria, precio, stock, stock_minimo, activo, created_at, visible_socios, ubicacion"

export const getProductos = cache(async (): Promise<Producto[]> => {
  const sb = await db()
  const [{ usuario }, filas, sede, stocks] = await Promise.all([
    getSesion(),
    sb.from("productos").select(COLUMNAS_PRODUCTO).order("nombre").then(chequear),
    sedeFiltro(),
    sb.from("stock_sedes").select("producto_id, sede_id, stock").then(chequear),
  ])
  const costos = new Map<string, number>()
  if (usuario.rol === "dueno") for (const c of chequear(await sb.rpc("productos_costos"))) costos.set(c.id, Number(c.costo))
  // Stock de la sede elegida; con "Todas", la suma de las sedes.
  const stock = new Map<string, number>()
  for (const s of stocks) if (!sede || s.sede_id === sede) stock.set(s.producto_id, (stock.get(s.producto_id) ?? 0) + s.stock)
  return filas.map((f) => mapProducto({ ...f, stock: stock.get(f.id) ?? 0, costo: costos.get(f.id) ?? 0 }))
})

export async function getMovimientosStock(limite = 200) {
  const sb = await db()
  const [filas, productos, usuarios] = await Promise.all([
    sedeFiltro().then((sede) => {
      const q = sb.from("movimientos_stock").select("*").order("fecha", { ascending: false }).limit(limite)
      return (sede ? q.eq("sede_id", sede) : q).then(chequear)
    }),
    getProductos(),
    usuariosPorId(),
  ])
  const prod = new Map(productos.map((p) => [p.id, p]))
  return filas
    .map(mapMovimientoStock)
    .filter((m) => prod.has(m.productoId))
    .map((m) => ({ ...m, producto: prod.get(m.productoId)!, usuario: usuarios.get(m.usuarioId) }))
}

// ---------- Auditoría ----------
export async function getAuditoria(limite = 100): Promise<(RegistroAuditoria & { usuario: Usuario | undefined })[]> {
  const sb = await db()
  const [filas, usuarios] = await Promise.all([
    sb.from("auditoria").select("*").order("fecha", { ascending: false }).limit(limite).then(chequear),
    usuariosPorId(),
  ])
  return filas.map((a) => ({
    id: a.id,
    gym_id: a.gym_id,
    usuarioId: a.usuario_id ?? "",
    accion: a.accion,
    detalle: a.detalle,
    fecha: a.fecha,
    usuario: a.usuario_id ? usuarios.get(a.usuario_id) : undefined,
  }))
}
