"use client"

import { useSyncExternalStore } from "react"
import { Download, Smartphone } from "@/components/iconos"
import { toast } from "sonner"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { instalarApp, puedeInstalar, suscribirInstalacion } from "@/lib/pwa"

function usePuedeInstalar() {
  return useSyncExternalStore(suscribirInstalacion, puedeInstalar, () => false)
}

async function instalar(mensaje = "Listo: Molinete se instaló en este dispositivo.") {
  const ok = await instalarApp()
  if (ok) toast.success(mensaje)
}

/** Opción del menú de usuario: aparece solo si el navegador permite instalar la app. */
export function ItemInstalarApp() {
  if (!usePuedeInstalar()) return null
  return (
    <DropdownMenuItem onSelect={() => void instalar()}>
      <Download /> Instalar la app
    </DropdownMenuItem>
  )
}

/** Botón suelto (por ejemplo en el ingreso). */
export function BotonInstalarApp({ className }: { className?: string }) {
  if (!usePuedeInstalar()) return null
  return (
    <Button type="button" variant="outline" className={className} onClick={() => void instalar()}>
      <Download /> Instalar la app en este celular
    </Button>
  )
}

/**
 * Invitación destacada a instalar la app del socio (pantalla después de escanear el QR).
 * Se instala con el logo del gimnasio como ícono; aparece solo si Chrome permite instalarla.
 */
export function TarjetaInstalarSocio({ gymNombre, iconoUrl, className }: { gymNombre: string; iconoUrl: string | null; className?: string }) {
  if (!usePuedeInstalar()) return null
  return (
    <section className={cn("rounded-2xl border-2 border-primary/40 bg-primary/5 p-4", className)}>
      <div className="flex items-center gap-3.5">
        {iconoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={iconoUrl} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <Smartphone className="size-6" />
          </span>
        )}
        <div className="min-w-0">
          <p className="font-semibold">Tené {gymNombre} en tu celular</p>
          <p className="text-sm text-muted-foreground">Abrí tu perfil y tu rutina con un toque, sin escanear el QR.</p>
        </div>
      </div>
      <Button type="button" className="mt-4 h-12 w-full text-base" onClick={() => void instalar(`Listo: la app de ${gymNombre} quedó en tu celular.`)}>
        <Download /> Instalar la app
      </Button>
    </section>
  )
}
