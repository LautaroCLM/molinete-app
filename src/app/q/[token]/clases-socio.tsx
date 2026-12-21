"use client"

import { useCallback, useEffect, useState, useTransition } from "react"
import { ArrowLeft, CalendarCheck2, CalendarX2, Hourglass, CircleAlert } from "@/components/iconos"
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

/** Clases de la semana: el socio ve los lugares libres, reserva, cancela y se anota en la espera de las llenas. */
export function ClasesSocio({
  onCargar,
  onCambiar,
  onEsperar,
  onVolver,
}: {
  onCargar: () => Promise<ResultadoClases>
  onCambiar: (horarioId: string, fecha: string, reservar: boolean) => Promise<ResultadoSimple>
  onEsperar: (horarioId: string, fecha: string, esperar: boolean) => Promise<ResultadoSimple>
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
  const esperas = clases.filter((c) => c.posicionEspera !== null)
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

  const esperar = (c: ClaseSocio, si: boolean) => {
    setEnCurso(`${c.horarioId}|${c.fecha}`)
    start(async () => {
      const r = await onEsperar(c.horarioId, c.fecha, si)
      if (r.ok) toast.success(si ? "Estás en la lista de espera. Si se libera un lugar, entrás solo y te avisamos." : "Saliste de la lista de espera.")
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
        <p className="text-muted-foreground">Reservá tu lugar para los próximos 7 días. Podés cancelar hasta una hora antes. Si una clase está llena, anotate en la espera.</p>
      </div>

      {estado.tipo === "cargando" && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando clases">
          <div className="carga-brillo h-20 rounded-2xl" />
          <div className="carga-brillo h-20 rounded-2xl" />
        </div>
      )}
      {estado.tipo === "error" && <p role="alert" className="flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
          {estado.mensaje}
        </p>}
      {estado.tipo === "listo" && clases.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          <CalendarX2 className="size-7" aria-hidden />
          <p>El gimnasio no tiene clases con reserva esta semana.</p>
        </div>
      )}

      {mias.length > 0 && (
        <section className="rounded-2xl border border-primary/40 bg-primary/5 p-4">
          <h2 className="flex items-center gap-2.5 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden><CalendarCheck2 className="size-4" /></span> Tus reservas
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

      {esperas.length > 0 && (
        <section className="rounded-2xl border border-dashed p-4">
          <h2 className="flex items-center gap-2.5 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-warn-soft text-warn" aria-hidden><Hourglass className="size-4" /></span> En lista de espera
          </h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {esperas.map((c) => (
              <li key={`${c.horarioId}|${c.fecha}`}>
                <strong>{nombreDia(c.fecha, hoy)}</strong> · {c.hora} · {c.actividad} · {c.posicionEspera === 1 ? "sos el próximo" : `${c.posicionEspera}º en la fila`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Si se libera un lugar hasta una hora antes, entrás solo y te avisamos.</p>
        </section>
      )}

      {dias.map((dia) => (
        <section key={dia} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{nombreDia(dia, hoy)}</h2>
          {clases
            .filter((c) => c.fecha === dia)
            .map((c) => {
              const libres = Math.max(0, c.cupo - c.ocupados)
              const clave = `${c.horarioId}|${c.fecha}`
              const cargando = pendiente && enCurso === clave
              return (
                <article key={clave} className={cn("flex items-center gap-3 surface rounded-2xl border bg-card p-4", c.reservada && "border-primary")}>
                  <span className="num-display w-14 shrink-0 text-2xl tabular-nums">{c.hora}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.actividad}</span>
                    <span className="text-xs text-muted-foreground">
                      {c.sede && `${c.sede} · `}
                      {c.duracion} min{c.instructor && ` · ${c.instructor}`} ·{" "}
                      {c.reservada
                        ? "Reservada"
                        : c.posicionEspera !== null
                          ? `En espera (${c.posicionEspera}º)`
                          : libres === 0
                            ? `Completa${c.esperando ? ` · ${c.esperando} esperando` : ""}`
                            : `${libres} ${libres === 1 ? "lugar" : "lugares"}`}
                    </span>
                  </span>
                  {c.reservada ? (
                    <Button variant="outline" size="sm" disabled={pendiente || !c.cancelable} onClick={() => cambiar(c, false)} title={c.cancelable ? undefined : "Falta menos de una hora"}>
                      <CalendarX2 /> {cargando ? "…" : "Cancelar"}
                    </Button>
                  ) : c.posicionEspera !== null ? (
                    <Button variant="ghost" size="sm" disabled={pendiente} onClick={() => esperar(c, false)}>
                      {cargando ? "…" : "Salir de la espera"}
                    </Button>
                  ) : libres === 0 ? (
                    <Button variant="outline" size="sm" disabled={pendiente || !c.cancelable} onClick={() => esperar(c, true)} title={c.cancelable ? undefined : "Falta menos de una hora"}>
                      <Hourglass /> {cargando ? "…" : "Lista de espera"}
                    </Button>
                  ) : (
                    <Button size="sm" disabled={pendiente} onClick={() => cambiar(c, true)}>
                      {cargando ? "…" : "Reservar"}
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
