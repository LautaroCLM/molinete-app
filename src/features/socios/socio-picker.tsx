"use client"

import { useState } from "react"
import Link from "next/link"
import { isToday } from "date-fns"
import { UserPlus, WifiOff } from "@/components/iconos"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { Button } from "@/components/ui/button"
import { dni, fechaHora, hora } from "@/lib/format"
import { useHoraCopiaSocios } from "@/lib/offline/recepcion"
import type { SocioIndice } from "@/lib/data"
import { useBuscarSocios, type FuenteSocios } from "./use-buscar-socios"

/** Buscador de socios con teclado: escribir, flechas, Enter. */
export function SocioPicker({
  onElegir,
  placeholder = "Escribí nombre, apellido o DNI…",
  ayuda,
}: {
  onElegir: (s: SocioIndice) => void
  placeholder?: string
  ayuda?: React.ReactNode
}) {
  const [q, setQ] = useState("")
  const { resultados, buscando, fuente } = useBuscarSocios(q, 6)

  return (
    <Command shouldFilter={false} loop className="rounded-xl! border bg-card p-0">
      <CommandInput autoFocus value={q} onValueChange={setQ} placeholder={placeholder} className="text-base" />
      <AvisoCopia fuente={fuente} />
      <CommandList className="max-h-80" aria-busy={buscando}>
        {!q.trim() && <div className="px-4 py-5 text-sm text-muted-foreground">{ayuda ?? "Tip: con el DNI es más rápido."}</div>}
        {q.trim() && buscando && resultados.length === 0 && <div className="px-4 py-5 text-sm text-muted-foreground">Buscando…</div>}
        {q.trim() && !buscando && fuente !== "sin-copia" && (
          <CommandEmpty className="flex flex-col items-center gap-3 py-6">
            <span>No encontramos a nadie con “{q}”.</span>
            <Button asChild variant="outline" size="sm">
              <Link href="/clientes/nuevo">
                <UserPlus /> Dar de alta un socio
              </Link>
            </Button>
          </CommandEmpty>
        )}
        {resultados.map((s) => (
          <CommandItem key={s.id} value={s.id} onSelect={() => onElegir(s)} className="gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.95rem] font-semibold">
                {s.apellido}, {s.nombre}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                DNI {dni(s.dni)} · {s.plan}
              </p>
            </div>
            <EstadoBadge estado={s.estado} />
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  )
}

/** Sin conexión: avisa que se busca en la copia guardada (y de qué hora es) o que no hay copia. */
export function AvisoCopia({ fuente }: { fuente: FuenteSocios }) {
  const copia = useHoraCopiaSocios()
  if (fuente === "servidor") return null
  return (
    <p role="status" className="flex items-start gap-2 border-b bg-warn-soft px-3 py-2 text-xs font-medium text-warn">
      <WifiOff className="mt-px size-3.5 shrink-0" aria-hidden />
      {fuente === "sin-copia"
        ? "Sin conexión y esta computadora todavía no tiene los socios guardados. Se guardan solos la próxima vez que haya internet."
        : `Sin conexión: buscás en los socios guardados${copia ? (isToday(copia) ? ` a las ${hora(copia)}` : ` el ${fechaHora(copia)}`) : ""}.`}
    </p>
  )
}
