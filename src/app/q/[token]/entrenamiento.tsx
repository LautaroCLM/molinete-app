"use client"

import { NombreEjercicio } from "./detalle-ejercicio"
import { CompartirEntrenamiento, type DatosTarjetas } from "./tarjetas-compartir"
import { BotonVideo } from "@/components/shared/video-tecnica"
import { useEffect, useRef, useState, useTransition } from "react"
import { AlarmClock, ArrowLeft, CalendarDays, Check, ChevronDown, ClipboardList, Dumbbell, MapPin, EllipsisVertical, Minus, NotebookPen, Plus, Timer, Trash2, Trophy } from "@/components/iconos"
import { FiguraMini, FiguraMusculos } from "@/components/shared/figura-musculos"
import { BotonFigura } from "@/components/shared/figura-preferida"
import { Miniatura, SelectorEjercicio, type EjercicioElegido } from "@/components/shared/selector-ejercicio"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ejercicioPorNombre } from "@/lib/catalogo-ejercicios"
import { musculosDeEjercicios, type MusculoPropio } from "@/lib/musculos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { aNumero, cantidadSeries, e1rm, reloj, repsSugeridas, segundosDescanso } from "@/lib/entrenamiento"
import { fechaCorta, hora, num } from "@/lib/format"
import type { DatosEntrenamiento, EjercicioBibliotecaSocio, Historial, RutinaPerfil } from "@/lib/actions/qr"
import type { ResultadoEntreno } from "@/lib/offline/app-socio"
import { cn } from "@/lib/utils"

interface SerieForm {
  peso: string
  reps: string
  hecha: boolean
}
interface EjercicioForm {
  nombre: string
  planSeries: string
  planReps: string
  planDescanso: string
  nota: string
  video?: string
  descanso: number
  series: SerieForm[]
}
interface Borrador {
  v: 1
  clienteId: string
  rutinaId: string
  diaNombre: string
  inicio: number
  ejercicios: EjercicioForm[]
}

const OPCIONES_DESCANSO = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300]

/** 12s · 4min 05s · 1h 12min */
export function duracionCorta(seg: number) {
  if (seg < 60) return `${seg}s`
  const min = Math.floor(seg / 60)
  if (min < 60) return `${min}min ${String(seg % 60).padStart(2, "0")}s`
  return `${Math.floor(min / 60)}h ${min % 60}min`
}

const clave = (gymId: string, socioId: string) => `molinete:entreno:${gymId}:${socioId}`
const VIGENCIA_BORRADOR_MS = 8 * 3600 * 1000

function leerBorrador(gymId: string, socioId: string, rutinaId: string, diaNombre: string): Borrador | null {
  try {
    const crudo = localStorage.getItem(clave(gymId, socioId))
    if (!crudo) return null
    const b = JSON.parse(crudo) as Borrador
    if (b.v !== 1 || b.rutinaId !== rutinaId || b.diaNombre !== diaNombre || Date.now() - b.inicio > VIGENCIA_BORRADOR_MS) return null
    return b
  } catch {
    return null
  }
}
function guardarBorrador(gymId: string, socioId: string, b: Borrador | null) {
  try {
    if (b) localStorage.setItem(clave(gymId, socioId), JSON.stringify(b))
    else localStorage.removeItem(clave(gymId, socioId))
  } catch {
    // sin almacenamiento: el entrenamiento sigue, pero no se podrá retomar si se cierra la app
  }
}

