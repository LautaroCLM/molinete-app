import { test } from "node:test"
import assert from "node:assert/strict"
import { estadoApto, sinApto } from "./apto"

const hoy = new Date(2026, 11, 18)

test("sin fecha: falta", () => {
  assert.deepEqual(estadoApto(null, hoy), { estado: "falta", dias: null, vence: null })
  assert.equal(sinApto(estadoApto("", hoy)), true)
})

test("vale hasta el día de vencimiento inclusive", () => {
  assert.equal(estadoApto("2026-12-18", hoy).estado, "por_vencer")
  assert.equal(estadoApto("2026-12-17", hoy).estado, "vencido")
  assert.equal(estadoApto("2026-12-17", hoy).dias, -1)
})

test("por vencer dentro de los 30 días; después, vigente", () => {
  assert.equal(estadoApto("2027-01-17", hoy).estado, "por_vencer")
  assert.equal(estadoApto("2027-01-18", hoy).estado, "vigente")
  assert.equal(sinApto(estadoApto("2027-01-18", hoy)), false)
})
