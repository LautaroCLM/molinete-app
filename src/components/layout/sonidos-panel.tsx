"use client"

import { useEffect } from "react"
import { recienSonoEspecial, sonar } from "@/lib/sonidos"

const SONIDO_AVISO = { success: "exito", error: "error", warning: "aviso" } as const

/** Radix monta el contenido de diálogos y menús como hijo directo de <body> (o envuelto, en los menús). */
function esCapa(el: Element) {
  const dialogo = '[role="dialog"], [role="alertdialog"]'
  if (el.matches(dialogo) || el.querySelector(dialogo)) return "dialogo"
  if (el.matches('[role="menu"]') || el.querySelector('[role="menu"]')) return "menu"
  return null
}

/**
 * Sonidos de todo el panel, sin tocar cada pantalla: escucha los avisos (sonner), los diálogos y menús
 * que se abren y cierran (portales de Radix en <body>) y los clics de navegación y pestañas.
 * Montado solo en el layout del panel: la app del socio queda en silencio.
 */
export function SonidosPanel() {
  useEffect(() => {
    const obs = new MutationObserver((cambios) => {
      for (const m of cambios) {
        for (const nodo of m.addedNodes) {
          if (!(nodo instanceof HTMLElement)) continue
          const avisos = nodo.matches("[data-sonner-toast]") ? [nodo] : nodo.tagName === "OL" ? [...nodo.querySelectorAll<HTMLElement>("[data-sonner-toast]")] : []
          for (const aviso of avisos) {
            const tipo = aviso.dataset.type as keyof typeof SONIDO_AVISO | undefined
            if (tipo && SONIDO_AVISO[tipo] && !(tipo === "success" && recienSonoEspecial())) sonar(SONIDO_AVISO[tipo])
          }
          if (nodo.parentElement === document.body && esCapa(nodo)) sonar("abrir")
        }
        if (m.target === document.body) {
          for (const nodo of m.removedNodes) if (nodo instanceof HTMLElement && esCapa(nodo) === "dialogo") sonar("cerrar")
        }
      }
    })
    obs.observe(document.body, { childList: true, subtree: true })

    const alClic = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (!el) return
      const tab = el.closest('[role="tab"]')
      if (tab && tab.getAttribute("aria-selected") !== "true") return sonar("tic")
      const enlace = el.closest("nav a[href]")
      if (enlace && enlace.getAttribute("aria-current") !== "page") sonar("tic")
    }
    document.addEventListener("click", alClic, true)

    return () => {
      obs.disconnect()
      document.removeEventListener("click", alClic, true)
    }
  }, [])

  return null
}
