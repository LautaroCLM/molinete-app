import type { Rol } from "@/types/domain"

/**
 * Permisos. Cada rol del equipo tiene, por módulo, "ninguno", "ver" o "editar" (editar incluye ver); los
 * configura el dueño y se guardan en la tabla `roles` (la base aplica los mismos permisos en sus funciones
 * y políticas). El dueño puede todo. Lo de SOLO_DUENO no se configura.
 */
export const MODULOS = ["socios", "asistencias", "caja", "clases", "inventario", "rutinas", "mensajes", "reportes"] as const
export type Modulo = (typeof MODULOS)[number]
export type Nivel = "ninguno" | "ver" | "editar"
export type Permisos = Record<Modulo, Nivel>

const SOLO_DUENO = [
  "configuracion.ver",
  "usuarios.gestionar",
  "auditoria.ver",
  "socios.eliminar",
  "socios.importar",
  "productos.editar",
  "productos.ver_costos",
  // Compras a proveedores: llevan costos.
  "compras.gestionar",
  "caja.anular_movimiento",
  // Los Excel llevan montos, costos y datos personales de todos los socios.
  "exportar",
] as const

/** "inicio": el tablero de mostrador (llegadas y caja del día). */
export type Permiso = (typeof SOLO_DUENO)[number] | `${Modulo}.ver` | `${Modulo}.editar` | "inicio"

interface ConPermisos {
  rol: Rol
  permisos: Permisos
}

export const TODO: Permisos = Object.fromEntries(MODULOS.map((m) => [m, "editar"])) as Permisos

/** Permisos guardados en la base → completos (lo que falta o no se reconoce es "ninguno"). */
export function normalizarPermisos(crudo: unknown): Permisos {
  const p = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>
  return Object.fromEntries(MODULOS.map((m) => [m, p[m] === "ver" || p[m] === "editar" ? p[m] : "ninguno"])) as Permisos
}

export function puede(u: ConPermisos, permiso: Permiso): boolean {
  if (u.rol === "dueno") return true
  if (permiso === "inicio") return puede(u, "asistencias.ver") || puede(u, "caja.ver")
  const [modulo, accion] = permiso.split(".") as [string, string]
  const nivel = u.permisos?.[modulo as Modulo]
  if (!nivel || (SOLO_DUENO as readonly string[]).includes(permiso)) return false
  return accion === "ver" ? nivel !== "ninguno" : accion === "editar" && nivel === "editar"
}

/** Pantalla de cada módulo, en el orden del menú: a dónde va alguien que entra a una que no puede ver. */
const PANTALLAS: [string, Permiso][] = [
  ["/", "inicio"],
  ["/clientes", "socios.ver"],
  ["/asistencias", "asistencias.ver"],
  ["/clases", "clases.ver"],
  ["/caja", "caja.ver"],
  ["/inventario", "inventario.ver"],
  ["/rutinas", "rutinas.ver"],
  ["/mensajes", "mensajes.ver"],
  ["/reportes", "reportes.ver"],
]

/** Primera pantalla que puede ver; null si su rol no tiene ningún módulo. */
export function pantallaInicial(u: ConPermisos): string | null {
  return PANTALLAS.find(([, p]) => puede(u, p))?.[0] ?? null
}
