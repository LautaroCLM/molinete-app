import "server-only"
import ExcelJS from "exceljs"
import { normalizar } from "@/lib/format"

/** Columnas que se reconocen en el archivo (con los nombres más comunes de cada una). */
const ENCABEZADOS = {
  nombre: ["nombre", "nombres", "socio", "cliente", "nombre y apellido", "nombre completo", "apellido y nombre"],
  apellido: ["apellido", "apellidos"],
  dni: ["dni", "documento", "doc", "nro documento", "n documento", "numero de documento", "nro de documento", "nro doc"],
  telefono: ["telefono", "tel", "celular", "cel", "whatsapp", "movil", "telefono celular"],
  email: ["email", "e mail", "mail", "correo", "correo electronico"],
  plan: ["plan", "membresia", "abono", "tipo de plan"],
  vencimiento: ["vencimiento", "vence", "vto", "fecha de vencimiento", "proximo vencimiento", "vencimiento cuota"],
  fechaAlta: ["alta", "fecha de alta", "ingreso", "fecha de ingreso", "inscripcion", "fecha de inscripcion"],
  fechaNacimiento: ["fecha de nacimiento", "nacimiento", "fecha nacimiento", "fecha nac", "f nac", "f de nac", "cumpleanos", "cumple"],
  observaciones: ["observaciones", "obs", "notas", "nota", "comentarios"],
  emergenciaNombre: ["contacto de emergencia", "contacto emergencia", "emergencia", "en caso de emergencia", "nombre de emergencia", "persona de contacto"],
  emergenciaTelefono: ["telefono de emergencia", "telefono emergencia", "tel emergencia", "tel de emergencia", "celular de emergencia", "cel emergencia"],
} as const
export type Campo = keyof typeof ENCABEZADOS

export const MAX_FILAS = 2000

type Celda = string | Date | null
type OrdenNombre = "nombre_apellido" | "apellido_nombre"

export interface FilaImportada {
  fila: number
  nombre: string
  apellido: string
  dni: string
  telefono: string
  email: string
  observaciones: string
  fechaAlta: string | null
  vencimiento: string | null
  fechaNacimiento: string | null
  emergenciaNombre: string
  emergenciaTelefono: string
  planTexto: string
  planId: string | null
  estado: "ok" | "existe" | "repetido" | "error"
  motivo?: string
}

export interface AnalisisImportacion {
  filas: FilaImportada[]
  columnas: Partial<Record<Campo, string>>
  planesSinCoincidir: string[]
}

const limpiarEncabezado = (t: string) =>
  normalizar(t)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** Texto prolijo: "PEREZ JUAN" → "Perez Juan" (solo si venía todo en mayúsculas). */
function prolijo(t: string) {
  const s = t.replace(/\s+/g, " ").trim()
  if (s && s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(s)) return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
  return s
}

const iso = (a: number, m: number, d: number) => {
  const f = new Date(Date.UTC(a, m - 1, d))
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d && a >= 1900 && a <= 2100 ? f.toISOString().slice(0, 10) : null
}

/** Fecha de una celda: fecha de Excel, número de serie, dd/mm/aaaa (o aa) o aaaa-mm-dd. */
function aFecha(c: Celda): string | null | "invalida" {
  if (c === null || c === "") return null
  if (c instanceof Date) return isNaN(c.getTime()) ? "invalida" : iso(c.getUTCFullYear(), c.getUTCMonth() + 1, c.getUTCDate()) ?? "invalida"
  const t = c.trim()
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const f = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86400e3)
    return iso(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate()) ?? "invalida"
  }
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (m) {
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    return iso(a, Number(m[2]), Number(m[1])) ?? "invalida"
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3])) ?? "invalida"
  return "invalida"
}

/** Fecha de nacimiento: año de 2 cifras en el futuro → siglo pasado ("15/03/85" es 1985); entre 1900 y hoy. */
function fechaNacimiento(c: Celda): string | null | "invalida" {
  let f = aFecha(c)
  if (f === null || f === "invalida") return f
  const hoy = new Date().toISOString().slice(0, 10)
  if (f > hoy && Number(f.slice(0, 4)) >= 2000) f = `${Number(f.slice(0, 4)) - 100}${f.slice(4)}`
  return f < "1900-01-01" || f > hoy ? "invalida" : f
}

