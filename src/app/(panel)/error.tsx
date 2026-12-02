"use client"

import { PantallaError } from "@/components/shared/pantalla-error"

export default function ErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  return <PantallaError error={error} retry={retry} inicio={{ href: "/", texto: "Ir al inicio" }} />
}
