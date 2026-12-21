"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Archive, ArchiveRestore, MapPinPlus, Pencil } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { Panel } from "@/components/shared/page-header"
import { archivarSede, guardarSede } from "@/lib/actions"

type Sede = { id: string; nombre: string; direccion: string; activo: boolean; usuarios: number }

/** Sedes del gimnasio: cada una con su QR, asistencias, caja, stock y clases. Los socios entran a todas. */
export function SedesConfig({ sedes }: { sedes: Sede[] }) {
  const [editando, setEditando] = useState<Sede | "nueva" | null>(null)
  const [pendiente, start] = useTransition()
  const activas = sedes.filter((s) => s.activo).length

  const archivar = (s: Sede, activo: boolean) =>
    start(async () => {
      const r = await archivarSede(s.id, activo)
      if (r.ok) toast.success(activo ? `${s.nombre} reactivada.` : `${s.nombre} archivada.`)
      else toast.error(r.error)
    })

  return (
    <Panel
      titulo="Sedes"
      descripcion="Cada sede tiene su propio QR, asistencias, caja, stock y clases. Los socios pagan una vez y entran a todas. Con más de una sede aparece el selector arriba."
      accion={
        <Button onClick={() => setEditando("nueva")}>
          <MapPinPlus /> Nueva sede
        </Button>
      }
    >
      <ul className="flex flex-col divide-y">
        {sedes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {s.nombre}
                {!s.activo && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Archivada</span>}
              </p>
              <p className="text-sm text-muted-foreground">
                {s.direccion || "Sin dirección"}
                {s.usuarios > 0 && ` · ${s.usuarios} ${s.usuarios === 1 ? "usuario asignado" : "usuarios asignados"}`}
              </p>
            </div>
            <Button variant="ghost" size="icon" aria-label={`Editar ${s.nombre}`} onClick={() => setEditando(s)}>
              <Pencil />
            </Button>
            {s.activo ? (
              <Button variant="ghost" size="icon" aria-label={`Archivar ${s.nombre}`} disabled={pendiente || activas < 2} onClick={() => archivar(s, false)}>
                <Archive />
              </Button>
            ) : (
              <Button variant="ghost" size="icon" aria-label={`Reactivar ${s.nombre}`} disabled={pendiente} onClick={() => archivar(s, true)}>
                <ArchiveRestore />
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={!!editando} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="sm:max-w-md">
          {editando && <Formulario key={editando === "nueva" ? "nueva" : editando.id} sede={editando === "nueva" ? null : editando} cerrar={() => setEditando(null)} />}
        </DialogContent>
      </Dialog>
    </Panel>
  )
}

function Formulario({ sede, cerrar }: { sede: Sede | null; cerrar: () => void }) {
  const [nombre, setNombre] = useState(sede?.nombre ?? "")
  const [direccion, setDireccion] = useState(sede?.direccion ?? "")
  const [pendiente, start] = useTransition()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await guardarSede({ nombre, direccion }, sede?.id)
          if (!r.ok) return void toast.error(r.error)
          toast.success(sede ? "Sede actualizada." : "Sede creada. Elegila arriba para configurar su QR, caja y clases.")
          cerrar()
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{sede ? "Editar sede" : "Nueva sede"}</DialogTitle>
        <DialogDescription>{sede ? "El nombre aparece en el selector, el cartel del QR y la app del socio." : "Arranca con su propio QR y stock en cero."}</DialogDescription>
      </DialogHeader>
      <Field label="Nombre" htmlFor="sede-nombre">
        <Input id="sede-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Centro, Palermo, Sucursal 2…" maxLength={60} autoFocus />
      </Field>
      <Field label="Dirección (opcional)" htmlFor="sede-dir">
        <Input id="sede-dir" value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={120} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente || nombre.trim().length < 2}>
          {sede ? "Guardar" : "Crear sede"}
        </Button>
      </DialogFooter>
    </form>
  )
}
