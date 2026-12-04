"use client"

import { useState } from "react"
import { BellRing, CalendarClock, CreditCard, Dumbbell, DoorOpen, HeartHandshake, Repeat, Snowflake, UserPlus, Wallet, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { CategoriaEvento, EventoSocio } from "@/lib/data"
import { fechaLarga, hora } from "@/lib/format"
import { cn } from "@/lib/utils"

const ICONOS: Record<EventoSocio["tipo"], { icono: LucideIcon; clase: string }> = {
  alta: { icono: UserPlus, clase: "bg-ok-soft text-ok" },
  pago: { icono: Wallet, clase: "bg-ok-soft text-ok" },
  cambio_plan: { icono: Repeat, clase: "bg-muted text-foreground" },
  asistencia: { icono: DoorOpen, clase: "bg-muted text-muted-foreground" },
  congelamiento: { icono: Snowflake, clase: "bg-clase-soft text-clase" },
  aviso: { icono: BellRing, clase: "bg-warn-soft text-warn" },
  contacto: { icono: HeartHandshake, clase: "bg-warn-soft text-warn" },
  reserva: { icono: CalendarClock, clase: "bg-clase-soft text-clase" },
  link_pago: { icono: CreditCard, clase: "bg-muted text-foreground" },
  rutina: { icono: Dumbbell, clase: "bg-muted text-foreground" },
  entrenamiento: { icono: Dumbbell, clase: "bg-ok-soft text-ok" },
}

const FILTROS: { id: "todo" | CategoriaEvento; texto: string }[] = [
  { id: "todo", texto: "Todo" },
  { id: "pagos", texto: "Pagos" },
  { id: "cuota", texto: "Cuota y plan" },
  { id: "asistencias", texto: "Asistencias" },
  { id: "avisos", texto: "Avisos" },
  { id: "clases", texto: "Clases" },
  { id: "entrenamiento", texto: "Entrenamiento" },
]

const POR_PAGINA = 40

/** Todo lo que le pasó al socio en una sola lista, agrupada por día. */
export function LineaTiempo({ eventos }: { eventos: EventoSocio[] }) {
  const [filtro, setFiltro] = useState<"todo" | CategoriaEvento>("todo")
  const [cantidad, setCantidad] = useState(POR_PAGINA)
  const lista = filtro === "todo" ? eventos : eventos.filter((e) => e.categoria === filtro)
  const visibles = lista.slice(0, cantidad)

  // Agrupa por día (en la hora local de quien mira).
  const dias: { clave: string; fecha: string; eventos: EventoSocio[] }[] = []
  for (const e of visibles) {
    const d = new Date(e.fecha)
    const clave = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const ultimo = dias[dias.length - 1]
    if (ultimo?.clave === clave) ultimo.eventos.push(e)
    else dias.push({ clave, fecha: e.fecha, eventos: [e] })
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 border-b px-4 py-3">
        {FILTROS.map((f) => {
          const n = f.id === "todo" ? eventos.length : eventos.filter((e) => e.categoria === f.id).length
          if (f.id !== "todo" && n === 0) return null
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => {
                setFiltro(f.id)
                setCantidad(POR_PAGINA)
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                filtro === f.id ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.texto} · {n}
            </button>
          )
        })}
      </div>

      {dias.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">No hay nada para mostrar.</p>
      ) : (
        <ol className="px-4 py-2">
          {dias.map((d) => (
            <li key={d.clave} className="py-2">
              <p className="sticky top-0 bg-card py-1 text-xs font-semibold text-muted-foreground first-letter:uppercase">{fechaLarga(d.fecha)}</p>
              <ol className="mt-1 flex flex-col">
                {d.eventos.map((e, i) => {
                  const { icono: Icono, clase } = ICONOS[e.tipo]
                  return (
                    <li key={e.id} className="relative flex gap-3 pb-3">
                      {i < d.eventos.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[0.9rem] w-px bg-border" />}
                      <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", clase)}>
                        <Icono className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className={cn("text-sm font-medium", e.anulado && "text-muted-foreground line-through")}>
                          {e.titulo}
                          {e.anulado && <span className="ml-2 inline-block rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad no-underline">Anulado</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {e.tipo !== "alta" && hora(e.fecha)}
                          {e.detalle && `${e.tipo !== "alta" ? " · " : ""}${e.detalle}`}
                          {e.usuario && ` · ${e.usuario}`}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </li>
          ))}
        </ol>
      )}
      {lista.length > cantidad && (
        <div className="border-t px-4 py-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setCantidad((c) => c + POR_PAGINA)}>
            Ver más ({lista.length - cantidad} restantes)
          </Button>
        </div>
      )}
    </div>
  )
}
