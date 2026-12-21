"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { BadgePercent, Pencil, Plus } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { Field } from "@/components/shared/field"
import { cambiarEstadoDescuento, guardarDescuento } from "@/lib/actions"
import { descuentoSchema } from "@/lib/schemas"
import { textoDescuento } from "@/lib/domain/descuentos"
import { fecha, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Descuento, Plan } from "@/types/domain"

export interface UsoDescuento {
  cobros: number
  descontado: number
}

function vigencia(d: Descuento) {
  if (d.desde && d.hasta) return `Del ${fecha(d.desde)} al ${fecha(d.hasta)}`
  if (d.desde) return `Desde el ${fecha(d.desde)}`
  if (d.hasta) return `Hasta el ${fecha(d.hasta)}`
  return "Siempre"
}

/** Descuentos y promociones del gimnasio (solo el dueño los crea; recepción los aplica al cobrar). */
export function DescuentosConfig({ descuentos, planes, uso }: { descuentos: Descuento[]; planes: Plan[]; uso: Record<string, UsoDescuento> }) {
  const [editando, setEditando] = useState<Descuento | "nuevo" | null>(null)
  const nombrePlanes = (ids: string[] | null) =>
    ids === null ? "Todos los planes" : ids.map((id) => planes.find((p) => p.id === id)?.nombre ?? "Plan borrado").join(", ")

  return (
    <Panel
      titulo="Descuentos y promociones"
      descripcion="Recepción los elige al cobrar y el monto se calcula solo. Podés asignarle a un socio un descuento fijo (estudiante, pareja) con “Editar” en su ficha. Uno desactivado deja de ofrecerse."
      accion={
        <Button onClick={() => setEditando("nuevo")}>
          <Plus /> Nuevo descuento
        </Button>
      }
      contenidoClassName={descuentos.length ? "px-0 pb-0" : undefined}
    >
      {descuentos.length === 0 ? (
        <EmptyState icono={<BadgePercent />} titulo="Todavía no hay descuentos" descripcion="Por ejemplo: “Estudiante 15 %”, “Pareja $ 3.000 menos” o “Promo verano 20 %” con fecha de fin." />
      ) : (
        <ul className="divide-y">
          {descuentos.map((d) => {
            const u = uso[d.id]
            return (
              <li key={d.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3", !d.activo && "text-muted-foreground")}>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium">
                    {d.nombre} <span className="ml-1 rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">{textoDescuento(d)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {nombrePlanes(d.planes)} · {vigencia(d)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {u ? `Últimos 30 días: ${u.cobros} ${u.cobros === 1 ? "cobro" : "cobros"}, ${pesos(u.descontado)} descontados` : "Sin usar en los últimos 30 días"}
                  </p>
                </div>
                <Switch
                  checked={d.activo}
                  aria-label={`Activar ${d.nombre}`}
                  onCheckedChange={async (v) => {
                    const r = await cambiarEstadoDescuento(d.id, v)
                    if (r.ok) toast.success(`${d.nombre} ${v ? "activado" : "desactivado"}.`)
                    else toast.error(r.error)
                  }}
                />
                <Button variant="ghost" size="icon-sm" onClick={() => setEditando(d)} aria-label={`Editar ${d.nombre}`}>
                  <Pencil />
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editando && editando !== "nuevo" ? "Editar descuento" : "Nuevo descuento"}</DialogTitle>
            <DialogDescription>Los cambios aplican a los cobros que se hagan desde ahora.</DialogDescription>
          </DialogHeader>
          {editando && (
            <DescuentoForm key={editando === "nuevo" ? "n" : editando.id} descuento={editando === "nuevo" ? null : editando} planes={planes} cerrar={() => setEditando(null)} />
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  )
}

function DescuentoForm({ descuento, planes, cerrar }: { descuento: Descuento | null; planes: Plan[]; cerrar: () => void }) {
  const [nombre, setNombre] = useState(descuento?.nombre ?? "")
  const [tipo, setTipo] = useState<Descuento["tipo"]>(descuento?.tipo ?? "porcentaje")
  const [valor, setValor] = useState(descuento ? String(descuento.valor) : "")
  const [todos, setTodos] = useState(!descuento?.planes)
  const [elegidos, setElegidos] = useState<string[]>(descuento?.planes ?? [])
  const [desde, setDesde] = useState(descuento?.desde ?? "")
  const [hasta, setHasta] = useState(descuento?.hasta ?? "")
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [pendiente, start] = useTransition()
  const visibles = planes.filter((p) => p.activo || elegidos.includes(p.id))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = descuentoSchema.safeParse({ nombre, tipo, valor, planes: todos ? null : elegidos, desde, hasta })
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        setErrores({})
        start(async () => {
          const res = await guardarDescuento(r.data, descuento?.id)
          if (!res.ok) return void toast.error(res.error)
          toast.success(descuento ? "Descuento actualizado." : `Descuento “${r.data.nombre}” creado.`)
          cerrar()
        })
      }}
    >
      <Field label="Nombre" htmlFor="desc-nombre" error={errores.nombre}>
        <Input id="desc-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} placeholder="Ej.: Estudiante" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo" id="desc-tipo">
          <div role="radiogroup" aria-labelledby="desc-tipo" className="grid grid-cols-2 gap-2">
            {(
              [
                ["porcentaje", "Porcentaje"],
                ["monto", "Monto fijo"],
              ] as const
            ).map(([t, texto]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tipo === t}
                onClick={() => setTipo(t)}
                className={cn("h-9 rounded-lg border text-sm font-medium transition-colors", tipo === t ? "border-primary bg-accent ring-1 ring-primary" : "hover:border-ring/60")}
              >
                {texto}
              </button>
            ))}
          </div>
        </Field>
        <Field label={tipo === "porcentaje" ? "Porcentaje" : "Monto a descontar"} htmlFor="desc-valor" error={errores.valor}>
          <div className="relative">
            {tipo === "monto" && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">$</span>}
            <Input
              id="desc-valor"
              inputMode="numeric"
              value={valor}
              onChange={(e) => setValor(e.target.value.replace(/[^\d]/g, ""))}
              className={cn("tabular-nums", tipo === "monto" ? "pl-7" : "pr-8")}
            />
            {tipo === "porcentaje" && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>}
          </div>
        </Field>
      </div>
      <Field label="Planes" id="desc-planes" error={errores.planes}>
        <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <Checkbox checked={todos} onCheckedChange={(v) => setTodos(v === true)} aria-label="Todos los planes" /> Todos los planes
          </label>
          {!todos &&
            visibles.map((p) => (
              <label key={p.id} className="flex items-center gap-2 pl-6">
                <Checkbox
                  aria-label={p.nombre}
                  checked={elegidos.includes(p.id)}
                  onCheckedChange={(v) => setElegidos((xs) => (v === true ? [...xs, p.id] : xs.filter((x) => x !== p.id)))}
                />
                {p.nombre} <span className="text-muted-foreground">· {pesos(p.precio)}</span>
              </label>
            ))}
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Desde (opcional)" htmlFor="desc-desde" error={errores.desde}>
          <Input id="desc-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Field>
        <Field label="Hasta (opcional)" htmlFor="desc-hasta" error={errores.hasta} hint="Para promos de temporada.">
          <Input id="desc-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          {descuento ? "Guardar" : "Crear descuento"}
        </Button>
      </DialogFooter>
    </form>
  )
}
