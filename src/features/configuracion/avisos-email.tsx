"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { MailCheck, Send } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Panel } from "@/components/shared/page-header"
import { cambiarAvisosEmail, enviarMailPrueba } from "@/lib/actions"
import { num } from "@/lib/format"

/** Avisos de cuota automáticos por email: se activan acá y salen solos todos los días a las 9. */
export function AvisosEmail({ activos, configurado, enviados30, sinEmail }: { activos: boolean; configurado: boolean; enviados30: number; sinEmail: number }) {
  const [pendiente, start] = useTransition()

  return (
    <Panel
      titulo="Avisos de cuota por email"
      descripcion="Todos los días a las 9, Molinete les escribe solo a los socios con email: 3 días antes de que venza la cuota y al día siguiente de vencer. Usa los mismos textos que los mensajes de WhatsApp."
    >
      <label className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <span>
          <span className="block font-semibold">Mandar avisos automáticos</span>
          <span className="text-sm text-muted-foreground">
            No se repite el mismo aviso: si ya le avisaron (por email o WhatsApp), espera unos días. Cada mail tiene un enlace para darse de baja.
          </span>
        </span>
        <Switch
          checked={activos}
          disabled={pendiente || !configurado}
          aria-label="Mandar avisos automáticos por email"
          onCheckedChange={(v) =>
            start(async () => {
              const r = await cambiarAvisosEmail(v)
              if (r.ok) toast.success(v ? "Avisos por email activados. Salen todos los días a las 9." : "Avisos por email desactivados.")
              else toast.error(r.error)
            })
          }
        />
      </label>

      {!configurado && <p className="mt-3 text-sm text-warn">El envío de emails todavía no está configurado en el servidor. Avisale a Molinete.</p>}

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <span className="inline-flex items-center gap-2 text-muted-foreground">
          <MailCheck className="size-4" /> {num(enviados30)} {enviados30 === 1 ? "aviso enviado" : "avisos enviados"} por email en los últimos 30 días
        </span>
        {sinEmail > 0 && <span className="text-muted-foreground">{num(sinEmail)} socios activos no tienen email cargado.</span>}
        <Button
          variant="outline"
          size="sm"
          disabled={pendiente || !configurado}
          onClick={() =>
            start(async () => {
              const r = await enviarMailPrueba()
              if (r.ok) toast.success(`Te mandamos un aviso de prueba a ${r.data?.para}.`)
              else toast.error(r.error)
            })
          }
        >
          <Send /> Enviarme uno de prueba
        </Button>
      </div>
    </Panel>
  )
}