function textoCelda(v: ExcelJS.CellValue): Celda {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v)
  if (typeof v === "string" || typeof v === "boolean") return String(v)
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((p) => p.text).join("")
    if ("text" in v && typeof v.text === "string") return v.text
    if ("result" in v) return textoCelda(v.result as ExcelJS.CellValue)
  }
  return String(v)
}

async function leerXlsx(datos: ArrayBuffer): Promise<Celda[][]> {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(datos)
  const hoja = libro.worksheets.find((h) => h.actualRowCount > 0)
  if (!hoja) return []
  const filas: Celda[][] = []
  hoja.eachRow({ includeEmpty: true }, (row) => {
    const celdas: Celda[] = []
    for (let i = 1; i <= Math.min(row.cellCount, 40); i++) celdas.push(textoCelda(row.getCell(i).value))
    filas.push(celdas)
  })
  return filas
}

function leerCsv(datos: ArrayBuffer): Celda[][] {
  let texto: string
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(datos)
  } catch {
    texto = new TextDecoder("windows-1252").decode(datos) // CSV guardado por Excel en Windows
  }
  texto = texto.replace(/^﻿/, "")
  const primera = texto.split(/\r?\n/, 1)[0] ?? ""
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ","
  const filas: Celda[][] = []
  let fila: string[] = []
  let campo = ""
  let comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"'
        i++
      } else if (c === '"') comillas = false
      else campo += c
    } else if (c === '"') comillas = true
    else if (c === sep) {
      fila.push(campo)
      campo = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++
      fila.push(campo)
      filas.push(fila)
      fila = []
      campo = ""
    } else campo += c
  }
  if (campo || fila.length) {
    fila.push(campo)
    filas.push(fila)
  }
  return filas
}

