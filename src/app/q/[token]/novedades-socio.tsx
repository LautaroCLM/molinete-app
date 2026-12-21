"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, Megaphone } from "@/components/iconos"
import type { Novedad, ResultadoNovedades } from "@/lib/actions/qr"
import { fechaCorta } from "@/lib/format"
import { cn } from "@/lib/utils"

const claveVisto = (socioId: string) => `molinete:novedades:${socioId}`

/**
 * Novedades del gimnasio en el inicio del socio: el último mensaje a la vista y los anteriores plegados.
 * "Nuevo" marca lo que llegó desde la última vez que abrió la app (se recuerda en este celular).
 */
export function NovedadesSocio({ socioId, onCargar }: { socioId: string; onCargar: () => Promise<ResultadoNovedades> }) {
  const [mensajes, setMensajes] = useState<Novedad[] | null>(null)
  const [vistoHasta, setVistoHasta] = useState<string | null>(null)
  const [verTodas, setVerTodas] = useState(false)
  // La función llega nueva en cada render del perfil: se guarda aparte para cargar una sola vez por socio.
  const cargar = useRef(onCargar)
  useEffect(() => {
    cargar.current = onCargar
  })

  useEffect(() => {
    let vivo = true
    cargar.current().then((r) => {
      if (!vivo || !r.ok) return
      let visto: string | null = null
      try {
        visto = localStorage.getItem(claveVisto(socioId))
        if (r.mensajes[0]) localStorage.setItem(claveVisto(socioId), r.mensajes[0].fecha)
      } catch {
        // Sin almacenamiento (modo privado): todo se ve como leído.
      }
      setVistoHasta(visto)
      setMensajes(r.mensajes)
    })
    return () => {
      vivo = false
    }
  }, [socioId])

  if (!mensajes?.length) return null
  const nuevo = (m: Novedad) => vistoHasta !== null && m.fecha > vistoHasta
  const [ultimo, ...anteriores] = mensajes

  return (
    <section aria-labelledby="novedades" className="enter-fade surface rounded-2xl border bg-card p-5">
      <h2 id="novedades" className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-primary uppercase">
        <Megaphone className="size-4" aria-hidden /> Novedades
      </h2>
      <Mensaje m={ultimo} nuevo={nuevo(ultimo)} />
      {anteriores.length > 0 && (
        <>
          {verTodas && (
            <ul className="mt-3 flex flex-col divide-y border-t">
              {anteriores.map((m) => (
                <li key={m.id} className="py-3">
                  <Mensaje m={m} nuevo={nuevo(m)} chico />
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            aria-expanded={verTodas}
            onClick={() => setVerTodas((v) => !v)}
            className="-mb-2 mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={cn("size-4 transition-transform duration-200 ease-(--ease-out)", verTodas && "rotate-180")} aria-hidden />
            {verTodas ? "Ocultar anteriores" : `Ver anteriores (${anteriores.length})`}
          </button>
        </>
      )}
    </section>
  )
}

function Mensaje({ m, nuevo, chico }: { m: Novedad; nuevo: boolean; chico?: boolean }) {
  return (
    <article className={chico ? undefined : "mt-2"}>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={cn("font-semibold break-words", !chico && "text-lg leading-snug")}>{m.titulo}</span>
        {nuevo && <span className="rounded-full bg-primary px-2 py-0.5 text-[0.7rem] font-semibold text-primary-foreground">Nuevo</span>}
      </p>
      <p className="mt-1 text-sm whitespace-pre-line break-words text-muted-foreground">{m.cuerpo}</p>
      <p className="mt-1.5 text-xs text-muted-foreground">
        <time dateTime={m.fecha}>{fechaCorta(m.fecha)}</time>
      </p>
    </article>
  )
}
