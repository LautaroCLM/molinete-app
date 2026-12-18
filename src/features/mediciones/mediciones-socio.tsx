"use client"

import { Panel } from "@/components/shared/page-header"
import { usePanel } from "@/components/layout/panel-context"
import { borrarMedicion, guardarMedicion } from "@/lib/actions"
import type { Medicion } from "@/lib/domain/mediciones"
import { Mediciones } from "./mediciones"

/** Mediciones en la ficha del socio: las carga el personal; las borra quien la cargó o el dueño. */
export function MedicionesSocio({ socioId, mediciones }: { socioId: string; mediciones: (Medicion & { cargadaPorId: string | null })[] }) {
  const { usuario, puede } = usePanel()
  // Las mediciones son parte de Rutinas: cargarlas o borrarlas pide permiso de editar.
  const edita = puede("rutinas.editar")
  return (
    <Panel titulo="Mediciones" descripcion="Peso, % de grasa y perímetros. El socio también las ve y puede cargarlas desde su app.">
      <Mediciones
        mediciones={mediciones}
        onGuardar={(datos) => guardarMedicion(socioId, datos)}
        onBorrar={borrarMedicion}
        puedeBorrar={(m) => edita && (usuario.rol === "dueno" || mediciones.find((x) => x.id === m.id)?.cargadaPorId === usuario.id)}
        soloVer={!edita}
      />
    </Panel>
  )
}
