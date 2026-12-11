import { test } from "node:test"
import assert from "node:assert/strict"
import { ordenarBusqueda } from "./busqueda-socios"
import type { SocioIndice } from "@/lib/data"

const socio = (id: string, nombre: string, apellido: string, dni: string, estado: SocioIndice["estado"] = "al_dia"): SocioIndice => ({
  id, nombre, apellido, dni, estado,
  plan: "Mensual", planId: "p", planTipo: "mensual", precioPlan: 0, resumen: "", dias: null, vinoHoy: false, vencimiento: null, descuentoId: null,
})

const lista = [
  socio("1", "Ana", "Martínez", "30111222"),
  socio("2", "Mariana", "Paz", "40111222"),
  socio("3", "Martín", "Ferreyra", "22333444", "inactivo"),
  socio("4", "Marta", "Gómez", "35111999"),
  socio("5", "Lucas", "Ramírez", "11400000"),
]

test("búsqueda por DNI: con puntos, y el que empieza igual antes que el que lo contiene", () => {
  assert.deepEqual(ordenarBusqueda(lista, "40.111").map((s) => s.id), ["2"])
  assert.deepEqual(ordenarBusqueda(lista, "40").map((s) => s.id), ["2", "5"]) // 40111222 empieza; 11400000 contiene
})

test("búsqueda por nombre: sin acentos, varias palabras, inactivos al final", () => {
  // Todos empiezan con "mar"; a igual puntaje ordena por apellido y el inactivo queda último.
  assert.deepEqual(ordenarBusqueda(lista, "mar").map((s) => s.id), ["4", "1", "2", "3"])
  assert.deepEqual(ordenarBusqueda(lista, "gomez marta").map((s) => s.id), ["4"])
  assert.deepEqual(ordenarBusqueda(lista, "ramirez").map((s) => s.id), ["5"])
  assert.deepEqual(ordenarBusqueda(lista, "   "), [])
  assert.equal(ordenarBusqueda(lista, "mar", 2).length, 2)
})
