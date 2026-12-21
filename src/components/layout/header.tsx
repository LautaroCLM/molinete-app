"use client"

import { ItemInstalarApp } from "@/components/layout/boton-instalar"
import { GymAvatar } from "@/components/layout/gym-avatar"
import { useState } from "react"
import { useTheme } from "next-themes"
import { Menu, Search, Moon, Sun, Monitor, LogOut, UserRound, Settings2, DoorOpen, ShoppingBag, Banknote } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { iniciales, nombreCompleto } from "@/lib/format"
import { usePanel, useAmbito } from "./panel-context"
import { Logo } from "./logo"
import { SidebarNav, SidebarUsuario } from "./sidebar"
import { cerrarSesion } from "@/lib/actions"
import { contarPendientes } from "@/lib/offline"
import { borrarPaginasGuardadas } from "@/lib/offline/paginas"
import { borrarCopiaSocios } from "@/lib/offline/recepcion"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useBusqueda } from "./command-search"
import { SelectorSede } from "./selector-sede"
import { Ayuda } from "./ayuda"
import { PreferenciasDialog } from "./preferencias"

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="pointer-events-none hidden h-5 items-center rounded border bg-muted px-1.5 font-sans text-[0.7rem] font-medium text-muted-foreground sm:inline-flex">
      {children}
    </kbd>
  )
}

export function Header() {
  const { usuario, gym, abrir, puede } = usePanel()
  const llegadas = puede("asistencias.editar")
  const cobra = puede("caja.editar")
  const { abrirBusqueda } = useBusqueda()
  const [menuMovil, setMenuMovil] = useState(false)

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenuMovil(true)} aria-label="Abrir menú">
          <Menu />
        </Button>

        <div className="hidden max-w-52 min-w-0 shrink-0 items-center gap-2.5 md:flex">
          <GymAvatar nombre={gym.nombre} logoUrl={gym.logoUrl} className="size-7 rounded-md text-[0.65rem]" />
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[0.95rem] font-semibold">{gym.nombre}</span>
            <span className="truncate text-xs text-muted-foreground">{gym.direccion}</span>
          </div>
        </div>
        <SelectorSede />

        <button
          onClick={abrirBusqueda}
          className="ml-auto hidden h-10 w-full max-w-md min-w-0 items-center sm:flex gap-2.5 rounded-lg border bg-card px-3 text-left text-sm text-muted-foreground transition-colors hover:border-ring/50 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none md:ml-6"
        >
          <Search className="size-4 shrink-0" />
          <span className="flex-1 truncate">Buscar socio por nombre o DNI</span>
          <Kbd>Ctrl K</Kbd>
        </button>
        <Button variant="ghost" size="icon" className="ml-auto sm:hidden" onClick={abrirBusqueda} aria-label="Buscar socio">
          <Search />
        </Button>

        <div className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
          {llegadas && (
          <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button onClick={() => abrir({ tipo: "llegada" })} className="hidden sm:inline-flex">
                <DoorOpen />
                Registrar llegada
              </Button>
            </TooltipTrigger>
            <TooltipContent>Atajo: F2</TooltipContent>
          </Tooltip>
          <Button
            variant="outline"
            size="icon"
            className="sm:hidden"
            onClick={() => abrir({ tipo: "llegada" })}
            aria-label="Registrar llegada"
          >
            <DoorOpen />
          </Button>
          </>
          )}
          {cobra && (
          <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" onClick={() => abrir({ tipo: "cobro" })} className="hidden xl:inline-flex">
                <Banknote />
                Cobrar
              </Button>
            </TooltipTrigger>
            <TooltipContent>Atajo: F3</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" onClick={() => abrir({ tipo: "venta" })} className="hidden xl:inline-flex">
                <ShoppingBag />
                Vender
              </Button>
            </TooltipTrigger>
            <TooltipContent>Atajo: F4</TooltipContent>
          </Tooltip>
          </>
          )}

          <Ayuda />
          <MenuUsuario />
        </div>
      </div>

      <Sheet open={menuMovil} onOpenChange={setMenuMovil}>
        <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [--logo-color:var(--logo-sidebar)] [--logo-hole:var(--sidebar)]">
          <SheetHeader className="px-6 pt-6 pb-2">
            <SheetTitle className="text-white">
              <Logo />
            </SheetTitle>
          </SheetHeader>
          <div className="flex flex-1 flex-col px-3 pb-5">
            <SidebarNav onNavigate={() => setMenuMovil(false)} />
            <div className="mt-auto">
              <SidebarUsuario />
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <span className="sr-only">Sesión de {nombreCompleto(usuario)}</span>
    </header>
  )
}

function MenuUsuario() {
  const { usuario } = usePanel()
  const { theme, setTheme } = useTheme()
  const [preferencias, setPreferencias] = useState(false)
  const [avisoPendientes, setAvisoPendientes] = useState<number | null>(null)
  const ambito = useAmbito()

  /** Cierra sesión borrando las copias guardadas (páginas y socios); si quedan pendientes sin enviar, avisa primero. */
  async function salir(confirmado = false) {
    if (!confirmado) {
      const { pendientes, conProblema } = await contarPendientes(ambito)
      if (pendientes + conProblema > 0) return setAvisoPendientes(pendientes + conProblema)
    }
    await Promise.all([borrarPaginasGuardadas(), borrarCopiaSocios()])
    await cerrarSesion()
  }

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="ml-1 flex items-center gap-2.5 rounded-lg p-1 pr-2 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          <span className="sr-only">Menú de usuario</span>
          <Avatar className="size-8">
            <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{iniciales(usuario)}</AvatarFallback>
          </Avatar>
          <span className="hidden flex-col leading-tight 2xl:flex">
            <span className="text-sm font-semibold">{nombreCompleto(usuario)}</span>
            <span className="text-xs text-muted-foreground">{usuario.rolNombre}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col">
          <span className="text-sm font-semibold text-foreground">{nombreCompleto(usuario)}</span>
          <span className="text-xs font-normal text-muted-foreground">
            {usuario.email} · {usuario.rolNombre}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <ItemInstalarApp />
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Apariencia</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Claro
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Oscuro
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> Según el sistema
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setPreferencias(true)}>
          <Settings2 /> Preferencias
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          <UserRound /> Mi perfil
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void salir()}>
          <LogOut /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <PreferenciasDialog open={preferencias} onOpenChange={setPreferencias} />
    <Dialog open={avisoPendientes !== null} onOpenChange={(a) => !a && setAvisoPendientes(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hay operaciones sin enviar</DialogTitle>
          <DialogDescription>
            {avisoPendientes === 1 ? "Queda 1 operación hecha sin conexión" : `Quedan ${avisoPendientes} operaciones hechas sin conexión`} en esta computadora. No se pierden: se
            envían solas cuando vuelvas a entrar con tu usuario y haya internet.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setAvisoPendientes(null)}>
            Quedarme
          </Button>
          <Button onClick={() => void salir(true)}>Cerrar sesión igual</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}
