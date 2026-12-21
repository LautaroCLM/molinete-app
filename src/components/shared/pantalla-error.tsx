"use client"

import { useEffect } from "react"
import { RotateCw } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { LogoMarca } from "@/components/layout/logo"
import { reportarError } from "@/lib/reportar-error"

/** Pantalla de error amable con "Reintentar"; muestra el código del error para buscarlo en los registros del servidor. */
export function PantallaError({ error, retry, inicio }: { error: unknown; retry: () => void; inicio?: { href: string; texto: string } }) {
  const codigo = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : ""

  useEffect(() => {
    console.error(error)
    reportarError(error)
  }, [error])

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center [--logo-hole:var(--background)]">
      <LogoMarca className="size-12" />
      <h1 className="font-display text-3xl font-semibold">Algo salió mal</h1>
      <p className="max-w-sm text-muted-foreground">No pudimos cargar esta pantalla. Puede ser un problema de conexión: probá de nuevo en un momento.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>
          <RotateCw className="size-4" /> Reintentar
        </Button>
        {inicio && (
          <Button variant="outline" asChild>
            <a href={inicio.href}>{inicio.texto}</a>
          </Button>
        )}
      </div>
      {codigo && <p className="text-xs text-muted-foreground">Código del error: {codigo}</p>}
    </div>
  )
}
