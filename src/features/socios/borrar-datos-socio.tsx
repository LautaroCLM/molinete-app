"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ShieldX } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { borrarDatosSocio } from "@/lib/actions"

/**
 * Derecho de supresión (Ley 25.326): borra los datos personales del socio a pedido suyo.
 * Solo el dueño; irreversible. Los pagos y las asistencias quedan, sin datos que lo identifiquen.
 */
export function BorrarDatosSocio({ id, nombre }: { id: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState("")
  const [pendiente, start] = useTransition()
  const listo = texto.trim().toUpperCase() === "BORRAR"

  return (
    <div className="rounded-xl border border-dashed p-4">
      <p className="text-sm font-semibold">Borrar datos personales</p>
      <p className="mt-1 text-sm text-muted-foreground">Si {nombre} lo pide (Ley 25.326), se borran sus datos y su historial personal. No se puede deshacer.</p>
      <Button variant="outline" size="sm" className="mt-3 text-bad" onClick={() => setAbierto(true)}>
        <ShieldX /> Borrar datos de {nombre}
      </Button>

      <Dialog
        open={abierto}
        onOpenChange={(v) => {
          setAbierto(v)
          if (!v) setTexto("")
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Borrar los datos de {nombre}?</DialogTitle>
            <DialogDescription>Esto no se puede deshacer.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm">
            <div>
              <p className="font-semibold">Se borran</p>
              <p className="text-muted-foreground">
                Nombre, DNI, teléfono, email y observaciones; su PIN y celulares vinculados; sus entrenamientos, rutinas propias y avisos; y su nombre en el historial del
                gimnasio.
              </p>
            </div>
            <div>
              <p className="font-semibold">Se conservan, sin datos personales</p>
              <p className="text-muted-foreground">Los pagos y movimientos de caja (montos y fechas) y las asistencias, para que la caja y los reportes sigan cuadrando.</p>
            </div>
            <Field label="Escribí BORRAR para confirmar" htmlFor="confirmar-borrado">
              <Input id="confirmar-borrado" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={!listo || pendiente}
              onClick={() =>
                start(async () => {
                  const r = await borrarDatosSocio(id, "BORRAR")
                  if (!r.ok) return void toast.error(r.error)
                  toast.success("Datos personales borrados.")
                  setAbierto(false)
                })
              }
            >
              Borrar definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