/** Entrenamiento minimizado (o que quedó a medias): rutina, inicio y el primer ejercicio con series sin hacer. */
export function entrenoEnCurso(gymId: string, socioId: string) {
  try {
    const crudo = localStorage.getItem(clave(gymId, socioId))
    if (!crudo) return null
    const b = JSON.parse(crudo) as Borrador
    if (b.v !== 1 || Date.now() - b.inicio > VIGENCIA_BORRADOR_MS) return null
    const actual = b.ejercicios.find((e) => e.series.some((s) => !s.hecha))?.nombre ?? b.ejercicios[b.ejercicios.length - 1]?.nombre ?? null
    return { rutinaId: b.rutinaId, diaNombre: b.diaNombre, inicio: b.inicio, actual }
  } catch {
    return null
  }
}
export function descartarEntreno(gymId: string, socioId: string) {
  guardarBorrador(gymId, socioId, null)
}

/** Entrenamiento vacío: arranca sin ejercicios y el socio los va agregando. No es una rutina guardada. */
export const RUTINA_LIBRE_ID = "libre"
export function rutinaLibre(): RutinaPerfil {
  const nombre = "Entrenamiento libre"
  return { id: RUTINA_LIBRE_ID, nombre, descripcion: "", propia: false, del_gimnasio: false, hoy: 0, dias: [{ nombre, ejercicios: [] }] }
}

/** Un ejercicio agregado durante el entrenamiento: series de la última vez (o una sola vacía). */
function ejercicioNuevo(nombre: string, video: string, historial: Historial): EjercicioForm {
  const h = historial[nombre.trim().toLowerCase()]
  const cantidad = Math.max(h?.series.length ?? 0, 1)
  return {
    nombre,
    planSeries: "",
    planReps: "",
    planDescanso: "",
    nota: "",
    video,
    descanso: segundosDescanso(""),
    series: Array.from({ length: cantidad }, (_, i) => {
      const base = h?.series[i] ?? h?.series[h.series.length - 1]
      return { peso: base?.peso != null ? String(base.peso) : "", reps: base?.reps != null ? String(base.reps) : "", hecha: false }
    }),
  }
}

/** Arma las series de cada ejercicio con lo que hizo la última vez (o lo sugerido por la rutina). */
function armarEjercicios(rutina: RutinaPerfil, diaIdx: number, historial: Historial): EjercicioForm[] {
  return (rutina.dias[diaIdx]?.ejercicios ?? []).map((e) => {
    const h = historial[e.nombre.trim().toLowerCase()]
    const cantidad = h?.series.length ? Math.max(h.series.length, 1) : cantidadSeries(e.series)
    const sugeridas = repsSugeridas(e.repeticiones)
    return {
      nombre: e.nombre,
      planSeries: e.series,
      planReps: e.repeticiones,
      planDescanso: e.descanso,
      nota: e.nota,
      video: e.video,
      descanso: segundosDescanso(e.descanso),
      series: Array.from({ length: cantidad }, (_, i) => {
        const base = h?.series[i] ?? h?.series[h.series.length - 1]
        return {
          peso: base?.peso != null ? String(base.peso) : "",
          reps: base?.reps != null ? String(base.reps) : sugeridas ? String(sugeridas) : "",
          hecha: false,
        }
      }),
    }
  })
}

/** Récord provisorio: la mejor serie hecha supera el mejor 1RM anterior de ese ejercicio. */
function esRecord(e: EjercicioForm, historial: Historial) {
  const previo = historial[e.nombre.trim().toLowerCase()]?.mejorE1rm ?? 0
  if (!previo) return false
  return e.series.some((s) => {
    const peso = aNumero(s.peso)
    const reps = aNumero(s.reps)
    return s.hecha && peso && peso > 0 && reps && e1rm(peso, reps) > previo
  })
}

