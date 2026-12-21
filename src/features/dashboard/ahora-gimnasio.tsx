import Link from "next/link"
import { TriangleAlert } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/shared/page-header"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { hace } from "@/lib/format"
import type { AsistenciaDetalle } from "@/lib/data"

/** Minutos que se cuenta a alguien "adentro" después de llegar (no se registra la salida). */
export const MINUTOS_ADENTRO = 90
const MAX_LISTA = 8
const MAX_LISTA_ANCHO = 12

/** Quiénes llegaron en la última hora y media: los que probablemente están entrenando. Primero, los que deben la cuota. */
export function AhoraEnGimnasio({ llegadas, ancho = false }: { llegadas: AsistenciaDetalle[]; /** Ocupa todo el ancho: la lista va en columnas. */ ancho?: boolean }) {
  // Una persona por socio (si registró dos veces la llegada, cuenta la última).
  const vistos = new Set<string>()
  const adentro = llegadas.filter((a) => !vistos.has(a.socioId) && vistos.add(a.socioId))
  const debe = (a: AsistenciaDetalle) => a.socio.estado.estado === "vencido" || a.socio.estado.estado === "en_gracia"
  const deben = adentro.filter(debe).length
  const orden = [...adentro.filter(debe), ...adentro.filter((a) => !debe(a))]
  const max = ancho ? MAX_LISTA_ANCHO : MAX_LISTA

  return (
    <Panel
      titulo="Ahora en el gimnasio"
      descripcion="Llegaron en la última hora y media"
      accion={
        <Button asChild variant="ghost" size="sm">
          <Link href="/asistencias">Ver llegadas</Link>
        </Button>
      }
      className="h-full"
      contenidoClassName="px-5 pb-4"
    >
      <div className="mb-3 flex items-end gap-3">
        <span className="num-display text-[2.5rem] leading-none">{adentro.length}</span>
        <span className="pb-1 text-sm text-muted-foreground">{adentro.length === 1 ? "persona" : "personas"}</span>
      </div>
      {deben > 0 && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          {deben === 1 ? "1 tiene la cuota vencida" : `${deben} tienen la cuota vencida`}
        </p>
      )}
      {adentro.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">No llegó nadie en la última hora y media.</p>
      ) : (
        <ul className={ancho ? "grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3 [&>li]:border-b" : "-mx-2 divide-y"}>
          {orden.slice(0, max).map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-2 py-2">
              <SocioAvatar id={a.socio.id} className="size-7 text-[0.65rem]" />
              <span className="min-w-0 flex-1">
                <Link href={`/clientes/${a.socio.id}`} className="block truncate text-sm font-medium hover:underline">
                  {a.socio.nombre} {a.socio.apellido}
                </Link>
                <span className="block text-xs text-muted-foreground">Llegó {hace(a.fecha)}</span>
              </span>
              <EstadoBadge estado={a.socio.estado.estado} />
            </li>
          ))}
        </ul>
      )}
      {adentro.length > max && (
        <Link href="/asistencias" className="mt-2 block text-center text-sm text-muted-foreground hover:text-foreground">
          y {adentro.length - max} más
        </Link>
      )}
    </Panel>
  )
}
