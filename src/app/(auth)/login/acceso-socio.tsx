"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { UserRound } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { leerPerfilGuardado } from "@/lib/perfil-guardado"

const sinSuscripcion = () => () => {}
const leer = () => {
  const p = leerPerfilGuardado()
  return p ? `${p.token}\n${p.gimnasio}` : ""
}

/** Para socios: si este celular ya entró con el QR, abre su perfil; si no, explica cómo hacerlo. */
export function AccesoSocio() {
  const guardado = useSyncExternalStore(sinSuscripcion, leer, () => null)
  if (guardado === null) return null
  if (!guardado)
    return (
      <p className="mt-6 text-center text-sm text-muted-foreground">
        ¿Sos socio? Escaneá el QR de la entrada de tu gimnasio para ver tu perfil, tu cuota y tu rutina.
      </p>
    )
  const [token, gimnasio] = guardado.split("\n")
  return (
    <div className="mt-6 border-t pt-6">
      <p className="mb-3 text-sm text-muted-foreground">¿Sos socio?</p>
      <Button asChild variant="outline" className="h-12 w-full">
        <Link href={`/q/${token}?app=1`}>
          <UserRound /> Ver mi perfil en {gimnasio}
        </Link>
      </Button>
    </div>
  )
}
