"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

// Fondo de cada tema (mismo valor que --background en globals.css).
const COLOR_BARRA = { light: "#f4f6f5", dark: "#0b100e" } as const

// Las barras del sistema (estado y navegación) siguen el tema elegido en la app,
// nunca el color del gimnasio: así se ven neutras, negras o blancas.
function ColorBarrasSistema() {
  const { resolvedTheme } = useTheme()
  const pathname = usePathname()
  useEffect(() => {
    if (!resolvedTheme) return
    const color = resolvedTheme === "light" ? COLOR_BARRA.light : COLOR_BARRA.dark
    const aplicar = () => {
      const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      if (metas.length === 0) {
        const meta = document.createElement("meta")
        meta.name = "theme-color"
        meta.content = color
        document.head.appendChild(meta)
      } else {
        metas.forEach((m) => {
          if (m.content !== color) m.content = color
        })
      }
    }
    aplicar()
    // Next vuelve a escribir estas metas al navegar o refrescar la página: se corrigen al instante.
    const obs = new MutationObserver(aplicar)
    obs.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content"] })
    return () => obs.disconnect()
  }, [resolvedTheme, pathname])
  return null
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="dark" disableTransitionOnChange>
      <ColorBarrasSistema />
      {children}
    </NextThemesProvider>
  )
}
