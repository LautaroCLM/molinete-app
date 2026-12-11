import { test } from "node:test"
import assert from "node:assert/strict"
import { rutaInterna } from "./utils"
import { dni, iniciales, normalizar } from "./format"
import { armarMensaje, cuandoCuota, enlaceWhatsApp, normalizarTelefono } from "./whatsapp"

test("rutaInterna: deja pasar rutas propias y frena otros sitios", () => {
  assert.equal(rutaInterna("/clientes"), "/clientes")
  assert.equal(rutaInterna("/q/abc?x=1"), "/q/abc?x=1")
  for (const mala of ["//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
    assert.equal(rutaInterna(mala), "/", String(mala))
  }
  assert.equal(rutaInterna("//evil.com", "/bienvenida"), "/bienvenida")
})

test("formato: DNI, iniciales y búsqueda sin acentos", () => {
  assert.equal(dni("30123456"), "30.123.456")
  assert.equal(dni("30.123.456"), "30.123.456")
  assert.equal(iniciales({ nombre: "martín", apellido: "ferreyra" }), "MF")
  assert.equal(normalizar(" Peña Ñandú. "), "pena nandu")
})

test("WhatsApp: celulares argentinos en todos los formatos comunes", () => {
  const casos: [string, string | null][] = [
    ["11 2345-6789", "5491123456789"],
    ["011 15 2345-6789", "5491123456789"],
    ["+54 9 11 2345 6789", "5491123456789"],
    ["5491123456789", "5491123456789"],
    ["0351 15 555-1234", "5493515551234"],
    ["(2944) 15 41-2345", "5492944412345"],
    ["1234", null],
    ["", null],
  ]
  for (const [entrada, esperado] of casos) assert.equal(normalizarTelefono(entrada), esperado, entrada)
})

test("WhatsApp: texto del aviso según el estado de la cuota", () => {
  assert.equal(cuandoCuota({ estado: "por_vencer", dias: 0, vencimiento: "2026-06-15", clases: null })?.cuando, "vence hoy (15/06)")
  assert.equal(cuandoCuota({ estado: "por_vencer", dias: 3, vencimiento: "2026-06-18", clases: null })?.cuando, "vence en 3 días (18/06)")
  assert.equal(cuandoCuota({ estado: "en_gracia", dias: -1, vencimiento: "2026-06-14", clases: null })?.cuando, "venció ayer (14/06)")
  assert.equal(cuandoCuota({ estado: "vencido", dias: -9, vencimiento: "2026-06-06", clases: null })?.tipo, "vencida")
  assert.equal(cuandoCuota({ estado: "al_dia", dias: 20, vencimiento: "2026-07-05", clases: null }), null)
  assert.equal(cuandoCuota({ estado: "por_vencer", dias: null, vencimiento: null, planTipo: "paquete", clases: 1 })?.cuando, "está por terminarse: te quedan 1 clase")
})

test("WhatsApp: plantilla y enlace", () => {
  const m = armarMensaje("Hola {nombre}, tu cuota de {gimnasio} {cuando}.", { nombre: "Ana", gimnasio: "Fuerza Sur", plan: "Mensual", cuando: "vence hoy", vence: "15/06" })
  assert.equal(m, "Hola Ana, tu cuota de Fuerza Sur vence hoy.")
  assert.ok(enlaceWhatsApp("5491123456789", "Hola & chau").includes("5491123456789"))
  assert.ok(enlaceWhatsApp("5491123456789", "Hola & chau").includes(encodeURIComponent("Hola & chau")))
})
