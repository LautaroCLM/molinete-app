"use client"

import { useEffect, useRef, useState } from "react"
import { Bell, Megaphone, X } from "@/components/iconos"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { Novedad, ResultadoNovedades } from "@/lib/actions/qr"
import { fechaCorta } from "@/lib/format"
import { cn } from "@/lib/utils"
import { AvisosPush, type Push } from "./avisos-push"

const claveVisto = (socioId: string) => `molinete:novedades:${socioId}`
const CLAVE_CAMPANA = "molinete:campana-abierta"

export type Novedades = {
  mensajes: Novedad[]
  /** Mensajes que llegaron desde la última vez que el socio los leyó (más nuevo primero). */
  sinLeer: Novedad[]
  /** Desde qué fecha se marcan como "Nuevo" en el panel abierto. */
  resaltarDesde: string | null
  /** El socio ya abrió la campana alguna vez en este celular (deja de insistir con activar los avisos). */
  campanaVista: boolean
  abierto: boolean
  abrir: () => void
  cerrar: () => void
  marcarLeidas: () => void
}

/**
 * Mensajes del gimnasio (Novedades). Lo leído se recuerda en este celular: lo nuevo aparece en el inicio
 * (NovedadSinLeer) hasta que el socio lo cierra o abre la campana, donde está el historial.
 */
export function useNovedades(socioId: string | null, onCargar: () => Promise<ResultadoNovedades>): Novedades {
  const [datos, setDatos] = useState<{ socioId: string; mensajes: Novedad[]; leidoHasta: string | null; campanaVista: boolean } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [resaltarDesde, setResaltarDesde] = useState<string | null>(null)
  // La función llega nueva en cada render: se guarda aparte para cargar una sola vez por socio.
  const cargar = useRef(onCargar)
  useEffect(() => {
    cargar.current = onCargar
  })

  useEffect(() => {
    if (!socioId) return
    let vivo = true
    cargar.current().then((r) => {
      if (!vivo || !r.ok) return
      const ultimo = r.mensajes[0]?.fecha ?? null
      let leido: string | null = ultimo
      let campanaVista = true
      try {
        leido = localStorage.getItem(claveVisto(socioId))
        // Primera vez en este celular: lo que ya había se toma como leído (no se le muestra un aviso viejo).
        if (leido === null && ultimo) {
          localStorage.setItem(claveVisto(socioId), ultimo)
          leido = ultimo
        }
        campanaVista = localStorage.getItem(CLAVE_CAMPANA) !== null
      } catch {
        // Sin almacenamiento (modo privado): todo se ve como leído.
      }
      setDatos({ socioId, mensajes: r.mensajes, leidoHasta: leido, campanaVista })
    })
    return () => {
      vivo = false
    }
  }, [socioId])

  const vigentes = datos && datos.socioId === socioId ? datos : null
  const mensajes = vigentes?.mensajes ?? []
  const leidoHasta = vigentes?.leidoHasta ?? null
  const sinLeer = leidoHasta === null ? [] : mensajes.filter((m) => m.fecha > leidoHasta)

  function marcarLeidas() {
    const ultimo = mensajes[0]?.fecha
    if (!vigentes || !ultimo) return
    try {
      localStorage.setItem(claveVisto(vigentes.socioId), ultimo)
    } catch {
      // Sin almacenamiento: queda leído hasta cerrar la app.
    }
    setDatos({ ...vigentes, leidoHasta: ultimo })
  }

  function abrir() {
    setResaltarDesde(leidoHasta)
    marcarLeidas()
    if (vigentes && !vigentes.campanaVista) {
      try {
        localStorage.setItem(CLAVE_CAMPANA, "1")
      } catch {}
      setDatos((d) => (d ? { ...d, campanaVista: true } : d))
    }
    setAbierto(true)
  }

  return {
    mensajes,
    sinLeer,
    resaltarDesde,
    campanaVista: vigentes?.campanaVista ?? true,
    abierto,
    abrir,
    cerrar: () => setAbierto(false),
    marcarLeidas,
  }
}

