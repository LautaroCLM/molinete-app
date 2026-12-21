"use client"

import { useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Download, Megaphone, Repeat, UserMinus, UserPlus, X } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { usePanel } from "@/components/layout/panel-context"
import { AvisosCuotas } from "@/features/avisos/avisos-cuotas"
import { accionMasivaSocios, enviarMensaje } from "@/lib/actions"
import { num } from "@/lib/format"
import type { FilaSocio } from "./socios-tabla"

type Abierto = "mensaje" | "plan" | "baja" | "alta" | null
const socios = (n: number) => (n === 1 ? "1 socio" : `${num(n)} socios`)

/** Barra de acciones sobre los socios elegidos en la lista. */
export function BarraMasiva({ elegidos, limpiar, ultimos }: { elegidos: FilaSocio[]; limpiar: () => void; ultimos: Record<string, string> }) {
  const { puede } = usePanel()
  const [abierto, setAbierto] = useState<Abierto>(null)
  const form = useRef<HTMLFormElement>(null)
  const edita = puede("socios.editar")
  const activos = elegidos.filter((s) => s.activo)
  const inactivos = elegidos.length - activos.length
  const cerrar = () => setAbierto(null)

  return (
    <div role="region" aria-label="Acciones sobre los socios elegidos" className="sticky bottom-3 z-20 mx-3 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-popover p-2.5 shadow-lg">
      <span className="px-1.5 text-sm font-semibold" aria-live="polite">
        {elegidos.length === 1 ? "1 elegido" : `${num(elegidos.length)} elegidos`}
      </span>
      <div className="flex flex-1 flex-wrap gap-1.5">
        {puede("mensajes.editar") && activos.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setAbierto("mensaje")}>
            <Megaphone /> Mensaje
          </Button>
        )}
        {edita && <AvisosCuotas socios={elegidos} ultimos={ultimos} compacto />}
        {edita && (
          <Button size="sm" variant="outline" onClick={() => setAbierto("plan")}>
            <Repeat /> Cambiar plan
          </Button>
        )}
        {edita && activos.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setAbierto("baja")}>
            <UserMinus /> Dar de baja
          </Button>
        )}
        {edita && inactivos > 0 && (
          <Button size="sm" variant="outline" onClick={() => setAbierto("alta")}>
            <UserPlus /> Reactivar
          </Button>
        )}
        {puede("exportar") && (
          <form ref={form} method="post" action="/exportar/socios" className="contents">
            <input type="hidden" name="ids" value={elegidos.map((s) => s.id).join(",")} />
            <Button size="sm" variant="outline" type="submit">
              <Download /> Exportar
            </Button>
          </form>
        )}
      </div>
      <Button size="sm" variant="ghost" onClick={limpiar}>
        <X /> Quitar selección
      </Button>

      <Dialog open={abierto !== null} onOpenChange={(v) => !v && cerrar()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
          {abierto === "mensaje" && <Mensaje activos={activos} total={elegidos.length} cerrar={cerrar} limpiar={limpiar} />}
          {abierto === "plan" && <CambiarPlan elegidos={elegidos} cerrar={cerrar} limpiar={limpiar} />}
          {(abierto === "baja" || abierto === "alta") && (
            <Estado accion={abierto} cuantos={abierto === "baja" ? activos : elegidos.filter((s) => !s.activo)} cerrar={cerrar} limpiar={limpiar} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Mensaje({ activos, total, cerrar, limpiar }: { activos: FilaSocio[]; total: number; cerrar: () => void; limpiar: () => void }) {
  const [titulo, setTitulo] = useState("")
  const [cuerpo, setCuerpo] = useState("")
  const [push, setPush] = useState(true)
  const [email, setEmail] = useState(false)
  const [pendiente, start] = useTransition()

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await enviarMensaje({ titulo, cuerpo, publico: "elegidos", planId: null, push, email, socios: activos.map((s) => s.id) })
          if (!r.ok) return void toast.error(r.error)
          toast.success(`Mensaje enviado a ${socios(r.data!.destinatarios)}.`, {
            description: [r.data!.push && `${num(r.data!.push)} por notificación`, r.data!.emails && `${num(r.data!.emails)} por email`].filter(Boolean).join(" · ") || undefined,
          })
          limpiar()
          cerrar()
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>Mensaje a {socios(activos.length)}</DialogTitle>
        <DialogDescription>
          Lo ven en la app (Novedades).{total > activos.length && ` Los ${num(total - activos.length)} dados de baja no lo reciben.`} Queda en Mensajes.
        </DialogDescription>
      </DialogHeader>
      <Field label="Título" htmlFor="mm-titulo">
        <Input id="mm-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} required autoFocus />
      </Field>
      <Field label="Mensaje" htmlFor="mm-cuerpo">
        <Textarea id="mm-cuerpo" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} maxLength={1000} rows={5} required />
      </Field>
      <div className="flex flex-col gap-3">
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={push} onCheckedChange={setPush} /> También por notificación (a quienes las activaron)
        </label>
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={email} onCheckedChange={setEmail} /> También por email
        </label>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente || !titulo.trim() || !cuerpo.trim()}>
          {pendiente ? "Enviando…" : "Enviar"}
        </Button>
      </DialogFooter>
    </form>
  )
}

