"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"

export interface DatosRegistro {
  nombre: string
  apellido: string
  dni: string
  telefono: string
  email: string
  pin: string
  aceptaPrivacidad: boolean
  emergenciaNombre: string
  emergenciaTelefono: string
}

/** Socio nuevo: se registra desde el QR con sus datos y elige su PIN. Queda sin plan hasta que pase por recepción. */
export function RegistroSocio({
  gymNombre,
  dniInicial,
  error,
  pendiente,
  onEnviar,
  onVolver,
}: {
  gymNombre: string
  dniInicial: string
  error?: string
  pendiente: boolean
  onEnviar: (datos: DatosRegistro) => void
  onVolver: () => void
}) {
  const [errorLocal, setErrorLocal] = useState<string | null>(null)
  const [acepta, setAcepta] = useState(false)
  const mensaje = errorLocal ?? error

  return (
    <form
      method="post"
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const valor = (k: string) => String(f.get(k) ?? "")
        const pin = valor("pin")
        if (!/^\d{4}$/.test(pin)) return setErrorLocal("El PIN son 4 números.")
        if (pin !== valor("pin2")) return setErrorLocal("Los dos PIN no coinciden.")
        const emNombre = valor("emergenciaNombre").trim()
        const emTel = valor("emergenciaTelefono").trim()
        const emDigitos = emTel.replace(/\D/g, "").length
        if ((emNombre || emTel) && emNombre.length < 2) return setErrorLocal("Contacto de emergencia: escribí a quién llamar (por ejemplo, Laura, madre).")
        if ((emNombre || emTel) && (emDigitos < 8 || emDigitos > 15)) return setErrorLocal("Contacto de emergencia: revisá el celular (con código de área, sin 0 ni 15).")
        if (!acepta) return setErrorLocal("Para registrarte tenés que aceptar la política de privacidad.")
        setErrorLocal(null)
        onEnviar({
          nombre: valor("nombre"),
          apellido: valor("apellido"),
          dni: valor("dni"),
          telefono: valor("telefono"),
          email: valor("email"),
          pin,
          aceptaPrivacidad: acepta,
          emergenciaNombre: emNombre,
          emergenciaTelefono: emTel,
        })
      }}
    >
      <h1 className="font-display text-4xl leading-tight font-semibold tracking-tight">Registrate</h1>
      <p className="mt-2 text-muted-foreground">Es una sola vez. Después pasá por recepción de {gymNombre} para elegir tu plan.</p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Campo id="nombre" etiqueta="Nombre">
          <Input id="nombre" name="nombre" autoComplete="given-name" required minLength={2} maxLength={60} className="h-12" />
        </Campo>
        <Campo id="apellido" etiqueta="Apellido">
          <Input id="apellido" name="apellido" autoComplete="family-name" required minLength={2} maxLength={60} className="h-12" />
        </Campo>
      </div>
      <Campo id="dni" etiqueta="DNI" className="mt-3">
        <Input id="dni" name="dni" inputMode="numeric" autoComplete="off" required defaultValue={dniInicial} placeholder="Sin puntos" maxLength={10} className="h-12 tabular-nums" />
      </Campo>
      <Campo id="telefono" etiqueta="Celular" ayuda="Con código de área, sin 0 ni 15." className="mt-3">
        <Input id="telefono" name="telefono" type="tel" inputMode="tel" autoComplete="tel" required placeholder="1123456789" maxLength={20} aria-describedby="telefono-ayuda" className="h-12 tabular-nums" />
      </Campo>
      <Campo id="email" etiqueta="Email" className="mt-3">
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={120} className="h-12" />
      </Campo>
      <fieldset className="mt-5 rounded-xl border p-3.5">
        <legend className="px-1 text-sm font-semibold">Contacto de emergencia</legend>
        <p className="-mt-0.5 text-xs text-muted-foreground">Recomendado: a quién llamamos si te pasa algo entrenando.</p>
        <Campo id="emergenciaNombre" etiqueta="Nombre y vínculo" className="mt-3">
          <Input id="emergenciaNombre" name="emergenciaNombre" autoComplete="off" placeholder="Laura, madre" maxLength={60} className="h-12" />
        </Campo>
        <Campo id="emergenciaTelefono" etiqueta="Su celular" ayuda="Con código de área, sin 0 ni 15." className="mt-3">
          <Input id="emergenciaTelefono" name="emergenciaTelefono" type="tel" inputMode="tel" autoComplete="off" placeholder="1123456789" maxLength={20} aria-describedby="emergenciaTelefono-ayuda" className="h-12 tabular-nums" />
        </Campo>
      </fieldset>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Campo id="pin" etiqueta="Elegí un PIN" ayuda="4 números, para abrir tu perfil.">
          <Input id="pin" name="pin" aria-describedby="pin-ayuda" type="password" inputMode="numeric" autoComplete="new-password" required pattern="\d{4}" maxLength={4} className="h-12 text-center text-xl tracking-[0.5em] tabular-nums" />
        </Campo>
        <Campo id="pin2" etiqueta="Repetilo">
          <Input id="pin2" name="pin2" type="password" inputMode="numeric" autoComplete="new-password" required pattern="\d{4}" maxLength={4} className="h-12 text-center text-xl tracking-[0.5em] tabular-nums" />
        </Campo>
      </div>

      <div className="mt-5 flex items-start gap-3">
        <Checkbox id="privacidad" checked={acepta} onCheckedChange={(v) => setAcepta(v === true)} className="mt-0.5 size-5" />
        <Label htmlFor="privacidad" className="text-sm leading-snug font-normal">
          <span>
            Acepto que {gymNombre} use mis datos para gestionar mi membresía, según la{" "}
            <a href="/privacidad" target="_blank" className="underline underline-offset-4">
              política de privacidad
            </a>
            .
          </span>
        </Label>
      </div>

      {mensaje && (
        <p role="alert" className="mt-4 rounded-lg bg-bad-soft px-3 py-2.5 text-sm font-medium text-bad">
          {mensaje}
        </p>
      )}
      <Button type="submit" size="lg" className="mt-6 h-14 text-lg" disabled={pendiente}>
        {pendiente ? "Registrando…" : "Registrarme y entrar"}
      </Button>
      <Button type="button" variant="ghost" className="mt-2 h-12" onClick={onVolver} disabled={pendiente}>
        Ya soy socio: ingresar con mi DNI
      </Button>
    </form>
  )
}

function Campo({ id, etiqueta, ayuda, className, children }: { id: string; etiqueta: string; ayuda?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5 text-sm font-medium">
        {etiqueta}
      </Label>
      {children}
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1 text-xs text-muted-foreground">
          {ayuda}
        </p>
      )}
    </div>
  )
}
