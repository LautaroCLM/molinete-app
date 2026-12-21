import Link from "next/link"
import { CalendarDays, ChevronRight, Hourglass } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/shared/page-header"
import { horaFin } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ClaseDelDia } from "@/lib/data"

const aMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return h * 60 + m
}

function enCuanto(min: number) {
  if (min < 60) return `en ${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return `en ${h} h${m ? ` ${m} min` : ""}`
}

/** Clases de hoy para Inicio: la que está en curso o la próxima, destacada, y el resto del día. */
export function ClasesHoy({ clases, dia }: { clases: ClaseDelDia[]; dia: string }) {
  const ahora = new Date()
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes()
  const estado = (c: ClaseDelDia) => {
    const ini = aMin(c.hora)
    if (minAhora < ini) return { tipo: "proxima" as const, faltan: ini - minAhora }
    if (minAhora < ini + c.duracionMin) return { tipo: "en_curso" as const, faltan: 0 }
    return { tipo: "terminada" as const, faltan: 0 }
  }
  const destacada = clases.find((c) => estado(c).tipo !== "terminada")
  const anotados = clases.reduce((s, c) => s + c.reservas.length, 0)
  const href = (c: ClaseDelDia) => `/clases?dia=${dia}&todas=1#clase-${c.id}`

  return (
    <Panel
      titulo="Clases de hoy"
      descripcion={`${clases.length} ${clases.length === 1 ? "clase" : "clases"} · ${anotados} ${anotados === 1 ? "anotado" : "anotados"}`}
      accion={
        <Button asChild variant="ghost" size="sm">
          <Link href={`/clases?dia=${dia}`}>Ver clases</Link>
        </Button>
      }
      contenidoClassName="px-5 pb-4"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {destacada ? (
          <Destacada clase={destacada} estado={estado(destacada)} href={href(destacada)} />
        ) : (
          <div className="flex flex-col items-start justify-center gap-1 rounded-xl border border-dashed p-5">
            <CalendarDays className="size-5 text-muted-foreground" aria-hidden />
            <p className="font-medium">Ya terminaron las clases de hoy</p>
            <p className="text-sm text-muted-foreground">
              Vinieron {clases.reduce((s, c) => s + c.reservas.filter((r) => r.asistencia === "presente").length, 0)} de {anotados} anotados.
            </p>
          </div>
        )}
        <ul className="divide-y rounded-xl border">
          {clases.map((c) => {
            const e = estado(c)
            const llena = c.reservas.length >= c.cupo
            const vinieron = c.reservas.filter((r) => r.asistencia === "presente").length
            return (
              <li key={c.id}>
                <Link
                  href={href(c)}
                  className={cn(
                    "group flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none",
                    e.tipo === "terminada" && "text-muted-foreground",
                  )}
                >
                  <span className="w-12 shrink-0 font-semibold tabular-nums">{c.hora}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.actividad}</span>
                    {c.instructor && <span className="block truncate text-xs text-muted-foreground">con {c.instructor}</span>}
                  </span>
                  {e.tipo === "en_curso" && <span className="shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">En curso</span>}
                  {e.tipo !== "terminada" && c.espera.length > 0 && (
                    <span className="hidden shrink-0 items-center gap-1 text-xs text-warn sm:flex">
                      <Hourglass className="size-3" aria-hidden /> {c.espera.length} en espera
                    </span>
                  )}
                  <span className={cn("w-16 shrink-0 text-right tabular-nums", e.tipo !== "terminada" && llena && "font-semibold text-warn")}>
                    {e.tipo === "terminada" ? (
                      <span title="Vinieron / anotados">
                        {vinieron}/{c.reservas.length}
                      </span>
                    ) : (
                      <span title="Anotados / cupo">
                        {c.reservas.length}/{c.cupo}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </Panel>
  )
}

function Destacada({ clase: c, estado, href }: { clase: ClaseDelDia; estado: { tipo: "proxima" | "en_curso"; faltan: number } | { tipo: "terminada"; faltan: number }; href: string }) {
  const uso = Math.min(1, c.reservas.length / c.cupo)
  const libres = Math.max(0, c.cupo - c.reservas.length)
  const vinieron = c.reservas.filter((r) => r.asistencia === "presente").length
  return (
    <Link href={href} className="group flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 transition-colors hover:bg-primary/10">
      <div className="flex items-center justify-between gap-3">
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", estado.tipo === "en_curso" ? "bg-ok-soft text-ok" : "bg-primary/15 text-primary")}>
          {estado.tipo === "en_curso" ? "En curso" : `Próxima · ${enCuanto(estado.faltan)}`}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {c.hora} – {horaFin(c.hora, c.duracionMin)}
        </span>
      </div>
      <div className="min-w-0">
        <p className="truncate font-display text-xl font-semibold">{c.actividad}</p>
        {c.instructor && <p className="text-sm text-muted-foreground">con {c.instructor}</p>}
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span>
            <span className="font-semibold tabular-nums">{c.reservas.length}</span>
            <span className="text-muted-foreground"> de {c.cupo} lugares</span>
          </span>
          <span className={cn("text-xs font-medium", libres === 0 ? "text-warn" : "text-muted-foreground")}>
            {libres === 0 ? (c.espera.length ? `Llena · ${c.espera.length} en espera` : "Llena") : `${libres} ${libres === 1 ? "libre" : "libres"}`}
          </span>
        </div>
        <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <span className={cn("block h-full rounded-full", libres === 0 ? "bg-warn" : "bg-primary")} style={{ width: `${uso * 100}%` }} />
        </span>
        {estado.tipo === "en_curso" && c.reservas.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Vinieron {vinieron} de {c.reservas.length}
          </p>
        )}
      </div>
    </Link>
  )
}
