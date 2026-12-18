import {
  LayoutDashboard,
  Users,
  CalendarCheck2,
  CalendarClock,
  Wallet,
  Package,
  Dumbbell,
  ChartColumnBig,
  Settings,
  Megaphone,
  type LucideIcon,
} from "lucide-react"
import type { Permiso } from "@/lib/permissions"

export interface ItemNav {
  href: string
  label: string
  icono: LucideIcon
  permiso?: Permiso
}

export const NAV: ItemNav[] = [
  { href: "/", label: "Inicio", icono: LayoutDashboard, permiso: "mostrador" },
  { href: "/clientes", label: "Socios", icono: Users },
  { href: "/asistencias", label: "Asistencias", icono: CalendarCheck2, permiso: "mostrador" },
  { href: "/clases", label: "Clases", icono: CalendarClock },
  { href: "/caja", label: "Caja", icono: Wallet, permiso: "mostrador" },
  { href: "/inventario", label: "Inventario", icono: Package, permiso: "mostrador" },
  { href: "/rutinas", label: "Rutinas", icono: Dumbbell },
  { href: "/mensajes", label: "Mensajes", icono: Megaphone, permiso: "mensajes.enviar" },
  { href: "/reportes", label: "Reportes", icono: ChartColumnBig, permiso: "reportes.ver" },
  { href: "/configuracion", label: "Configuración", icono: Settings, permiso: "configuracion.ver" },
]

/** Identificador corto de un módulo (para guardar el orden en una cookie). */
export function idNav(item: ItemNav) {
  return item.href === "/" ? "inicio" : item.href.slice(1)
}

/** Módulos en el orden elegido en Preferencias; los que falten (módulos nuevos) van al final en su orden original. */
export function ordenarNav(orden: readonly string[]): ItemNav[] {
  const pos = new Map(orden.map((id, i) => [id, i]))
  return NAV.map((item, i) => ({ item, i, p: pos.get(idNav(item)) }))
    .sort((a, b) => (a.p ?? NAV.length + a.i) - (b.p ?? NAV.length + b.i))
    .map((x) => x.item)
}
