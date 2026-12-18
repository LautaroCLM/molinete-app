import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoTarjetas } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Rutinas" acciones={2} />
      <EsqueletoTarjetas />
    </EsqueletoCarga>
  )
}
