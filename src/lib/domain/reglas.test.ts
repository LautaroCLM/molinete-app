import { test } from "node:test"
import assert from "node:assert/strict"
import { descuentoAplica, precioConDescuento, textoDescuento } from "./descuentos"
import { edad, proximoCumple } from "./cumpleanos"
import { imc, leerNumero } from "./mediciones"

const desc = { id: "d", nombre: "Promo", tipo: "porcentaje" as const, valor: 20, planes: null, desde: null, hasta: null, activo: true }

test("descuentos: vigencia, planes y activo", () => {
  assert.equal(descuentoAplica(desc, "p1", "2026-06-15"), true)
  assert.equal(descuentoAplica({ ...desc, activo: false }, "p1", "2026-06-15"), false)
  assert.equal(descuentoAplica({ ...desc, planes: ["p2"] }, "p1", "2026-06-15"), false)
  assert.equal(descuentoAplica({ ...desc, planes: ["p1"] }, "p1", "2026-06-15"), true)
  assert.equal(descuentoAplica({ ...desc, desde: "2026-06-16" }, "p1", "2026-06-15"), false)
  assert.equal(descuentoAplica({ ...desc, hasta: "2026-06-15" }, "p1", "2026-06-15"), true) // inclusive
  assert.equal(descuentoAplica({ ...desc, hasta: "2026-06-14" }, "p1", "2026-06-15"), false)
})

test("descuentos: precio final redondeado y nunca negativo", () => {
  assert.equal(precioConDescuento(25000, desc), 20000)
  assert.equal(precioConDescuento(9999, { tipo: "porcentaje", valor: 15 }), 8499)
  assert.equal(precioConDescuento(25000, { tipo: "monto", valor: 3000 }), 22000)
  assert.equal(precioConDescuento(2000, { tipo: "monto", valor: 3000 }), 0)
  assert.equal(textoDescuento({ tipo: "monto", valor: 2000 }), "$ 2.000 menos")
  assert.equal(textoDescuento({ tipo: "porcentaje", valor: 20 }), "20 %")
})

test("cumpleaños: edad antes y después del cumple", () => {
  assert.equal(edad("1990-06-15", new Date(2026, 5, 15)), 36)
  assert.equal(edad("1990-06-16", new Date(2026, 5, 15)), 35)
  assert.equal(proximoCumple("1990-06-15", new Date(2026, 5, 15)).dias, 0)
  const pasado = proximoCumple("1990-06-14", new Date(2026, 5, 15))
  assert.equal(pasado.cumple, 37)
  assert.equal(pasado.fecha.getFullYear(), 2027)
})

test("cumpleaños: el 29/2 se festeja el 28/2 en años no bisiestos", () => {
  const r = proximoCumple("2000-02-29", new Date(2027, 1, 1))
  assert.equal(r.fecha.getMonth(), 1)
  assert.equal(r.fecha.getDate(), 28)
  assert.equal(r.dias, 27)
  assert.equal(proximoCumple("2000-02-29", new Date(2028, 1, 1)).fecha.getDate(), 29)
  assert.equal(edad("2000-02-29", new Date(2027, 1, 28)), 27)
})

test("mediciones: IMC y lectura de números con coma", () => {
  assert.equal(imc(80, 180), 24.7)
  assert.equal(imc(null, 180), null)
  assert.equal(imc(80, 0), null)
  assert.equal(leerNumero("12,5"), 12.5)
  assert.equal(leerNumero(" 70 "), 70)
  assert.equal(leerNumero(""), null)
  assert.equal(leerNumero(null), null)
  assert.ok(Number.isNaN(leerNumero("abc")))
})
