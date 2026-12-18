"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Copy, Download, Share2 } from "lucide-react"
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

// Íconos de lucide (24×24), dibujados como trazo.
const ICONOS: Record<Icono, string[]> = {
  trofeo: [
    "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2",
    "M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2",
    "M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3",
    "M4 22h16",
    "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z",
    "M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3",
  ],
  pesa: [
    "M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z",
    "m2.5 21.5 1.4-1.4",
    "m20.1 3.9 1.4-1.4",
    "M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z",
    "m9.6 14.4 4.8-4.8",
  ],
  reloj: ["M10 2h4", "M12 14l3-3", "M4 14a8 8 0 1 0 16 0a8 8 0 1 0-16 0"],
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
  ctx.strokeStyle = t.icono === "trofeo" ? "#f5c518" : acento
  ctx.lineWidth = 2
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  for (const p of ICONOS[t.icono]) ctx.stroke(new Path2D(p))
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
  const sans = fuente("--font-barlow", "sans-serif")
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
