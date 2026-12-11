import "server-only"
/** Datos: asistencias. */
import { startOfDay } from "date-fns"
import { db, todas, chequear, usuariosPorId } from "./base"
import { sedeFiltro } from "./config"
import { getSociosBase } from "./socios"

// ---------- Asistencias ----------
export async function getAsistencias(opciones: { desde?: Date; hasta?: Date; limite?: number; completo?: boolean } = {}) {
  const sb = await db()
  const desde = opciones.desde ?? startOfDay(new Date())
  const sede = await sedeFiltro()
  const pedir = () => {
    let q = sb.from("asistencias").select("*").gte("fecha", desde.toISOString()).order("fecha", { ascending: false })
    if (sede) q = q.eq("sede_id", sede)
    return opciones.hasta ? q.lte("fecha", opciones.hasta.toISOString()) : q
  }
  const filasP = opciones.completo ? todas((d, h) => pedir().range(d, h)) : pedir().limit(opciones.limite ?? 500).then(chequear)
  const [filas, socios, usuarios] = await Promise.all([filasP, getSociosBase(), usuariosPorId()])
  const socioDe = new Map(socios.map((s) => [s.id, s]))
  return filas
    .filter((a) => socioDe.has(a.socio_id))
    .map((a) => ({
      id: a.id,
      socioId: a.socio_id,
      fecha: a.fecha,
      origen: a.origen as "recepcion" | "qr",
      usuarioId: a.usuario_id,
      socio: socioDe.get(a.socio_id)!,
      usuario: a.usuario_id ? usuarios.get(a.usuario_id) : undefined,
    }))
}

export type AsistenciaDetalle = Awaited<ReturnType<typeof getAsistencias>>[number]

export async function contarAsistencias(desde: Date, hasta?: Date) {
  const sb = await db()
  let q = sb.from("asistencias").select("id", { count: "exact", head: true }).gte("fecha", desde.toISOString())
  const sede = await sedeFiltro()
  if (sede) q = q.eq("sede_id", sede)
  if (hasta) q = q.lte("fecha", hasta.toISOString())
  const { count, error } = await q
  if (error) throw error
  return count ?? 0
}
