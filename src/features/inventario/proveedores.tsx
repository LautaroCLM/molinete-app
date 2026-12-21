"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Pencil, Phone, Truck } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { guardarProveedor } from "@/lib/actions"
import { proveedorSchema } from "@/lib/schemas"
import { fecha, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Proveedor } from "@/lib/data"

export function ProveedoresVista({ proveedores }: { proveedores: Proveedor[] }) {
  const [editando, setEditando] = useState<Proveedor | "nuevo" | null>(null)
  const p = editando && editando !== "nuevo" ? editando : null

  return (
    <div className="surface rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b p-3">
        <p className="pl-1 text-sm text-muted-foreground">A quién le comprás la mercadería. Elegís el proveedor al registrar cada compra.</p>
        <Button onClick={() => setEditando("nuevo")} className="shrink-0">
          <Truck /> Nuevo proveedor
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4 text-xs">Proveedor</TableHead>
            <TableHead className="hidden text-xs md:table-cell">Contacto</TableHead>
            <TableHead className="text-right text-xs">Compras</TableHead>
            <TableHead className="hidden text-right text-xs sm:table-cell">Total comprado</TableHead>
            <TableHead className="hidden text-xs lg:table-cell">Última compra</TableHead>
            <TableHead className="pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {proveedores.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                Todavía no cargaste proveedores.
              </TableCell>
            </TableRow>
          )}
          {proveedores.map((v) => (
            <TableRow key={v.id} className={cn(!v.activo && "text-muted-foreground")}>
              <TableCell className="pl-4">
                <p className="font-medium">
                  {v.nombre}
                  {!v.activo && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">Inactivo</span>}
                </p>
                {v.cuit && <p className="text-xs text-muted-foreground">CUIT {v.cuit}</p>}
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {v.telefono && (
                  <a href={`tel:${v.telefono.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 hover:underline">
                    <Phone className="size-3.5 text-muted-foreground" aria-hidden /> {v.telefono}
                  </a>
                )}
                {v.email && <p className="text-xs text-muted-foreground">{v.email}</p>}
                {!v.telefono && !v.email && <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-right tabular-nums">{v.compras}</TableCell>
              <TableCell className="hidden text-right font-semibold tabular-nums sm:table-cell">{pesos(v.totalComprado)}</TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">{v.ultimaCompra ? fecha(v.ultimaCompra) : "—"}</TableCell>
              <TableCell className="pr-4 text-right">
                <Button variant="ghost" size="icon" aria-label={`Editar ${v.nombre}`} onClick={() => setEditando(v)}>
                  <Pencil />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{p ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
            <DialogDescription>Solo el nombre es obligatorio.</DialogDescription>
          </DialogHeader>
          {editando && <ProveedorForm key={p?.id ?? "nuevo"} proveedor={p} cerrar={() => setEditando(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ProveedorForm({ proveedor, cerrar }: { proveedor: Proveedor | null; cerrar: () => void }) {
  const [d, setD] = useState({
    nombre: proveedor?.nombre ?? "",
    telefono: proveedor?.telefono ?? "",
    email: proveedor?.email ?? "",
    cuit: proveedor?.cuit ?? "",
    notas: proveedor?.notas ?? "",
    activo: proveedor?.activo ?? true,
  })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [pendiente, start] = useTransition()
  const campo = (k: "nombre" | "telefono" | "email" | "cuit" | "notas") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD((x) => ({ ...x, [k]: e.target.value }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = proveedorSchema.safeParse({ id: proveedor?.id ?? null, ...d })
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        setErrores({})
        start(async () => {
          const res = await guardarProveedor(r.data)
          if (!res.ok) return void toast.error(res.error)
          toast.success(proveedor ? "Proveedor actualizado." : `Agregaste a ${r.data.nombre}.`)
          cerrar()
        })
      }}
    >
      <Field label="Nombre" htmlFor="pv-nombre" error={errores.nombre}>
        <Input id="pv-nombre" value={d.nombre} onChange={campo("nombre")} placeholder="Distribuidora Norte" maxLength={80} autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Teléfono" htmlFor="pv-tel" error={errores.telefono}>
          <Input id="pv-tel" type="tel" value={d.telefono} onChange={campo("telefono")} maxLength={30} />
        </Field>
        <Field label="CUIT" htmlFor="pv-cuit" error={errores.cuit}>
          <Input id="pv-cuit" value={d.cuit} onChange={campo("cuit")} inputMode="numeric" maxLength={20} />
        </Field>
      </div>
      <Field label="Email" htmlFor="pv-email" error={errores.email}>
        <Input id="pv-email" type="email" value={d.email} onChange={campo("email")} maxLength={120} />
      </Field>
      <Field label="Notas" htmlFor="pv-notas" error={errores.notas} hint="Días de entrega, condiciones, a quién pedirle…">
        <Textarea id="pv-notas" value={d.notas} onChange={campo("notas")} rows={2} maxLength={300} />
      </Field>
      {proveedor && (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <Label htmlFor="pv-activo" className="flex flex-col items-start gap-0.5">
            <span>Activo</span>
            <span className="text-xs font-normal text-muted-foreground">Si lo desactivás, no aparece al registrar compras. Su historial queda.</span>
          </Label>
          <Switch id="pv-activo" checked={d.activo} onCheckedChange={(v) => setD((x) => ({ ...x, activo: v }))} />
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : proveedor ? "Guardar" : "Agregar proveedor"}
        </Button>
      </DialogFooter>
    </form>
  )
}
