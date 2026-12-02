"use client"

import { PantallaError } from "@/components/shared/pantalla-error"

export default function ErrorSocio({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-svh flex-col">
      <PantallaError error={error} retry={retry} />
    </main>
  )
}
