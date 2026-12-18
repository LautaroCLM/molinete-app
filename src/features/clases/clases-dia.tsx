"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CalendarClock, Check, Hourglass, Smartphone, UserPlus, UserX, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EmptyState } from "@/components/shared/page-header"
import { SocioPicker } from "@/features/socios/socio-picker"
import { cancelarReserva, marcarAsistenciaClase, quitarDeEspera, reservarClase } from "@/lib/actions"
import type { ClaseDelDia } from "@/lib/data"
import { cn } from "@/lib/utils"

const horaFin = (hora: string, min: number) => {
  const [h, m] = hora.split(":").map(Number)
  const t = h * 60 + m + min
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
}

/**
 * Clases de un día: cupo ocupado, quiénes reservaron, anotar y sacar socios.
 * Una vez que la clase empezó (o en días anteriores) se marca quién vino y quién faltó.
 */
export function ClasesDelDia({
  fecha,
  esHoy,
  pasado,
  minutosAhora,
  clases,
  esDueno,
  soloMias = false,
  edita,
}: {
  fecha: string
  esHoy: boolean
  /** Día anterior a hoy: todas las clases ya empezaron. */
  pasado: boolean
  minutosAhora: number
  clases: ClaseDelDia[]
  esDueno: boolean
  /** Profesor viendo solo sus clases. */
  soloMias?: boolean
  /** Con permiso de ver Clases: sin anotar, sacar ni marcar asistencia. */
  edita: boolean
}) {
  const [anotando, setAnotando] = useState<ClaseDelDia | null>(null)
  const [pendiente, start] = useTransition()

  function marcar(ids: string[], estado: "presente" | "ausente" | null, ok: string) {
    start(async () => {
      const res = await marcarAsistenciaClase(ids, estado)
      if (res.ok) toast.success(ok)
      else toast.error(res.error)
    })
  }

  function sacar(id: string, nombre: string) {
    start(async () => {
      const res = await cancelarReserva(id)
      if (res.ok) toast.success(`${nombre} ya no está anotado.`)
      else toast.error(res.error)
    })
  }

  if (clases.length === 0)
    return (
      <EmptyState
        icono={<CalendarClock />}
        titulo={soloMias ? "No tenés clases este día" : "No hay clases este día"}
        descripcion={soloMias ? "Tocá \"Todas\" para ver las del resto del equipo." : esDueno ? "Cargá la grilla semanal de clases en Horarios." : "El dueño todavía no cargó clases para este día."}
        accion={
          esDueno ? (
            <Button asChild>
              <Link href="/clases/horarios">Cargar horarios</Link>
            </Button>
          ) : undefined
        }
      />
    )

  return (
    <>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(19rem,1fr))]">
        {clases.map((c) => {
          const [h, m] = c.hora.split(":").map(Number)
          const empezada = pasado || (esHoy && h * 60 + m <= minutosAhora)
          const llena = c.reservas.length >= c.cupo
          const uso = Math.min(1, c.reservas.length / c.cupo)
          const vinieron = c.reservas.filter((r) => r.asistencia === "presente").length
          const sinMarcar = c.reservas.filter((r) => !r.asistencia)
          return (
            <section key={c.id} className="flex flex-col rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {c.hora} – {horaFin(c.hora, c.duracionMin)}
                  </p>
                  <h2 className="truncate font-display text-xl font-semibold">{c.actividad}</h2>
                  {c.instructor && <p className="text-sm text-muted-foreground">con {c.instructor}</p>}
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums", llena ? "bg-bad-soft text-bad" : "bg-ok-soft text-ok")}>
                  {c.reservas.length}/{c.cupo}
                </span>
              </div>
              {empezada && c.reservas.length > 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  <strong className="font-semibold text-foreground tabular-nums">{vinieron}</strong> de {c.reservas.length} vinieron
                  {sinMarcar.length > 0 && ` · ${sinMarcar.length} sin marcar`}
                </p>
              ) : (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className={cn("h-full rounded-full", llena ? "bg-bad" : "bg-primary")} style={{ width: `${uso * 100}%` }} />
                </div>
              )}

              <ul className="mt-3 flex flex-1 flex-col divide-y text-sm">
                {c.reservas.length === 0 && <li className="py-2 text-muted-foreground">Nadie reservó todavía.</li>}
                {c.reservas.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 py-1.5">
                    <Link href={`/clientes/${r.socioId}`} className="min-w-0 flex-1 truncate hover:underline">
                      {r.nombre}
                    </Link>
                    {r.origen === "socio" && (
                      <span title="Reservó desde la app" className="text-muted-foreground">
                        <Smartphone className="size-3.5" />
                        <span className="sr-only">Reservó desde la app</span>
                      </span>
                    )}
                    {r.origen === "espera" && (
                      <span title="Entró desde la lista de espera" className="text-muted-foreground">
                        <Hourglass className="size-3.5" />
                        <span className="sr-only">Entró desde la lista de espera</span>
                      </span>
                    )}
                    {empezada ? (
                      <Asistencia
                        nombre={r.nombre}
                        valor={r.asistencia}
                        automatica={r.automatica}
                        deshabilitado={pendiente || !edita}
                        onCambiar={(v) => marcar([r.id], v, v === "presente" ? `${r.nombre}: vino.` : v === "ausente" ? `${r.nombre}: faltó.` : "Asistencia desmarcada.")}
                      />
                    ) : (
                      edita && <button
                        type="button"
                        aria-label={`Sacar a ${r.nombre} de la clase`}
                        disabled={pendiente}
                        className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => sacar(r.id, r.nombre)}
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              {edita && empezada && sinMarcar.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 self-start"
                  disabled={pendiente}
                  onClick={() => marcar(sinMarcar.map((r) => r.id), "ausente", sinMarcar.length === 1 ? "1 socio quedó como ausente." : `${sinMarcar.length} socios quedaron como ausentes.`)}
                >
                  <UserX /> {sinMarcar.length === c.reservas.length ? "Nadie vino" : "Faltaron los demás"}
                </Button>
              )}

              {c.espera.length > 0 && (
                <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <Hourglass className="size-3.5" /> En espera ({c.espera.length}) · entran solos si se libera un lugar
                  </p>
                  <ol className="mt-1 flex flex-col">
                    {c.espera.map((e, i) => (
                      <li key={e.id} className="flex items-center gap-2">
                        <span className="w-5 text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
                        <Link href={`/clientes/${e.socioId}`} className="min-w-0 flex-1 truncate hover:underline">
                          {e.nombre}
                        </Link>
                        {edita && <button
                          type="button"
                          aria-label={`Sacar a ${e.nombre} de la lista de espera`}
                          disabled={pendiente}
                          className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                          onClick={() =>
                            start(async () => {
                              const res = await quitarDeEspera(e.id)
                              if (res.ok) toast.success(`${e.nombre} salió de la lista de espera.`)
                              else toast.error(res.error)
                            })
                          }
                        >
                          <X className="size-4" />
                        </button>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {edita && !empezada && !llena && (
                <Button variant="outline" size="sm" className="mt-3 self-start" onClick={() => setAnotando(c)}>
                  <UserPlus /> Anotar socio
                </Button>
              )}
            </section>
          )
        })}
      </div>

      <Dialog open={!!anotando} onOpenChange={(v) => !v && setAnotando(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Anotar en {anotando?.actividad}</DialogTitle>
            <DialogDescription>
              {anotando?.hora} · quedan {anotando ? anotando.cupo - anotando.reservas.length : 0} lugares. Se respeta la misma regla que en la app: cuota al día.
            </DialogDescription>
          </DialogHeader>
          {anotando && (
            <SocioPicker
              onElegir={(s) =>
                start(async () => {
                  const res = await reservarClase(anotando.id, fecha, s.id)
                  if (!res.ok) return void toast.error(res.error)
                  toast.success(`${s.nombre} ${s.apellido} quedó anotado.`)
                  setAnotando(null)
                })
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Vino / Faltó de una reserva. Tocar el que ya está elegido lo desmarca. */
function Asistencia({
  nombre,
  valor,
  automatica,
  deshabilitado,
  onCambiar,
}: {
  nombre: string
  valor: "presente" | "ausente" | null
  automatica: boolean
  deshabilitado: boolean
  onCambiar: (v: "presente" | "ausente" | null) => void
}) {
  const opcion =
    "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
  return (
    <div role="group" aria-label={`Asistencia de ${nombre}`} className="flex shrink-0 gap-1">
      <button
        type="button"
        aria-pressed={valor === "presente"}
        disabled={deshabilitado}
        title={automatica ? "Se marcó solo al registrar su llegada" : undefined}
        onClick={() => onCambiar(valor === "presente" ? null : "presente")}
        className={cn(opcion, valor === "presente" ? "bg-ok-soft text-ok" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
      >
        <Check className="size-3.5" /> {automatica ? "Llegó" : "Vino"}
      </button>
      <button
        type="button"
        aria-pressed={valor === "ausente"}
        disabled={deshabilitado}
        onClick={() => onCambiar(valor === "ausente" ? null : "ausente")}
        className={cn(opcion, valor === "ausente" ? "bg-bad-soft text-bad" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
      >
        <UserX className="size-3.5" /> Faltó
      </button>
    </div>
  )
}
