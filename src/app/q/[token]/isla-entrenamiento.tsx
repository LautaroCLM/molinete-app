"use client"

import { useEffect, useState } from "react"
import { ChevronUp, Trash2 } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import type { RutinaPerfil } from "@/lib/actions/qr"
import { descartarEntreno, duracionCorta, entrenoEnCurso, RUTINA_LIBRE_ID, rutinaLibre } from "./entrenamiento"

/**
 * Isla flotante con el entrenamiento minimizado: tiempo, ejercicio en curso, retomarlo o descartarlo.
 * Lee el borrador que el entrenamiento va guardando en el celular, así que sobrevive a cerrar la app.
 */
export function IslaEntrenamiento({
  gymId,
  socioId,
  rutinas,
  onAbrir,
}: {
  gymId: string
  socioId: string
  rutinas: RutinaPerfil[]
  onAbrir: (rutina: RutinaPerfil, diaIdx: number) => void
}) {
  const [enCurso, setEnCurso] = useState(() => (typeof window === "undefined" ? null : entrenoEnCurso(gymId, socioId)))
  const [ahora, setAhora] = useState(() => Date.now())
  const [confirmando, setConfirmando] = useState(false)

  useEffect(() => {
    if (!enCurso) return
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [enCurso])

  const rutina = enCurso ? (enCurso.rutinaId === RUTINA_LIBRE_ID ? rutinaLibre() : rutinas.find((r) => r.id === enCurso.rutinaId)) : undefined
  const diaIdx = rutina && enCurso ? rutina.dias.findIndex((d) => d.nombre === enCurso.diaNombre) : -1
  if (!enCurso || !rutina || diaIdx < 0) return null

  const abrir = () => onAbrir(rutina, diaIdx)

  return (
    <div className="isla-entra fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-3">
      <div role="region" aria-label="Entrenamiento en curso" className="mx-auto flex max-w-md items-center gap-3 rounded-[1.75rem] border bg-card/95 p-2 shadow-lg backdrop-blur">
        {confirmando ? (
          <>
            <p className="enter-fade flex-1 pl-3 text-sm font-medium">¿Descartar el entrenamiento? No se guarda.</p>
            <Button
              type="button"
              variant="destructive"
              className="h-11"
              onClick={() => {
                descartarEntreno(gymId, socioId)
                setEnCurso(null)
              }}
            >
              Descartar
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={() => setConfirmando(false)}>
              No
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="secondary" size="icon" className="size-12 shrink-0 rounded-full" aria-label="Volver al entrenamiento" onClick={abrir}>
              <ChevronUp className="size-6" />
            </Button>
            <button type="button" onClick={abrir} className="min-w-0 flex-1 text-left" aria-label="Volver al entrenamiento">
              <span className="flex items-center gap-2 font-semibold">
                <span className="size-2.5 shrink-0 rounded-full bg-ok motion-safe:animate-pulse" aria-hidden />
                Entrenamiento
                <span className="font-normal tabular-nums">{duracionCorta(Math.max(0, Math.floor((ahora - enCurso.inicio) / 1000)))}</span>
              </span>
              <span className="block truncate text-sm text-muted-foreground">{enCurso.actual ?? rutina.nombre}</span>
            </button>
            <Button type="button" variant="secondary" size="icon" className="size-12 shrink-0 rounded-full text-bad" aria-label="Descartar el entrenamiento" onClick={() => setConfirmando(true)}>
              <Trash2 className="size-5" />
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
