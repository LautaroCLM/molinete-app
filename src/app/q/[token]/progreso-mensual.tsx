"use client"

import { useState } from "react"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { ArrowLeft, ChartColumn, ChevronDown, Lock, Medal } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import type { ProgresoMensual, ResultadoMiProgreso, ResultadoProgresoMensual } from "@/lib/actions/qr"
import { LOGROS, valorCategoria, type Logro, type TotalesProgreso } from "@/lib/domain/logros"
import { num } from "@/lib/format"
import { NumeroAnimado } from "@/components/shared/numero-animado"
import { cn } from "@/lib/utils"
import { ICONO_LOGRO, kilos } from "./mi-progreso"

// ---------- Modal de pantalla completa (en el celular) ----------
function Pantalla({ titulo, descripcion, onCerrar, children }: { titulo: string; descripcion: string; onCerrar: () => void; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={(a) => !a && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        className="pantalla-sube top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none bg-background p-0 sm:top-1/2 sm:left-1/2 sm:h-[min(46rem,92dvh)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:shadow-2xl"
      >
        <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2 border-b px-2 py-1.5">
          <button type="button" onClick={onCerrar} aria-label="Volver" className="grid size-11 place-items-center rounded-full hover:bg-muted">
            <ArrowLeft className="size-5" />
          </button>
          <DialogTitle className="truncate text-center text-base font-semibold">{titulo}</DialogTitle>
          <span className="size-11" />
        </header>
        <DialogDescription className="sr-only">{descripcion}</DialogDescription>
        <div className="flex-1 overflow-y-auto px-5 pt-5 pb-10">{children}</div>
      </DialogContent>
    </Dialog>
  )
}

/** Botón de la sección que carga los datos al tocarlo y abre el modal. */
function BotonCarga<T>({ icono: Icono, texto, cargar, children }: { icono: typeof Medal; texto: string; cargar: () => Promise<{ ok: true; v: T } | { ok: false; mensaje: string }>; children: (v: T, cerrar: () => void) => React.ReactNode }) {
  const [estado, setEstado] = useState<{ tipo: "cerrado" } | { tipo: "cargando" } | { tipo: "abierto"; v: T } | { tipo: "error"; mensaje: string }>({ tipo: "cerrado" })
  return (
    <div className="mt-3">
      <Button
        variant="outline"
        size="lg"
        className="w-full"
        disabled={estado.tipo === "cargando"}
        onClick={async () => {
          setEstado({ tipo: "cargando" })
          const r = await cargar()
          setEstado(r.ok ? { tipo: "abierto", v: r.v } : { tipo: "error", mensaje: r.mensaje })
        }}
      >
        <Icono className="size-4" /> {estado.tipo === "cargando" ? "Cargando…" : texto}
      </Button>
      {estado.tipo === "error" && (
        <p role="alert" className="mt-2 text-sm font-medium text-bad">
          {estado.mensaje}
        </p>
      )}
      {estado.tipo === "abierto" && children(estado.v, () => setEstado({ tipo: "cerrado" }))}
    </div>
  )
}

// ---------- Ver mi progreso: un mismo gráfico por mes, cambiando el dato ----------
type Dato = "peso" | "asistencia" | "entrenamientos" | "volumen"
const DATOS: { id: Dato; label: string }[] = [
  { id: "peso", label: "Peso" },
  { id: "asistencia", label: "Asistencia" },
  { id: "entrenamientos", label: "Entrenamientos" },
  { id: "volumen", label: "Kilos movidos" },
]
const EXPLICACION: Record<Dato, string> = {
  peso: "El mayor peso que levantaste cada mes en este ejercicio.",
  asistencia: "Cuántas veces viniste al gimnasio cada mes.",
  entrenamientos: "Cuántos entrenamientos registraste en la app cada mes.",
  volumen: "La suma de peso × repeticiones de todas tus series de cada mes.",
}

const mesCorto = (mes: string) => format(parseISO(mes), "MMM", { locale: es }).slice(0, 3)
const mesLargo = (mes: string) => {
  const t = format(parseISO(mes), "MMMM yyyy", { locale: es })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const W = 320
const H = 150
const PAD = { l: 4, r: 4, t: 22, b: 22 }

function GraficoMeses({ filas, formato, descripcion }: { filas: { mes: string; v: number | null }[]; formato: (v: number) => string; descripcion: string }) {
  const max = Math.max(...filas.map((f) => f.v ?? 0), 0)
  const ancho = (W - PAD.l - PAD.r) / filas.length
  const alto = H - PAD.t - PAD.b
  const ultimoConDato = filas.reduce((u, f, i) => (f.v ? i : u), -1)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={descripcion}>
      <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="var(--border)" />
      {filas.map((f, i) => {
        const h = max > 0 && f.v ? Math.max(3, (f.v / max) * alto) : 0
        const x = PAD.l + i * ancho + ancho * 0.18
        const w = ancho * 0.64
        const y = H - PAD.b - h
        const destacado = i === ultimoConDato
        return (
          <g key={f.mes}>
            {h > 0 && <rect className="barra-sube" style={{ animationDelay: `${i * 35}ms` }} x={x} y={y} width={w} height={h} rx={3} fill="var(--primary)" opacity={destacado ? 1 : 0.45} />}
            {destacado && f.v ? (
              <text className="enter-fade" style={{ animationDelay: `${i * 35 + 400}ms` }} x={x + w / 2} y={y - 6} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--foreground)">
                {formato(f.v)}
              </text>
            ) : null}
            <text x={x + w / 2} y={H - 7} textAnchor="middle" fontSize="9" fill="var(--muted-foreground)">
              {mesCorto(f.mes)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function VistaProgreso({ datos }: { datos: ProgresoMensual }) {
  const [dato, setDato] = useState<Dato>(datos.ejercicios.length > 0 ? "peso" : "asistencia")
  const [ej, setEj] = useState(0)
  const ejercicio = datos.ejercicios[ej] ?? datos.ejercicios[0]

  const filas: { mes: string; v: number | null }[] = datos.meses.map((m) => {
    if (dato === "peso") return { mes: m.mes, v: ejercicio?.meses.find((x) => x.mes === m.mes)?.peso ?? null }
    if (dato === "asistencia") return { mes: m.mes, v: m.visitas }
    if (dato === "entrenamientos") return { mes: m.mes, v: m.entrenamientos }
    return { mes: m.mes, v: m.volumen }
  })
  const formato = (v: number) => (dato === "peso" ? `${num(Math.round(v * 10) / 10)} kg` : dato === "volumen" ? kilos(v) : num(v))
  const hayDatos = filas.some((f) => f.v)
  const nombreDato = dato === "peso" ? `Peso en ${ejercicio?.nombre ?? ""}` : DATOS.find((d) => d.id === dato)!.label

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Qué querés ver">
        {DATOS.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={dato === d.id}
            onClick={() => setDato(d.id)}
            className={cn("min-h-10 rounded-full border px-3.5 py-2 text-sm font-medium transition-[color,background-color,border-color,scale]", dato === d.id ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {d.label}
          </button>
        ))}
      </div>

      {dato === "peso" && datos.ejercicios.length > 0 && (
        <label className="relative block">
          <span className="sr-only">Ejercicio</span>
          <select value={ej} onChange={(e) => setEj(Number(e.target.value))} className="h-11 w-full appearance-none rounded-xl border bg-card pr-10 pl-3.5 text-sm font-medium">
            {datos.ejercicios.map((e, i) => (
              <option key={e.nombre} value={i}>
                {e.nombre}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        </label>
      )}

      <p className="text-sm text-muted-foreground">{EXPLICACION[dato]}</p>

      {!hayDatos ? (
        <p className="rounded-2xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
          {dato === "peso" && datos.ejercicios.length === 0 ? "Cuando registres pesos en tus entrenamientos, vas a ver cómo suben mes a mes." : "Todavía no hay datos en los últimos 12 meses."}
        </p>
      ) : (
        <>
          <div className="surface rounded-2xl border bg-card p-4">
            <GraficoMeses key={`${dato}:${ej}`} filas={filas} formato={formato} descripcion={`${nombreDato} por mes, últimos 12 meses`} />
          </div>
          <table key={`${dato}:${ej}`} className="enter w-full text-sm">
            <caption className="sr-only">{nombreDato} por mes</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 font-medium">Mes</th>
                <th scope="col" className="py-2 text-right font-medium">{DATOS.find((d) => d.id === dato)!.label}</th>
                <th scope="col" className="py-2 text-right font-medium">vs. mes anterior</th>
              </tr>
            </thead>
            <tbody>
              {filas
                .map((f, i) => ({ ...f, previo: i > 0 ? filas[i - 1].v : null }))
                .reverse()
                .map((f) => {
                  // En peso, un mes sin registrar no es 0: se muestra "—". En los conteos, 0 es un dato.
                  const hay = f.v != null && (f.v > 0 || dato !== "peso")
                  const dif = hay && f.previo != null && (f.previo > 0 || dato !== "peso") ? f.v! - f.previo : null
                  return (
                    <tr key={f.mes} className="border-b last:border-0">
                      <th scope="row" className="py-2.5 text-left font-medium">{mesLargo(f.mes)}</th>
                      <td className="py-2.5 text-right tabular-nums">{hay ? formato(f.v!) : "—"}</td>
                      <td className={cn("py-2.5 text-right tabular-nums", dif !== null && dif > 0 && "font-medium text-ok", dif !== null && dif < 0 && "text-bad", (dif === null || dif === 0) && "text-muted-foreground")}>
                        {dif === null ? "—" : dif === 0 ? "igual" : `${dif > 0 ? "+" : "−"}${formato(Math.abs(dif))}`}
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

export function BotonProgresoMensual({ onCargar }: { onCargar: () => Promise<ResultadoProgresoMensual> }) {
  return (
    <BotonCarga icono={ChartColumn} texto="Ver mi progreso" cargar={async () => {
      const r = await onCargar()
      return r.ok ? { ok: true as const, v: r.datos } : r
    }}>
      {(datos, cerrar) => (
        <Pantalla titulo="Tu progreso" descripcion="Tu peso, asistencia, entrenamientos y kilos movidos mes a mes." onCerrar={cerrar}>
          <VistaProgreso datos={datos} />
        </Pantalla>
      )}
    </BotonCarga>
  )
}

// ---------- Mis logros: todos, en color los conseguidos y en gris los que faltan ----------
function comoConseguirlo(l: Logro, actual: number): string {
  switch (l.categoria) {
    case "visitas":
      return l.meta === 1 ? "Vení al gimnasio por primera vez." : `Vení al gimnasio ${num(l.meta)} veces. Llevás ${num(actual)}.`
    case "racha":
      return `Vení al menos una vez por semana durante ${l.meta} semanas seguidas. Tu mejor racha es de ${actual} ${actual === 1 ? "semana" : "semanas"}.`
    case "antiguedad":
      return `Seguí siendo socio hasta cumplir ${l.meta} meses. Llevás ${actual} ${actual === 1 ? "mes" : "meses"}.`
    case "entrenamientos":
      return l.meta === 1 ? "Registrá tu primer entrenamiento en la app." : `Registrá ${l.meta} entrenamientos en la app. Llevás ${num(actual)}.`
    case "records":
      return l.meta === 1 ? "Superá tu mejor marca en algún ejercicio." : `Superá tu mejor marca ${l.meta} veces. Llevás ${num(actual)}.`
    case "kilos":
      return `Sumá ${kilos(l.meta)} levantados en tus entrenamientos registrados. Llevás ${kilos(actual)}.`
    case "clases":
      return l.meta === 1 ? "Reservá una clase y andá." : `Reservá y andá a ${l.meta} clases. Llevás ${num(actual)}.`
  }
}

function VistaLogros({ t }: { t: TotalesProgreso }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const hoy = new Date()
  const lista = LOGROS.map((l) => {
    const actual = valorCategoria(t, l.categoria, hoy)
    return { l, actual, logrado: actual >= l.meta }
  })
  const conseguidos = lista.filter((x) => x.logrado).length

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Conseguiste{" "}
        <strong className="text-foreground tabular-nums">
          <NumeroAnimado valor={conseguidos} /> de {lista.length}
        </strong>
        . Tocá uno apagado para ver cómo desbloquearlo.
      </p>
      <ul className="stagger grid grid-cols-2 gap-2.5">
        {lista.map(({ l, actual, logrado }) => {
          const Icono = ICONO_LOGRO[l.categoria]
          const expandido = abierto === l.id
          return (
            <li key={l.id} className={cn(expandido && "col-span-2")}>
              <button
                type="button"
                aria-expanded={expandido}
                onClick={() => setAbierto(expandido ? null : l.id)}
                className={cn(
                  "flex w-full flex-col items-center gap-2 rounded-2xl border px-3 py-4 text-center transition-[transform,background-color] duration-150 ease-(--ease-out) active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  logrado ? "border-warn/30 bg-warn-soft/40" : "bg-muted/30",
                )}
              >
                <span className={cn("relative grid size-12 place-items-center rounded-full", logrado && "sello", logrado ? "bg-warn-soft text-warn" : "bg-muted text-muted-foreground/60")}>
                  <Icono className="size-6" aria-hidden />
                  {!logrado && (
                    <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full border bg-background">
                      <Lock className="size-3 text-muted-foreground" aria-hidden />
                    </span>
                  )}
                </span>
                <span className={cn("text-sm leading-tight font-semibold", !logrado && "text-muted-foreground")}>{l.titulo}</span>
                <span className="sr-only">{logrado ? "Conseguido" : "Bloqueado"}</span>
                {expandido && (
                  <span className="enter text-sm text-muted-foreground">
                    {logrado ? (
                      <>
                        <span className="font-medium text-warn">¡Lo conseguiste!</span> {l.detalle}.
                      </>
                    ) : (
                      <>
                        <span className="block font-medium text-foreground">Cómo conseguirlo</span>
                        {comoConseguirlo(l, actual)}
                        <span className="mx-auto mt-2.5 block h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <span className="barra-crece block h-full rounded-full bg-primary" style={{ width: `${Math.max(3, Math.min(1, actual / l.meta) * 100)}%` }} />
                        </span>
                      </>
                    )}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function BotonLogros({ onCargar }: { onCargar: () => Promise<ResultadoMiProgreso> }) {
  return (
    <BotonCarga icono={Medal} texto="Mis logros" cargar={async () => {
      const r = await onCargar()
      return r.ok ? { ok: true as const, v: r.totales } : r
    }}>
      {(t, cerrar) => (
        <Pantalla titulo="Mis logros" descripcion="Todos los logros: los que ya tenés y cómo conseguir los que te faltan." onCerrar={cerrar}>
          <VistaLogros t={t} />
        </Pantalla>
      )}
    </BotonCarga>
  )
}
