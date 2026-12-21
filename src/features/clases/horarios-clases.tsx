"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Archive, ArchiveRestore, CalendarPlus, Pencil } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { Field } from "@/components/shared/field"
import { archivarHorarioClase, guardarHorarioClase } from "@/lib/actions"
import type { HorarioClase } from "@/lib/data"
import { horarioClaseSchema } from "@/lib/schemas"
import { DIAS_SEMANA } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** Grilla semanal de clases: alta, edición y archivo (solo el dueño). */
type Profesor = { id: string; nombre: string; rol: string }

export function HorariosClases({ horarios, profesores }: { horarios: HorarioClase[]; profesores: Profesor[] }) {
  const [editando, setEditando] = useState<HorarioClase | "nuevo" | null>(null)
  const [pendiente, start] = useTransition()
  const activos = horarios.filter((h) => h.activo)
  const archivados = horarios.filter((h) => !h.activo)

  const archivar = (h: HorarioClase, activo: boolean) =>
    start(async () => {
      const r = await archivarHorarioClase(h.id, activo)
      if (r.ok) toast.success(activo ? "Horario reactivado." : "Horario archivado: ya no se puede reservar.")
      else toast.error(r.error)
    })

  return (
    <div className="flex flex-col gap-6">
      <Panel
        titulo="Grilla semanal"
        accion={
          <Button onClick={() => setEditando("nuevo")}>
            <CalendarPlus /> Nuevo horario
          </Button>
        }
      >
        {activos.length === 0 ? (
          <EmptyState icono={<CalendarPlus />} titulo="Todavía no hay clases" descripcion="Cargá el primer horario: actividad, día, hora y cupo." />
        ) : (
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))]">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const delDia = activos.filter((h) => h.diaSemana === d)
              if (delDia.length === 0) return null
              return (
                <div key={d}>
                  <h3 className="mb-2 text-sm font-semibold">{DIAS_SEMANA[d]}</h3>
                  <ul className="flex flex-col gap-2">
                    {delDia.map((h) => (
                      <Fila key={h.id} h={h} onEditar={() => setEditando(h)} onArchivar={() => archivar(h, false)} pendiente={pendiente} />
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      {archivados.length > 0 && (
        <Panel titulo="Archivados" descripcion="No aparecen para reservar.">
          <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))]">
            {archivados.map((h) => (
              <li key={h.id} className="flex items-center gap-2 rounded-lg border p-3 text-sm text-muted-foreground">
                <span className="min-w-0 flex-1 truncate">
                  {DIAS_SEMANA[h.diaSemana]} {h.hora} · {h.actividad}
                </span>
                <Button variant="ghost" size="icon" aria-label={`Reactivar ${h.actividad}`} disabled={pendiente} onClick={() => archivar(h, true)}>
                  <ArchiveRestore />
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Dialog open={!!editando} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="sm:max-w-md">
          {editando && <Formulario key={editando === "nuevo" ? "nuevo" : editando.id} horario={editando === "nuevo" ? null : editando} profesores={profesores} cerrar={() => setEditando(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Fila({ h, onEditar, onArchivar, pendiente }: { h: HorarioClase; onEditar: () => void; onArchivar: () => void; pendiente: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-lg border p-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold tabular-nums">{h.hora}</span>
        <span className="block truncate">{h.actividad}</span>
        <span className="text-xs text-muted-foreground">
          {h.duracionMin} min · cupo {h.cupo}
          {h.instructor && ` · ${h.instructor}`}
        </span>
      </span>
      <Button variant="ghost" size="icon" aria-label={`Editar ${h.actividad} del ${DIAS_SEMANA[h.diaSemana]} ${h.hora}`} onClick={onEditar}>
        <Pencil />
      </Button>
      <Button variant="ghost" size="icon" aria-label={`Archivar ${h.actividad} del ${DIAS_SEMANA[h.diaSemana]} ${h.hora}`} disabled={pendiente} onClick={onArchivar}>
        <Archive />
      </Button>
    </li>
  )
}

function Formulario({ horario, profesores, cerrar }: { horario: HorarioClase | null; profesores: Profesor[]; cerrar: () => void }) {
  const [d, setD] = useState({
    actividad: horario?.actividad ?? "",
    instructor: horario?.instructor ?? "",
    profesorId: horario?.profesorId ?? "",
    diaSemana: String(horario?.diaSemana ?? 1),
    hora: horario?.hora ?? "18:00",
    duracionMin: String(horario?.duracionMin ?? 60),
    cupo: String(horario?.cupo ?? 15),
  })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [pendiente, start] = useTransition()
  const num = (k: "duracionMin" | "cupo") => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "") }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = horarioClaseSchema.safeParse(d)
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        start(async () => {
          const res = await guardarHorarioClase(r.data, horario?.id)
          if (!res.ok) return void toast.error(res.error)
          toast.success(horario ? "Horario actualizado." : "Horario agregado.")
          cerrar()
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{horario ? "Editar horario" : "Nuevo horario"}</DialogTitle>
        <DialogDescription>Se repite todas las semanas.</DialogDescription>
      </DialogHeader>
      <Field label="Actividad" htmlFor="cl-act" error={errores.actividad}>
        <Input id="cl-act" value={d.actividad} onChange={(e) => setD((x) => ({ ...x, actividad: e.target.value }))} placeholder="Funcional, Spinning, Yoga…" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Día" htmlFor="cl-dia" error={errores.diaSemana}>
          <Select value={d.diaSemana} onValueChange={(v) => setD((x) => ({ ...x, diaSemana: v }))}>
            <SelectTrigger id="cl-dia" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DIAS_SEMANA).map(([n, nombre]) => (
                <SelectItem key={n} value={n}>
                  {nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Hora" htmlFor="cl-hora" error={errores.hora}>
          <Input id="cl-hora" type="time" value={d.hora} onChange={(e) => setD((x) => ({ ...x, hora: e.target.value }))} />
        </Field>
        <Field label="Duración (min)" htmlFor="cl-dur" error={errores.duracionMin}>
          <Input id="cl-dur" inputMode="numeric" value={d.duracionMin} onChange={num("duracionMin")} className="tabular-nums" />
        </Field>
        <Field label="Cupo" htmlFor="cl-cupo" error={errores.cupo}>
          <Input id="cl-cupo" inputMode="numeric" value={d.cupo} onChange={num("cupo")} className="tabular-nums" />
        </Field>
      </div>
      {profesores.length > 0 && (
        <Field label="Profesor a cargo" htmlFor="cl-prof" hint="Lo ve en su cuenta como una de sus clases. Aparecen quienes tienen un rol que puede editar Clases.">
          <Select
            value={d.profesorId || "ninguno"}
            onValueChange={(v) => {
              const prof = profesores.find((p) => p.id === v)
              // Elegir profesor completa el instructor si estaba vacío o tenía el nombre del anterior.
              setD((x) => {
                const anterior = profesores.find((p) => p.id === x.profesorId)?.nombre
                const instructor = prof && (!x.instructor.trim() || x.instructor === anterior) ? prof.nombre : x.instructor
                return { ...x, profesorId: prof ? prof.id : "", instructor }
              })
            }}
          >
            <SelectTrigger id="cl-prof" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ninguno">Sin asignar</SelectItem>
              {profesores.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.nombre} <span className="text-muted-foreground">· {p.rol}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field label="Instructor (opcional)" htmlFor="cl-inst" error={errores.instructor}>
        <Input id="cl-inst" value={d.instructor} onChange={(e) => setD((x) => ({ ...x, instructor: e.target.value }))} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente} className={cn(pendiente && "opacity-70")}>
          {horario ? "Guardar cambios" : "Agregar horario"}
        </Button>
      </DialogFooter>
    </form>
  )
}
