import { test } from "node:test"
import assert from "node:assert/strict"
import { analizarArchivo, type AnalisisImportacion } from "./importar-socios"

const planes = [{ id: "plan-libre", nombre: "Pase libre" }]
const csv = (texto: string) => new TextEncoder().encode(texto).buffer as ArrayBuffer

async function analizar(texto: string, existentes: string[] = []): Promise<AnalisisImportacion> {
  const r = await analizarArchivo("socios.csv", csv(texto), new Set(existentes), planes)
  if ("error" in r) throw new Error(r.error)
  return r
}

test("importar: reconoce encabezados comunes y separa 'Apellido y Nombre'", async () => {
  const r = await analizar(
    "Apellido y Nombre;Nro. Documento;Celular;Vto.;Plan\n" +
      "PEREZ JUAN CARLOS;30.123.456;11 2345-6789;15/07/2026;pase libre\n" +
      "Gómez, Ana María;28123456;;01/08/26;Musculación\n",
  )
  assert.deepEqual(Object.keys(r.columnas).sort(), ["dni", "nombre", "plan", "telefono", "vencimiento"])
  const [a, b] = r.filas
  assert.equal(a.apellido, "Perez")
  assert.equal(a.nombre, "Juan Carlos")
  assert.equal(a.dni, "30123456")
  assert.equal(a.vencimiento, "2026-07-15")
  assert.equal(a.planId, "plan-libre")
  assert.equal(a.estado, "ok")
  assert.equal(b.apellido, "Gómez")
  assert.equal(b.nombre, "Ana María")
  assert.equal(b.vencimiento, "2026-08-01") // año de 2 cifras
  assert.deepEqual(r.planesSinCoincidir, ["Musculación"])
})

test("importar: marca existentes, repetidos y errores sin frenar el resto", async () => {
  const r = await analizar(
    "Nombre,Apellido,DNI,Email,Vencimiento\n" +
      "Ana,Paz,30111222,,\n" +
      "Ana,Paz,30111222,,\n" +
      "Luis,Sosa,20333444,,\n" +
      "Eva,Ruiz,123,,\n" +
      "Juan,Díaz,25000111,no-es-mail,\n" +
      "Sol,Vega,26000111,,31/02/2026\n",
    ["20333444"],
  )
  assert.deepEqual(
    r.filas.map((f) => f.estado),
    ["ok", "repetido", "existe", "error", "error", "error"],
  )
  assert.equal(r.filas[3].motivo, "El DNI tiene que tener 7 u 8 números.")
  assert.equal(r.filas[5].fila, 7) // número de fila tal como se ve en Excel
})

test("importar: fecha de nacimiento con año de 2 cifras es del siglo pasado", async () => {
  const r = await analizar("Nombre,Apellido,DNI,Fecha de nacimiento\nAna,Paz,30111222,15/03/85\nLuis,Sosa,20333444,02/01/05\n")
  assert.equal(r.filas[0].fechaNacimiento, "1985-03-15")
  assert.equal(r.filas[1].fechaNacimiento, "2005-01-02")
})

test("importar: archivos que no se pueden usar", async () => {
  const otro = await analizarArchivo("socios.pdf", csv("x"), new Set(), planes)
  assert.ok("error" in otro)
  const sinColumnas = await analizarArchivo("socios.csv", csv("Hola,Chau\n1,2\n"), new Set(), planes)
  assert.ok("error" in sinColumnas && sinColumnas.error.startsWith("No encontramos las columnas"))
  const vacio = await analizarArchivo("socios.csv", csv("Nombre,DNI\n"), new Set(), planes)
  assert.ok("error" in vacio && vacio.error.includes("no tiene socios"))
})
