"use client"

import { useEffect } from "react"
import { reportarError } from "@/lib/reportar-error"

/** Último recurso si falla el layout raíz: documento propio, sin los estilos globales (por eso van en línea). */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
    reportarError(error)
  }, [error])

  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100svh", display: "grid", placeItems: "center", background: "#0b100e", color: "#e8efe9", fontFamily: "system-ui, sans-serif" }}>
        <title>Algo salió mal · Molinete</title>
        <main role="alert" style={{ maxWidth: 360, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>Algo salió mal</h1>
          <p style={{ margin: "0 0 20px", color: "#9fb0a6" }}>No pudimos cargar Molinete. Probá de nuevo en un momento.</p>
          <button
            onClick={() => retry()}
            style={{ minHeight: 44, padding: "0 20px", border: 0, borderRadius: 10, background: "#22c55e", color: "#06140b", fontWeight: 600, fontSize: 16, cursor: "pointer" }}
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  )
}
