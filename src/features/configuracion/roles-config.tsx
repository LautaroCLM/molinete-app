"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Pencil, Plus, RotateCcw, Trash2 } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { Panel } from "@/components/shared/page-header"
import { borrarRol, guardarRol } from "@/lib/actions"
import type { RolGimnasio } from "@/lib/data"
import { MODULOS_ROL, resumenPermisos } from "@/lib/labels"
import { MODULOS, type Modulo, type Nivel, type Permisos } from "@/lib/permissions"
import { cn } from "@/lib/utils"

/** Permisos con los que vienen Recepción y Profesor (los mismos que crea la base). */
const DE_FABRICA: Record<"recepcionista" | "profesor", Permisos> = {
  recepcionista: { socios: "editar", asistencias: "editar", caja: "editar", clases: "editar", inventario: "editar", rutinas: "editar", mensajes: "ninguno", reportes: "ninguno" },
  profesor: { socios: "ver", asistencias: "ninguno", caja: "ninguno", clases: "editar", inventario: "ninguno", rutinas: "editar", mensajes: "ninguno", reportes: "ninguno" },
}
const VACIO = Object.fromEntries(MODULOS.map((m) => [m, "ninguno"])) as Permisos

type Editando = { id: string | null; nombre: string; permisos: Permisos; clave: RolGimnasio["clave"] }

/** Roles del gimnasio: qué puede ver y qué puede cambiar cada uno, módulo por módulo. */
export function RolesConfig({ roles }: { roles: RolGimnasio[] }) {
  const [editando, setEditando] = useState<Editando | null>(null)
  const [borrando, setBorrando] = useState<RolGimnasio | null>(null)
  const [pendiente, start] = useTransition()

  return (
    <Panel
      titulo="Roles y permisos"
      descripcion="Elegí qué módulos ve cada rol y en cuáles puede hacer cambios. El dueño siempre puede todo; configuración, usuarios, exportar y anular movimientos son solo tuyos."
      accion={
        <Button onClick={() => setEditando({ id: null, nombre: "", permisos: VACIO, clave: null })}>
          <Plus /> Nuevo rol
        </Button>
      }
    >
      <ul className="flex flex-col divide-y">
        {roles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {r.nombre}
                {r.clave && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">De fábrica</span>}
              </p>
              <p className="text-sm text-muted-foreground">{resumenPermisos(r.permisos)}</p>
              <p className="text-xs text-muted-foreground">{r.usuarios === 0 ? "Nadie tiene este rol" : r.usuarios === 1 ? "1 persona" : `${r.usuarios} personas`}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditando({ id: r.id, nombre: r.nombre, permisos: r.permisos, clave: r.clave })}>
              <Pencil /> Editar
            </Button>
            {!r.clave && (
              <Button variant="ghost" size="icon-sm" aria-label={`Borrar el rol ${r.nombre}`} onClick={() => setBorrando(r)}>
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={!!editando} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="sm:max-w-2xl">{editando && <EditorRol inicial={editando} cerrar={() => setEditando(null)} />}</DialogContent>
      </Dialog>

      <Dialog open={!!borrando} onOpenChange={(v) => !pendiente && !v && setBorrando(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Borrar el rol {borrando?.nombre}?</DialogTitle>
            <DialogDescription>
              {borrando?.usuarios ? "Primero pasá a las personas que lo tienen a otro rol." : "Las invitaciones pendientes con este rol dejan de servir."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pendiente} onClick={() => setBorrando(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={pendiente || !!borrando?.usuarios}
              onClick={() =>
                start(async () => {
                  const r = await borrarRol(borrando!.id)
                  if (!r.ok) return void toast.error(r.error)
                  toast.success(`Rol ${borrando!.nombre} borrado.`)
                  setBorrando(null)
                })
              }
            >
              Borrar rol
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}

function EditorRol({ inicial, cerrar }: { inicial: Editando; cerrar: () => void }) {
  const [nombre, setNombre] = useState(inicial.nombre)
  const [permisos, setPermisos] = useState<Permisos>(inicial.permisos)
  const [error, setError] = useState<string>()
  const [pendiente, start] = useTransition()
  const cambiar = (m: Modulo, n: Nivel) => setPermisos((p) => ({ ...p, [m]: n }))

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        setError(undefined)
        start(async () => {
          const r = await guardarRol({ id: inicial.id, nombre, permisos })
          if (!r.ok) return setError(r.error)
          toast.success(inicial.id ? `Permisos de ${nombre.trim()} guardados.` : `Rol ${nombre.trim()} creado.`)
          cerrar()
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{inicial.id ? `Rol ${inicial.nombre}` : "Nuevo rol"}</DialogTitle>
        <DialogDescription>Los cambios se aplican enseguida a todas las personas con este rol.</DialogDescription>
      </DialogHeader>

      <Field label="Nombre" htmlFor="rol-nombre" error={error}>
        <Input id="rol-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Por ejemplo: Encargado" maxLength={40} autoFocus={!inicial.id} />
      </Field>

      <fieldset className="flex flex-col divide-y rounded-xl border">
        <legend className="sr-only">Permisos por módulo</legend>
        {MODULOS.map((m) => (
          <FilaModulo key={m} modulo={m} valor={permisos[m]} onCambiar={(n) => cambiar(m, n)} />
        ))}
      </fieldset>

      <DialogFooter className="gap-2 sm:justify-between">
        {inicial.clave ? (
          <Button type="button" variant="ghost" onClick={() => setPermisos(DE_FABRICA[inicial.clave!])}>
            <RotateCcw /> Volver a los de fábrica
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={cerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pendiente}>
            {inicial.id ? "Guardar" : "Crear rol"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}

const NIVELES: { valor: Nivel; label: string }[] = [
  { valor: "ninguno", label: "Sin acceso" },
  { valor: "ver", label: "Ver" },
  { valor: "editar", label: "Editar" },
]

/** Un módulo: Sin acceso / Ver / Editar (editar incluye ver; Reportes solo se puede ver). */
function FilaModulo({ modulo, valor, onCambiar }: { modulo: Modulo; valor: Nivel; onCambiar: (n: Nivel) => void }) {
  const info = MODULOS_ROL[modulo]
  const opciones = info.editar ? NIVELES : NIVELES.slice(0, 2)
  const detalle = valor === "editar" ? `${info.ver}. ${info.editar}.` : valor === "ver" ? `${info.ver}, sin cambios.` : "No ve el módulo."
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p id={`mod-${modulo}`} className="text-sm font-medium">
          {info.label}
        </p>
        <p className="text-xs text-muted-foreground">{detalle}</p>
      </div>
      <div
        role="radiogroup"
        aria-labelledby={`mod-${modulo}`}
        className="inline-flex shrink-0 rounded-lg bg-muted p-0.5"
        onKeyDown={(e) => {
          // Flechas: como un grupo de opciones nativo (cambia y mueve el foco).
          const paso = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0
          if (!paso) return
          e.preventDefault()
          const i = (opciones.findIndex((o) => o.valor === valor) + paso + opciones.length) % opciones.length
          onCambiar(opciones[i].valor)
          ;(e.currentTarget.children[i] as HTMLElement | undefined)?.focus()
        }}
      >
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={valor === o.valor}
            tabIndex={valor === o.valor ? 0 : -1}
            onClick={() => onCambiar(o.valor)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              valor === o.valor ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
