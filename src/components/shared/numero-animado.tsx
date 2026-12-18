"use client"

import { useEffect, useRef, useState } from "react"
import { num } from "@/lib/format"

/**
 * Número que sube desde 0 hasta su valor al aparecer (y entre valores si cambia), con frenado al final.
 * Los lectores de pantalla leen solo el valor final. Con "reducir movimiento" se muestra directo.
 */
export function NumeroAnimado({ valor, formato = num, duracion = 900 }: { valor: number; formato?: (n: number) => string; duracion?: number }) {
  const [mostrado, setMostrado] = useState(0)
  const desde = useRef(0)

  useEffect(() => {
    const inicio = desde.current
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const t0 = performance.now()
    let id = 0
    const paso = (t: number) => {
      const p = reducir ? 1 : Math.min(1, (t - t0) / duracion)
      // ease-out cúbico: arranca rápido y frena al llegar.
      const v = inicio + (valor - inicio) * (1 - Math.pow(1 - p, 3))
      desde.current = v
      setMostrado(v)
      if (p < 1) id = requestAnimationFrame(paso)
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
  }, [valor, duracion])

  const entero = Number.isInteger(valor)
  return (
    <>
      <span className="sr-only">{formato(valor)}</span>
      <span aria-hidden className="tabular-nums">
        {formato(entero ? Math.round(mostrado) : Math.round(mostrado * 10) / 10)}
      </span>
    </>
  )
}
