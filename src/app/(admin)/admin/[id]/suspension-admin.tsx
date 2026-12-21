"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Ban, CircleCheck } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { Panel } from "@/components/shared/page-header"
import { cambiarSuspensionAdmin } from "@/lib/actions/admin"
import { fecha } from "@/lib/format"

/** Suspender o reactivar el acceso de un gimnasio (por ejemplo, por falta de pago). No borra datos. */
export function SuspensionAdmin({ gymId, nombre, suspendido, motivo, desde }: { gymId: string; nombre: string; suspendido: boolean; motivo: string | null; desde: string | null }) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState("")
  const [pendiente, start] = useTransition()

  const cambiar = (valor: boolean) =>
    start(async () => {
      const r = await cambiarSuspensionAdmin(gymId, valor, texto)
      if (!r.ok) return void toast.error(r.error)
      toast.success(valor ? `${nombre} quedó suspendido.` : `${nombre} quedó reactivado.`)
      setAbierto(false)
      setTexto("")
    })

  return (
    <Panel
      titulo="Acceso del gimnasio"
      descripcion={suspendido ? "Suspendido: su personal no puede entrar y el QR de los socios está pausado. Los datos se conservan." : "Activo: el personal y los socios usan Molinete con normalidad."}
      accion={
        suspendido ? (
          <Button onClick={() => cambiar(false)} disabled={pendiente}>
            <CircleCheck /> Reactivar
          </Button>
        ) : (
          <Button variant="destructive" onClick={() => setAbierto(true)}>
            <Ban /> Suspender
          </Button>
        )
      }
    >
      {suspendido && (
        <p className="text-sm text-muted-foreground">
          {desde ? `Desde el ${fecha(desde)}` : "Suspendido"}
          {motivo ? ` · ${motivo}` : ""}
        </p>
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Suspender {nombre}?</DialogTitle>
            <DialogDescription>
              Su personal no va a poder entrar (verán un aviso para comunicarse con Molinete) y el QR de ingreso queda pausado. No se borra nada: al reactivarlo
              sigue todo como estaba.
            </DialogDescription>
          </DialogHeader>
          <Field label="Motivo (solo lo ves vos)" htmlFor="susp-motivo">
            <Textarea id="susp-motivo" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} placeholder="Ej.: falta de pago de noviembre" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={pendiente} onClick={() => cambiar(true)}>
              Suspender
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
