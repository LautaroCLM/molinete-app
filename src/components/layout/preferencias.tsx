"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { COOKIE_TAMANO, TAMANOS, escalaDe, tamanoValido, type Tamano } from "@/lib/preferencias"

function tamanoActual(): Tamano {
  const crudo = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE_TAMANO}=`))
  return tamanoValido(crudo?.split("=")[1])
}

function aplicarTamano(tamano: Tamano) {
  document.documentElement.style.fontSize = `${escalaDe(tamano)}%`
  document.cookie = `${COOKIE_TAMANO}=${tamano}; path=/; max-age=31536000; samesite=lax`
}

export function PreferenciasDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (abierto: boolean) => void }) {
  // En el servidor no hay cookie a mano; el diálogo arranca cerrado, así que no hay diferencia de hidratación.
  const [tamano, setTamano] = useState<Tamano>(() => (typeof document === "undefined" ? "normal" : tamanoActual()))

  function elegir(nuevo: Tamano) {
    setTamano(nuevo)
    aplicarTamano(nuevo)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Preferencias</DialogTitle>
          <DialogDescription>Se guardan en este navegador.</DialogDescription>
        </DialogHeader>

        <section className="flex flex-col gap-2.5">
          <div>
            <h3 id="pref-tamano" className="text-sm font-semibold">
              Tamaño de interfaz
            </h3>
            <p className="text-xs text-muted-foreground">Agranda o achica textos, botones y tablas del panel.</p>
          </div>
          <div role="radiogroup" aria-labelledby="pref-tamano" className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
            {TAMANOS.map((t) => {
              const activo = t.valor === tamano
              return (
                <button
                  key={t.valor}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => elegir(t.valor)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-md px-1 py-2 text-xs font-medium text-muted-foreground transition-colors",
                    "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    activo && "bg-background text-foreground shadow-sm",
                  )}
                >
                  <span aria-hidden className="leading-none font-semibold" style={{ fontSize: `${t.escala * 0.012}rem` }}>
                    Aa
                  </span>
                  {t.label}
                </button>
              )
            })}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  )
}
