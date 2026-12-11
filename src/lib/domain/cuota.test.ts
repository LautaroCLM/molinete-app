import { test } from "node:test"
import assert from "node:assert/strict"
import { format } from "date-fns"
import { calcularEstado, calcularNuevoVencimiento, congelamiento } from "./cuota"

const hoy = new Date(2026, 5, 15) // 15/06/2026
const cfg = { diasGracia: 5 }
const mensual = { tipo: "mensual" as const, duracionDias: null }
const ymd = (d: Date | null) => (d ? format(d, "yyyy-MM-dd") : null)
const socio = (vencimiento: string | null, extra: Partial<{ activo: boolean; clasesRestantes: number | null }> = {}) => ({
  activo: true,
  vencimiento,
  clasesRestantes: null,
  ...extra,
})

test("estado: al día, por vencer, hoy, mañana", () => {
  assert.equal(calcularEstado(socio("2026-07-15"), mensual, cfg, hoy).estado, "al_dia")
  assert.equal(calcularEstado(socio("2026-06-20"), mensual, cfg, hoy).resumen, "Vence en 5 días")
  assert.equal(calcularEstado(socio("2026-06-16"), mensual, cfg, hoy).resumen, "Vence mañana")
  assert.equal(calcularEstado(socio("2026-06-15"), mensual, cfg, hoy).resumen, "Vence hoy")
})

test("estado: días de gracia y vencido", () => {
  const gracia = calcularEstado(socio("2026-06-10"), mensual, cfg, hoy)
  assert.equal(gracia.estado, "en_gracia")
  assert.equal(gracia.dias, -5)
  assert.equal(calcularEstado(socio("2026-06-09"), mensual, cfg, hoy).estado, "vencido")
  assert.equal(calcularEstado(socio("2026-06-14"), mensual, cfg, hoy).resumen, "Venció hace 1 día, está en días de gracia")
})

test("estado: inactivo, sin pagos, por clase y paquete", () => {
  assert.equal(calcularEstado(socio("2026-07-15", { activo: false }), mensual, cfg, hoy).estado, "inactivo")
  assert.equal(calcularEstado(socio(null), mensual, cfg, hoy).resumen, "Sin pagos registrados")
  assert.equal(calcularEstado(socio(null), { tipo: "por_clase" }, cfg, hoy).estado, "por_clase")
  const paquete = { tipo: "paquete" as const }
  assert.equal(calcularEstado(socio(null, { clasesRestantes: 0 }), paquete, cfg, hoy).estado, "vencido")
  assert.equal(calcularEstado(socio(null, { clasesRestantes: 1 }), paquete, cfg, hoy).resumen, "Le queda 1 clase")
  assert.equal(calcularEstado(socio(null, { clasesRestantes: 2 }), paquete, cfg, hoy).estado, "por_vencer")
  assert.equal(calcularEstado(socio(null, { clasesRestantes: 3 }), paquete, cfg, hoy).estado, "al_dia")
})

test("nuevo vencimiento: días desde el pago, desde hoy o desde el vencimiento vigente", () => {
  const cfg30 = { vencimiento: { tipo: "dias_desde_pago" as const, dias: 30 } }
  assert.equal(ymd(calcularNuevoVencimiento(mensual, cfg30, null, hoy)), "2026-07-15")
  assert.equal(ymd(calcularNuevoVencimiento(mensual, cfg30, "2026-06-01", hoy)), "2026-07-15") // vencida: arranca hoy
  assert.equal(ymd(calcularNuevoVencimiento(mensual, cfg30, "2026-06-20", hoy)), "2026-07-20") // vigente: se suma
})

test("nuevo vencimiento: día fijo del mes", () => {
  const dia10 = { vencimiento: { tipo: "dia_fijo" as const, dia: 10 } }
  const dia20 = { vencimiento: { tipo: "dia_fijo" as const, dia: 20 } }
  assert.equal(ymd(calcularNuevoVencimiento(mensual, dia20, null, hoy)), "2026-06-20")
  assert.equal(ymd(calcularNuevoVencimiento(mensual, dia10, null, hoy)), "2026-07-10")
  assert.equal(ymd(calcularNuevoVencimiento(mensual, dia10, null, new Date(2026, 11, 20))), "2027-01-10") // cruza el año
})

test("nuevo vencimiento: planes por días, por clase y paquete", () => {
  const cfg = { vencimiento: { tipo: "dia_fijo" as const, dia: 10 } }
  assert.equal(ymd(calcularNuevoVencimiento({ tipo: "semanal", duracionDias: 7 }, cfg, null, hoy)), "2026-06-22")
  assert.equal(calcularNuevoVencimiento({ tipo: "por_clase", duracionDias: null }, cfg, null, hoy), null)
  assert.equal(calcularNuevoVencimiento({ tipo: "paquete", duracionDias: null }, cfg, null, hoy), null)
})

test("congelamiento: vigente, programado y terminado", () => {
  assert.equal(congelamiento({ congeladoDesde: "2026-06-10", congeladoHasta: "2026-06-30" }, hoy)?.estado, "congelada")
  assert.equal(congelamiento({ congeladoDesde: "2026-06-20", congeladoHasta: "2026-06-30" }, hoy)?.texto, "Se congela del 20/06 al 30/06")
  assert.equal(congelamiento({ congeladoDesde: "2026-06-01", congeladoHasta: "2026-06-14" }, hoy), null)
  assert.equal(congelamiento({ congeladoDesde: null, congeladoHasta: null }, hoy), null)
})
