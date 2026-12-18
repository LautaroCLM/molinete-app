import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoTabla } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Socios" acciones={4} />
      <EsqueletoTabla filas={10} columnas={5} />
    </EsqueletoCarga>
  )
}
