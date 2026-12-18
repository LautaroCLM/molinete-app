"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronsLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import { useOrdenMenu } from "./orden-menu"
import { GymAvatar } from "@/components/layout/gym-avatar"
import { Logo } from "./logo"
import { usePanel } from "./panel-context"
import { ROLES } from "@/lib/labels"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** Cookie con la preferencia del menú lateral (la lee también `(panel)/layout.tsx` para no parpadear al cargar). */
const COOKIE_MENU_COMPACTO = "menu-compacto"

/** Envuelve en un tooltip a la derecha solo cuando el menú está compacto (sin texto visible). */
function ConTooltip({ activo, texto, children }: { activo: boolean; texto: string; children: React.ReactElement }) {
  if (!activo) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {texto}
      </TooltipContent>
    </Tooltip>
  )
}

export function SidebarNav({ onNavigate, compacto = false }: { onNavigate?: () => void; compacto?: boolean }) {
  const pathname = usePathname()
  const { puede } = usePanel()
  const { items } = useOrdenMenu()

  return (
    <nav aria-label="Secciones" className="flex flex-col gap-0.5">
      {items.filter((i) => !i.permiso || puede(i.permiso)).map((item) => {
        const activo = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
        const Icono = item.icono
        return (
          <ConTooltip key={item.href} activo={compacto} texto={item.label}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={activo ? "page" : undefined}
              aria-label={compacto ? item.label : undefined}
              className={cn(
                "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[0.95rem] font-medium whitespace-nowrap transition-colors",
                "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
                compacto && "justify-center px-0",
                activo && "bg-gradient-to-r from-[color-mix(in_srgb,var(--brand-from)_22%,transparent)] to-transparent text-sidebar-accent-foreground",
              )}
            >
              {activo && <span aria-hidden className="bar-in absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-brand" />}
              <Icono className={cn("size-[1.15rem] shrink-0 opacity-70 group-hover:opacity-100", activo && "text-[var(--brand-from)] opacity-100")} />
              {!compacto && item.label}
            </Link>
          </ConTooltip>
        )
      })}
    </nav>
  )
}

export function Sidebar({ compactoInicial = false }: { compactoInicial?: boolean }) {
  const [compacto, setCompacto] = useState(compactoInicial)

  function alternar() {
    const nuevo = !compacto
    setCompacto(nuevo)
    document.cookie = `${COOKIE_MENU_COMPACTO}=${nuevo ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`
  }

  const textoBoton = compacto ? "Expandir menú" : "Contraer menú"

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col overflow-x-hidden bg-sidebar px-3 py-5 text-sidebar-foreground lg:flex [--logo-color:var(--logo-sidebar)] [--logo-hole:var(--sidebar)]",
        "transition-[width] duration-200 ease-out motion-reduce:transition-none",
        compacto ? "w-[4.5rem]" : "w-60",
      )}
    >
      <Link
        href="/"
        className={cn("mb-7 flex text-white", compacto ? "justify-center" : "px-3")}
        aria-label="Molinete, ir al inicio"
      >
        <Logo conTexto={!compacto} className={compacto ? "size-7" : undefined} />
      </Link>
      <SidebarNav compacto={compacto} />
      <div className="mt-auto flex flex-col gap-2">
        <ConTooltip activo={compacto} texto={textoBoton}>
          <button
            type="button"
            onClick={alternar}
            aria-label={textoBoton}
            aria-expanded={!compacto}
            title={compacto ? undefined : textoBoton}
            className={cn(
              "flex size-8 items-center justify-center rounded-md text-sidebar-foreground/60 transition-colors",
              "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
              compacto ? "self-center" : "ml-1",
            )}
          >
            <ChevronsLeft
              aria-hidden
              className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", compacto && "rotate-180")}
            />
          </button>
        </ConTooltip>
        <SidebarUsuario compacto={compacto} />
      </div>
    </aside>
  )
}

export function SidebarUsuario({ compacto = false }: { compacto?: boolean }) {
  const { usuario, gym } = usePanel()
  const detalle = `${usuario.nombre} ${usuario.apellido} · ${ROLES[usuario.rol].label}`

  if (compacto) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div tabIndex={0} aria-label={`${gym.nombre}. ${detalle}`} className="flex justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none">
            <GymAvatar nombre={gym.nombre} logoUrl={gym.logoUrl} className="size-10" />
          </div>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={10} className="flex-col items-start gap-0">
          <span className="font-semibold">{gym.nombre}</span>
          <span className="opacity-80">{detalle}</span>
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-sidebar-border px-2.5 py-2.5 text-xs">
      <GymAvatar nombre={gym.nombre} logoUrl={gym.logoUrl} className="size-10" />
      <div className="min-w-0">
        <p className="truncate font-semibold text-white">{gym.nombre}</p>
        <p className="truncate text-sidebar-foreground/80">{detalle}</p>
      </div>
    </div>
  )
}
