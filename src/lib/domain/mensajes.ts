/** Mensajes a socios: a quiénes llega cada público. Lo usan la vista previa del panel y el servidor al enviar. */
import type { EstadoCuota } from "@/types/domain"

export type PublicoMensaje = "activos" | "al_dia" | "vencidos" | "plan" | "elegidos"

/** Los públicos que se eligen en Mensajes ("elegidos" sale de la lista de Socios). */
export const PUBLICOS: { valor: Exclude<PublicoMensaje, "elegidos">; label: string; descripcion: string }[] = [
  { valor: "activos", label: "Todos los socios activos", descripcion: "Todos los que no están dados de baja." },
  { valor: "al_dia", label: "Con la cuota al día", descripcion: "Al día, por vencer o con clases disponibles." },
  { valor: "vencidos", label: "Con la cuota vencida", descripcion: "Vencidos o en los días de gracia." },
  { valor: "plan", label: "De un plan", descripcion: "Los activos que tienen ese plan." },
]

export interface SocioPublico {
  activo: boolean
  anonimizado?: boolean
  estado: EstadoCuota
  planId: string | null
}

const AL_DIA = new Set<EstadoCuota>(["al_dia", "por_vencer", "por_clase"])
const VENCIDOS = new Set<EstadoCuota>(["vencido", "en_gracia"])

export function correspondeA(s: SocioPublico, publico: PublicoMensaje, planId: string | null): boolean {
  if (!s.activo || s.anonimizado) return false
  switch (publico) {
    case "activos":
      return true
    case "al_dia":
      return AL_DIA.has(s.estado)
    case "vencidos":
      return VENCIDOS.has(s.estado)
    case "plan":
      return !!planId && s.planId === planId
    case "elegidos":
      return true
  }
}

/** Tope de emails por mensaje (igual que en la base): el resto lo ve en la app. */
export const MAX_EMAILS_MENSAJE = 300
