import "server-only"
/** Datos: inicio (dashboard) y reportes. */
import { differenceInCalendarDays, format, getDay, parseISO, startOfDay, startOfMonth, subDays } from "date-fns"
import { db, todas, chequear, getSesion } from "./base"
import { sedeFiltro } from "./config"
import { getSociosBase } from "./socios"
import { contarAsistencias } from "./asistencias"
import { type ResumenCaja, medioCero, getCajasAbiertas, type Totales, getTotales, getProductos } from "./caja"

// ---------- Dashboard ----------
export async function getDashboard() {
  const sb = await db()
  const { usuario } = await getSesion()
  const esDueno = usuario.rol === "dueno"
  const ahora = new Date()
  const hoy = startOfDay(ahora)
  const inicioMes = startOfMonth(ahora)
  const hace28 = subDays(hoy, 28)

  const vacio: Totales = { ingresos: 0, egresos: 0, porMedio: medioCero(), porCategoria: {} }
  const [dia, mes, total, socios, asistHoy, asistAyer, porDiaR, ultimas4, productos, cajasAbiertas] = await Promise.all([
    esDueno ? getTotales(hoy) : vacio,
    esDueno ? getTotales(inicioMes) : vacio,
    esDueno ? getTotales(new Date(0)) : vacio,
    getSociosBase(),
    contarAsistencias(hoy),
    contarAsistencias(subDays(hoy, 1), subDays(ahora, 1)),
    esDueno ? sb.rpc("movimientos_por_dia", { p_desde: inicioMes.toISOString() }).then(chequear) : [],
    sedeFiltro().then((sede) =>
      todas((d, h) => {
        const q = sb.from("asistencias").select("fecha").gte("fecha", hace28.toISOString())
        return (sede ? q.eq("sede_id", sede) : q).range(d, h)
      }),
    ),
    getProductos(),
    esDueno ? getCajasAbiertas() : Promise.resolve([] as ResumenCaja[]),
  ])

  const porDiaMap = new Map((porDiaR ?? []).map((r) => [r.dia, Number(r.ingresos)]))
  const diasMes = differenceInCalendarDays(hoy, inicioMes) + 1
  const ingresosPorDia = Array.from({ length: diasMes }, (_, i) => {
    const d = new Date(inicioMes)
    d.setDate(d.getDate() + i)
    const clave = format(d, "yyyy-MM-dd")
    return { dia: d.getDate(), fecha: clave, ingresos: porDiaMap.get(clave) ?? 0, domingo: getDay(d) === 0 }
  })

  // Asistencias por hora: hoy vs promedio del mismo día de la semana (últimas 4 semanas)
  const dow = getDay(ahora)
  const fechas = ultimas4.map((a) => parseISO(a.fecha))
  const porHora = Array.from({ length: 16 }, (_, i) => i + 7).map((h) => {
    const hoyN = fechas.filter((f) => f >= hoy && f.getHours() === h).length
    const previas = fechas.filter((f) => f < hoy && getDay(f) === dow && f.getHours() === h).length
    return { hora: `${h}`, hoy: h <= ahora.getHours() ? hoyN : null, promedio: Math.round((previas / 4) * 10) / 10 }
  })

  const porVencer = socios
    .filter((s) => s.estado.estado === "por_vencer" && s.estado.dias !== null)
    .sort((a, b) => (a.estado.dias ?? 0) - (b.estado.dias ?? 0))
  const vencidos = socios.filter((s) => s.estado.estado === "vencido" || s.estado.estado === "en_gracia")

  return {
    ingresos: { dia: dia.ingresos, mes: mes.ingresos, total: total.ingresos, mesEgresos: mes.egresos, diaPorMedio: dia.porMedio },
    asistenciasHoy: asistHoy,
    asistenciasAyer: asistAyer,
    sociosActivos: socios.filter((s) => s.activo).length,
    // Se registraron solos desde el QR y nadie les cobró: esperan que recepción los "apruebe" (mismo criterio que esNuevoQr en la tabla).
    nuevosQr: socios.filter((s) => s.altaQr && s.activo && !s.plan).length,
    porVencer,
    vencidos,
    ingresosPorDia,
    porHora,
    stockBajo: productos.filter((p) => p.activo && p.stock <= p.stockMinimo),
    cajasViejas: cajasAbiertas.filter((c) => parseISO(c.caja.apertura) < hoy),
    efectivoEnCaja: cajasAbiertas.reduce((t, c) => t + c.efectivoEsperado, 0),
    cantidadCajasAbiertas: cajasAbiertas.length,
  }
}

// ---------- Reportes ----------
export async function getReportes(dias = 30) {
  const sb = await db()
  const { gym } = await getSesion()
  const ahora = new Date()
  const desde = startOfDay(subDays(ahora, dias - 1))
  const anteriorDesde = subDays(desde, dias)

  const [actual, anterior, porDiaR, calorR, totalAsistencias, socios, ventasR, productos] = await Promise.all([
    getTotales(desde),
    getTotales(anteriorDesde, desde),
    sb.rpc("movimientos_por_dia", { p_desde: desde.toISOString() }).then(chequear),
    sb.rpc("asistencias_dia_hora", { p_desde: desde.toISOString() }).then(chequear),
    contarAsistencias(desde),
    getSociosBase(),
    sb.rpc("ventas_por_producto", { p_desde: desde.toISOString() }).then(chequear),
    getProductos(),
  ])

  const porDiaMap = new Map((porDiaR ?? []).map((r) => [r.dia, r]))
  const porDia = Array.from({ length: dias }, (_, i) => {
    const clave = format(subDays(startOfDay(ahora), dias - 1 - i), "yyyy-MM-dd")
    const r = porDiaMap.get(clave)
    return { fecha: clave, ingresos: Number(r?.ingresos ?? 0), egresos: Number(r?.egresos ?? 0) }
  })

  const semanas = Math.max(1, dias / 7)
  const calor: { dia: number; hora: number; promedio: number }[] = []
  for (let d = 1; d <= 6; d++) {
    for (let h = 7; h <= 22; h++) {
      const n = (calorR ?? []).find((r) => r.dow === d && r.hora === h)?.cantidad ?? 0
      calor.push({ dia: d, hora: h, promedio: Math.round((n / semanas) * 10) / 10 })
    }
  }

  const limite = subDays(ahora, gym.config.diasInactividad)
  const dejaronDeVenir = socios
    .filter((s) => s.activo && s.ultimaAsistencia && parseISO(s.ultimaAsistencia) < limite)
    .sort((a, b) => (b.ultimaAsistencia ?? "").localeCompare(a.ultimaAsistencia ?? ""))

  const prod = new Map(productos.map((p) => [p.id, p]))
  const ganancias = (ventasR ?? [])
    .filter((v) => prod.has(v.producto_id))
    .map((v) => {
      const p = prod.get(v.producto_id)!
      const u = v.unidades
      return { producto: p, unidades: u, ingresos: u * p.precio, costo: u * p.costo, ganancia: u * (p.precio - p.costo) }
    })
    .filter((g) => g.unidades > 0)
    .sort((a, b) => b.ganancia - a.ganancia)

  return { dias, actual, anterior, porDia, calor, dejaronDeVenir, ganancias, totalAsistencias }
}
