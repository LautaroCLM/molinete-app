import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "@/components/iconos"
import { PageHeader } from "@/components/shared/page-header"
import { ImportarSocios } from "@/features/socios/importar-socios"
import { getPlanes, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"

export const metadata = { title: "Importar socios" }

export default async function ImportarSociosPage() {
  const { usuario } = await getSesion()
  if (!puede(usuario, "socios.importar")) redirect("/clientes")
  const planes = (await getPlanes()).filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre }))

  return (
    <>
      <Link href="/clientes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Socios
      </Link>
      <PageHeader titulo="Importar socios" descripcion="Cargá de una vez los socios que ya tenés en una planilla de Excel." />
      <ImportarSocios planes={planes} />
    </>
  )
}
