"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from "date-fns"
import { es } from "date-fns/locale"
import { ListTodo, Plus, Trash2 } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { usePanel } from "@/components/layout/panel-context"
import { borrarTarea, crearTarea, marcarTarea } from "@/lib/actions"
import type { Tarea } from "@/lib/data"
import { hace } from "@/lib/format"
import { cn } from "@/lib/utils"

export interface Persona {
  id: string
  nombre: string
}

/** "Vencida hace 2 días", "Para hoy", "Para mañana", "Para el lun 8/12". */
function cuando(para: string, hoy: Date): { texto: string; tono: "bad" | "warn" | "muted" } {
  const dias = differenceInCalendarDays(parseISO(para), hoy)
  if (dias < 0) return { texto: dias === -1 ? "Era para ayer" : `Era para hace ${-dias} días`, tono: "bad" }
  if (dias === 0) return { texto: "Para hoy", tono: "warn" }
  if (dias === 1) return { texto: "Para mañana", tono: "muted" }
  return { texto: `Para el ${format(parseISO(para), "EEE d/M", { locale: es })}`, tono: "muted" }
}

function orden(a: Tarea, b: Tarea) {
  if (a.para && b.para) return a.para.localeCompare(b.para)
  if (a.para) return -1
  if (b.para) return 1
  return b.creadaEn.localeCompare(a.creadaEn)
}

/** Notas y tareas del equipo: en Inicio (todas) o en la ficha de un socio (las suyas). */
export function TareasPanel({ tareas, equipo, socioId, className }: { tareas: Tarea[]; equipo: Persona[]; socioId?: string; className?: string }) {
  const { usuario } = usePanel()
  const [texto, setTexto] = useState("")
  const [para, setPara] = useState("")
  const [asignada, setAsignada] = useState("todos")
  const [verHechas, setVerHechas] = useState(false)
  const [pendiente, start] = useTransition()
  const [hoy] = useState(() => startOfDay(new Date()))
  const pendientes = tareas.filter((t) => !t.hechaEn).sort(orden)
  const hechas = tareas.filter((t) => t.hechaEn)
  const mias = pendientes.filter((t) => t.asignadaA?.id === usuario.id).length

  function agregar(e: React.FormEvent) {
    e.preventDefault()
    start(async () => {
      const r = await crearTarea({ texto, para: para || null, asignadaA: asignada === "todos" ? null : asignada, socioId: socioId ?? null })
      if (!r.ok) return void toast.error(r.error)
      setTexto("")
      setPara("")
      setAsignada("todos")
    })
  }

  return (
    <Panel
      className={className}
      titulo={socioId ? "Notas y tareas" : "Tareas del equipo"}
      descripcion={
        pendientes.length === 0
          ? "No hay nada pendiente."
          : `${pendientes.length} ${pendientes.length === 1 ? "pendiente" : "pendientes"}${mias ? ` · ${mias} para vos` : ""}`
      }
      contenidoClassName="px-0 pb-0"
    >
      <form onSubmit={agregar} className="flex flex-col gap-2 border-b px-5 pb-4">
        <Input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={300}
          placeholder={socioId ? "Ej.: Le debemos el cambio de la cuota" : "Ej.: Llamar a Juan el lunes"}
          aria-label="Nueva tarea"
        />
        <div className="flex flex-wrap gap-2">
          <Input type="date" value={para} onChange={(e) => setPara(e.target.value)} className="w-40" aria-label="Para cuándo (opcional)" />
          <div className="flex gap-1">
            {[
              ["Hoy", 0],
              ["Mañana", 1],
            ].map(([t, d]) => (
              <Button key={t} type="button" variant="outline" size="sm" className="h-9" onClick={() => setPara(format(addDays(new Date(), d as number), "yyyy-MM-dd"))}>
                {t}
              </Button>
            ))}
          </div>
          <Select value={asignada} onValueChange={setAsignada}>
            <SelectTrigger className="w-40" aria-label="Para quién">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Para todo el equipo</SelectItem>
              {equipo.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.id === usuario.id ? "Para mí" : `Para ${p.nombre.split(" ")[0]}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" size="sm" className="ml-auto h-9" disabled={pendiente || !texto.trim()}>
            <Plus /> Agregar
          </Button>
        </div>
      </form>

      {pendientes.length === 0 ? (
        <EmptyState icono={<ListTodo />} titulo="Todo al día" descripcion={socioId ? "Anotá lo que haya que hacer con este socio." : "Anotá lo que tenga que hacer el próximo turno."} />
      ) : (
        <ul className="divide-y">
          {pendientes.map((t) => (
            <FilaTarea key={t.id} tarea={t} hoy={hoy} conSocio={!socioId} />
          ))}
        </ul>
      )}

      {hechas.length > 0 && (
        <div className="border-t">
          <button type="button" onClick={() => setVerHechas((v) => !v)} aria-expanded={verHechas} className="w-full px-5 py-2.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
            {verHechas ? "Ocultar" : "Ver"} las hechas en los últimos 2 días ({hechas.length})
          </button>
          {verHechas && (
            <ul className="divide-y border-t">
              {hechas.map((t) => (
                <FilaTarea key={t.id} tarea={t} hoy={hoy} conSocio={!socioId} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  )
}

function FilaTarea({ tarea: t, hoy, conSocio }: { tarea: Tarea; hoy: Date; conSocio: boolean }) {
  const { usuario } = usePanel()
  const [pendiente, start] = useTransition()
  const hecha = !!t.hechaEn
  const c = t.para && !hecha ? cuando(t.para, hoy) : null
  const puedeBorrar = t.creadaPor?.id === usuario.id || usuario.rol === "dueno"

  return (
    <li className={cn("flex items-start gap-3 px-5 py-3", pendiente && "opacity-60")}>
      <Checkbox
        className="mt-0.5"
        checked={hecha}
        disabled={pendiente}
        aria-label={hecha ? `Marcar como pendiente: ${t.texto}` : `Marcar como hecha: ${t.texto}`}
        onCheckedChange={(v) =>
          start(async () => {
            const r = await marcarTarea(t.id, v === true)
            if (!r.ok) toast.error(r.error)
          })
        }
      />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm break-words", hecha && "text-muted-foreground line-through")}>{t.texto}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          {c && <span className={cn("font-semibold", c.tono === "bad" && "text-bad", c.tono === "warn" && "text-warn")}>{c.texto}</span>}
          {t.asignadaA && <span>{t.asignadaA.id === usuario.id ? "Para vos" : `Para ${t.asignadaA.nombre.split(" ")[0]}`}</span>}
          {conSocio && t.socio && (
            <Link href={`/clientes/${t.socio.id}`} className="font-medium text-foreground hover:underline">
              {t.socio.nombre}
            </Link>
          )}
          <span>
            {hecha ? `Hecha por ${t.hechaPor?.split(" ")[0] ?? "alguien"} ${hace(t.hechaEn!)}` : `Anotó ${t.creadaPor?.nombre.split(" ")[0] ?? "alguien"} ${hace(t.creadaEn)}`}
          </span>
        </p>
      </div>
      {puedeBorrar && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Borrar: ${t.texto}`}
          disabled={pendiente}
          onClick={() =>
            start(async () => {
              const r = await borrarTarea(t.id)
              if (!r.ok) toast.error(r.error)
            })
          }
        >
          <Trash2 />
        </Button>
      )}
    </li>
  )
}
