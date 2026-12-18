import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoPanel, EsqueletoTablero } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Asistencias" acciones={2} />
      <EsqueletoTablero />
      <EsqueletoPanel filas={8} />
    </EsqueletoCarga>
  )
}
