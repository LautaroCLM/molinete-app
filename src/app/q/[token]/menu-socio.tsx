"use client"

import Link from "next/link"
import { useState } from "react"
import { useTheme } from "next-themes"
import { ArrowLeftRight, Check, LogOut, Menu, Moon, Sun } from "@/components/iconos"
import { CreditoIconos } from "@/components/iconos/credito"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { COLOR_RE } from "@/lib/color"
import { COOKIE_PALETA_SOCIO, PALETAS, type PaletaSocio } from "@/lib/preferencias"
import { cn } from "@/lib/utils"

function guardarPaleta(paleta: PaletaSocio) {
  document.cookie = `${COOKIE_PALETA_SOCIO}=${paleta}; path=/; max-age=31536000; samesite=lax`
}

const anillo = "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"

/** Menú ☰ de la app del socio: tema claro u oscuro, colores y cambiar de gimnasio. */
export function MenuSocio({
  modoApp,
  paleta,
  onPaleta,
  colorGimnasio,
  onCerrarSesion,
}: {
  modoApp: boolean
  paleta: PaletaSocio
  onPaleta: (p: PaletaSocio) => void
  colorGimnasio: string | null
  /** Desvincula este celular del socio; sin él no se muestra "Cerrar sesión". */
  onCerrarSesion?: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const { resolvedTheme, setTheme } = useTheme()
  const colorPropio = colorGimnasio && COLOR_RE.test(colorGimnasio) ? colorGimnasio : "#2fd68f"
  const opciones = [{ valor: "gimnasio" as const, label: "Del gym", desde: colorPropio, hasta: colorPropio }, ...PALETAS]

  function elegir(p: PaletaSocio) {
    onPaleta(p)
    guardarPaleta(p)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label="Abrir menú"
        aria-expanded={abierto}
        className={cn("-mr-1.5 ml-auto grid size-10 shrink-0 place-items-center rounded-lg text-sidebar-foreground/80 transition-[color,background-color,border-color,scale] duration-150 hover:bg-white/5 hover:text-white", anillo)}
      >
        <Menu className="size-5" />
      </button>

      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent side="right" className="w-[min(20rem,86vw)] gap-0 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          <SheetHeader className="pt-[max(1rem,env(safe-area-inset-top))]">
            <SheetTitle>Menú</SheetTitle>
            <SheetDescription>Se guarda en este celular.</SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-6 px-4 pb-6">
            <section className="flex flex-col gap-2.5">
              <h3 id="menu-tema" className="text-sm font-semibold">
                Tema
              </h3>
              <div role="radiogroup" aria-labelledby="menu-tema" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                {(
                  [
                    { valor: "light", label: "Claro", Icono: Sun },
                    { valor: "dark", label: "Oscuro", Icono: Moon },
                  ] as const
                ).map(({ valor, label, Icono }) => {
                  const activo = resolvedTheme === valor
                  return (
                    <button
                      key={valor}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      onClick={() => setTheme(valor)}
                      className={cn(
                        "flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-[color,background-color,border-color,scale]",
                        activo && "bg-background text-foreground shadow-sm",
                        anillo,
                      )}
                    >
                      <Icono className="size-4" /> {label}
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <div>
                <h3 id="menu-color" className="text-sm font-semibold">
                  Color
                </h3>
                <p className="text-xs text-muted-foreground">El de tu gimnasio o el que más te guste.</p>
              </div>
              <div role="radiogroup" aria-labelledby="menu-color" className="grid grid-cols-4 gap-y-2">
                {opciones.map((o) => {
                  const activa = o.valor === paleta
                  return (
                    <button
                      key={o.valor}
                      type="button"
                      role="radio"
                      aria-checked={activa}
                      onClick={() => elegir(o.valor)}
                      className={cn("flex flex-col items-center gap-1.5 rounded-lg py-1 text-xs font-medium text-muted-foreground", activa && "text-foreground", anillo)}
                    >
                      <span
                        aria-hidden
                        className={cn("relative grid size-11 place-items-center rounded-full bg-white ring-1 ring-black/10 dark:bg-[#0b0b0d] dark:ring-white/10", activa && "ring-2 ring-offset-2 ring-offset-popover")}
                        style={activa ? ({ "--tw-ring-color": o.desde } as React.CSSProperties) : undefined}
                      >
                        <span className="size-6 rounded-full" style={{ backgroundImage: `linear-gradient(135deg, ${o.desde}, ${o.hasta})` }} />
                        {activa && <Check className="absolute size-3.5 text-white drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]" strokeWidth={3} />}
                      </span>
                      {o.label}
                    </button>
                  )
                })}
              </div>
            </section>

            {modoApp && (
              <Link
                href="/q/inicio?elegir=1"
                className={cn("flex h-12 items-center gap-3 rounded-xl border px-4 text-sm font-medium transition-[color,background-color,border-color,scale] hover:bg-muted", anillo)}
              >
                <ArrowLeftRight className="size-4 text-muted-foreground" /> Cambiar de gimnasio
              </Link>
            )}

            {onCerrarSesion && (
              <button
                type="button"
                onClick={() => {
                  setAbierto(false)
                  onCerrarSesion()
                }}
                className={cn("mt-auto flex h-12 items-center gap-3 rounded-xl px-4 text-sm font-medium text-bad transition-[color,background-color,border-color,scale] hover:bg-bad-soft", anillo)}
              >
                <LogOut className="size-4" /> Cerrar sesión
              </button>
            )}
            <CreditoIconos className={cn("px-1 text-center", !onCerrarSesion && "mt-auto")} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