export function EntrenamientoVista({
  gymId,
  socioId,
  rutina,
  diaIdx,
  historial,
  bibliotecaMusculos,
  biblioteca = [],
  onGuardar,
  onSalir,
  onMinimizar,
  onTerminado,
  gym,
}: {
  gymId: string
  socioId: string
  rutina: RutinaPerfil
  diaIdx: number
  historial: Historial
  /** Músculo de los ejercicios propios del gimnasio, para la figura del cuerpo. */
  bibliotecaMusculos: MusculoPropio[]
  /** Ejercicios propios del gimnasio (con video), para el selector de "Agregar ejercicio". */
  biblioteca?: EjercicioBibliotecaSocio[]
  /** Sin conexión el entrenamiento queda en el celular y se envía solo después (`sinConexion`). */
  onGuardar: (datos: DatosEntrenamiento) => Promise<ResultadoEntreno>
  onSalir: () => void
  /** Vuelve al perfil con el entrenamiento en curso (queda la isla flotante para retomarlo). */
  onMinimizar: () => void
  onTerminado: () => void
  /** Nombre, logo y color del gimnasio, para las tarjetas para compartir. */
  gym: { nombre: string; logoUrl: string | null; color: string | null }
}) {
  const dia = rutina.dias[diaIdx]
  // Con un solo día se muestra el nombre de la rutina; con varios, el del día.
  const titulo = rutina.dias.length > 1 ? dia.nombre : rutina.nombre || dia.nombre
  const [inicial] = useState(() => {
    const b = leerBorrador(gymId, socioId, rutina.id, dia.nombre)
    return b ?? { v: 1 as const, clienteId: crypto.randomUUID(), rutinaId: rutina.id, diaNombre: dia.nombre, inicio: Date.now(), ejercicios: armarEjercicios(rutina, diaIdx, historial) }
  })
  const [ejercicios, setEjercicios] = useState<EjercicioForm[]>(inicial.ejercicios)
  const [verMusculos, setVerMusculos] = useState(false)
  // El entrenamiento vacío abre el selector de entrada: no hay nada que hacer hasta elegir un ejercicio.
  const [selector, setSelector] = useState(() => inicial.ejercicios.length === 0)
  const [notasAbiertas, setNotasAbiertas] = useState<number[]>([])
  const [error, setError] = useState<string>()
  const [confirmaSalir, setConfirmaSalir] = useState(false)
  const [resumen, setResumen] = useState<Extract<ResultadoEntreno, { ok: true }> | null>(null)
  const [tarjetas, setTarjetas] = useState<DatosTarjetas | null>(null)
  const [revision, setRevision] = useState<{ fin: number; hechos: DatosEntrenamiento["ejercicios"]; series: number; volumen: number } | null>(null)
  const [pendiente, start] = useTransition()

  // Reloj general y descanso entre series
  const [ahora, setAhora] = useState(() => Date.now())
  const [finDescanso, setFinDescanso] = useState<number | null>(null)
  const [avisoFin, setAvisoFin] = useState(false)
  const finRef = useRef<number | null>(null)
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now()
      setAhora(t)
      if (finRef.current !== null && t >= finRef.current) {
        finRef.current = null
        setFinDescanso(null)
        setAvisoFin(true)
        try {
          navigator.vibrate?.([200, 100, 200])
        } catch {
          // sin vibración en este dispositivo
        }
        setTimeout(() => setAvisoFin(false), 4000)
      }
    }, 1000)
    return () => clearInterval(id)
  }, [])
  const iniciarDescanso = (segundos: number) => {
    const fin = Date.now() + segundos * 1000
    finRef.current = fin
    setFinDescanso(fin)
    setAvisoFin(false)
  }
  const ajustarDescanso = (delta: number) => {
    if (finRef.current === null) return
    finRef.current = Math.max(Date.now() + 1000, finRef.current + delta * 1000)
    setFinDescanso(finRef.current)
  }
  const saltarDescanso = () => {
    finRef.current = null
    setFinDescanso(null)
  }

  // Borrador: si se cierra la app a mitad de camino, se puede retomar
  useEffect(() => {
    if (resumen) return
    guardarBorrador(gymId, socioId, { ...inicial, ejercicios })
  }, [ejercicios, gymId, socioId, inicial, resumen])

  const cambiarSerie = (ei: number, si: number, cambio: Partial<SerieForm>) =>
    setEjercicios((es) => es.map((e, i) => (i === ei ? { ...e, series: e.series.map((s, j) => (j === si ? { ...s, ...cambio } : s)) } : e)))

  const cambiarEjercicio = (ei: number, cambio: Partial<EjercicioForm>) => setEjercicios((es) => es.map((e, i) => (i === ei ? { ...e, ...cambio } : e)))

  function alternarHecha(ei: number, si: number) {
    const e = ejercicios[ei]
    const pasaAHecha = !e.series[si].hecha
    cambiarSerie(ei, si, { hecha: pasaAHecha })
    if (pasaAHecha && e.descanso > 0) iniciarDescanso(e.descanso)
    else saltarDescanso()
  }

  function agregarSerie(ei: number) {
    setEjercicios((es) =>
      es.map((e, i) => {
        if (i !== ei || e.series.length >= 20) return e
        const ultima = e.series[e.series.length - 1]
        return { ...e, series: [...e.series, { peso: ultima?.peso ?? "", reps: ultima?.reps ?? "", hecha: false }] }
      }),
    )
  }
  function agregarEjercicios(elegidos: EjercicioElegido[]) {
    setEjercicios((es) => [...es, ...elegidos.map((el) => ejercicioNuevo(el.nombre, el.video, historial))].slice(0, 30))
    setSelector(false)
  }
  function quitarEjercicio(ei: number) {
    setEjercicios((es) => es.filter((_, i) => i !== ei))
    setNotasAbiertas((n) => n.filter((x) => x !== ei).map((x) => (x > ei ? x - 1 : x)))
  }
  function quitarSerie(ei: number) {
    setEjercicios((es) => es.map((e, i) => (i === ei && e.series.length > 1 ? { ...e, series: e.series.slice(0, -1) } : e)))
  }

  function seriesHechasDe() {
    return ejercicios
      .map((e) => ({
        nombre: e.nombre,
        series: e.series
          .filter((s) => s.hecha && (aNumero(s.peso) !== null || aNumero(s.reps) !== null))
          .map((s) => ({ peso: aNumero(s.peso), reps: aNumero(s.reps) !== null ? Math.round(aNumero(s.reps)!) : null })),
      }))
      .filter((e) => e.series.length > 0)
  }

  /** "Terminar": pasa a la pantalla Guardar entreno (todavía no guarda). */
  function terminar() {
    const hechos = seriesHechasDe()
    if (hechos.length === 0) return setError("Marcá con ✓ al menos una serie que hayas hecho.")
    setError(undefined)
    saltarDescanso()
    const series = hechos.reduce((n, e) => n + e.series.length, 0)
    const volumen = hechos.reduce((v, e) => v + e.series.reduce((x, s) => x + (s.peso ?? 0) * (s.reps ?? 0), 0), 0)
    setRevision({ fin: Date.now(), hechos, series, volumen })
    window.scrollTo({ top: 0 })
  }

  function guardar() {
    if (!revision) return
    const { hechos, fin } = revision
    setError(undefined)
    start(async () => {
      const r = await onGuardar({
        clienteId: inicial.clienteId,
        rutinaId: rutina.id === RUTINA_LIBRE_ID ? null : rutina.id,
        rutinaNombre: rutina.nombre,
        diaNombre: dia.nombre,
        iniciadoEn: new Date(inicial.inicio).toISOString(),
        ejercicios: hechos,
      })
      if (!r.ok) return setError(r.mensaje)
      guardarBorrador(gymId, socioId, null)
      saltarDescanso()
      setTarjetas({
        diaNombre: titulo,
        duracionSeg: Math.round((fin - inicial.inicio) / 1000),
        volumen: r.volumen,
        series: r.series,
        ejercicios: hechos,
        records: r.records,
        gymNombre: gym.nombre,
        gymLogo: gym.logoUrl,
        gymColor: gym.color,
      })
      setResumen(r)
      window.scrollTo({ top: 0 })
    })
  }

  function salir() {
    guardarBorrador(gymId, socioId, null)
    onSalir()
  }

  if (resumen) {
    return (
      <div className="flex flex-1 flex-col items-center gap-6 pb-6 text-center">
        <div>
          <h1 className="font-display text-4xl leading-tight font-semibold tracking-tight">¡Bien hecho!</h1>
          <p className="mt-1 text-muted-foreground">
            {resumen.records.length > 0
              ? `${resumen.records.length === 1 ? "Batiste 1 récord" : `Batiste ${resumen.records.length} récords`} en ${titulo}`
              : `Guardaste ${titulo}: ${num(resumen.series)} ${resumen.series === 1 ? "serie" : "series"} y ${num(Math.round(resumen.volumen))} kg`}
          </p>
          {"sinConexion" in resumen && (
            <p role="status" className="mt-4 rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">
              Sin conexión: quedó guardado en tu celular y se envía solo cuando vuelva internet. Los récords se calculan al enviarlo.
            </p>
          )}
        </div>
        {tarjetas && <CompartirEntrenamiento datos={tarjetas} />}
        <Button size="lg" className="mt-auto h-14 w-full text-lg" onClick={onTerminado}>
          Listo
        </Button>
      </div>
    )
  }

  if (revision) {
    return (
      <div className="flex flex-1 flex-col gap-5 pb-6">
        <header data-encabezado-propio="" className="sticky top-0 z-30 -mx-5 -mt-8 grid grid-cols-[3rem_1fr_auto] items-center gap-2 border-b bg-background/95 px-5 py-3 backdrop-blur">
          <Button type="button" variant="ghost" size="icon" className="-ml-2 size-11" aria-label="Volver al entrenamiento" onClick={() => setRevision(null)} disabled={pendiente}>
            <ArrowLeft className="size-6" />
          </Button>
          <h1 className="text-center font-semibold">Guardar entreno</h1>
          <Button type="button" className="h-11 px-5 text-base" onClick={guardar} disabled={pendiente}>
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
        </header>

        <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight">{titulo}</h2>
        {error && (
          <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {error}
          </p>
        )}

        <dl className="grid grid-cols-3 gap-2 border-y py-4">
          <div>
            <dt className="text-xs text-muted-foreground">Duración</dt>
            <dd className="num-display text-xl text-primary tabular-nums">{duracionCorta(Math.floor((revision.fin - inicial.inicio) / 1000))}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volumen</dt>
            <dd className="num-display text-xl tabular-nums">{num(Math.round(revision.volumen))} kg</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Series</dt>
            <dd className="num-display text-xl tabular-nums">{num(revision.series)}</dd>
          </div>
        </dl>

        <dl className="divide-y">
          {[
            { icono: <CalendarDays className="size-5" />, etiqueta: "Fecha", valor: `${fechaCorta(new Date(inicial.inicio))}, ${hora(new Date(inicial.inicio))}` },
            { icono: <MapPin className="size-5" />, etiqueta: "Gimnasio", valor: gym.nombre },
            { icono: <ClipboardList className="size-5" />, etiqueta: "Rutina", valor: rutina.nombre },
            { icono: <Dumbbell className="size-5" />, etiqueta: "Ejercicios", valor: num(revision.hechos.length) },
          ].map((f) => (
            <div key={f.etiqueta} className="flex min-h-14 items-center gap-3">
              <dt className="flex items-center gap-3">
                {f.icono}
                {f.etiqueta}
              </dt>
              <dd className="ml-auto truncate text-right text-muted-foreground">{f.valor}</dd>
            </div>
          ))}
        </dl>

        {confirmaSalir ? (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm">
            <span className="font-medium text-bad">¿Descartar este entrenamiento? No se guarda.</span>
            <Button type="button" variant="destructive" className="h-11" onClick={salir}>
              Descartar
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={() => setConfirmaSalir(false)}>
              Seguir
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmaSalir(true)} className="min-h-11 font-medium text-bad">
            Descartar entreno
          </button>
        )}
      </div>
    )
  }

  const musculosHechos = musculosDeEjercicios(ejercicios.map((e) => ({ nombre: e.nombre, series: e.series.filter((s) => s.hecha).length })), bibliotecaMusculos)
  const restante = finDescanso ? Math.max(0, Math.ceil((finDescanso - ahora) / 1000)) : 0
  const transcurrido = Math.max(0, Math.floor((ahora - inicial.inicio) / 1000))
  let volumenVivo = 0
  let seriesHechas = 0
  for (const e of ejercicios)
    for (const s of e.series)
      if (s.hecha) {
        seriesHechas++
        volumenVivo += (aNumero(s.peso) ?? 0) * (aNumero(s.reps) ?? 0)
      }

  return (
    <div className="flex flex-1 flex-col gap-6 pb-32">
      <header data-encabezado-propio="" className="sticky top-0 z-30 -mx-5 -mt-8 border-b bg-background/95 px-5 pt-3 backdrop-blur">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <button onClick={onMinimizar} className="-ml-2 inline-flex min-h-11 items-center gap-2 px-2 text-lg font-medium" aria-label="Minimizar el entrenamiento">
            <ChevronDown className="size-6" /> Entreno
          </button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className={cn("h-11 min-w-11 px-2", restante > 0 && "text-primary")}
              aria-label={restante > 0 ? `Descanso: quedan ${reloj(restante)}. Tocá para saltarlo` : "Empezar un descanso de 1:30"}
              onClick={() => (restante > 0 ? saltarDescanso() : iniciarDescanso(90))}
            >
              <AlarmClock className="size-6" />
              {restante > 0 && <span className="num-display text-lg tabular-nums">{reloj(restante)}</span>}
            </Button>
            <Button type="button" size="lg" className="h-11 px-5 text-base" onClick={terminar} disabled={pendiente}>
              {pendiente ? "Guardando…" : "Terminar"}
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 py-3">
          <dl className="grid flex-1 grid-cols-3 gap-2">
            <div>
              <dt className="text-xs text-muted-foreground">Duración</dt>
              <dd className="num-display text-xl text-primary tabular-nums" aria-label="Tiempo de entrenamiento">
                {duracionCorta(transcurrido)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Volumen</dt>
              <dd className="num-display text-xl tabular-nums">{num(Math.round(volumenVivo))} kg</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Series</dt>
              <dd className="num-display text-xl tabular-nums">{num(seriesHechas)}</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={() => setVerMusculos((v) => !v)}
            aria-label="Ver los músculos que estás trabajando"
            aria-expanded={verMusculos}
            aria-controls="musculos-entrenamiento"
            className="w-14 shrink-0 rounded-lg p-1 transition-[color,background-color,border-color,scale] hover:bg-muted"
          >
            <FiguraMini valores={musculosHechos.valores} />
          </button>
        </div>
        {verMusculos && (
          <section id="musculos-entrenamiento" className="mb-3 surface rounded-2xl border bg-card p-4" aria-label="Músculos de este entrenamiento">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Músculos de este entrenamiento</h2>
              <BotonFigura className="-my-1.5" />
            </div>
            <FiguraMusculos valores={musculosHechos.valores} sinMusculo={musculosHechos.sinMusculo} />
          </section>
        )}
      </header>

      {error && (
        <p role="alert" className="-mt-2 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
          {error}
        </p>
      )}

      {ejercicios.map((e, ei) => {
        const h = historial[e.nombre.trim().toLowerCase()]
        const plan = [e.planSeries && `${e.planSeries} series`, e.planReps && `${e.planReps} reps`].filter(Boolean).join(" · ")
        const catalogo = ejercicioPorNombre(e.nombre)
        const notaAbierta = notasAbiertas.includes(ei)
        return (
          <section key={ei} aria-label={e.nombre} className="enter">
            <div className="flex items-center gap-3">
              <Miniatura id={catalogo?.id} nombre={e.nombre} className="size-12" />
              <h2 className="min-w-0 flex-1 text-lg leading-tight font-semibold">
                <NombreEjercicio nombre={e.nombre} />
              </h2>
              {esRecord(e, historial) && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">
                  <Trophy className="size-3" /> Récord
                </span>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" className="-mr-2 size-11 shrink-0" aria-label={`Opciones de ${e.nombre}`}>
                    <EllipsisVertical className="size-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem disabled={e.series.length <= 1} onSelect={() => quitarSerie(ei)}>
                    <Minus /> Quitar la última serie
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => quitarEjercicio(ei)}>
                    <Trash2 /> Quitar ejercicio
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="secondary" className="h-10 rounded-xl px-3">
                    <Timer /> Descanso: {e.descanso > 0 ? reloj(e.descanso) : "--"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {OPCIONES_DESCANSO.map((seg) => (
                    <DropdownMenuItem key={seg} onSelect={() => cambiarEjercicio(ei, { descanso: seg })}>
                      {seg === 0 ? "Sin descanso" : reloj(seg)}
                      {seg === e.descanso && <Check className="ml-auto" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant="secondary"
                className="h-10 rounded-xl px-3"
                aria-expanded={notaAbierta}
                onClick={() => setNotasAbiertas((n) => (n.includes(ei) ? n.filter((x) => x !== ei) : [...n, ei]))}
              >
                <NotebookPen /> Nota
              </Button>
              {e.video && <BotonVideo url={e.video} nombre={e.nombre} />}
            </div>
            {notaAbierta && (
              <div className="mt-2 rounded-xl bg-muted/60 px-3.5 py-2.5 text-sm">
                {plan && <p className="text-muted-foreground tabular-nums">Plan: {plan}</p>}
                <p className={cn(plan && "mt-1")}>{e.nota || "Tu entrenador no dejó una nota para este ejercicio."}</p>
              </div>
            )}

            <div className="mt-3 grid grid-cols-[2.75rem_1fr_4.5rem_4.5rem_2.75rem] items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <span className="text-center">Serie</span>
              <span className="text-center">Anterior</span>
              <span className="text-center">Kg</span>
              <span className="text-center">Reps</span>
              <span className="grid place-items-center">
                <Check className="size-4" aria-label="Hecha" />
              </span>
            </div>
            <div className="mt-1.5 flex flex-col gap-1.5">
              {e.series.map((s, si) => {
                const ant = h?.series[si]
                return (
                  <div key={si} className={cn("enter -mx-1 grid grid-cols-[2.75rem_1fr_4.5rem_4.5rem_2.75rem] items-center gap-2 rounded-xl px-1 py-1 transition-[color,background-color,border-color,scale] duration-300", s.hecha && "bg-ok-soft")}>
                    <span className="grid h-11 place-items-center rounded-lg bg-muted text-base font-semibold tabular-nums">{si + 1}</span>
                    <button
                      type="button"
                      disabled={!ant}
                      onClick={() => ant && cambiarSerie(ei, si, { peso: ant.peso != null ? String(ant.peso) : s.peso, reps: ant.reps != null ? String(ant.reps) : s.reps })}
                      aria-label={ant ? `Usar lo de la última vez: ${ant.peso ?? "—"} kg por ${ant.reps ?? "—"}` : "Sin datos de la última vez"}
                      className="min-w-0 truncate text-center text-sm text-muted-foreground tabular-nums"
                    >
                      {ant ? `${ant.peso != null ? `${num(ant.peso)}kg` : "—"} x ${ant.reps ?? "—"}` : "—"}
                    </button>
                    <Input
                      aria-label={`Peso de la serie ${si + 1} de ${e.nombre}`}
                      inputMode="decimal"
                      value={s.peso}
                      onChange={(ev) => cambiarSerie(ei, si, { peso: ev.target.value })}
                      placeholder="—"
                      className="h-11 px-1 text-center text-lg font-semibold tabular-nums"
                      autoComplete="off"
                    />
                    <Input
                      aria-label={`Repeticiones de la serie ${si + 1} de ${e.nombre}`}
                      inputMode="numeric"
                      value={s.reps}
                      onChange={(ev) => cambiarSerie(ei, si, { reps: ev.target.value })}
                      placeholder="—"
                      className="h-11 px-1 text-center text-lg font-semibold tabular-nums"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => alternarHecha(ei, si)}
                      aria-label={`${s.hecha ? "Desmarcar" : "Marcar como hecha"} la serie ${si + 1} de ${e.nombre}`}
                      aria-pressed={s.hecha}
                      className={cn(
                        "grid size-11 place-items-center rounded-lg transition-[transform,background-color] duration-150 ease-(--ease-out) active:scale-95",
                        s.hecha ? "check-pop bg-brand text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70",
                      )}
                    >
                      <Check className="size-5" />
                    </button>
                  </div>
                )
              })}
            </div>

            <Button type="button" variant="secondary" size="lg" className="mt-3 h-12 w-full rounded-xl text-base" onClick={() => agregarSerie(ei)} disabled={e.series.length >= 20}>
              <Plus /> Agregar serie
            </Button>
          </section>
        )
      })}

      {ejercicios.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-5 py-10 text-center">
          <Dumbbell className="size-10 text-muted-foreground" strokeWidth={1.5} aria-hidden />
          <p className="text-muted-foreground">Agregá el primer ejercicio y empezá a cargar tus series.</p>
        </div>
      )}
      <Button type="button" size="lg" variant={ejercicios.length === 0 ? "default" : "outline"} className="h-12 w-full rounded-xl text-base" onClick={() => setSelector(true)} disabled={ejercicios.length >= 30}>
        <Plus /> Agregar ejercicio
      </Button>
      {selector && <SelectorEjercicio biblioteca={biblioteca} onAgregar={agregarEjercicios} onCerrar={() => setSelector(false)} />}

      {confirmaSalir ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm">
          <span className="font-medium text-bad">¿Descartar este entrenamiento? No se guarda.</span>
          <Button type="button" variant="destructive" className="h-11" onClick={salir}>
            Descartar
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => setConfirmaSalir(false)}>
            Seguir
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" size="lg" className="h-12 text-bad hover:text-bad" onClick={() => setConfirmaSalir(true)}>
          Descartar entrenamiento
        </Button>
      )}

      <p role="status" className="sr-only">
        {avisoFin && restante === 0 ? "Terminó el descanso. A entrenar." : ""}
      </p>
      {(restante > 0 || avisoFin) && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-muted px-4 py-2">
            {restante > 0 ? (
              <>
                <span className="flex flex-col leading-none">
                  <span className="text-xs text-muted-foreground">Descanso</span>
                  <span className="num-display mt-1 text-2xl tabular-nums">{reloj(restante)}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Button type="button" variant="outline" className="h-11 px-3 text-sm" aria-label="−15 s: restar tiempo de descanso" onClick={() => ajustarDescanso(-15)}>
                    −15 s
                  </Button>
                  <Button type="button" variant="outline" className="h-11 px-3 text-sm" aria-label="+15 s: sumar tiempo de descanso" onClick={() => ajustarDescanso(15)}>
                    +15 s
                  </Button>
                  <Button type="button" variant="ghost" className="h-11 px-3 text-sm" onClick={saltarDescanso}>
                    Saltar
                  </Button>
                </span>
              </>
            ) : (
              <span className="py-2 font-semibold text-ok">¡A entrenar! Terminó el descanso.</span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
