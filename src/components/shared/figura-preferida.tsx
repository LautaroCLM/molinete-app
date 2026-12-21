"use client"

import { useSyncExternalStore } from "react"
import { Venus } from "@/components/iconos"
import { cn } from "@/lib/utils"

/** Figura del cuerpo elegida por el socio ("hombre" o "mujer"), guardada en el celular y compartida por todas las figuras. */
export type Figura = "hombre" | "mujer"

const CLAVE = "figura-cuerpo"
const EVENTO = "figura-cuerpo"

function leer(): Figura {
  return localStorage.getItem(CLAVE) === "mujer" ? "mujer" : "hombre"
}

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener("storage", avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener("storage", avisar)
  }
}

export function useFigura(): Figura {
  return useSyncExternalStore(suscribir, leer, () => "hombre")
}

function elegir(figura: Figura) {
  localStorage.setItem(CLAVE, figura)
  window.dispatchEvent(new Event(EVENTO))
}

/** Botón ♀: muestra la figura femenina (y al tocarlo de nuevo, vuelve a la masculina). */
export function BotonFigura({ className }: { className?: string }) {
  const mujer = useFigura() === "mujer"
  return (
    <button
      type="button"
      aria-pressed={mujer}
      aria-label="Figura femenina"
      title={mujer ? "Ver figura masculina" : "Ver figura femenina"}
      onClick={() => elegir(mujer ? "hombre" : "mujer")}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-150",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        mujer ? "border-primary/40 bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      <Venus className="size-4.5" aria-hidden />
    </button>
  )
}
