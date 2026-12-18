import { test } from "node:test"
import assert from "node:assert/strict"
import { anotarCobro, anotarLlegada, armarSocios, buscarEnSocios } from "./socios-local"
import type { IndiceOffline, SocioOffline } from "@/lib/data"

const AHORA = new Date(2026, 11, 18, 10, 0)
const AYER = new Date(2026, 11, 17, 19, 0).toISOString()
const HOY_TEMPRANO = new Date(2026, 11, 18, 8, 0).toISOString()

function socio(id: string, extra: Partial<SocioOffline> = {}): SocioOffline {
  return {
    id,
    nombre: "Ana",
    apellido: "Gómez",
    dni: "30111222",
    planId: "mensual",
    activo: true,
    vencimiento: "2027-01-10",
    clasesRestantes: null,
    ultimaAsistencia: AYER,
    descuentoId: null,
    ...extra,
  }
}

function indice(socios: SocioOffline[]): IndiceOffline {
  return {
    gymId: "gym-1",
    generado: AHORA.toISOString(),
    diasGracia: 5,
    planes: [
      { id: "mensual", nombre: "Mensual", tipo: "mensual", precio: 30000 },
      { id: "pack", nombre: "Pack 8 clases", tipo: "paquete", precio: 40000 },
    ],
    socios,
  }
}

test("calcula el estado de la cuota con las reglas del servidor", () => {
  const [alDia, gracia, vencido, inactivo] = armarSocios(
    indice([
      socio("a"),
      socio("b", { vencimiento: "2026-12-15" }),
      socio("c", { vencimiento: "2026-12-01" }),
      socio("d", { activo: false }),
    ]),
    [],
    AHORA,
  )
  assert.equal(alDia.estado, "al_dia")
  assert.equal(alDia.plan, "Mensual")
  assert.equal(alDia.precioPlan, 30000)
  assert.equal(gracia.estado, "en_gracia")
  assert.equal(vencido.estado, "vencido")
  assert.equal(inactivo.estado, "inactivo")
})

test("vinoHoy sale de la última asistencia guardada", () => {
  const [ayer, hoy] = armarSocios(indice([socio("a"), socio("b", { ultimaAsistencia: HOY_TEMPRANO })]), [], AHORA)
  assert.equal(ayer.vinoHoy, false)
  assert.equal(hoy.vinoHoy, true)
})

test("las llegadas sin enviar marcan que vino hoy y descuentan clases del paquete", () => {
  const datos = indice([socio("a"), socio("p", { planId: "pack", vencimiento: null, clasesRestantes: 3 })])
  const llegadas = [
    { socioId: "a", fecha: AHORA.toISOString() },
    { socioId: "p", fecha: HOY_TEMPRANO },
    { socioId: "p", fecha: AHORA.toISOString() },
  ]
  const [a, p] = armarSocios(datos, llegadas, AHORA)
  assert.equal(a.vinoHoy, true)
  assert.equal(p.vinoHoy, true)
  assert.equal(p.estado, "por_vencer")
  assert.equal(p.resumen, "Le queda 1 clase")
  // La copia original no se modifica.
  assert.equal(datos.socios[1].clasesRestantes, 3)
})

test("un paquete sin clases no baja de cero", () => {
  const [p] = armarSocios(indice([socio("p", { planId: "pack", clasesRestantes: 0 })]), [{ socioId: "p", fecha: AHORA.toISOString() }], AHORA)
  assert.equal(p.estado, "vencido")
  assert.equal(p.resumen, "Sin clases disponibles")
})

test("socio con un plan que ya no existe: queda como Sin plan", () => {
  const [s] = armarSocios(indice([socio("a", { planId: "borrado" })]), [], AHORA)
  assert.equal(s.plan, "Sin plan")
  assert.equal(s.precioPlan, 0)
})

test("busca por DNI y por nombre, sin tildes", () => {
  const socios = armarSocios(
    indice([socio("a"), socio("b", { nombre: "Martín", apellido: "Pérez", dni: "40999888" })]),
    [],
    AHORA,
  )
  assert.deepEqual(buscarEnSocios(socios, "40999").map((s) => s.id), ["b"])
  assert.deepEqual(buscarEnSocios(socios, "  martin perez ").map((s) => s.id), ["b"])
  assert.deepEqual(buscarEnSocios(socios, "gomez").map((s) => s.id), ["a"])
  assert.deepEqual(buscarEnSocios(socios, ""), [])
})

test("anotarLlegada actualiza solo a ese socio y la hora más nueva gana", () => {
  const datos = indice([socio("a", { ultimaAsistencia: HOY_TEMPRANO }), socio("b")])
  const vieja = anotarLlegada(datos, { socioId: "a", fecha: AYER })
  assert.equal(vieja.socios[0].ultimaAsistencia, HOY_TEMPRANO)
  const nueva = anotarLlegada(datos, { socioId: "a", fecha: AHORA.toISOString() })
  assert.equal(nueva.socios[0].ultimaAsistencia, AHORA.toISOString())
  assert.equal(nueva.socios[1], datos.socios[1])
})

test("anotarCobro deja al socio al día con el plan cobrado", () => {
  const datos = indice([socio("a", { vencimiento: "2026-12-01", activo: false }), socio("b")])
  const cobrado = anotarCobro(datos, { socioId: "a", planId: "mensual", vencimiento: "2027-01-18", clases: null })
  const [a] = armarSocios(cobrado, [], AHORA)
  assert.equal(a.estado, "al_dia")
  assert.equal(a.vencimiento, "2027-01-18")
  assert.equal(cobrado.socios[1], datos.socios[1])
})

test("anotarCobro de un paquete suma clases y no deja vencimiento", () => {
  const datos = indice([socio("p", { planId: "pack", vencimiento: null, clasesRestantes: 1 })])
  const cobrado = anotarCobro(datos, { socioId: "p", planId: "pack", vencimiento: "2027-01-18", clases: 8 })
  assert.equal(cobrado.socios[0].clasesRestantes, 9)
  assert.equal(cobrado.socios[0].vencimiento, null)
})
