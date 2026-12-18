import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoPanel, EsqueletoPestanas, EsqueletoTablero } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Caja" />
      <EsqueletoPestanas cantidad={4} />
      <EsqueletoTablero />
      <EsqueletoPanel filas={6} />
    </EsqueletoCarga>
  )
}
