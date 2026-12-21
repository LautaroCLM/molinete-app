"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { Check, ChevronDown, ChevronRight, CircleHelp, Rocket } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/shared/page-header"
import type { PasoId } from "@/lib/data"
import { cn } from "@/lib/utils"

interface Paso {
  id: PasoId
  titulo: string
  detalle: string
  href: string
  accion: string
}

const ESENCIALES: Paso[] = [
  { id: "datos", titulo: "Completá los datos y el logo del gimnasio", detalle: "Teléfono, dirección y logo: se ven en el panel, en el cartel del QR y en la app de tus socios.", href: "/configuracion", accion: "Ir a Configuración" },
  { id: "planes", titulo: "Creá tus planes de cuota", detalle: "Mensual, por clase o paquetes, con su precio y duración. Son la base para cobrar.", href: "/configuracion/planes", accion: "Crear planes" },
  { id: "socios", titulo: "Cargá tus socios", detalle: "Uno por uno o todos juntos desde tu Excel: se reconocen los encabezados más comunes.", href: "/clientes/importar", accion: "Importar socios" },
  { id: "cobro", titulo: "Abrí la caja y cobrá la primera cuota", detalle: "Desde la ficha del socio o con F3. El vencimiento se calcula solo y queda en la caja del turno.", href: "/caja", accion: "Ir a Caja" },
  { id: "qr", titulo: "Que tus socios entren con el QR", detalle: "Imprimí el cartel y pegalo en la entrada: registran su llegada desde el celular y ven su cuota, rutina y clases en su app.", href: "/configuracion/qr", accion: "Ver el QR" },
]

const EXTRAS: Paso[] = [
  { id: "avisos", titulo: "Avisos de cuota", detalle: "Personalizá los mensajes de WhatsApp o activá el aviso automático por email.", href: "/configuracion", accion: "Configurar" },
  { id: "clases", titulo: "Clases con reserva", detalle: "Armá la grilla semanal con cupo; tus socios reservan desde su app y hay lista de espera.", href: "/clases/horarios", accion: "Cargar horarios" },
  { id: "rutinas", titulo: "Rutinas", detalle: "Armá rutinas con el catálogo de ejercicios y asignalas a tus socios.", href: "/rutinas", accion: "Crear una rutina" },
  { id: "productos", titulo: "Productos", detalle: "Bebidas y suplementos con stock; vendelos con F4.", href: "/inventario", accion: "Cargar productos" },
  { id: "descuentos", titulo: "Descuentos y promociones", detalle: "Porcentaje o monto fijo, con vigencia; recepción los elige al cobrar.", href: "/configuracion/descuentos", accion: "Crear un descuento" },
  { id: "mercadopago", titulo: "Mercado Pago", detalle: "Conectá tu cuenta para mandar links de pago y que tus socios paguen desde su app.", href: "/configuracion/mercadopago", accion: "Conectar" },
]

const clave = (gymId: string) => `molinete:primeros-pasos-oculto:${gymId}`
const EVENTO = "molinete:primeros-pasos"

/** Guía para gimnasios nuevos en Inicio (solo dueño). Se arma con lo que ya está hecho; se puede ocultar en este equipo. */
export function PrimerosPasos({ pasos, gymId }: { pasos: Record<PasoId, boolean>; gymId: string }) {
  const oculto = useSyncExternalStore(
    (avisar) => {
      window.addEventListener(EVENTO, avisar)
      window.addEventListener("storage", avisar)
      return () => {
        window.removeEventListener(EVENTO, avisar)
        window.removeEventListener("storage", avisar)
      }
    },
    () => localStorage.getItem(clave(gymId)) === "1",
    // En el servidor se asume visible: la guía es para gimnasios nuevos y así no salta el contenido al cargar.
    () => false,
  )

  const hechos = ESENCIALES.filter((p) => pasos[p.id]).length
  const extrasHechos = EXTRAS.filter((p) => pasos[p.id]).length
  if (oculto || (hechos === ESENCIALES.length && extrasHechos === EXTRAS.length)) return null

  const siguiente = ESENCIALES.find((p) => !pasos[p.id])
  const ocultar = () => {
    localStorage.setItem(clave(gymId), "1")
    window.dispatchEvent(new Event(EVENTO))
  }

  return (
    <Panel
      className="mb-6"
      titulo={
        <span className="flex items-center gap-2">
          <Rocket className="size-4 text-primary" aria-hidden />
          {siguiente ? "Primeros pasos" : "¡Ya está todo lo esencial!"}
        </span>
      }
      descripcion={
        siguiente
          ? `Dejá Molinete listo para usar: ${hechos} de ${ESENCIALES.length} pasos hechos.`
          : "Tu gimnasio ya funciona con Molinete. Abajo tenés más cosas para aprovecharlo."
      }
      accion={
        <Button variant="ghost" size="sm" onClick={ocultar}>
          Ocultar guía
        </Button>
      }
    >
      <div>
        <div
          className="mb-4 h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Avance de los primeros pasos"
          aria-valuemin={0}
          aria-valuemax={ESENCIALES.length}
          aria-valuenow={hechos}
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(hechos / ESENCIALES.length) * 100}%` }} />
        </div>

        {siguiente && (
          <ol className="grid gap-1">
            {ESENCIALES.map((p, i) => {
              const hecho = pasos[p.id]
              const actual = p.id === siguiente.id
              return (
                <li
                  key={p.id}
                  className={cn("flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border px-3", actual ? "border-primary/40 bg-primary/5 py-3" : "border-transparent py-1.5")}
                  aria-current={actual ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      hecho ? "border-primary bg-primary text-primary-foreground" : actual ? "border-primary text-primary" : "text-muted-foreground",
                    )}
                  >
                    {hecho ? <Check className="size-3.5" aria-label="Hecho" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1 basis-52">
                    <p className={cn("text-sm font-medium", hecho && "text-muted-foreground line-through decoration-muted-foreground/50")}>{p.titulo}</p>
                    {actual && <p className="mt-0.5 text-sm text-muted-foreground">{p.detalle}</p>}
                  </div>
                  {actual ? (
                    <Button asChild size="sm" className="ml-9 shrink-0 sm:ml-0">
                      <Link href={p.href}>
                        {p.accion} <ChevronRight />
                      </Link>
                    </Button>
                  ) : (
                    !hecho && (
                      <Link href={p.href} className="shrink-0 self-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                        Ir
                      </Link>
                    )
                  )}
                </li>
              )
            })}
          </ol>
        )}

        <details className="group mt-3" open={!siguiente}>
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            Para sacarle más jugo ({extrasHechos} de {EXTRAS.length})
          </summary>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {EXTRAS.map((p) => (
              <li key={p.id} className="flex flex-col rounded-lg border px-3 py-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {pasos[p.id] && <Check className="size-4 shrink-0 text-primary" aria-label="Hecho" />}
                  {p.titulo}
                </p>
                <p className="mt-0.5 flex-1 text-sm text-muted-foreground">{p.detalle}</p>
                {!pasos[p.id] && (
                  <Link href={p.href} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
                    {p.accion} <ChevronRight className="size-3.5" aria-hidden />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </details>

        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CircleHelp className="size-3.5 shrink-0" aria-hidden />
          ¿Dudas en alguna pantalla? Tocá el botón ? de arriba o apretá la tecla ?.
        </p>
      </div>
    </Panel>
  )
}
