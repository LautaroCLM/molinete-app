import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoPestanas, EsqueletoTabla } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Inventario" acciones={2} />
      <EsqueletoPestanas cantidad={2} />
      <EsqueletoTabla filas={8} columnas={5} />
    </EsqueletoCarga>
  )
}