function CambiarPlan({ elegidos, cerrar, limpiar }: { elegidos: FilaSocio[]; cerrar: () => void; limpiar: () => void }) {
  const { planes } = usePanel()
  const [planId, setPlanId] = useState("")
  const [pendiente, start] = useTransition()
  const plan = planes.find((p) => p.id === planId)

  return (
    <>
      <DialogHeader>
        <DialogTitle>Cambiar el plan de {socios(elegidos.length)}</DialogTitle>
        <DialogDescription>El vencimiento no cambia: el plan nuevo se aplica en el próximo cobro.</DialogDescription>
      </DialogHeader>
      <Field label="Plan nuevo" htmlFor="mm-plan">
        <Select value={planId} onValueChange={setPlanId}>
          <SelectTrigger id="mm-plan" className="w-full">
            <SelectValue placeholder="Elegí un plan" />
          </SelectTrigger>
          <SelectContent>
            {planes
              .filter((p) => p.activo)
              .map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.nombre}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>
      <DialogFooter>
        <Button variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button
          disabled={pendiente || !plan}
          onClick={() =>
            start(async () => {
              const r = await accionMasivaSocios({ ids: elegidos.map((s) => s.id), accion: "plan", planId })
              if (!r.ok) return void toast.error(r.error)
              const n = r.data!.cambiados
              toast.success(n === 0 ? `Ya tenían el plan ${plan!.nombre}.` : `${socios(n)} ${n === 1 ? "pasó" : "pasaron"} al plan ${plan!.nombre}.`)
              limpiar()
              cerrar()
            })
          }
        >
          {pendiente ? "Cambiando…" : "Cambiar plan"}
        </Button>
      </DialogFooter>
    </>
  )
}

function Estado({ accion, cuantos, cerrar, limpiar }: { accion: "baja" | "alta"; cuantos: FilaSocio[]; cerrar: () => void; limpiar: () => void }) {
  const [pendiente, start] = useTransition()
  const baja = accion === "baja"
  return (
    <>
      <DialogHeader>
        <DialogTitle>{baja ? `¿Dar de baja a ${socios(cuantos.length)}?` : `¿Reactivar a ${socios(cuantos.length)}?`}</DialogTitle>
        <DialogDescription>
          {baja
            ? "Dejan de contar como activos y no reciben avisos ni mensajes. Sus pagos y asistencias quedan. Se pueden reactivar cuando quieras."
            : "Vuelven a figurar como activos con el estado de cuota que tenían."}
        </DialogDescription>
      </DialogHeader>
      {cuantos.length <= 8 && <p className="text-sm text-muted-foreground">{cuantos.map((s) => `${s.nombre} ${s.apellido}`).join(", ")}.</p>}
      <DialogFooter>
        <Button variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button
          variant={baja ? "destructive" : "default"}
          disabled={pendiente}
          onClick={() =>
            start(async () => {
              const r = await accionMasivaSocios({ ids: cuantos.map((s) => s.id), accion, planId: null })
              if (!r.ok) return void toast.error(r.error)
              toast.success(baja ? `Diste de baja a ${socios(r.data!.cambiados)}.` : `Reactivaste a ${socios(r.data!.cambiados)}.`)
              limpiar()
              cerrar()
            })
          }
        >
          {pendiente ? "Guardando…" : baja ? "Dar de baja" : "Reactivar"}
        </Button>
      </DialogFooter>
    </>
  )
}
