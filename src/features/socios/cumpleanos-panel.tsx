import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Cake, MessageCircle } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/shared/page-header"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import type { getCumpleanos } from "@/lib/data"
import { enlaceWhatsApp, mensajeCumple, normalizarTelefono } from "@/lib/whatsapp"
import { cn } from "@/lib/utils"

type Cumple = Awaited<ReturnType<typeof getCumpleanos>>[number]

function cuando(c: Cumple) {
  if (c.dias === 0) return "Hoy"
  if (c.dias === 1) return "Mañana"
  return format(c.fecha, "EEE d/M", { locale: es })
}

/** Cumpleaños de hoy y de la semana, con saludo por WhatsApp para los de hoy. */
export function CumpleanosPanel({ cumples, gimnasio, className }: { cumples: Cumple[]; gimnasio: string; className?: string }) {
  const hoy = cumples.filter((c) => c.dias === 0).length
  return (
    <Panel
      className={className}
      titulo="Cumpleaños"
      descripcion={hoy ? `${hoy === 1 ? "Hoy cumple 1 socio" : `Hoy cumplen ${hoy} socios`}. Un saludo suma mucho.` : "Próximos 7 días"}
      contenidoClassName="px-2 pb-2"
    >
      <ul className="divide-y">
        {cumples.map((c) => {
          const s = c.socio
          const tel = c.dias === 0 ? normalizarTelefono(s.telefono) : null
          return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <SocioAvatar id={s.id} nombre={s.nombre} apellido={s.apellido} />
              <Link href={`/clientes/${s.id}`} className="min-w-0 flex-1 hover:underline">
                <p className="truncate text-sm font-semibold">
                  {s.nombre} {s.apellido}
                </p>
                <p className="truncate text-xs text-muted-foreground">Cumple {c.cumple}</p>
              </Link>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold first-letter:uppercase",
                  c.dias === 0 ? "bg-ok-soft text-ok" : "bg-muted text-muted-foreground",
                )}
              >
                {c.dias === 0 && <Cake className="size-3" aria-hidden />}
                {cuando(c)}
              </span>
              {c.dias === 0 &&
                (tel ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={enlaceWhatsApp(tel, mensajeCumple({ nombre: s.nombre.split(" ")[0], gimnasio }))} target="_blank" rel="noopener noreferrer">
                      <MessageCircle /> Saludar
                    </a>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled title="No tiene un celular cargado">
                    <MessageCircle /> Sin teléfono
                  </Button>
                ))}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
