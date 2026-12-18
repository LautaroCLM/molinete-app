"use client"

import { useState } from "react"
import { Volume2, VolumeX } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { COOKIE_TAMANO, TAMANOS, escalaDe, tamanoValido, type Tamano } from "@/lib/preferencias"
import { guardarSonidos, sonar, sonidosActivos, volumenSonidos } from "@/lib/sonidos"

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

  const [activos, setActivos] = useState(() => (typeof window === "undefined" ? true : sonidosActivos()))
  const [volumen, setVolumen] = useState(() => (typeof window === "undefined" ? 0.5 : volumenSonidos()))

  function cambiarSonidos(nuevoActivo: boolean, nuevoVolumen: number, probar: boolean) {
    setActivos(nuevoActivo)
    setVolumen(nuevoVolumen)
    guardarSonidos(nuevoActivo, nuevoVolumen)
    if (probar && nuevoActivo) sonar("exito", { forzar: true })
  }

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

        <section className="flex flex-col gap-3 border-t pt-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 id="pref-sonidos" className="text-sm font-semibold">
                Sonidos
              </h3>
              <p className="text-xs text-muted-foreground">Al navegar, abrir ventanas, guardar, cobrar o si algo falla.</p>
            </div>
            <Switch aria-labelledby="pref-sonidos" checked={activos} onCheckedChange={(v) => cambiarSonidos(v, volumen, true)} />
          </div>
          <div className={cn("flex items-center gap-3", !activos && "opacity-50")}>
            <VolumeX aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={volumen}
              disabled={!activos}
              aria-label="Volumen de los sonidos"
              onChange={(e) => cambiarSonidos(activos, Number(e.target.value), false)}
              onPointerUp={() => sonar("exito")}
              onKeyUp={() => sonar("exito")}
              className="h-1.5 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed"
            />
            <Volume2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </div>
        </section>
      </DialogContent>
    </Dialog>
  )
}
