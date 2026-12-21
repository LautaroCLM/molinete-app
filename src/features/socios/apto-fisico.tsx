"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { addYears, format } from "date-fns"
import { FileHeart } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { guardarApto } from "@/lib/actions"
import { estadoApto, type EstadoApto } from "@/lib/domain/apto"
import { fecha } from "@/lib/format"
import { cn } from "@/lib/utils"

const TONO: Record<EstadoApto, string> = {
  vigente: "border-border",
  por_vencer: "border-warn/30 bg-warn-soft",
  vencido: "border-bad/25 bg-bad-soft",
  falta: "border-dashed",
}

/** Texto del estado del apto (lo usan la ficha y la llegada). */
export function textoApto(vence: string | null | undefined, hoy = new Date()) {
  const a = estadoApto(vence, hoy)
  if (a.estado === "falta") return "No trajo el apto físico."
  if (a.estado === "vencido") return `Apto físico vencido el ${fecha(a.vence!)}.`
  if (a.estado === "por_vencer") return a.dias === 0 ? "El apto físico vence hoy." : `El apto físico vence el ${fecha(a.vence!)} (en ${a.dias} ${a.dias === 1 ? "día" : "días"}).`
  return `Apto físico al día hasta el ${fecha(a.vence!)}.`
}

/** Ficha del socio: estado del apto físico y carga rápida cuando trae el certificado. */
export function AptoFisico({ socioId, vence, edita }: { socioId: string; vence: string | null; edita: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const a = estadoApto(vence)
  const malo = a.estado === "vencido" || a.estado === "falta"

  return (
    <section aria-labelledby="apto-titulo" className={cn("flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm", TONO[a.estado])}>
      <FileHeart className={cn("mt-0.5 size-4 shrink-0", a.estado === "vencido" ? "text-bad" : a.estado === "por_vencer" ? "text-warn" : "text-muted-foreground")} aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="apto-titulo" className="sr-only">
          Apto físico
        </h2>
        <p className={cn(malo && "font-medium", a.estado === "vencido" && "text-bad", a.estado === "por_vencer" && "text-warn")}>{textoApto(vence)}</p>
        {edita && (
          <button type="button" onClick={() => setAbierto(true)} className="mt-1 font-medium text-foreground underline underline-offset-4">
            {a.estado === "falta" ? "Cargar apto" : "Actualizar"}
          </button>
        )}
      </div>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Apto físico</DialogTitle>
            <DialogDescription>Hasta qué día vale el certificado médico.</DialogDescription>
          </DialogHeader>
          {abierto && <Form socioId={socioId} vence={vence} cerrar={() => setAbierto(false)} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function Form({ socioId, vence, cerrar }: { socioId: string; vence: string | null; cerrar: () => void }) {
  const [valor, setValor] = useState(vence ?? format(addYears(new Date(), 1), "yyyy-MM-dd"))
  const [pendiente, start] = useTransition()
  const guardar = (v: string) =>
    start(async () => {
      const r = await guardarApto({ socioId, vence: v })
      if (!r.ok) return void toast.error(r.error)
      toast.success(v ? `Apto físico cargado hasta el ${fecha(v)}.` : "Sacaste el apto físico.")
      cerrar()
    })

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valor) return void toast.error("Elegí la fecha de vencimiento.")
        guardar(valor)
      }}
    >
      <Field label="Vence el" htmlFor="apto-vence" hint={vence ? undefined : "Propuesto: un año desde hoy."}>
        <Input id="apto-vence" type="date" value={valor} onChange={(e) => setValor(e.target.value)} min="2000-01-01" max="2099-12-31" autoFocus />
      </Field>
      <DialogFooter className="sm:justify-between">
        {vence ? (
          <Button type="button" variant="ghost" disabled={pendiente} onClick={() => guardar("")}>
            Sacar apto
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar"}
        </Button>
      </DialogFooter>
    </form>
  )
}
