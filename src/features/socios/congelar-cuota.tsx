"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { addDays, format, parseISO } from "date-fns"
import { Snowflake } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { congelarCuota, terminarCongelamiento } from "@/lib/actions"
import { fecha } from "@/lib/format"
import { cn } from "@/lib/utils"

const ATAJOS = [7, 15, 30]

export interface CongelamientoPasado {
  id: string
  desde: string
  hasta: string
  dias: number
  motivo: string
  terminadoEn: string | null
}

/** Congelar la cuota (lesión, viaje): pausa N días y corre el vencimiento. Va dentro del recuadro del estado de la cuota. */
export function CongelarCuota({
  socioId,
  nombre,
  vencimiento,
  actual,
  historial,
}: {
  socioId: string
  nombre: string
  vencimiento: string
  actual: { estado: "congelada" | "programada"; desde: string; hasta: string; texto: string } | null
  historial: CongelamientoPasado[]
}) {
  const [abierto, setAbierto] = useState(false)
  const [desde, setDesde] = useState(() => format(new Date(), "yyyy-MM-dd"))
  const [dias, setDias] = useState("15")
  const [motivo, setMotivo] = useState("")
  const [pendiente, start] = useTransition()
  const n = Number(dias)
  const valido = Number.isInteger(n) && n >= 1 && n <= 90
  const nuevoVencimiento = valido ? format(addDays(parseISO(vencimiento), n), "yyyy-MM-dd") : null
  const vuelve = valido && desde ? format(addDays(parseISO(desde), n), "yyyy-MM-dd") : null
  const usados = historial.filter((c) => c.dias > 0)

  function terminar() {
    start(async () => {
      const r = await terminarCongelamiento(socioId)
      if (r.ok) toast.success(actual?.estado === "programada" ? "Congelamiento cancelado." : "Congelamiento terminado: se descontaron los días que no usó.")
      else toast.error(r.error)
    })
  }

  return (
    <div className="mt-4 border-t border-current/10 pt-3">
      {actual ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium text-clase">
            <Snowflake className="size-4" /> {actual.texto}
          </p>
          <Button variant="outline" size="sm" disabled={pendiente} onClick={terminar}>
            {actual.estado === "programada" ? "Cancelar" : "Terminar ahora"}
          </Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAbierto(true)}>
          <Snowflake /> Congelar cuota
        </Button>
      )}
      {usados.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Congelada {usados.length === 1 ? "1 vez" : `${usados.length} veces`}: {usados.reduce((t, c) => t + c.dias, 0)} días en total. Última, desde el {fecha(usados[0].desde)}.
        </p>
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Congelar la cuota de {nombre}</DialogTitle>
            <DialogDescription>Por lesión, viaje o lo que sea: el vencimiento se corre los días que congele. Si vuelve antes, el congelamiento se termina solo al registrar su llegada.</DialogDescription>
          </DialogHeader>
          <form
            id="form-congelar"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              start(async () => {
                const r = await congelarCuota({ socioId, desde, dias: n, motivo })
                if (!r.ok) return void toast.error(r.error)
                toast.success(`Cuota congelada ${n} días.`)
                setAbierto(false)
                setMotivo("")
              })
            }}
          >
            <Field label="Desde" htmlFor="congelar-desde">
              <Input id="congelar-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required />
            </Field>
            <Field label="Cuántos días" htmlFor="congelar-dias">
              <div className="flex gap-2">
                <Input id="congelar-dias" type="number" inputMode="numeric" min={1} max={90} value={dias} onChange={(e) => setDias(e.target.value)} className="w-24" required />
                {ATAJOS.map((d) => (
                  <Button key={d} type="button" variant="outline" size="sm" className={cn("h-9", n === d && "border-primary")} onClick={() => setDias(String(d))}>
                    {d} días
                  </Button>
                ))}
              </div>
            </Field>
            <Field label="Motivo (opcional)" htmlFor="congelar-motivo">
              <Textarea id="congelar-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} rows={2} placeholder="Ej.: viaje, lesión de rodilla" />
            </Field>
            {nuevoVencimiento && vuelve && (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                Vuelve el <strong>{fecha(vuelve)}</strong>. Su cuota pasa a vencer el <strong>{fecha(nuevoVencimiento)}</strong> (antes, el {fecha(vencimiento)}).
              </p>
            )}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="form-congelar" disabled={!valido || pendiente}>
              <Snowflake /> Congelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
