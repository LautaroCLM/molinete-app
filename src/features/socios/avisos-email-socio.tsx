"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { BellRing } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { cambiarAvisosEmailSocio } from "@/lib/actions"

/** Si el socio recibe los avisos automáticos de cuota por email (puede darse de baja desde el mail). */
export function AvisosEmailSocio({ socioId, activos }: { socioId: string; activos: boolean }) {
  const [pendiente, start] = useTransition()
  return (
    <div className="flex items-center gap-3">
      <span className="text-muted-foreground">
        <BellRing className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">Avisos de cuota por email</dt>
        <dd className="font-medium">{activos ? "Los recibe" : "Dados de baja"}</dd>
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={pendiente}
        onClick={() =>
          start(async () => {
            const r = await cambiarAvisosEmailSocio(socioId, !activos)
            if (r.ok) toast.success(activos ? "No va a recibir más avisos por email." : "Vuelve a recibir avisos por email.")
            else toast.error(r.error)
          })
        }
      >
        {activos ? "Dar de baja" : "Reactivar"}
      </Button>
    </div>
  )
}
