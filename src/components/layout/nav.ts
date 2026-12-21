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
  type Icono,
} from "@/components/iconos"
import type { Permiso } from "@/lib/permissions"

/** Gesto del ícono al pasar el mouse (globals.css, "Íconos vivos"). Por defecto, "pop". */
export type AnimacionIcono = "pop" | "levantar" | "sacudir" | "latir" | "crecer" | "girar"

export interface ItemNav {
  href: string
  label: string
  icono: Icono
  animacion?: AnimacionIcono
  permiso?: Permiso
}

export const NAV: ItemNav[] = [
  { href: "/", label: "Inicio", icono: LayoutDashboard, permiso: "inicio" },
  { href: "/clientes", label: "Socios", icono: Users, permiso: "socios.ver" },
  { href: "/asistencias", label: "Asistencias", icono: CalendarCheck2, animacion: "latir", permiso: "asistencias.ver" },
  { href: "/clases", label: "Clases", icono: CalendarClock, animacion: "sacudir", permiso: "clases.ver" },
  { href: "/caja", label: "Caja", icono: Wallet, permiso: "caja.ver" },
  { href: "/inventario", label: "Inventario", icono: Package, animacion: "levantar", permiso: "inventario.ver" },
  { href: "/rutinas", label: "Rutinas", icono: Dumbbell, animacion: "levantar", permiso: "rutinas.ver" },
  { href: "/mensajes", label: "Mensajes", icono: Megaphone, animacion: "sacudir", permiso: "mensajes.ver" },
  { href: "/reportes", label: "Reportes", icono: ChartColumnBig, animacion: "crecer", permiso: "reportes.ver" },
  { href: "/configuracion", label: "Configuración", icono: Settings, animacion: "girar", permiso: "configuracion.ver" },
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
