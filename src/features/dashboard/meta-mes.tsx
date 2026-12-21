"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Pencil, Target } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Panel } from "@/components/shared/page-header"
import { Field, PrefijoPesos } from "@/components/shared/field"
import { guardarMeta } from "@/lib/actions"
import { metaSchema } from "@/lib/schemas"
import { num, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"

type Meta = { ingresos: number | null; altas: number | null }

/** Meta del mes: progreso de ingresos y socios nuevos contra el objetivo y el ritmo que haría falta. */
export function MetaMes({
  meta,
  ingresos,
  altas,
  dia,
  diasMes,
  mes,
  puedeEditar,
}: {
  meta: Meta | null
  ingresos: number
  altas: number
  /** Día del mes de hoy (1…31). */
  dia: number
  diasMes: number
  mes: string
  puedeEditar: boolean
}) {
  const [editando, setEditando] = useState(false)
  if (!meta && !puedeEditar) return null

  return (
    <>
      {meta ? (
        <Panel
          titulo={`Meta de ${mes}`}
          descripcion={`Día ${dia} de ${diasMes}. La rayita marca dónde tendrías que estar hoy para llegar.`}
          accion={
            puedeEditar && (
              <Button variant="ghost" size="sm" onClick={() => setEditando(true)}>
                <Pencil /> Cambiar
              </Button>
            )
          }
          contenidoClassName="px-5 pb-5"
        >
          <div className={cn("grid gap-6", meta.ingresos !== null && meta.altas !== null && "md:grid-cols-2")}>
            {meta.ingresos !== null && <Progreso titulo="Ingresos" actual={ingresos} meta={meta.ingresos} dia={dia} diasMes={diasMes} formato={pesos} unidad="plata" />}
            {meta.altas !== null && <Progreso titulo="Socios nuevos" actual={altas} meta={meta.altas} dia={dia} diasMes={diasMes} formato={num} unidad="altas" />}
          </div>
        </Panel>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed p-5 sm:flex-row sm:items-center">
          <Target className="size-5 shrink-0 text-primary" aria-hidden />
          <div className="flex-1">
            <p className="font-medium">Poné una meta para el mes</p>
            <p className="text-sm text-muted-foreground">Cuánto querés facturar y cuántos socios nuevos sumar. Acá vas a ver si venís al día o atrasado.</p>
          </div>
          <Button variant="outline" onClick={() => setEditando(true)}>
            <Target /> Poner meta
          </Button>
        </div>
      )}

      <Dialog open={editando} onOpenChange={setEditando}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Meta del mes</DialogTitle>
            <DialogDescription>Vale para todos los meses hasta que la cambies. Dejá vacío lo que no quieras medir.</DialogDescription>
          </DialogHeader>
          {editando && <MetaForm meta={meta} cerrar={() => setEditando(false)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function Progreso({
  titulo,
  actual,
  meta,
  dia,
  diasMes,
  formato,
  unidad,
}: {
  titulo: string
  actual: number
  meta: number
  dia: number
  diasMes: number
  formato: (n: number) => string
  unidad: "plata" | "altas"
}) {
  const avance = Math.min(1, actual / meta)
  const ritmo = dia / diasMes
  const esperado = meta * ritmo
  const cumplida = actual >= meta
  const alDia = actual >= esperado
  const faltan = Math.max(0, meta - actual)
  const quedan = diasMes - dia + 1
  const porDia = faltan / quedan

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
        <span className={cn("text-xs font-semibold", cumplida || alDia ? "text-ok" : "text-warn")}>
          {cumplida ? "¡Meta cumplida!" : alDia ? "Venís al día" : "Venís atrasado"}
        </span>
      </div>
      <p className="mb-2">
        <span className="num-display text-[1.75rem] leading-none">{formato(actual)}</span>
        <span className="text-sm text-muted-foreground"> de {formato(meta)} · {Math.round((actual / meta) * 100)} %</span>
      </p>
      <div className="relative mb-2 h-2.5 rounded-full bg-muted" role="img" aria-label={`${Math.round(avance * 100)} % de la meta; hoy tendría que ir por el ${Math.round(ritmo * 100)} %`}>
        <span className={cn("absolute inset-y-0 left-0 rounded-full", cumplida || alDia ? "bg-ok" : "bg-warn")} style={{ width: `${avance * 100}%` }} />
        {!cumplida && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground/60" style={{ left: `${ritmo * 100}%` }} />}
      </div>
      <p className="text-xs text-muted-foreground">
        {cumplida
          ? `Superaste la meta por ${formato(actual - meta)}.`
          : unidad === "plata"
            ? `Faltan ${pesos(faltan)}: ${pesos(Math.ceil(porDia))} por día en ${quedan === 1 ? "lo que queda de hoy" : `los ${quedan} días que quedan`}.`
            : `${faltan === 1 ? "Falta 1 socio nuevo" : `Faltan ${num(faltan)} socios nuevos`} en ${quedan === 1 ? "lo que queda de hoy" : `los ${quedan} días que quedan`}.`}
      </p>
    </div>
  )
}

function MetaForm({ meta, cerrar }: { meta: Meta | null; cerrar: () => void }) {
  const [d, setD] = useState({ ingresos: meta?.ingresos ? String(meta.ingresos) : "", altas: meta?.altas ? String(meta.altas) : "" })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [pendiente, start] = useTransition()
  const campo = (k: "ingresos" | "altas") => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "") }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = metaSchema.safeParse(d)
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        setErrores({})
        start(async () => {
          const res = await guardarMeta(r.data)
          if (!res.ok) return void toast.error(res.error)
          toast.success(r.data.ingresos === null && r.data.altas === null ? "Sacaste la meta del mes." : "Meta guardada.")
          cerrar()
        })
      }}
    >
      <Field label="Ingresos del mes" htmlFor="meta-ingresos" error={errores.ingresos} hint="Todo lo que entra: cuotas, clases, ventas y otros ingresos.">
        <PrefijoPesos>
          <Input id="meta-ingresos" inputMode="numeric" value={d.ingresos} onChange={campo("ingresos")} placeholder="Sin meta" className="tabular-nums" autoFocus />
        </PrefijoPesos>
      </Field>
      <Field label="Socios nuevos en el mes" htmlFor="meta-altas" error={errores.altas}>
        <Input id="meta-altas" inputMode="numeric" value={d.altas} onChange={campo("altas")} placeholder="Sin meta" className="tabular-nums" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar meta"}
        </Button>
      </DialogFooter>
    </form>
  )
}
