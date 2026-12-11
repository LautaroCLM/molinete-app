"use client"

import { useEffect, useState } from "react"
import { buscarSocios, socioParaAccion } from "@/lib/actions"
import type { SocioIndice } from "@/lib/data"

/**
 * Busca socios en el servidor mientras se escribe (espera 150 ms entre teclas).
 * Mientras llega la respuesta deja los resultados anteriores y avisa con `buscando`.
 */
export function useBuscarSocios(q: string, limite = 8) {
  const consulta = q.trim()
  const [ultima, setUltima] = useState<{ q: string; resultados: SocioIndice[] }>({ q: "", resultados: [] })

  useEffect(() => {
    if (!consulta) return
    let vigente = true
    const t = setTimeout(() => {
      buscarSocios(consulta, limite).then((resultados) => {
        if (vigente) setUltima({ q: consulta, resultados })
      })
    }, 150)
    return () => {
      vigente = false
      clearTimeout(t)
    }
  }, [consulta, limite])

  return {
    resultados: consulta ? ultima.resultados : [],
    buscando: !!consulta && ultima.q !== consulta,
  }
}

/** Datos de un socio puntual (cuando la llegada o el cobro se abren desde su ficha o desde Ctrl+K). */
export function useSocioInicial(id: string | undefined) {
  const [cargado, setCargado] = useState<{ id: string; socio: SocioIndice | null } | null>(null)

  useEffect(() => {
    if (!id) return
    let vigente = true
    socioParaAccion(id).then((socio) => {
      if (vigente) setCargado({ id, socio })
    })
    return () => {
      vigente = false
    }
  }, [id])

  return {
    socio: id && cargado?.id === id ? cargado.socio : null,
    cargando: !!id && cargado?.id !== id,
  }
}