/** Lee el archivo, reconoce las columnas y valida cada fila contra los socios y planes del gimnasio. */
export async function analizarArchivo(
  nombreArchivo: string,
  datos: ArrayBuffer,
  existentes: Set<string>,
  planes: { id: string; nombre: string }[],
): Promise<AnalisisImportacion | { error: string }> {
  const esCsv = /\.csv$/i.test(nombreArchivo)
  if (!esCsv && !/\.xlsx$/i.test(nombreArchivo)) return { error: "El archivo tiene que ser .xlsx (Excel) o .csv." }
  let filas: Celda[][]
  try {
    filas = esCsv ? leerCsv(datos) : await leerXlsx(datos)
  } catch {
    return { error: "No pudimos leer el archivo. Abrilo en Excel y guardalo de nuevo como .xlsx." }
  }

  // Busca la fila de encabezados entre las primeras 10.
  let filaEnc = -1
  let columnas: Partial<Record<Campo, number>> = {}
  let combinado: OrdenNombre | null = null
  for (let r = 0; r < Math.min(filas.length, 10) && filaEnc < 0; r++) {
    const det: Partial<Record<Campo, number>> = {}
    let comb = null as OrdenNombre | null
    filas[r].forEach((c, i) => {
      if (typeof c !== "string") return
      const h = limpiarEncabezado(c)
      for (const campo of Object.keys(ENCABEZADOS) as Campo[]) {
        if (det[campo] === undefined && (ENCABEZADOS[campo] as readonly string[]).includes(h)) {
          det[campo] = i
          if (campo === "nombre" && (h === "nombre y apellido" || h === "nombre completo")) comb = "nombre_apellido"
          if (campo === "nombre" && h === "apellido y nombre") comb = "apellido_nombre"
          break
        }
      }
    })
    if (det.dni !== undefined && det.nombre !== undefined) {
      filaEnc = r
      columnas = det
      combinado = det.apellido === undefined ? (comb ?? "nombre_apellido") : null
    }
  }
  if (filaEnc < 0) return { error: "No encontramos las columnas. La primera fila tiene que tener al menos “Nombre” y “DNI” (mirá la plantilla)." }

  const datosFilas = filas.slice(filaEnc + 1).filter((f) => f.some((c) => c !== null && String(c).trim() !== ""))
  if (datosFilas.length === 0) return { error: "El archivo no tiene socios debajo de los encabezados." }
  if (datosFilas.length > MAX_FILAS) return { error: `El archivo tiene ${datosFilas.length} filas: se pueden importar hasta ${MAX_FILAS} por vez. Dividilo en partes.` }

  const planPorNombre = new Map(planes.map((p) => [normalizar(p.nombre).trim(), p.id]))
  const sinCoincidir = new Set<string>()
  const vistos = new Set<string>()
  const col = (f: Celda[], campo: Campo) => (columnas[campo] === undefined ? null : (f[columnas[campo]!] ?? null))
  const txt = (c: Celda) => (c === null ? "" : c instanceof Date ? "" : c.trim())

  const resultado: FilaImportada[] = datosFilas.map((f, i) => {
    let nombre = prolijo(txt(col(f, "nombre")))
    let apellido = prolijo(txt(col(f, "apellido")))
    if (combinado && !apellido) {
      if (nombre.includes(",")) {
        const [a, ...n] = nombre.split(",")
        apellido = a.trim()
        nombre = n.join(",").trim()
      } else {
        const partes = nombre.split(" ")
        if (combinado === "apellido_nombre") {
          apellido = partes.shift() ?? ""
          nombre = partes.join(" ")
        } else {
          nombre = partes.shift() ?? ""
          apellido = partes.join(" ")
        }
      }
    }
    const dni = txt(col(f, "dni")).replace(/\D/g, "")
    const email = txt(col(f, "email")).toLowerCase()
    const planTexto = txt(col(f, "plan"))
    const planId = planTexto ? (planPorNombre.get(normalizar(planTexto).trim()) ?? null) : null
    if (planTexto && !planId) sinCoincidir.add(planTexto)
    const venc = aFecha(col(f, "vencimiento"))
    const alta = aFecha(col(f, "fechaAlta"))
    const nac = fechaNacimiento(col(f, "fechaNacimiento"))

    const base = {
      fila: filaEnc + 2 + i,
      nombre: nombre.slice(0, 80),
      apellido: apellido.slice(0, 80),
      dni,
      telefono: txt(col(f, "telefono")).slice(0, 40),
      email: email.slice(0, 120),
      observaciones: txt(col(f, "observaciones")).slice(0, 500),
      fechaAlta: alta === "invalida" ? null : alta,
      vencimiento: venc === "invalida" ? null : venc,
      fechaNacimiento: nac === "invalida" ? null : nac,
      emergenciaNombre: txt(col(f, "emergenciaNombre")).replace(/\s+/g, " ").slice(0, 60),
      emergenciaTelefono: txt(col(f, "emergenciaTelefono")).replace(/[^\d+]/g, "").slice(0, 20),
      planTexto,
      planId,
    }
    const error = (motivo: string): FilaImportada => ({ ...base, estado: "error", motivo })
    if (!nombre || !apellido) return error("Falta el nombre o el apellido.")
    if (!/^\d{7,8}$/.test(dni)) return error(dni ? "El DNI tiene que tener 7 u 8 números." : "Falta el DNI.")
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("El email no parece válido.")
    if (venc === "invalida") return error("No entendemos la fecha de vencimiento (usá dd/mm/aaaa).")
    if (alta === "invalida") return error("No entendemos la fecha de alta (usá dd/mm/aaaa).")
    if (nac === "invalida") return error("La fecha de nacimiento no es válida (usá dd/mm/aaaa).")
    if (vistos.has(dni)) return { ...base, estado: "repetido", motivo: "El DNI aparece más de una vez en el archivo." }
    vistos.add(dni)
    if (existentes.has(dni)) return { ...base, estado: "existe", motivo: "Ya está cargado en el gimnasio." }
    return { ...base, estado: "ok" }
  })

  const nombresColumnas: Partial<Record<Campo, string>> = {}
  for (const [campo, i] of Object.entries(columnas) as [Campo, number][]) nombresColumnas[campo] = String(filas[filaEnc][i] ?? "")
  return { filas: resultado, columnas: nombresColumnas, planesSinCoincidir: [...sinCoincidir] }
}
