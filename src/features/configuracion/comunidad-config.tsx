"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Switch } from "@/components/ui/switch"
import { Panel } from "@/components/shared/page-header"
import { cambiarComunidad } from "@/lib/actions/config"

/** Comunidad en la app del socio: el dueño la habilita; cada socio decide después si aparece. */
export function ComunidadConfig({ activa }: { activa: boolean }) {
  const [pendiente, start] = useTransition()

  return (
    <Panel
      titulo="Comunidad del gimnasio"
      descripcion="En la app, los socios pueden ver a otros socios de tu gimnasio y entrar a su perfil. Solo aparece quien lo activa desde su celular, y nunca los menores de 18."
    >
      <label className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <span>
          <span className="block font-semibold">Mostrar la comunidad en la app</span>
          <span className="text-sm text-muted-foreground">
            Se ve el nombre con la inicial del apellido, desde cuándo entrena, su racha, sus clases y sus mejores marcas. Nunca su DNI, contacto, cuota, pagos, mediciones ni horarios.
          </span>
        </span>
        <Switch
          checked={activa}
          disabled={pendiente}
          aria-label="Mostrar la comunidad en la app"
          onCheckedChange={(v) =>
            start(async () => {
              const r = await cambiarComunidad(v)
              if (r.ok) toast.success(v ? "Comunidad activada. Cada socio elige desde su perfil si aparece." : "Comunidad desactivada. Ya nadie se ve en la app.")
              else toast.error(r.error)
            })
          }
        />
      </label>
    </Panel>
  )
}
