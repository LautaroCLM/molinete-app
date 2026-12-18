"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/shared/field"
import { unirseConCodigo } from "@/lib/actions"
import { unirseSchema } from "@/lib/schemas"

type Campos = "email" | "codigo" | "nombre" | "apellido" | "password"

/** Alta de un empleado invitado: email + código + sus datos y contraseña. Al terminar entra al panel. */
export function UnirseForm() {
  const [errores, setErrores] = useState<Partial<Record<Campos | "general", string>>>({})
  const [pendiente, start] = useTransition()

  return (
    <form
      method="post"
      noValidate
      className="mt-8 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const datos = Object.fromEntries(new FormData(e.currentTarget))
        const r = unirseSchema.safeParse(datos)
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        setErrores({})
        start(async () => {
          const res = await unirseConCodigo(r.data)
          // Si sale bien, el servidor redirige al panel con la sesión iniciada.
          if (res && !res.ok) setErrores({ general: res.error })
        })
      }}
    >
      <Field label="Email" htmlFor="email" error={errores.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-11" />
      </Field>
      <Field label="Código de invitación" htmlFor="codigo" error={errores.codigo} hint="8 letras y números, por ejemplo ABCD-2345.">
        <Input id="codigo" name="codigo" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required className="h-11 font-mono tracking-widest uppercase" maxLength={12} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nombre" htmlFor="nombre" error={errores.nombre}>
          <Input id="nombre" name="nombre" autoComplete="given-name" required className="h-11" />
        </Field>
        <Field label="Apellido" htmlFor="apellido" error={errores.apellido}>
          <Input id="apellido" name="apellido" autoComplete="family-name" className="h-11" />
        </Field>
      </div>
      <Field label="Contraseña" htmlFor="password" error={errores.password} hint="Al menos 8 caracteres. Con esta vas a ingresar.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required className="h-11" />
      </Field>
      {errores.general && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 text-sm font-medium text-bad">
          {errores.general}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pendiente}>
        {pendiente ? "Creando tu usuario…" : "Unirme"}
      </Button>
    </form>
  )
}