/** Pastilla de la campana (a la izquierda del menú) y su panel: mensajes del gimnasio y avisos en este celular. */
export function CampanaSocio({ novedades, push }: { novedades: Novedades; push: Push }) {
  const faltanAvisos = !novedades.campanaVista && (push.estado === "apagado" || push.estado === "ios_instalar")
  const punto = novedades.sinLeer.length > 0 || faltanAvisos
  const etiqueta = novedades.sinLeer.length > 0 ? `Novedades: ${novedades.sinLeer.length} sin leer` : "Novedades y avisos"
  const nuevo = (m: Novedad) => novedades.resaltarDesde !== null && m.fecha > novedades.resaltarDesde

  return (
    <>
      <button
        type="button"
        onClick={novedades.abrir}
        aria-label={etiqueta}
        aria-expanded={novedades.abierto}
        className="barra-pastilla surface pointer-events-auto relative grid size-11 shrink-0 place-items-center rounded-full border bg-card text-foreground hover:bg-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-95"
      >
        <Bell className="size-5" />
        {punto && <span aria-hidden className="absolute top-2 right-2.5 size-2.5 rounded-full bg-primary ring-2 ring-card" />}
      </button>

      <Sheet open={novedades.abierto} onOpenChange={(v) => (v ? novedades.abrir() : novedades.cerrar())}>
        <SheetContent side="right" className="w-[min(22rem,90vw)] gap-0 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          <SheetHeader className="pt-[max(1rem,env(safe-area-inset-top))]">
            <SheetTitle>Novedades</SheetTitle>
            <SheetDescription>Mensajes de tu gimnasio.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-6 px-4 pb-6">
            {novedades.mensajes.length === 0 ? (
              <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Tu gimnasio todavía no mandó mensajes.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {novedades.mensajes.map((m) => (
                  <li key={m.id} className="py-3 first:pt-0">
                    <Mensaje m={m} nuevo={nuevo(m)} />
                  </li>
                ))}
              </ul>
            )}
            <AvisosPush push={push} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** En el inicio: el último mensaje sin leer, hasta que el socio lo cierra o lo ve en la campana. */
export function NovedadSinLeer({ novedades }: { novedades: Novedades }) {
  const [ultimo, ...otros] = novedades.sinLeer
  if (!ultimo) return null
  return (
    <section aria-labelledby="novedad-sin-leer" className="enter-fade surface rounded-2xl border bg-card p-4 pr-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="novedad-sin-leer" className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-primary uppercase">
          <Megaphone className="size-4" aria-hidden /> Mensaje de tu gimnasio
        </h2>
        <button
          type="button"
          onClick={novedades.marcarLeidas}
          aria-label="Marcar como leído"
          className="-my-2 grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="pr-2">
        <Mensaje m={ultimo} destacado />
        {otros.length > 0 && (
          <button type="button" onClick={novedades.abrir} className="-mb-2 mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary">
            Ver {otros.length === 1 ? "1 mensaje más" : `${otros.length} mensajes más`}
          </button>
        )}
      </div>
    </section>
  )
}

function Mensaje({ m, nuevo, destacado }: { m: Novedad; nuevo?: boolean; destacado?: boolean }) {
  return (
    <article className={destacado ? "mt-2" : undefined}>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={cn("font-semibold break-words", destacado && "text-lg leading-snug")}>{m.titulo}</span>
        {nuevo && <span className="rounded-full bg-primary px-2 py-0.5 text-[0.7rem] font-semibold text-primary-foreground">Nuevo</span>}
      </p>
      <p className="mt-1 text-sm whitespace-pre-line break-words text-muted-foreground">{m.cuerpo}</p>
      <p className="mt-1.5 text-xs text-muted-foreground">
        <time dateTime={m.fecha}>{fechaCorta(m.fecha)}</time>
      </p>
    </article>
  )
}
