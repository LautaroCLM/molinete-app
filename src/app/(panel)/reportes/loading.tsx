import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoGrafico, EsqueletoPanel, EsqueletoTablero } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Reportes" />
      <EsqueletoTablero />
      <div className="grid gap-6 xl:grid-cols-2">
        <EsqueletoGrafico />
        <EsqueletoGrafico />
      </div>
      <EsqueletoPanel filas={5} avatar={false} />
    </EsqueletoCarga>
  )
}
