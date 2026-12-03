import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { HorariosClases } from "@/features/clases/horarios-clases"
import { getHorariosClases, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"

export const metadata = { title: "Horarios de clases" }

export default async function HorariosPage() {
  const { usuario } = await getSesion()
  if (!puede(usuario.rol, "configuracion.ver")) redirect("/clases")
  const horarios = await getHorariosClases()
  return (
    <>
      <Link href="/clases" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clases
      </Link>
      <PageHeader titulo="Horarios de clases" descripcion="La grilla semanal. Cada horario se repite todas las semanas; los socios reservan para los próximos 7 días." />
      <HorariosClases horarios={horarios} />
    </>
  )
}
