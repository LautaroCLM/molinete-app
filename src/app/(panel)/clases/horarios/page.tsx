import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft } from "@/components/iconos"
import { PageHeader } from "@/components/shared/page-header"
import { HorariosClases } from "@/features/clases/horarios-clases"
import { getHorariosClases, getSesion, getUsuarios } from "@/lib/data"
import { puede } from "@/lib/permissions"

export const metadata = { title: "Horarios de clases" }

export default async function HorariosPage() {
  const { usuario } = await getSesion()
  if (!puede(usuario, "configuracion.ver")) redirect("/clases")
  const [horarios, usuarios] = await Promise.all([getHorariosClases(), getUsuarios()])
  // Pueden estar a cargo quienes pueden editar Clases (el dueño incluido): los activos, más los inactivos que
  // todavía tengan clases asignadas (para no perder el dato al editar).
  const profesores = usuarios
    .filter((u) => puede(u, "clases.editar") && (u.activo || horarios.some((h) => h.profesorId === u.id)))
    .map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim(), rol: u.rolNombre }))
  return (
    <>
      <Link href="/clases" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clases
      </Link>
      <PageHeader titulo="Horarios de clases" descripcion="La grilla semanal. Cada horario se repite todas las semanas; los socios reservan para los próximos 7 días." />
      <HorariosClases horarios={horarios} profesores={profesores} />
    </>
  )
}
