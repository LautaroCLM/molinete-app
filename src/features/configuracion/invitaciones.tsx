"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Copy, MailPlus, MessageCircle, X } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field } from "@/components/shared/field"
import { Panel } from "@/components/shared/page-header"
import { cancelarInvitacion, crearInvitacion } from "@/lib/actions"
import type { Invitacion, RolGimnasio } from "@/lib/data"
import { invitacionSchema } from "@/lib/schemas"
import { resumenPermisos } from "@/lib/labels"
import { fecha } from "@/lib/format"

const conGuion = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`

/** El dueño invita a alguien con un código; la persona se une sola en /unirse. */
export function Invitaciones({ invitaciones, gym, roles }: { invitaciones: Invitacion[]; gym: string; roles: RolGimnasio[] }) {
  const [abierto, setAbierto] = useState(false)
  const [pendiente, start] = useTransition()

  return (
    <Panel
      titulo="Invitaciones"
      descripcion="Invitá a alguien de tu equipo: le pasás un código y entra a /unirse con su email para crear su usuario. El código vale 7 días y una sola vez."
      accion={
        <Button onClick={() => setAbierto(true)}>
          <MailPlus /> Invitar
        </Button>
      }
    >
      {invitaciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay invitaciones pendientes.</p>
      ) : (
        <ul className="flex flex-col divide-y text-sm">
          {invitaciones.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.email}</p>
                <p className="text-xs text-muted-foreground">
                  {i.rolNombre} · {i.bloqueada ? <span className="font-semibold text-bad">bloqueada por códigos equivocados</span> : `vence el ${fecha(i.vence)}`}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={pendiente}
                aria-label={`Cancelar la invitación de ${i.email}`}
                onClick={() =>
                  start(async () => {
                    const r = await cancelarInvitacion(i.id)
                    if (r.ok) toast.success("Invitación cancelada: el código ya no sirve.")
                    else toast.error(r.error)
                  })
                }
              >
                <X /> Cancelar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">{abierto && <Invitar gym={gym} roles={roles} cerrar={() => setAbierto(false)} />}</DialogContent>
      </Dialog>
    </Panel>
  )
}

function Invitar({ gym, roles, cerrar }: { gym: string; roles: RolGimnasio[]; cerrar: () => void }) {
  const [d, setD] = useState({ email: "", rol: roles.find((r) => r.clave === "recepcionista")?.id ?? roles[0]?.id ?? "" })
  const elegido = roles.find((r) => r.id === d.rol)
  const [error, setError] = useState<string>()
  const [listo, setListo] = useState<{ codigo: string; email: string } | null>(null)
  const [pendiente, start] = useTransition()

  if (listo) {
    const enlace = `${window.location.origin}/unirse`
    const texto = `Te invito a ${gym} en Molinete. Entrá a ${enlace}, poné tu email (${listo.email}) y este código: ${conGuion(listo.codigo)}. Vale 7 días.`
    return (
      <>
        <DialogHeader>
          <DialogTitle>Invitación lista</DialogTitle>
          <DialogDescription>Pasale este código a {listo.email}. Por seguridad no se vuelve a mostrar: si se pierde, invitalo de nuevo.</DialogDescription>
        </DialogHeader>
        <p className="rounded-xl bg-muted py-5 text-center font-mono text-3xl font-bold tracking-[0.2em] tabular-nums select-all" aria-label={`Código ${listo.codigo.split("").join(" ")}`}>
          {conGuion(listo.codigo)}
        </p>
        <p className="text-sm text-muted-foreground">
          Entra en <strong className="font-medium text-foreground">{enlace}</strong> con su email y el código, y elige su contraseña.
        </p>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="outline"
            onClick={() => navigator.clipboard.writeText(texto).then(() => toast.success("Mensaje copiado."), () => toast.error("No se pudo copiar."))}
          >
            <Copy /> Copiar mensaje
          </Button>
          <Button asChild>
            <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
              <MessageCircle /> Mandar por WhatsApp
            </a>
          </Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = invitacionSchema.safeParse(d)
        if (!r.success) return setError(r.error.issues[0]?.message)
        setError(undefined)
        start(async () => {
          const res = await crearInvitacion(r.data)
          if (!res.ok) return setError(res.error)
          setListo({ codigo: res.data!.codigo, email: r.data.email.toLowerCase() })
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>Invitar a tu equipo</DialogTitle>
        <DialogDescription>Generás un código para esa persona. Si ya la habías invitado, el código anterior deja de servir.</DialogDescription>
      </DialogHeader>
      <Field label="Email" htmlFor="inv-email" error={error}>
        <Input id="inv-email" type="email" autoComplete="off" value={d.email} onChange={(e) => setD((x) => ({ ...x, email: e.target.value }))} placeholder="nombre@gmail.com" autoFocus />
      </Field>
      <Field label="Rol" htmlFor="inv-rol" hint={elegido && resumenPermisos(elegido.permisos)}>
        <Select value={d.rol} onValueChange={(v) => setD((x) => ({ ...x, rol: v }))}>
          <SelectTrigger id="inv-rol" className="w-full">
            <SelectValue>{elegido?.nombre}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {roles.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          Generar código
        </Button>
      </DialogFooter>
    </form>
  )
}
