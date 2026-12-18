import { EsqueletoCarga, EsqueletoFormulario } from "@/components/shared/esqueletos"

/** Dentro del layout de Configuración: el título y el menú lateral ya se ven; esto ocupa el contenido. */
export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoFormulario secciones={3} />
    </EsqueletoCarga>
  )
}
