"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Copy, Download, Share2 } from "@/components/iconos"
import { toast } from "sonner"
import { COLOR_RE } from "@/lib/color"
import { e1rm } from "@/lib/entrenamiento"
import { fecha, num } from "@/lib/format"
import { cn } from "@/lib/utils"

/** Lo que se hizo en el entrenamiento (series marcadas como hechas). */
export interface EjercicioHecho {
  nombre: string
  series: { peso: number | null; reps: number | null }[]
}

export interface DatosTarjetas {
  diaNombre: string
  duracionSeg: number
  volumen: number
  series: number
  ejercicios: EjercicioHecho[]
  /** Ejercicios en los que se batió el récord (los devuelve el servidor). */
  records: string[]
  gymNombre: string
  gymLogo: string | null
  gymColor: string | null
}

type Icono = "trofeo" | "pesa" | "reloj"
interface Tarjeta {
  clave: string
  etiqueta: string
  icono: Icono
  valor: string
  titulo: string
  subtitulo: string
  detalle?: string
  stats?: { valor: string; etiqueta: string }[]
}

const W = 1080
const H = 1920
const TINTA = "#161a22"
const FONDO = "#0b100e"
const GRIS = "#a3ada8"
const MENTA = "#2fd68f"

// Íconos Solar bold duotone (24×24, 480 Design, CC BY 4.0), los mismos de la app, dibujados con relleno.
// Cada trazo es el `d` del path, o [d, opacidad, 1 si es evenodd].
type Trazo = string | [string, number, number]
const ICONOS: Record<Icono, Trazo[]> = {
  trofeo: [
    ["M14.1803 18.6963C14.6569 18.6963 15.0672 19.0327 15.1608 19.5L15.4577 21.25H8.54262L8.8395 19.5C8.93305 19.0327 9.34337 18.6963 9.81997 18.6963H14.1803Z", 0.5, 0],
    ["M12.0006 2C13.784 2.00002 15.2536 2.15704 16.3776 2.34668C17.5161 2.53877 18.0855 2.63489 18.5612 3.2207C19.0368 3.80653 19.0118 4.43984 18.9616 5.70605C18.7808 10.259 17.7603 15.9998 12.0006 16C6.24069 16 5.22046 10.2591 5.03969 5.70605C4.98943 4.43991 4.96354 3.80651 5.43911 3.2207C5.91482 2.63481 6.48495 2.53881 7.62368 2.34668C8.74769 2.15705 10.2173 2 12.0006 2Z", 0.5, 0],
    "M18 21.25C18.4142 21.25 18.75 21.5858 18.75 22C18.75 22.4142 18.4142 22.75 18 22.75H6C5.58579 22.75 5.25 22.4142 5.25 22C5.25 21.5858 5.58579 21.25 6 21.25H18Z",
    "M12.75 18.6963H11.25V15.9658C11.4906 15.9885 11.7405 16 12 16C12.2594 16 12.5094 15.9885 12.75 15.9658V18.6963Z",
    "M5.01758 5.08691C5.02225 5.27545 5.03012 5.48073 5.03906 5.70605C5.12737 7.93046 5.41648 10.4385 6.36035 12.4219L3.54297 10.8574C2.79055 10.4394 2.41422 10.23 2.20703 9.87793C2 9.52592 2.00002 9.0956 2 8.23535V8.16211C1.99997 7.11866 2.00009 6.59692 2.2832 6.2041C2.56635 5.81128 3.06173 5.64641 4.05176 5.31641L5 5L5.01758 5.08691Z",
    "M19.9482 5.31641C20.9383 5.64642 21.4337 5.81126 21.7168 6.2041C21.9999 6.59692 22 7.11865 22 8.16211V8.23535C22 9.09558 22 9.52593 21.793 9.87793C21.5858 10.23 21.2094 10.4394 20.457 10.8574L17.6406 12.4219C18.5844 10.4385 18.8726 7.93036 18.9609 5.70605C18.9699 5.47994 18.9787 5.27404 18.9834 5.08496L19 5L19.9482 5.31641Z",
    "M12 5C12.2841 5 12.4745 5.34079 12.8545 6.02246L12.9521 6.19922C13.0601 6.39281 13.1141 6.48982 13.1982 6.55371C13.2824 6.61762 13.388 6.64103 13.5977 6.68848L13.7881 6.73145C14.526 6.8984 14.8946 6.98237 14.9824 7.26465C15.07 7.5468 14.8191 7.84084 14.3164 8.42871L14.1855 8.58105C14.0426 8.74817 13.9716 8.83216 13.9395 8.93555C13.9074 9.03887 13.9179 9.15027 13.9395 9.37305L13.959 9.57617C14.035 10.3606 14.0732 10.7531 13.8438 10.9277C13.6139 11.1022 13.268 10.9431 12.5771 10.625L12.3984 10.543C12.2022 10.4526 12.104 10.4072 12 10.4072C11.896 10.4072 11.7978 10.4526 11.6016 10.543L11.4229 10.625C10.732 10.9431 10.3861 11.1022 10.1563 10.9277C9.92683 10.7531 9.965 10.3606 10.041 9.57617L10.0605 9.37305C10.0821 9.15027 10.0926 9.03887 10.0605 8.93555C10.0284 8.83216 9.95736 8.74817 9.81445 8.58105L9.68359 8.42871C9.18087 7.84084 8.93 7.5468 9.01758 7.26465C9.10536 6.98237 9.47401 6.8984 10.2119 6.73145L10.4023 6.68848C10.612 6.64103 10.7176 6.61762 10.8018 6.55371C10.8859 6.48982 10.9399 6.39281 11.0479 6.19922L11.1455 6.02246C11.5255 5.34079 11.7159 5 12 5Z",
  ],
  pesa: [
    ["M4.2915 15.3036L8.69636 19.7085L9.06343 20.0756L9.79757 20.8097C10.4837 21.4959 10.8268 21.8389 11.2299 21.9469C11.4939 22.0177 11.7719 22.0177 12.036 21.9469C12.4391 21.8389 12.7821 21.4959 13.4683 20.8097C14.1544 20.1236 14.4975 19.7805 14.6055 19.3774C14.6763 19.1134 14.6763 18.8353 14.6055 18.5713C14.4975 18.1682 14.1544 17.8251 13.4683 17.139L12.3671 16.0378L7.96221 11.6329L6.861 10.5317C6.17486 9.84557 5.83179 9.5025 5.42871 9.3945C5.16466 9.32374 4.88662 9.32374 4.62257 9.3945C4.21949 9.5025 3.87642 9.84557 3.19028 10.5317C2.50414 11.2179 2.16107 11.5609 2.05306 11.964C1.98231 12.2281 1.98231 12.5061 2.05306 12.7701C2.16107 13.1732 2.50414 13.5163 3.19028 14.2024L4.2915 15.3036ZM16.0378 12.3671L11.6329 7.96221L10.5317 6.861C9.84557 6.17486 9.5025 5.83178 9.3945 5.42871C9.32374 5.16465 9.32374 4.88662 9.3945 4.62257C9.5025 4.21949 9.84557 3.87642 10.5317 3.19028C11.2179 2.50414 11.5609 2.16107 11.964 2.05307C12.2281 1.98231 12.5061 1.98231 12.7701 2.05307C13.1732 2.16107 13.5163 2.50414 14.2024 3.19028L15.3036 4.2915L19.7046 8.70027L20.0756 9.06343L20.8097 9.79757C21.4959 10.4837 21.8389 10.8268 21.9469 11.2299C22.0177 11.4939 22.0177 11.7719 21.9469 12.036C21.8389 12.4391 21.4959 12.7821 20.8097 13.4683C20.1236 14.1544 19.7805 14.4975 19.3774 14.6055C19.1134 14.6763 18.8353 14.6763 18.5713 14.6055C18.1682 14.4975 17.8251 14.1544 17.139 13.4683L16.0378 12.3671Z", 1, 1],
    ["M8.69727 19.709L8.33008 20.0752C7.63792 20.7674 7.29138 21.1143 6.86133 21.1143C6.43137 21.1142 6.08561 20.7672 5.39355 20.0752L3.9248 18.6074C3.23268 17.9153 2.88672 17.5687 2.88672 17.1387C2.88693 16.7088 3.23295 16.3628 3.9248 15.6709L4.29199 15.3037L8.69727 19.709Z", 0.5, 0],
    ["M16.0381 12.3672L12.3682 16.0371L7.96289 11.6328L11.6338 7.96191L16.0381 12.3672Z", 0.5, 0],
    ["M17.1396 2.88574C17.5697 2.88574 17.9163 3.2317 18.6084 3.92383L20.2021 5.51855C20.8103 6.12828 21.1151 6.4573 21.1152 6.86035C21.1152 7.2904 20.7683 7.63694 20.0762 8.3291L19.7061 8.7002L15.3047 4.29102L15.6719 3.92383C16.3637 3.23197 16.7098 2.88596 17.1396 2.88574Z", 0.5, 0],
  ],
  reloj: [
    ["M12 22C16.9706 22 21 17.9706 21 13C21 8.02944 16.9706 4 12 4C7.02944 4 3 8.02944 3 13C3 17.9706 7.02944 22 12 22Z", 0.5, 0],
    "M12 8.25C12.4142 8.25 12.75 8.58579 12.75 9V13C12.75 13.4142 12.4142 13.75 12 13.75C11.5858 13.75 11.25 13.4142 11.25 13V9C11.25 8.58579 11.5858 8.25 12 8.25Z",
    "M14 1C14.4142 1 14.75 1.33579 14.75 1.75C14.75 2.16421 14.4142 2.5 14 2.5H10C9.58579 2.5 9.25 2.16421 9.25 1.75C9.25 1.33579 9.58579 1 10 1H14Z",
  ],
}

