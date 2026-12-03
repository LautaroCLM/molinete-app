"use client"

import { useCallback, useEffect, useState, useTransition } from "react"
import { ArrowLeft, CalendarCheck2, CalendarX2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import type { ClaseSocio, ResultadoClases, ResultadoSimple } from "@/lib/actions/qr"
import { cn } from "@/lib/utils"

type Estado = { tipo: "cargando" } | { tipo: "error"; mensaje: string } | { tipo: "listo"; clases: ClaseSocio[] }

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
function nombreDia(fecha: string, hoy: string) {
  if (fecha === hoy) return "Hoy"
  const [a, m, d] = fecha.split("-").map(Number)
  const f = new Date(a, m - 1, d)
  const manana = new Date()
  manana.setDate(manana.getDate() + 1)
  if (f.toDateString() === manana.toDateString()) return "Mañana"
  return `${DIAS[f.getDay()][0].toUpperCase()}${DIAS[f.getDay()].slice(1)} ${d}/${m}`
}

/** Clases de la semana: el socio ve los lugares libres, reserva y cancela. */
export function ClasesSocio({
  onCargar,
  onCambiar,
  onVolver,
}: {
  onCargar: () => Promise<ResultadoClases>
  onCambiar: (horarioId: string, fecha: string, reservar: boolean) => Promise<ResultadoSimple>
  onVolver: () => void
}) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" })
  const [pendiente, start] = useTransition()
  const [enCurso, setEnCurso] = useState<string | null>(null)

  const aEstado = (r: ResultadoClases): Estado => (r.ok ? { tipo: "listo", clases: r.clases } : { tipo: "error", mensaje: r.mensaje })
  const cargar = useCallback(async () => setEstado(aEstado(await onCargar())), [onCargar])

  useEffect(() => {
    let vigente = true
    onCargar().then((r) => vigente && setEstado(aEstado(r)))
    return () => {
      vigente = false
    }
    // Se carga una sola vez al abrir la sección.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const hoy = new Date().toLocaleDateString("en-CA")
  const clases = estado.tipo === "listo" ? estado.clases : []
  const mias = clases.filter((c) => c.reservada)
  const dias = [...new Set(clases.map((c) => c.fecha))]

  const cambiar = (c: ClaseSocio, reservar: boolean) => {
    const clave = `${c.horarioId}|${c.fecha}`
    setEnCurso(clave)
    start(async () => {
      const r = await onCambiar(c.horarioId, c.fecha, reservar)
      if (r.ok) toast.success(reservar ? `¡Listo! Reservaste ${c.actividad} de las ${c.hora}.` : "Reserva cancelada.")
      else toast.error(r.mensaje)
      await cargar()
      setEnCurso(null)
    })
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <button onClick={onVolver} className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start pr-3 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Volver a mi perfil
      </button>
      <div>
        <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">Clases</h1>
        <p className="text-muted-foreground">Reservá tu lugar para los próximos 7 días. Podés cancelar hasta una hora antes.</p>
      </div>

      {estado.tipo === "cargando" && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando clases">
          <div className="shimmer h-20 rounded-2xl" />
          <div className="shimmer h-20 rounded-2xl" />
        </div>
      )}
      {estado.tipo === "error" && <p className="rounded-xl border-l-4 border-destructive bg-muted/50 px-4 py-3 text-sm font-medium">{estado.mensaje}</p>}
      {estado.tipo === "listo" && clases.length === 0 && (
        <p className="rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm text-muted-foreground">El gimnasio no tiene clases con reserva esta semana.</p>
      )}

      {mias.length > 0 && (
        <section className="rounded-2xl border border-primary/40 bg-primary/5 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarCheck2 className="size-4 text-primary" /> Tus reservas
          </h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {mias.map((c) => (
              <li key={`${c.horarioId}|${c.fecha}`}>
                <strong>{nombreDia(c.fecha, hoy)}</strong> · {c.hora} · {c.actividad}
                {c.sede && ` (${c.sede})`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {dias.map((dia) => (
        <section key={dia} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{nombreDia(dia, hoy)}</h2>
          {clases
            .filter((c) => c.fecha === dia)
            .map((c) => {
              const libres = Math.max(0, c.cupo - c.ocupados)
              const clave = `${c.horarioId}|${c.fecha}`
              const cargando = pendiente && enCurso === clave
              return (
                <article key={clave} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-4", c.reservada && "border-primary")}>
                  <span className="num-display w-14 shrink-0 text-2xl tabular-nums">{c.hora}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.actividad}</span>
                    <span className="text-xs text-muted-foreground">
                      {c.sede && `${c.sede} · `}
                      {c.duracion} min{c.instructor && ` · ${c.instructor}`} ·{" "}
                      {c.reservada ? "Reservada" : libres === 0 ? "Completa" : `${libres} ${libres === 1 ? "lugar" : "lugares"}`}
                    </span>
                  </span>
                  {c.reservada ? (
                    <Button variant="outline" size="sm" disabled={pendiente || !c.cancelable} onClick={() => cambiar(c, false)} title={c.cancelable ? undefined : "Falta menos de una hora"}>
                      <CalendarX2 /> {cargando ? "…" : "Cancelar"}
                    </Button>
                  ) : (
                    <Button size="sm" disabled={pendiente || libres === 0} onClick={() => cambiar(c, true)}>
                      {cargando ? "…" : libres === 0 ? "Completa" : "Reservar"}
                    </Button>
                  )}
                </article>
              )
            })}
        </section>
      ))}
    </div>
  )
}
