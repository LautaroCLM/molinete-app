import { PageHeader } from "@/components/shared/page-header"
import { SinAcceso } from "@/components/shared/sin-acceso"
import { MensajesVista } from "@/features/mensajes/mensajes-vista"
import { getMensajes, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"

export const metadata = { title: "Mensajes" }
// Enviar manda las notificaciones y deja los emails saliendo después de responder: más tiempo que el estándar.
export const maxDuration = 60

export default async function MensajesPage() {
  const { usuario } = await getSesion()
  if (!puede(usuario, "mensajes.ver"))
    return (
      <>
        <PageHeader titulo="Mensajes" />
        <SinAcceso seccion="Mensajes" />
      </>
    )
  const datos = await getMensajes()
  return (
    <>
      <PageHeader titulo="Mensajes" descripcion="Avisos para tus socios: feriados, clases nuevas, cambios de horario." />
      <MensajesVista {...datos} edita={puede(usuario, "mensajes.editar")} />
    </>
  )
}
