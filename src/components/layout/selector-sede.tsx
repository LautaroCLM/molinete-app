"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { ChevronDown, MapPin } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { elegirSede } from "@/lib/actions"
import { usePanel } from "./panel-context"

const TODAS = "todas"

/** Sede con la que se trabaja. Solo aparece si el gimnasio tiene más de una; recepción asignada ve la suya fija. */
export function SelectorSede() {
  const { sedes } = usePanel()
  const [pendiente, start] = useTransition()
  if (sedes.sedes.length < 2) return null
  const actual = sedes.sedes.find((s) => s.id === sedes.actual)

  if (sedes.fija)
    return (
      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium">
        <MapPin className="size-4 text-primary" /> {actual?.nombre ?? "Sede"}
      </span>
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-9 shrink-0 gap-1.5 px-2.5" disabled={pendiente} aria-label={`Sede: ${actual?.nombre ?? "todas"}. Cambiar sede`}>
          <MapPin className="size-4 text-primary" />
          <span className="max-w-32 truncate">{actual?.nombre ?? "Todas las sedes"}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Sede</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={sedes.actual ?? TODAS}
          onValueChange={(v) =>
            start(async () => {
              const r = await elegirSede(v === TODAS ? null : v)
              if (!r.ok) toast.error(r.error)
            })
          }
        >
          {sedes.sedes.map((s) => (
            <DropdownMenuRadioItem key={s.id} value={s.id}>
              {s.nombre}
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuRadioItem value={TODAS}>Todas las sedes (solo para mirar)</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
