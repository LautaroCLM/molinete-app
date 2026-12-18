import { test } from "node:test"
import assert from "node:assert/strict"
import { almacenEnMemoria, crearCola, MAX_INTENTOS, type Manejador } from "./cola"

const AMBITO = "gym-1:usuario-1"

/** Cola con reloj e ids predecibles. */
function nuevaCola() {
  let t = 1000
  let n = 0
  const almacen = almacenEnMemoria()
  const cola = crearCola(almacen, { ahora: () => t++, nuevoId: () => `id-${++n}` })
  return { cola, almacen }
}

test("agrega en orden y cuenta por ámbito", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "asistencia", { socio: "a" })
  await cola.agregar(AMBITO, "asistencia", { socio: "b" })
  await cola.agregar("gym-2:usuario-9", "asistencia", { socio: "c" })
  assert.deepEqual((await cola.listar(AMBITO)).map((p) => (p.datos as { socio: string }).socio), ["a", "b"])
  assert.deepEqual(await cola.contar(AMBITO), { pendientes: 2, conProblema: 0 })
})

test("envía en orden, con el id como clave, y vacía la cola", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "asistencia", { socio: "a" })
  await cola.agregar(AMBITO, "asistencia", { socio: "b" })
  const enviados: string[] = []
  const r = await cola.sincronizar(AMBITO, {
    asistencia: async (datos, id) => {
      enviados.push(`${(datos as { socio: string }).socio}:${id}`)
      return { ok: true }
    },
  })
  assert.deepEqual(enviados, ["a:id-1", "b:id-2"])
  assert.deepEqual(r, { enviados: 2, conProblema: 0, quedan: 0, cortado: false })
  assert.deepEqual(await cola.contar(AMBITO), { pendientes: 0, conProblema: 0 })
})

test("sin conexión corta sin saltear y reintenta después en el mismo orden", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "asistencia", { socio: "a" })
  await cola.agregar(AMBITO, "asistencia", { socio: "b" })
  let online = false
  const enviados: string[] = []
  const manejadores: Record<string, Manejador> = {
    asistencia: async (datos) => {
      if (!online) throw new TypeError("Failed to fetch")
      enviados.push((datos as { socio: string }).socio)
      return { ok: true }
    },
  }
  const primero = await cola.sincronizar(AMBITO, manejadores)
  assert.deepEqual(primero, { enviados: 0, conProblema: 0, quedan: 2, cortado: true })
  assert.equal((await cola.listar(AMBITO))[0].intentos, 1)

  online = true
  await cola.sincronizar(AMBITO, manejadores)
  assert.deepEqual(enviados, ["a", "b"])
  assert.deepEqual(await cola.contar(AMBITO), { pendientes: 0, conProblema: 0 })
})

test("un rechazo definitivo queda con problema y no frena a los siguientes", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "venta", { producto: "agua" })
  await cola.agregar(AMBITO, "asistencia", { socio: "b" })
  const r = await cola.sincronizar(AMBITO, {
    venta: async () => ({ ok: false, reintentar: false, error: "Sin stock" }),
    asistencia: async () => ({ ok: true }),
  })
  assert.deepEqual(r, { enviados: 1, conProblema: 1, quedan: 0, cortado: false })
  const [conProblema] = await cola.listar(AMBITO)
  assert.equal(conProblema.estado, "con-problema")
  assert.equal(conProblema.error, "Sin stock")

  // No se reenvía solo; el usuario decide reintentar o descartar.
  let llamadas = 0
  await cola.sincronizar(AMBITO, { venta: async () => (llamadas++, { ok: true }) })
  assert.equal(llamadas, 0)
  await cola.reintentar(conProblema.id)
  await cola.sincronizar(AMBITO, { venta: async () => (llamadas++, { ok: true }) })
  assert.equal(llamadas, 1)
  assert.deepEqual(await cola.contar(AMBITO), { pendientes: 0, conProblema: 0 })
})

test("tras muchos errores pasajeros pasa a con problema", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "asistencia", { socio: "a" })
  const caido: Manejador = async () => ({ ok: false, reintentar: true, error: "Servidor caído" })
  for (let i = 0; i < MAX_INTENTOS; i++) await cola.sincronizar(AMBITO, { asistencia: caido })
  const [p] = await cola.listar(AMBITO)
  assert.equal(p.estado, "con-problema")
  assert.equal(p.intentos, MAX_INTENTOS)
})

test("un tipo desconocido queda con problema", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "algo-viejo", {})
  const r = await cola.sincronizar(AMBITO, {})
  assert.equal(r.conProblema, 1)
})

test("dos envíos a la vez comparten el mismo: nada se manda dos veces", async () => {
  const { cola } = nuevaCola()
  await cola.agregar(AMBITO, "asistencia", { socio: "a" })
  let llamadas = 0
  const lento: Manejador = async () => {
    llamadas++
    await new Promise((r) => setTimeout(r, 10))
    return { ok: true }
  }
  await Promise.all([cola.sincronizar(AMBITO, { asistencia: lento }), cola.sincronizar(AMBITO, { asistencia: lento })])
  assert.equal(llamadas, 1)
})

test("solo envía los del ámbito propio", async () => {
  const { cola } = nuevaCola()
  await cola.agregar("gym-2:otro", "asistencia", { socio: "ajeno" })
  let llamadas = 0
  await cola.sincronizar(AMBITO, { asistencia: async () => (llamadas++, { ok: true }) })
  assert.equal(llamadas, 0)
  assert.equal((await cola.listar("gym-2:otro")).length, 1)
})
