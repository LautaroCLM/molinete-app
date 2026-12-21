"use client"

import { Printer } from "@/components/iconos"
import { Button } from "@/components/ui/button"

export function BotonImprimir() {
  return (
    <Button size="lg" onClick={() => window.print()}>
      <Printer /> Imprimir
    </Button>
  )
}
