"use client"

import { useEffect, useRef } from "react"

/** Tira de días desplazable que arranca mostrando el día elegido (en celular "Hoy" queda fuera de vista). */
export function TiraDias({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current
    const activo = nav?.querySelector<HTMLElement>("[aria-current]")
    if (nav && activo) nav.scrollLeft = activo.offsetLeft - (nav.clientWidth - activo.offsetWidth) / 2 - nav.offsetLeft
  }, [])
  return (
    <nav ref={ref} aria-label="Día" className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
      {children}
    </nav>
  )
}
