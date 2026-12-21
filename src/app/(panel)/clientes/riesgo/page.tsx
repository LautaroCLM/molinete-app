import Link from "next/link"
import { ArrowLeft } from "@/components/iconos"
import { PageHeader } from "@/components/shared/page-header"
import { Tablero, Indicador } from "@/components/shared/tablero"
import { SociosRiesgo } from "@/features/riesgo/socios-riesgo"
import { exigirPermiso, getSociosEnRiesgo } from "@/lib/data"
import { num } from "@/lib/format"

export const metadata = { title: "Socios en riesgo" }

export default async function SociosRiesgoPage() {
  await exigirPermiso("socios.ver")
  const r = await getSociosEnRiesgo()
  const porcentaje = r.contactados30 ? Math.round((r.volvieron30 / r.contactados30) * 100) : null

  return (
    <>
      <Link href="/clientes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Socios
      </Link>
      <PageHeader
        titulo="Socios en riesgo"
        descripcion={`Quienes no renovaron, no vienen hace ${r.diasInactividad} días o más, vienen mucho menos que antes o se anotaron y no arrancaron. Un mensaje a tiempo puede evitar una baja.`}
      />
      <Tablero className="mb-6 sm:grid-cols-3">
        <Indicador etiqueta="Para contactar" valor={num(r.pendientes.length)} tono={r.pendientes.length ? "warn" : undefined} />
        <Indicador etiqueta="Contactados" valor={num(r.contactados30)} detalle="Últimos 30 días" />
        <Indicador
          etiqueta="Volvieron a venir"
          valor={num(r.volvieron30)}
          tono={r.volvieron30 ? "ok" : undefined}
          detalle={porcentaje === null ? "De los contactados en 30 días" : `${porcentaje}% de los contactados`}
        />
      </Tablero>
      <SociosRiesgo pendientes={r.pendientes} contactados={r.contactados} />
    </>
  )
}
