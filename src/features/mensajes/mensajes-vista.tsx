"use client"

import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { Bell, Mail, Megaphone, Send, Smartphone, Trash2 } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { Field } from "@/components/shared/field"
import { borrarMensaje, enviarMensaje } from "@/lib/actions"
import type { MensajeEnviado, SocioAlcance } from "@/lib/data"
import { correspondeA, MAX_EMAILS_MENSAJE, PUBLICOS, type PublicoMensaje } from "@/lib/domain/mensajes"
import { mensajeSchema } from "@/lib/schemas"
import { fechaHora, num } from "@/lib/format"
import { sonar } from "@/lib/sonidos"
import { cn } from "@/lib/utils"

interface Props {
  mensajes: MensajeEnviado[]
  alcance: SocioAlcance[]
  planes: { id: string; nombre: string }[]
  pushActivo: boolean
  emailActivo: boolean
  /** Sin permiso de editar: solo la lista de lo que ya se mandó. */
  edita: boolean
}

const VACIO = { titulo: "", cuerpo: "", publico: "activos" as PublicoMensaje, planId: null as string | null, push: true, email: false }

/** Mensajes a los socios: escribir, elegir a quiénes y por dónde, y ver lo que ya se mandó. */
export function MensajesVista({ mensajes, alcance, planes, pushActivo, emailActivo, edita }: Props) {
  const [f, setF] = useState(VACIO)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [confirmar, setConfirmar] = useState(false)
  const [pendiente, start] = useTransition()

  const cuenta = useMemo(() => {
    const quienes = alcance.filter((s) => correspondeA(s, f.publico, f.planId))
    return { total: quienes.length, push: quienes.filter((s) => s.push).length, email: quienes.filter((s) => s.email).length }
  }, [alcance, f.publico, f.planId])
  const emails = Math.min(cuenta.email, MAX_EMAILS_MENSAJE)
  const push = f.push && pushActivo
  const email = f.email && emailActivo

  const cambiar = <K extends keyof typeof VACIO>(k: K, v: (typeof VACIO)[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    setErrores((e) => ({ ...e, [k]: "" }))
  }

  function revisar() {
    const r = mensajeSchema.safeParse({ ...f, push, email })
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    if (!cuenta.total) return void toast.error("No hay socios para ese público.")
    setConfirmar(true)
  }

  function enviar() {
    start(async () => {
      const r = await enviarMensaje({ ...f, push, email })
      if (!r.ok) {
        sonar("error")
        return void toast.error(r.error)
      }
      const d = r.data ?? { destinatarios: cuenta.total, push: 0, emails: 0 }
      const partes = [`${num(d.destinatarios)} socios lo ven en la app`]
      if (push) partes.push(`${num(d.push)} notificaciones`)
      if (email && d.emails) partes.push(`${num(d.emails)} emails saliendo`)
      sonar("exito")
      toast.success("Mensaje enviado", { description: `${partes.join(" · ")}.` })
      setConfirmar(false)
      setF(VACIO)
    })
  }

  if (!edita) return <Enviados mensajes={mensajes} edita={false} />

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Panel titulo="Nuevo mensaje" descripcion="Queda en la app de cada socio, en Novedades. Además podés mandarlo por notificación y por email.">
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            revisar()
          }}
        >
          <Field label="Título" htmlFor="msj-titulo" error={errores.titulo} hint={`${f.titulo.length}/80`}>
            <Input id="msj-titulo" value={f.titulo} maxLength={80} placeholder="Cerramos el lunes feriado" onChange={(e) => cambiar("titulo", e.target.value)} />
          </Field>
          <Field label="Mensaje" htmlFor="msj-cuerpo" error={errores.cuerpo} hint={`${f.cuerpo.length}/1000`}>
            <Textarea
              id="msj-cuerpo"
              value={f.cuerpo}
              maxLength={1000}
              rows={5}
              placeholder="El lunes 8 el gimnasio permanece cerrado. El martes abrimos en el horario de siempre. ¡Buen finde largo!"
              onChange={(e) => cambiar("cuerpo", e.target.value)}
            />
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">A quiénes</legend>
            <div role="radiogroup" aria-label="A quiénes" className="grid gap-2 sm:grid-cols-2">
              {PUBLICOS.map((p) => {
                const activo = f.publico === p.valor
                return (
                  <button
                    key={p.valor}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => {
                      cambiar("publico", p.valor)
                      if (p.valor !== "plan") cambiar("planId", null)
                    }}
                    className={cn(
                      "flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                      "hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      activo && "border-primary bg-primary/8 ring-1 ring-primary",
                    )}
                  >
                    <span className="font-medium">{p.label}</span>
                    <span className="text-xs text-muted-foreground">{p.descripcion}</span>
                  </button>
                )
              })}
            </div>
            {f.publico === "plan" && (
              <Field label="Plan" htmlFor="msj-plan" error={errores.planId} className="mt-1">
                <Select value={f.planId ?? ""} onValueChange={(v) => cambiar("planId", v)}>
                  <SelectTrigger id="msj-plan" className="w-full">
                    <SelectValue placeholder="Elegí el plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {planes.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1.5 text-sm font-medium">Por dónde</legend>
            <Canal icono={Smartphone} titulo="En la app" detalle={`${num(cuenta.total)} socios lo ven en Novedades`} />
            <Canal
              icono={Bell}
              titulo="Notificación"
              detalle={pushActivo ? `${num(cuenta.push)} activaron los avisos en su celular` : "Las notificaciones no están configuradas en el servidor."}
              activo={push}
              deshabilitado={!pushActivo}
              onCambiar={(v) => cambiar("push", v)}
            />
            <Canal
              icono={Mail}
              titulo="Email"
              detalle={
                !emailActivo
                  ? "El envío de emails no está configurado en el servidor."
                  : cuenta.email > MAX_EMAILS_MENSAJE
                    ? `${num(cuenta.email)} tienen email: se manda a los primeros ${num(MAX_EMAILS_MENSAJE)} (máximo por mensaje)`
                    : `${num(cuenta.email)} tienen email y aceptan avisos`
              }
              activo={email}
              deshabilitado={!emailActivo}
              onCambiar={(v) => cambiar("email", v)}
            />
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Hasta 5 mensajes por día.</p>
            <Button type="submit" disabled={pendiente || !cuenta.total}>
              <Send /> Enviar a {num(cuenta.total)} socios
            </Button>
          </div>
        </form>
      </Panel>

      <div className="flex flex-col gap-6">
        <Panel titulo="Así lo ve el socio" descripcion="En la pantalla de inicio de su app.">
          <Vistazo titulo={f.titulo || "Título del mensaje"} cuerpo={f.cuerpo || "Acá va el texto que escribas."} vacio={!f.titulo && !f.cuerpo} />
        </Panel>
        <Enviados mensajes={mensajes} edita />
      </div>

      <Dialog open={confirmar} onOpenChange={(v) => !pendiente && setConfirmar(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Mandar el mensaje?</DialogTitle>
            <DialogDescription>Una vez enviado, las notificaciones y los emails no se pueden deshacer.</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1.5 rounded-lg bg-muted px-4 py-3 text-sm">
            <li>
              <strong className="tabular-nums">{num(cuenta.total)}</strong> socios lo ven en la app
            </li>
            {push && (
              <li>
                <strong className="tabular-nums">{num(cuenta.push)}</strong> reciben la notificación
              </li>
            )}
            {email && (
              <li>
                <strong className="tabular-nums">{num(emails)}</strong> reciben el email
              </li>
            )}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(false)} disabled={pendiente}>
              Cancelar
            </Button>
            <Button onClick={enviar} disabled={pendiente}>
              <Send /> {pendiente ? "Enviando…" : "Mandar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Canal({
  icono: Icono,
  titulo,
  detalle,
  activo,
  deshabilitado,
  onCambiar,
}: {
  icono: React.ComponentType<{ className?: string }>
  titulo: string
  detalle: string
  activo?: boolean
  deshabilitado?: boolean
  onCambiar?: (v: boolean) => void
}) {
  const id = `canal-${titulo.toLowerCase()}`
  return (
    <div className={cn("flex items-center gap-3 rounded-lg px-1 py-2", deshabilitado && "opacity-60")}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Icono className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p id={id} className="text-sm font-medium">
          {titulo}
        </p>
        <p className="text-xs text-muted-foreground">{detalle}</p>
      </div>
      {onCambiar ? (
        <Switch aria-labelledby={id} checked={!!activo} disabled={deshabilitado} onCheckedChange={onCambiar} />
      ) : (
        <span className="text-xs font-medium text-muted-foreground">Siempre</span>
      )}
    </div>
  )
}

/** Réplica de la tarjeta de Novedades de la app del socio. */
function Vistazo({ titulo, cuerpo, vacio }: { titulo: string; cuerpo: string; vacio: boolean }) {
  return (
    <div className={cn("mx-auto max-w-sm rounded-2xl border bg-background p-4", vacio && "opacity-60")}>
      <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-primary uppercase">
        <Megaphone className="size-4" aria-hidden /> Novedades
      </p>
      <p className="mt-2 font-semibold break-words">{titulo}</p>
      <p className="mt-1 text-sm whitespace-pre-line break-words text-muted-foreground">{cuerpo}</p>
    </div>
  )
}

function Enviados({ mensajes, edita }: { mensajes: MensajeEnviado[]; edita: boolean }) {
  const [borrando, setBorrando] = useState<MensajeEnviado | null>(null)
  const [pendiente, start] = useTransition()
  const publico = (m: MensajeEnviado) => (m.publico === "plan" ? `Plan ${m.planNombre}` : m.publico === "elegidos" ? "Socios elegidos" : PUBLICOS.find((p) => p.valor === m.publico)?.label)

  return (
    <Panel titulo="Enviados" descripcion="Los últimos 30. Los socios ven los de los últimos 60 días." contenidoClassName={mensajes.length ? "px-0 pb-0" : undefined}>
      {mensajes.length === 0 ? (
        <EmptyState icono={<Megaphone />} titulo="Todavía no mandaste mensajes" descripcion="Avisá un feriado, una clase nueva o un cambio de horario." />
      ) : (
        <ul className="divide-y">
          {mensajes.map((m) => (
            <li key={m.id} className="flex gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{m.titulo}</p>
                <p className="mt-0.5 line-clamp-2 text-sm whitespace-pre-line break-words text-muted-foreground">{m.cuerpo}</p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {fechaHora(m.fecha)}
                  {m.autor && ` · ${m.autor}`} · {publico(m)}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium tabular-nums">
                  <span>{num(m.destinatarios)} socios</span>
                  {m.porPush && <span>{num(m.enviadosPush)} notificaciones</span>}
                  {m.porEmail && (
                    <span>
                      {num(m.enviadosEmail)} emails{m.emailsPendientes > 0 && <span className="text-warn"> ({num(m.emailsPendientes)} por salir)</span>}
                    </span>
                  )}
                </p>
              </div>
              {edita && (
                <Button variant="ghost" size="icon-sm" aria-label={`Borrar el mensaje ${m.titulo}`} onClick={() => setBorrando(m)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!borrando} onOpenChange={(v) => !v && !pendiente && setBorrando(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Borrar el mensaje?</DialogTitle>
            <DialogDescription>Deja de verse en la app de los socios. Las notificaciones y los emails que ya salieron no se pueden borrar.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBorrando(null)} disabled={pendiente}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={pendiente}
              onClick={() =>
                start(async () => {
                  const r = await borrarMensaje(borrando!.id)
                  if (!r.ok) return void toast.error(r.error)
                  toast.success("Mensaje borrado.")
                  setBorrando(null)
                })
              }
            >
              <Trash2 /> Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
