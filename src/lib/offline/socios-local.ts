/**
 * Recepción sin conexión: arma el estado de cada socio a partir de la copia guardada en la computadora,
 * con las mismas reglas que el servidor (calcularEstado), y le suma las llegadas que todavía no se enviaron.
 * Sin dependencias del navegador: se prueba en cola/socios-local.test.ts.
 */
import { parseISO, startOfDay } from "date-fns"
import { calcularEstado } from "@/lib/domain/cuota"
import { ordenarBusqueda } from "@/lib/domain/busqueda-socios"
import type { IndiceOffline, SocioIndice, SocioOffline } from "@/lib/data"

/** Llegada registrada en esta computadora que todavía no llegó al servidor. */
export interface LlegadaLocal {
  socioId: string
  /** Hora real de la llegada (ISO). */
  fecha: string
  /** Sede en la que se registró (la elegida en ese momento). */
  sedeId?: string
}

/** Aplica a un socio las llegadas sin enviar: última asistencia y, en planes por paquete, una clase menos por llegada. */
function conLlegadas(s: SocioOffline, llegadas: LlegadaLocal[], tipoPlan: string | undefined): SocioOffline {
  if (!llegadas.length) return s
  let ultima = s.ultimaAsistencia
  let clases = s.clasesRestantes
  for (const l of llegadas) {
    if (!ultima || l.fecha > ultima) ultima = l.fecha
    if (tipoPlan === "paquete" && (clases ?? 0) > 0) clases = (clases ?? 0) - 1
  }
  return { ...s, ultimaAsistencia: ultima, clasesRestantes: clases }
}

/** Socios listos para buscar y mostrar (mismo formato que la búsqueda del servidor). */
export function armarSocios(indice: IndiceOffline, llegadas: LlegadaLocal[] = [], ahora: Date = new Date()): SocioIndice[] {
  const planDe = new Map(indice.planes.map((p) => [p.id, p]))
  const llegadasDe = new Map<string, LlegadaLocal[]>()
  for (const l of llegadas) llegadasDe.set(l.socioId, [...(llegadasDe.get(l.socioId) ?? []), l])
  const hoy = startOfDay(ahora)

  return indice.socios.map((original) => {
    const plan = planDe.get(original.planId)
    const s = conLlegadas(original, llegadasDe.get(original.id) ?? [], plan?.tipo)
    const estado = calcularEstado(s, plan, { diasGracia: indice.diasGracia }, ahora)
    return {
      id: s.id,
      nombre: s.nombre,
      apellido: s.apellido,
      dni: s.dni,
      plan: plan?.nombre ?? "Sin plan",
      planId: s.planId,
      planTipo: plan?.tipo,
      precioPlan: plan?.precio ?? 0,
      estado: estado.estado,
      resumen: estado.resumen,
      dias: estado.dias,
      vinoHoy: !!s.ultimaAsistencia && parseISO(s.ultimaAsistencia) >= hoy,
      vencimiento: s.vencimiento,
      descuentoId: s.descuentoId,
    }
  })
}

/** Búsqueda en la copia, con el mismo orden que la del servidor. */
export function buscarEnSocios(socios: SocioIndice[], consulta: string, limite = 8): SocioIndice[] {
  return ordenarBusqueda(socios, consulta.trim().slice(0, 60), limite)
}

/** Actualiza en la copia la última llegada de un socio (tras registrarla con conexión), sin esperar a la próxima descarga. */
export function anotarLlegada(indice: IndiceOffline, llegada: LlegadaLocal): IndiceOffline {
  return {
    ...indice,
    socios: indice.socios.map((s) => {
      if (s.id !== llegada.socioId) return s
      const plan = indice.planes.find((p) => p.id === s.planId)
      return conLlegadas(s, [llegada], plan?.tipo)
    }),
  }
}

/** Lo que cambia en el socio al cobrarle (mismas reglas que la función cobrar de la base). */
export interface EfectoCobro {
  socioId: string
  planId: string
  /** Hasta cuándo queda paga la cuota (planes con vencimiento); null en paquetes y clases sueltas. */
  vencimiento: string | null
  /** Clases que suma un paquete. */
  clases: number | null
}

/** Refleja un cobro en la copia, para que la recepción lo vea al día aunque no haya conexión. */
export function anotarCobro(indice: IndiceOffline, efecto: EfectoCobro): IndiceOffline {
  const tipo = indice.planes.find((p) => p.id === efecto.planId)?.tipo
  return {
    ...indice,
    socios: indice.socios.map((s) =>
      s.id !== efecto.socioId
        ? s
        : {
            ...s,
            planId: efecto.planId,
            activo: true,
            vencimiento: tipo === "por_clase" || tipo === "paquete" ? null : efecto.vencimiento,
            clasesRestantes: tipo === "paquete" ? (s.clasesRestantes ?? 0) + (efecto.clases ?? 0) : null,
          },
    ),
  }
}
