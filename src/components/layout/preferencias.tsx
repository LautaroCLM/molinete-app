"use client"

import { useState } from "react"
import { useTheme } from "next-themes"
import { Check, ChevronDown, ChevronUp, RotateCcw, Volume2, VolumeX } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { COOKIE_PALETA, COOKIE_TAMANO, PALETAS, TAMANOS, escalaDe, paletaValida, tamanoValido, type Paleta, type Tamano } from "@/lib/preferencias"
import { guardarSonidos, sonar, sonidosActivos, volumenSonidos } from "@/lib/sonidos"
import { idNav, NAV } from "./nav"
import { useOrdenMenu } from "./orden-menu"
import { usePanel } from "./panel-context"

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
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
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

        <PaletaOscura />

        <OrdenModulos />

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

/** Orden del menú lateral: subir y bajar cada módulo. Solo muestra los que el rol puede ver. */
function OrdenModulos() {
  const { items, cambiar, restablecer } = useOrdenMenu()
  const { puede } = usePanel()
  const visibles = items.filter((i) => !i.permiso || puede(i.permiso))
  const personalizado = items.some((item, i) => item !== NAV[i])

  function mover(desde: number, hacia: number) {
    const a = items.indexOf(visibles[desde])
    const b = items.indexOf(visibles[hacia])
    const nuevos = [...items]
    ;[nuevos[a], nuevos[b]] = [nuevos[b], nuevos[a]]
    cambiar(nuevos)
    sonar("tic")
    // Si el módulo llegó a un extremo, su botón queda deshabilitado: pasar el foco al otro para seguir con el teclado.
    const label = visibles[desde].label
    requestAnimationFrame(() => {
      const mismo = document.querySelector<HTMLButtonElement>(`[aria-label="${hacia < desde ? "Subir" : "Bajar"} ${label}"]`)
      const otro = document.querySelector<HTMLButtonElement>(`[aria-label="${hacia < desde ? "Bajar" : "Subir"} ${label}"]`)
      if (mismo?.disabled) otro?.focus()
    })
  }

  return (
    <section className="flex flex-col gap-2.5 border-t pt-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id="pref-menu" className="text-sm font-semibold">
            Orden del menú
          </h3>
          <p className="text-xs text-muted-foreground">Subí o bajá los módulos para ordenarlos a tu gusto.</p>
        </div>
        {personalizado && (
          <button
            type="button"
            onClick={restablecer}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <RotateCcw className="size-3.5" /> Restablecer
          </button>
        )}
      </div>
      <ol aria-labelledby="pref-menu" className="flex flex-col gap-1 rounded-lg bg-muted p-1">
        {visibles.map((item, i) => {
          const Icono = item.icono
          return (
            <li key={idNav(item)} className="flex h-9 items-center gap-2.5 rounded-md bg-background pr-1 pl-2.5 text-sm shadow-xs">
              <span aria-hidden className="w-4 text-center text-xs text-muted-foreground tabular-nums">
                {i + 1}
              </span>
              <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1 font-medium">{item.label}</span>
              <button
                type="button"
                onClick={() => mover(i, i - 1)}
                disabled={i === 0}
                aria-label={`Subir ${item.label}`}
                className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronUp className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => mover(i, i + 1)}
                disabled={i === visibles.length - 1}
                aria-label={`Bajar ${item.label}`}
                className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronDown className="size-4" />
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function paletaActual(): Paleta {
  return paletaValida(document.querySelector<HTMLElement>("[data-paleta]")?.dataset.paleta)
}

function aplicarPaleta(paleta: Paleta) {
  document.querySelector<HTMLElement>("[data-paleta]")?.setAttribute("data-paleta", paleta)
  document.cookie = `${COOKIE_PALETA}=${paleta}; path=/; max-age=31536000; samesite=lax`
}

/** Color del modo oscuro: cambia el atributo del panel (globals.css hace el resto) y lo guarda en una cookie. */
function PaletaOscura() {
  const { resolvedTheme, setTheme } = useTheme()
  const [paleta, setPaleta] = useState<Paleta>(() => (typeof document === "undefined" ? "verde" : paletaActual()))
  const oscuro = resolvedTheme === "dark"

  function elegir(nueva: Paleta) {
    setPaleta(nueva)
    aplicarPaleta(nueva)
    sonar("tic")
  }

  return (
    <section className="flex flex-col gap-2.5 border-t pt-4">
      <div>
        <h3 id="pref-paleta" className="text-sm font-semibold">
          Color del modo oscuro
        </h3>
        <p className="text-xs text-muted-foreground">
          {oscuro ? (
            "Negro con el tono que elijas: botones, menú, gráficos y detalles."
          ) : (
            <>
              Se aplica en modo oscuro.{" "}
              <button type="button" onClick={() => setTheme("dark")} className="font-medium text-foreground underline underline-offset-2 hover:no-underline">
                Pasar a modo oscuro
              </button>
            </>
          )}
        </p>
      </div>
      <div role="radiogroup" aria-labelledby="pref-paleta" className="grid grid-cols-6 gap-1.5">
        {PALETAS.map((p) => {
          const activa = p.valor === paleta
          return (
            <button
              key={p.valor}
              type="button"
              role="radio"
              aria-checked={activa}
              aria-label={`Negro con ${p.label.toLowerCase()}`}
              onClick={() => elegir(p.valor)}
              className={cn(
                "group flex flex-col items-center gap-1.5 rounded-lg p-1.5 text-[0.7rem] font-medium text-muted-foreground transition-colors",
                "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                activa && "text-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "relative grid size-9 place-items-center rounded-full bg-[#0b0b0d] ring-1 ring-white/10 transition-shadow",
                  activa && "ring-2 ring-offset-2 ring-offset-background",
                )}
                style={activa ? ({ "--tw-ring-color": p.desde } as React.CSSProperties) : undefined}
              >
                <span className="size-5 rounded-full" style={{ backgroundImage: `linear-gradient(135deg, ${p.desde}, ${p.hasta})` }} />
                {activa && <Check className="absolute size-3 text-black/80" strokeWidth={3} />}
              </span>
              {p.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
