import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoPanel } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado acciones={0} />
      <EsqueletoPanel filas={8} />
    </EsqueletoCarga>
  )
}