const kg = (n: number) => `${num(Math.round(n * 10) / 10)} kg`

function duracion(seg: number) {
  const min = Math.max(1, Math.round(seg / 60))
  const h = Math.floor(min / 60)
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`
}

/** Arma las tarjetas posibles: resumen, cada récord (hasta 3) y el mayor peso del día. */
export function armarTarjetas(d: DatosTarjetas): Tarjeta[] {
  const hoy = fecha(new Date())
  const tarjetas: Tarjeta[] = [
    {
      clave: "resumen",
      etiqueta: "Resumen",
      icono: "reloj",
      valor: duracion(d.duracionSeg),
      titulo: d.diaNombre || "Entrenamiento",
      subtitulo: `Entrenamiento de hoy · ${hoy}`,
      stats: [
        { valor: num(Math.round(d.volumen)), etiqueta: "kg levantados" },
        { valor: num(d.series), etiqueta: d.series === 1 ? "serie" : "series" },
        { valor: num(d.ejercicios.length), etiqueta: d.ejercicios.length === 1 ? "ejercicio" : "ejercicios" },
      ],
    },
  ]

  for (const nombre of d.records.slice(0, 3)) {
    const ej = d.ejercicios.find((e) => e.nombre.trim().toLowerCase() === nombre.trim().toLowerCase())
    const mejor = ej?.series
      .filter((s) => s.peso !== null && s.reps !== null && s.peso > 0 && s.reps > 0)
      .map((s) => ({ ...s, v: e1rm(s.peso!, s.reps!) }))
      .sort((a, b) => b.v - a.v)[0]
    if (!mejor) continue
    tarjetas.push({
      clave: `record-${nombre}`,
      etiqueta: `Récord: ${nombre}`,
      icono: "trofeo",
      valor: kg(mejor.v),
      titulo: nombre,
      subtitulo: "¡Nuevo récord! · 1RM estimado",
      detalle: `${kg(mejor.peso!)} × ${mejor.reps} · ${hoy}`,
    })
  }

  let pesado: { nombre: string; peso: number; reps: number | null } | null = null
  for (const e of d.ejercicios)
    for (const s of e.series) if (s.peso !== null && s.peso > 0 && (!pesado || s.peso > pesado.peso)) pesado = { nombre: e.nombre, peso: s.peso, reps: s.reps }
  if (pesado)
    tarjetas.push({
      clave: "peso",
      etiqueta: "Mayor peso",
      icono: "pesa",
      valor: kg(pesado.peso),
      titulo: pesado.nombre,
      subtitulo: "El mayor peso de hoy",
      detalle: pesado.reps ? `${kg(pesado.peso)} × ${pesado.reps} · ${hoy}` : hoy,
    })
  return tarjetas
}

function cargarImagen(src: string, cors = false): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image()
    if (cors) img.crossOrigin = "anonymous"
    img.onload = () => res(img)
    img.onerror = () => res(null)
    img.src = src
  })
}

function redondeado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Recorta el texto con "…" para que entre en el ancho. */
function ajustar(ctx: CanvasRenderingContext2D, texto: string, ancho: number) {
  if (ctx.measureText(texto).width <= ancho) return texto
  let t = texto
  while (t.length > 1 && ctx.measureText(t + "…").width > ancho) t = t.slice(0, -1)
  return t.trimEnd() + "…"
}

/** Parte el texto en renglones que entren en el ancho (el último se recorta con "…"). */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number, max: number) {
  const palabras = texto.split(/\s+/)
  const lineas: string[] = []
  let actual = ""
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p
    if (ctx.measureText(prueba).width <= ancho || !actual) actual = prueba
    else {
      lineas.push(actual)
      actual = p
    }
  }
  if (actual) lineas.push(actual)
  if (lineas.length <= max) return lineas
  return [...lineas.slice(0, max - 1), ajustar(ctx, lineas.slice(max - 1).join(" "), ancho)]
}

function fuente(variable: string, respaldo: string) {
  const f = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  return f || respaldo
}

/** Dibuja la tarjeta en formato historia de Instagram (1080×1920) y devuelve el PNG. */
async function dibujar(t: Tarjeta, d: DatosTarjetas, recursos: Recursos): Promise<Blob | null> {
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  const acento = d.gymColor && COLOR_RE.test(d.gymColor) ? d.gymColor : MENTA
  const display = recursos.display
  const sans = recursos.sans

  ctx.fillStyle = FONDO
  ctx.fillRect(0, 0, W, H)

  // Tarjeta
  const cx = 80
  const cy = 520
  const cw = W - 160
  const ch = 880
  ctx.save()
  redondeado(ctx, cx, cy, cw, ch, 64)
  ctx.fillStyle = TINTA
  ctx.fill()
  ctx.clip()
  // Brillo del color del gimnasio y el disco de Molinete de fondo, recortados por la tarjeta.
  const brillo = ctx.createRadialGradient(cx + cw, cy, 0, cx + cw, cy, 760)
  brillo.addColorStop(0, acento + "55")
  brillo.addColorStop(1, acento + "00")
  ctx.fillStyle = brillo
  ctx.fillRect(cx, cy, cw, ch)
  if (recursos.simbolo) {
    ctx.globalAlpha = 0.07
    ctx.drawImage(recursos.simbolo, cx + cw - 470, cy - 150, 640, 640)
    ctx.globalAlpha = 1
  }
  ctx.restore()

  // Ícono
  ctx.save()
  ctx.translate(cx + 72, cy + 96)
  ctx.scale(5.4, 5.4)
  ctx.fillStyle = t.icono === "trofeo" ? "#f5c518" : acento
  for (const p of ICONOS[t.icono]) {
    const [d, opacidad, par] = typeof p === "string" ? [p, 1, 0] : p
    ctx.globalAlpha = opacidad
    ctx.fill(new Path2D(d), par ? "evenodd" : "nonzero")
  }
  ctx.restore()

  const izq = cx + 72
  const ancho = cw - 144
  ctx.textBaseline = "alphabetic"
  ctx.fillStyle = "#ffffff"
  ctx.font = `700 ${t.valor.length > 9 ? 150 : 180}px ${display}`
  ctx.fillText(ajustar(ctx, t.valor, ancho), izq, cy + 420)

  ctx.font = `600 70px ${display}`
  const titulo = renglones(ctx, t.titulo, ancho, t.stats ? 1 : 2)
  titulo.forEach((l, i) => ctx.fillText(l, izq, cy + 510 + i * 74))
  const extra = (titulo.length - 1) * 74

  ctx.fillStyle = GRIS
  ctx.font = `500 42px ${sans}`
  ctx.fillText(ajustar(ctx, t.subtitulo, ancho), izq, cy + 572 + extra)
  if (t.detalle) ctx.fillText(ajustar(ctx, t.detalle, ancho), izq, cy + 630 + extra)

  if (t.stats) {
    const col = ancho / t.stats.length
    t.stats.forEach((s, i) => {
      const x = izq + i * col
      ctx.fillStyle = "#ffffff"
      ctx.font = `700 76px ${display}`
      ctx.fillText(ajustar(ctx, s.valor, col - 24), x, cy + 690)
      ctx.fillStyle = GRIS
      ctx.font = `500 34px ${sans}`
      ctx.fillText(ajustar(ctx, s.etiqueta, col - 24), x, cy + 736)
    })
  }

  // Pie: gimnasio a la izquierda, Molinete a la derecha.
  const pieY = cy + ch - 92
  let xNombre = izq
  if (recursos.logo) {
    ctx.save()
    redondeado(ctx, izq, pieY - 40, 80, 80, 20)
    ctx.fillStyle = "#ffffff"
    ctx.fill()
    ctx.clip()
    const lado = Math.max(recursos.logo.width, recursos.logo.height) || 1
    const lw = (recursos.logo.width / lado) * 80
    const lh = (recursos.logo.height / lado) * 80
    ctx.drawImage(recursos.logo, izq + (80 - lw) / 2, pieY - 40 + (80 - lh) / 2, lw, lh)
    ctx.restore()
    xNombre += 100
  }
  const anchoMarca = recursos.marca ? 240 : 0
  ctx.fillStyle = "#ffffff"
  ctx.font = `600 40px ${sans}`
  ctx.textBaseline = "middle"
  ctx.fillText(ajustar(ctx, d.gymNombre, cx + cw - 72 - anchoMarca - 32 - xNombre), xNombre, pieY)
  if (recursos.marca) {
    const mh = (anchoMarca * recursos.marca.height) / recursos.marca.width
    ctx.globalAlpha = 0.9
    ctx.drawImage(recursos.marca, cx + cw - 72 - anchoMarca, pieY - mh / 2, anchoMarca, mh)
    ctx.globalAlpha = 1
  }

  return new Promise((res) => canvas.toBlob((b) => res(b), "image/png"))
}

interface Recursos {
  simbolo: HTMLImageElement | null
  marca: HTMLImageElement | null
  logo: HTMLImageElement | null
  display: string
  sans: string
}

async function cargarRecursos(gymLogo: string | null): Promise<Recursos> {
  const display = fuente("--font-barlow-condensed", "sans-serif")
  const sans = fuente("--font-archivo", "sans-serif")
  await Promise.all([document.fonts.load(`700 100px ${display}`), document.fonts.load(`600 100px ${display}`), document.fonts.load(`500 40px ${sans}`), document.fonts.load(`600 40px ${sans}`)]).catch(() => {})
  const [simbolo, marca, logo] = await Promise.all([
    cargarImagen("/marca/simbolo-blanco.svg"),
    cargarImagen("/marca/molinete-blanco.svg"),
    // El logo del gimnasio viene de otro dominio: sin CORS no se puede dibujar, y la tarjeta sale con el nombre solo.
    gymLogo ? cargarImagen(gymLogo, true) : Promise.resolve(null),
  ])
  return { simbolo, marca, logo, display, sans }
}

interface Generada {
  tarjeta: Tarjeta
  blob: Blob
  url: string
}

/** Carrusel de tarjetas y opciones para compartir (historias, más, copiar texto, descargar). */
export function CompartirEntrenamiento({ datos }: { datos: DatosTarjetas }) {
  const [generadas, setGeneradas] = useState<Generada[] | null>(null)
  const [elegida, setElegida] = useState(0)
  const pista = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivo = true
    const urls: string[] = []
    ;(async () => {
      const recursos = await cargarRecursos(datos.gymLogo)
      const lista: Generada[] = []
      for (const t of armarTarjetas(datos)) {
        const blob = await dibujar(t, datos, recursos).catch(() => null)
        if (!blob) continue
        const url = URL.createObjectURL(blob)
        urls.push(url)
        lista.push({ tarjeta: t, blob, url })
      }
      if (vivo) setGeneradas(lista)
    })()
    return () => {
      vivo = false
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [datos])

  if (generadas === null)
    return (
      <div className="w-full" aria-busy="true" aria-label="Preparando las tarjetas para compartir">
        <div className="carga-brillo mx-auto aspect-[1080/1000] w-[85%] rounded-3xl" />
      </div>
    )
  if (generadas.length === 0) return null

  const actual = generadas[Math.min(elegida, generadas.length - 1)]
  const archivo = () => new File([actual.blob], `molinete-${actual.tarjeta.clave.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`, { type: "image/png" })

  // La tarjeta elegida es la que quedó centrada en el carrusel.
  function alDesplazar() {
    const el = pista.current
    if (!el) return
    const i = Math.round(el.scrollLeft / (el.scrollWidth / generadas!.length))
    if (i !== elegida) setElegida(Math.max(0, Math.min(generadas!.length - 1, i)))
  }
  function irA(i: number) {
    const cont = pista.current
    const el = cont?.children[i] as HTMLElement | undefined
    if (!cont || !el) return
    const destino = el.offsetLeft - (cont.clientWidth - el.clientWidth) / 2
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches
    cont.scrollTo({ left: destino, behavior: suave ? "smooth" : "auto" })
    // Respaldo: si el navegador no animó el desplazamiento, salta directo.
    setTimeout(() => {
      if (Math.abs(cont.scrollLeft - destino) > 4) cont.scrollLeft = destino
    }, 450)
    setElegida(i)
  }

  async function compartir() {
    const f = archivo()
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] })
      } catch {
        // El usuario canceló.
      }
    } else {
      descargar()
      toast("Tu celular no permite compartir directo: la imagen se descargó para que la subas.")
    }
  }
  function descargar() {
    const a = document.createElement("a")
    a.href = actual.url
    a.download = archivo().name
    a.click()
  }
  async function copiarTexto() {
    try {
      await navigator.clipboard.writeText(textoResumen(datos))
      toast.success("Resumen copiado.")
    } catch {
      toast.error("No se pudo copiar.")
    }
  }

  const opciones = [
    { etiqueta: "Historias", icono: <Camera className="size-6" />, accion: compartir, destacada: true },
    { etiqueta: "Más", icono: <Share2 className="size-6" />, accion: compartir },
    { etiqueta: "Copiar texto", icono: <Copy className="size-6" />, accion: copiarTexto },
    { etiqueta: "Descargar", icono: <Download className="size-6" />, accion: descargar },
  ]

  return (
    <section className="w-full" aria-label="Compartir tu entrenamiento">
      <div ref={pista} onScroll={alDesplazar} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[7.5%] pb-1 [scrollbar-width:none]" aria-label="Tarjetas para compartir">
        {generadas.map((g, i) => (
          <div key={g.tarjeta.clave} className="w-[85%] shrink-0 snap-center overflow-hidden rounded-3xl" aria-hidden={i !== elegida}>
            {/* La imagen es una historia de 1080×1920: se muestra recortada a la tarjeta del centro. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.url} alt={g.tarjeta.etiqueta} className="aspect-[1080/1000] w-full object-cover" />
          </div>
        ))}
      </div>
      {generadas.length > 1 && (
        <div className="mt-3 flex justify-center gap-1" role="group" aria-label="Elegí una tarjeta">
          {generadas.map((g, i) => (
            <button key={g.tarjeta.clave} type="button" onClick={() => irA(i)} aria-label={g.tarjeta.etiqueta} aria-current={i === elegida} className="grid size-6 place-items-center">
              <span className={cn("size-2 rounded-full transition-[color,background-color,border-color,scale]", i === elegida ? "bg-primary" : "bg-muted-foreground/40")} />
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-center font-medium">Compartí tu entreno</p>
      <div className="mt-3 flex justify-center gap-4">
        {opciones.map((o) => (
          <button key={o.etiqueta} type="button" onClick={o.accion} className="flex w-16 flex-col items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "grid size-14 place-items-center rounded-full transition-transform duration-150 ease-(--ease-out) active:scale-95",
                o.destacada ? "bg-[linear-gradient(45deg,#f9a825,#e91e63,#8e24aa)] text-white" : "bg-muted text-foreground",
              )}
            >
              {o.icono}
            </span>
            {o.etiqueta}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Texto para pegar en un chat: rutina, duración, volumen, series y récords. */
function textoResumen(d: DatosTarjetas) {
  const lineas = [
    `${d.diaNombre || "Entrenamiento"} 💪`,
    `⏱ ${duracion(d.duracionSeg)} · 🏋️ ${num(Math.round(d.volumen))} kg · ${num(d.series)} ${d.series === 1 ? "serie" : "series"}`,
    ...d.records.map((r) => `🏆 Récord en ${r}`),
    `${d.gymNombre} · Molinete`,
  ]
  return lineas.join("\n")
}
