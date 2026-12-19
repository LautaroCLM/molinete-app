/** Bloques de Inicio que cada persona puede ocultar y ordenar (Personalizar inicio). */
export const SECCIONES_INICIO = [
  { id: "avisos", label: "Avisos", descripcion: "Cajas sin cerrar, stock bajo, socios en riesgo y altas por QR.", ancho: true },
  { id: "indicadores", label: "Indicadores", descripcion: "Ingresos, asistencias, socios y cuotas del día y del mes.", ancho: true },
  { id: "meta", label: "Meta del mes", descripcion: "Avance de la meta de ingresos y socios nuevos.", ancho: true },
  { id: "clases", label: "Clases de hoy", descripcion: "La próxima clase y el resto del día.", ancho: true },
  { id: "ahora", label: "Ahora en el gimnasio", descripcion: "Quiénes llegaron en la última hora y media.", ancho: false },
  { id: "llegadas", label: "Últimas llegadas", descripcion: "Las últimas llegadas registradas hoy.", ancho: false },
  { id: "ingresos", label: "Ingresos del mes", descripcion: "Gráfico de ingresos por día.", ancho: false },
  { id: "asistencias", label: "Asistencias por horario", descripcion: "Hoy contra el promedio de este mismo día.", ancho: false },
  { id: "tareas", label: "Tareas del equipo", descripcion: "Pendientes y recordatorios.", ancho: false },
  { id: "cumpleanos", label: "Cumpleaños", descripcion: "Socios que cumplen hoy y en los próximos días.", ancho: false },
  { id: "por_vencer", label: "Cuotas por vencer", descripcion: "Las que vencen en los próximos 7 días.", ancho: false },
  { id: "vencidas", label: "Cuotas vencidas", descripcion: "Incluye a quienes están en días de gracia.", ancho: false },
] as const

export type SeccionInicio = (typeof SECCIONES_INICIO)[number]["id"]
export interface PreferenciasInicio {
  orden: SeccionInicio[]
  ocultas: SeccionInicio[]
}

const IDS = SECCIONES_INICIO.map((s) => s.id) as SeccionInicio[]
const esSeccion = (x: unknown): x is SeccionInicio => typeof x === "string" && (IDS as string[]).includes(x)

/** Lo guardado → preferencias completas: secciones desconocidas afuera, las nuevas al final en su orden de fábrica. */
export function normalizarInicio(crudo: unknown): PreferenciasInicio {
  const p = (crudo && typeof crudo === "object" ? crudo : {}) as { orden?: unknown; ocultas?: unknown }
  const orden = Array.isArray(p.orden) ? [...new Set(p.orden.filter(esSeccion))] : []
  for (const id of IDS) if (!orden.includes(id)) orden.push(id)
  const ocultas = Array.isArray(p.ocultas) ? [...new Set(p.ocultas.filter(esSeccion))] : []
  return { orden, ocultas }
}
