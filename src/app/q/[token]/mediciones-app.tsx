"use client"

import { useCallback, useEffect, useState } from "react"
import { Ruler } from "@/components/iconos"
import { Mediciones } from "@/features/mediciones/mediciones"
import type { ResultadoMediciones, ResultadoSimple } from "@/lib/actions/qr"
import type { Medicion } from "@/lib/domain/mediciones"

export interface AccionesMediciones {
  cargar: () => Promise<ResultadoMediciones>
  guardar: (datos: unknown) => Promise<ResultadoSimple>
  borrar: (id: string) => Promise<ResultadoSimple>
}

/** "Tus mediciones" en la app del socio: ve las que cargó el gimnasio y carga o borra las suyas. */
export function MedicionesApp({ acciones }: { acciones: AccionesMediciones }) {
  const [lista, setLista] = useState<Medicion[] | null | "error">(null)

  const recargar = useCallback(async () => {
    const r = await acciones.cargar().catch(() => null)
    setLista(r?.ok ? r.mediciones : "error")
  }, [acciones])

  useEffect(() => {
    let vivo = true
    acciones
      .cargar()
      .then((r) => vivo && setLista(r.ok ? r.mediciones : "error"))
      .catch(() => vivo && setLista("error"))
    return () => {
      vivo = false
    }
    // Se carga una vez al abrir el perfil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (lista === "error") return null
  return (
    <section className="surface rounded-2xl border bg-card p-5" aria-busy={lista === null}>
      {/* Mismo encabezado con ícono que el resto de las secciones del perfil. */}
      <h2 className="flex items-center gap-2.5 font-semibold">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden>
          <Ruler className="size-4" />
        </span>
        Tus mediciones
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">Tu peso y tu altura: los que cargues vos y los que te tome el gimnasio.</p>
      <div className="mt-4">
        {lista === null ? (
          <div className="carga-brillo h-24 rounded-xl" />
        ) : (
          <Mediciones
            paraSocio
            mediciones={lista}
            puedeBorrar={(m) => m.origen === "socio"}
            onGuardar={async (d) => {
              const r = await acciones.guardar(d)
              if (r.ok) await recargar()
              return r
            }}
            onBorrar={async (id) => {
              const r = await acciones.borrar(id)
              if (r.ok) await recargar()
              return r
            }}
          />
        )}
      </div>
    </section>
  )
}
