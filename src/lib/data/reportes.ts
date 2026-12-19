import "server-only"
/** Datos: inicio (dashboard) y reportes. */
import { addMonths, differenceInCalendarDays, format, getDay, parseISO, startOfDay, startOfMonth, subDays, subMonths } from "date-fns"
import { cobrosEsperados, renovacionPorMes } from "@/lib/domain/finanzas"
import { db, todas, chequear, getSesion } from "./base"
import { puede } from "@/lib/permissions"
import { normalizarInicio, type PreferenciasInicio } from "@/lib/inicio"
import { getPlanes, getSedes, sedeFiltro } from "./config"
import { getSociosBase } from "./socios"
import { estadoApto, sinApto } from "@/lib/domain/apto"
import { contarAsistencias } from "./asistencias"
import { type ResumenCaja, medioCero, getCajasAbiertas, type Totales, getTotales, getProductos } from "./caja"

// ---------- Dashboard ----------
export async function getDashboard() {
  const sb = await db()
  const { usuario, gym } = await getSesion()
  // Los totales de plata, para quien ve Reportes.
  const esDueno = puede(usuario, "reportes.ver")
  const ahora = new Date()
  const hoy = startOfDay(ahora)
  const inicioMes = startOfMonth(ahora)
  const hace28 = subDays(hoy, 28)
  // El mes pasado hasta este mismo momento (date-fns ajusta el 31 al último día de un mes más corto).
  const mismoMomentoAnt = subMonths(ahora, 1)
  const inicioMesAnt = startOfMonth(mismoMomentoAnt)

  const vacio: Totales = { ingresos: 0, egresos: 0, porMedio: medioCero(), porCategoria: {} }
  const [dia, mes, total, socios, asistHoy, asistAyer, porDiaR, ultimas4, productos, cajasAbiertas, mesAnt, asistMes, asistMesAnt] = await Promise.all([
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
    esDueno ? getTotales(inicioMesAnt, mismoMomentoAnt) : vacio,
    contarAsistencias(inicioMes),
    contarAsistencias(inicioMesAnt, mismoMomentoAnt),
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
  const fmt = (d: Date) => format(d, "yyyy-MM-dd")
  const desdeMes = fmt(inicioMes)

  return {
    ingresos: { dia: dia.ingresos, mes: mes.ingresos, total: total.ingresos, mesEgresos: mes.egresos, diaPorMedio: dia.porMedio },
    asistenciasHoy: asistHoy,
    asistenciasAyer: asistAyer,
    sociosActivos: socios.filter((s) => s.activo).length,
    // Se registraron solos desde el QR y nadie les cobró: esperan que recepción los "apruebe" (mismo criterio que esNuevoQr en la tabla).
    nuevosQr: socios.filter((s) => s.altaQr && s.activo && !s.plan).length,
    /** Activos sin apto físico vigente (0 si el gimnasio no lo pide). */
    sinApto: gym.config.exigirApto ? socios.filter((s) => s.activo && sinApto(estadoApto(s.aptoVence, ahora))).length : 0,
    porVencer,
    vencidos,
    ingresosPorDia,
    porHora,
    stockBajo: productos.filter((p) => p.activo && p.stock <= p.stockMinimo),
    cajasViejas: cajasAbiertas.filter((c) => parseISO(c.caja.apertura) < hoy),
    efectivoEnCaja: cajasAbiertas.reduce((t, c) => t + c.efectivoEsperado, 0),
    cantidadCajasAbiertas: cajasAbiertas.length,
    /** Este mes contra el mes pasado hasta el mismo día y hora. */
    comparacion: {
      mesAnterior: new Intl.DateTimeFormat("es-AR", { month: "long" }).format(mismoMomentoAnt),
      ingresos: { actual: mes.ingresos, anterior: mesAnt.ingresos },
      asistencias: { actual: asistMes, anterior: asistMesAnt },
      altas: {
        actual: socios.filter((s) => s.fechaAlta >= desdeMes).length,
        anterior: socios.filter((s) => s.fechaAlta >= fmt(inicioMesAnt) && s.fechaAlta <= fmt(mismoMomentoAnt)).length,
      },
      /** Cuotas que vencieron este mes y todavía no se renovaron. */
      vencieronSinRenovar: vencidos.filter((s) => s.vencimiento && s.vencimiento >= desdeMes).length,
    },
  }
}

/** Bloques de Inicio que eligió ver la persona y en qué orden. */
export async function getPreferenciasInicio(): Promise<PreferenciasInicio> {
  const sb = await db()
  const { usuario } = await getSesion()
  const { data } = await sb.from("perfiles").select("inicio").eq("id", usuario.id).maybeSingle()
  return normalizarInicio(data?.inicio)
}

/** Meta del mes del gimnasio (null si no hay o si no ve Reportes). */
export async function getMeta(): Promise<{ ingresos: number | null; altas: number | null } | null> {
  const sb = await db()
  const { data } = await sb.from("metas_gimnasio").select("ingresos, altas").maybeSingle()
  if (!data || (data.ingresos === null && data.altas === null)) return null
  return { ingresos: data.ingresos === null ? null : Number(data.ingresos), altas: data.altas }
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

// ---------- Finanzas (Reportes) ----------
const MESES_FINANZAS = 6

/**
 * Finanzas del gimnasio: resultado de los últimos 6 meses (con altas y renovación de cuotas),
 * cobros esperados de los próximos 30 días e ingresos por plan del período elegido.
 * Los movimientos respetan la sede elegida; las cuotas (pagos y socios) son de todo el gimnasio.
 */
export async function getFinanzas(dias = 30) {
  const sb = await db()
  const { gym } = await getSesion()
  const ahora = new Date()
  const hoy = format(ahora, "yyyy-MM-dd")
  const meses = Array.from({ length: MESES_FINANZAS }, (_, i) => startOfMonth(subMonths(ahora, MESES_FINANZAS - 1 - i)))
  const desdePeriodo = startOfDay(subDays(ahora, dias - 1))
  // Cuotas que vencían en estos meses, más los pagos posteriores (que dicen si renovaron).
  const desdePagos = subMonths(meses[0], 2)

  const [totales, socios, planes, pagosR, sedes] = await Promise.all([
    Promise.all(meses.map((m, i) => getTotales(m, i === meses.length - 1 ? ahora : new Date(addMonths(m, 1).getTime() - 1)))),
    getSociosBase(),
    getPlanes(),
    todas((d, h) =>
      sb
        .from("pagos")
        .select("id, socio_id, plan_id, monto, monto_lista, fecha, vencimiento_hasta, movimiento:movimientos(anulado_at)")
        .or(`vencimiento_hasta.gte.${format(meses[0], "yyyy-MM-dd")},fecha.gte."${desdePagos.toISOString()}"`)
        .order("fecha")
        .order("id")
        .range(d, h),
    ),
    getSedes(),
  ])

  const pagos = pagosR
    .filter((p) => !p.movimiento?.anulado_at)
    .map((p) => ({
      socioId: p.socio_id,
      planId: p.plan_id,
      monto: Number(p.monto),
      lista: p.monto_lista === null ? null : Number(p.monto_lista),
      fecha: p.fecha,
      vencimientoHasta: p.vencimiento_hasta,
    }))

  const claves = meses.map((m) => format(m, "yyyy-MM"))
  const renovacion = renovacionPorMes(pagos, socios, claves, hoy, gym.config.diasGracia)
  const altas = new Map<string, number>()
  for (const s of socios) altas.set(s.fechaAlta.slice(0, 7), (altas.get(s.fechaAlta.slice(0, 7)) ?? 0) + 1)

  const porMes = claves.map((mes, i) => ({
    mes,
    enCurso: i === claves.length - 1,
    ingresos: totales[i].ingresos,
    egresos: totales[i].egresos,
    resultado: totales[i].ingresos - totales[i].egresos,
    altas: altas.get(mes) ?? 0,
    renovacion: renovacion[i],
  }))

  // Ingresos por plan en el período (cuotas cobradas, con el descuento que se hizo).
  const nombrePlan = new Map(planes.map((p) => [p.id, p.nombre]))
  const porPlanMap = new Map<string, { planId: string; nombre: string; cantidad: number; total: number; descuentos: number }>()
  for (const p of pagos) {
    if (parseISO(p.fecha) < desdePeriodo) continue
    const fila = porPlanMap.get(p.planId) ?? { planId: p.planId, nombre: nombrePlan.get(p.planId) ?? "Plan borrado", cantidad: 0, total: 0, descuentos: 0 }
    fila.cantidad++
    fila.total += p.monto
    if (p.lista !== null && p.lista > p.monto) fila.descuentos += p.lista - p.monto
    porPlanMap.set(p.planId, fila)
  }
  const porPlan = [...porPlanMap.values()].sort((a, b) => b.total - a.total)

  return {
    porMes,
    cobros: cobrosEsperados(
      socios.map((s) => ({ ...s, plan: s.plan ?? null })),
      gym.config,
      hoy,
      30,
    ),
    porPlan,
    variasSedes: sedes.sedes.length > 1,
  }
}
