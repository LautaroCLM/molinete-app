import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoGrafico, EsqueletoPanel, EsqueletoTablero } from "@/components/shared/esqueletos"

/** Inicio (y respaldo para cualquier pantalla del panel sin esqueleto propio). */
export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado />
      <EsqueletoTablero celdas={6} className="sm:grid-cols-3" />
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <EsqueletoGrafico />
        <EsqueletoGrafico />
      </div>
      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <EsqueletoPanel filas={4} avatar={false} />
        <EsqueletoPanel filas={4} />
        <EsqueletoPanel filas={4} />
      </div>
    </EsqueletoCarga>
  )
}
