import { test } from "node:test"
import assert from "node:assert/strict"
import { cobrosEsperados, renovacionPorMes, tasaRenovacion } from "./finanzas"

const config = { vencimiento: { tipo: "dias_desde_pago" as const, dias: 30 } }
const mensual = { tipo: "mensual" as const, precio: 30000, duracionDias: null }
const semanal = { tipo: "semanal" as const, precio: 9000, duracionDias: 7 }

test("renovación: pagó después, no pagó, o sigue en término", () => {
  const pagos = [
    { socioId: "a", fecha: "2026-10-01T10:00:00-03:00", vencimientoHasta: "2026-10-31" },
    { socioId: "a", fecha: "2026-10-30T10:00:00-03:00", vencimientoHasta: "2026-11-30" }, // renovó antes de vencer
    { socioId: "b", fecha: "2026-10-05T10:00:00-03:00", vencimientoHasta: "2026-11-04" }, // no volvió
    { socioId: "c", fecha: "2026-11-15T10:00:00-03:00", vencimientoHasta: "2026-12-15" }, // vence en diciembre, en gracia
    { socioId: "d", fecha: "2026-11-01T10:00:00-03:00", vencimientoHasta: null }, // por clase: no cuenta
  ]
  const socios = [
    { id: "a", activo: true, vencimiento: "2026-11-30" },
    { id: "b", activo: true, vencimiento: "2026-11-04" },
    { id: "c", activo: true, vencimiento: "2026-12-15" },
  ]
  const r = renovacionPorMes(pagos, socios, ["2026-10", "2026-11", "2026-12"], "2026-12-18", 5)
  assert.deepEqual(r[0], { mes: "2026-10", renovaron: 1, noRenovaron: 0, pendientes: 0 })
  // a: su cuota de noviembre venció el 30/11 y no pagó otra (pasaron 18 días > 5 de gracia) → no renovó.
  assert.deepEqual(r[1], { mes: "2026-11", renovaron: 0, noRenovaron: 2, pendientes: 0 })
  assert.deepEqual(r[2], { mes: "2026-12", renovaron: 0, noRenovaron: 0, pendientes: 1 })
  assert.equal(tasaRenovacion(r[0]), 100)
  assert.equal(tasaRenovacion(r[1]), 0)
  assert.equal(tasaRenovacion(r[2]), null)
})

test("renovación: un congelamiento que corrió el vencimiento deja la cuota pendiente", () => {
  const pagos = [{ socioId: "a", fecha: "2026-10-01T10:00:00-03:00", vencimientoHasta: "2026-10-31" }]
  const congelado = renovacionPorMes(pagos, [{ id: "a", activo: true, vencimiento: "2026-12-20" }], ["2026-10"], "2026-12-18", 5)
  assert.equal(congelado[0].pendientes, 1)
  const deBaja = renovacionPorMes(pagos, [{ id: "a", activo: false, vencimiento: "2026-12-20" }], ["2026-10"], "2026-12-18", 5)
  assert.equal(deBaja[0].noRenovaron, 1)
})

test("cobros esperados: por semana, con varias renovaciones del semanal", () => {
  const socios = [
    { activo: true, vencimiento: "2026-12-20", plan: mensual }, // semana 1
    { activo: true, vencimiento: "2027-01-10", plan: mensual }, // semana 4 (días 21-27)
    { activo: true, vencimiento: "2026-12-18", plan: semanal }, // 18, 25, 1, 8, 15 → 5 veces
    { activo: true, vencimiento: "2026-12-10", plan: mensual }, // vencido hace 8 días: por recuperar
    { activo: true, vencimiento: "2026-10-01", plan: mensual }, // vencido hace mucho: fuera
    { activo: false, vencimiento: "2026-12-22", plan: mensual }, // inactivo
    { activo: true, vencimiento: "2026-12-22", plan: { tipo: "paquete" as const, precio: 50000, duracionDias: 60 } },
    { activo: true, vencimiento: "2026-12-22", plan: null },
  ]
  const c = cobrosEsperados(socios, config, "2026-12-18", 30)
  assert.equal(c.tramos.length, 5)
  assert.deepEqual(
    c.tramos.map((t) => [t.desde, t.hasta, t.cantidad]),
    [
      ["2026-12-18", "2026-12-24", 2],
      ["2026-12-25", "2026-12-31", 1],
      ["2027-01-01", "2027-01-07", 1],
      ["2027-01-08", "2027-01-14", 2],
      ["2027-01-15", "2027-01-16", 1],
    ],
  )
  assert.equal(c.cantidad, 7)
  assert.equal(c.total, 2 * 30000 + 5 * 9000)
  assert.deepEqual(c.porRecuperar, { monto: 30000, cantidad: 1 })
})

test("cobros esperados: mensual con día fijo de vencimiento", () => {
  const diaFijo = { vencimiento: { tipo: "dia_fijo" as const, dia: 10 } }
  const c = cobrosEsperados([{ activo: true, vencimiento: "2026-12-10", plan: mensual }], diaFijo, "2026-12-01", 60)
  // 10/12 y el siguiente 10/1: dos cuotas en 60 días.
  assert.equal(c.cantidad, 2)
})
