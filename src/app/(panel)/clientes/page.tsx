import { AvisosCuotas } from "@/features/avisos/avisos-cuotas"
import { aAviso } from "@/features/avisos/a-aviso"
import Link from "next/link"
import { FileSpreadsheet, HeartHandshake, UserPlus } from "@/components/iconos"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { SociosTabla, type FiltroTabla } from "@/features/socios/socios-tabla"
import { MenuExportar } from "@/components/shared/menu-exportar"
import { exigirPermiso, getSocios, getUltimosAvisos } from "@/lib/data"
import { cuandoCuota } from "@/lib/whatsapp"
import { puede } from "@/lib/permissions"

export const metadata = { title: "Socios" }

const VALIDOS: FiltroTabla[] = ["nuevos", "todos", "activos", "por_vencer", "vencidos", "inactivos", "sin_apto"]

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const { filtro } = await searchParams
  const inicial = VALIDOS.includes(filtro as FiltroTabla) ? (filtro as FiltroTabla) : "todos"
  const socios = await getSocios("todos")
  const { usuario, gym } = await exigirPermiso("socios.ver")
  const ultimos = await getUltimosAvisos()
  // Al navegador va solo lo que usa la tabla; los avisos, solo de quienes tienen la cuota por vencer o vencida.
  const avisos = socios.map(aAviso)
  const filas = socios.map((s, i) => ({ ...avisos[i], dni: s.dni, activo: s.activo, ultimaAsistencia: s.ultimaAsistencia ?? null, congeladoDesde: s.congeladoDesde ?? null, congeladoHasta: s.congeladoHasta ?? null, altaQr: !!s.altaQr, aptoVence: s.aptoVence ?? null, planId: s.planId, fechaAlta: s.fechaAlta }))
  const paraAvisar = avisos.filter((a) => cuandoCuota({ estado: a.estado, dias: a.dias, vencimiento: a.vencimiento, planTipo: a.planTipo, clases: a.clases }))


  return (
    <>
      <PageHeader
        titulo="Socios"
        descripcion="Buscá, filtrá y gestioná a las personas que entrenan en el gimnasio."
        acciones={
          <>
            {puede(usuario, "socios.editar") && <AvisosCuotas socios={paraAvisar} ultimos={ultimos} />}
            {puede(usuario, "exportar") && (
              <MenuExportar
                tipo="socios"
                opciones={[
                  { label: "Todos", params: "filtro=todos" },
                  { label: "Activos", params: "filtro=activos" },
                  { label: "Por vencer", params: "filtro=por_vencer" },
                  { label: "Vencidos", params: "filtro=vencidos" },
                  { label: "Inactivos", params: "filtro=inactivos" },
                ]}
              />
            )}
            {puede(usuario, "socios.ver") && (
              <Button asChild size="lg" variant="outline">
                <Link href="/clientes/riesgo">
                  <HeartHandshake /> En riesgo
                </Link>
              </Button>
            )}
            {puede(usuario, "socios.importar") && (
              <Button asChild size="lg" variant="outline">
                <Link href="/clientes/importar">
                  <FileSpreadsheet /> Importar
                </Link>
              </Button>
            )}
            {puede(usuario, "socios.editar") && (
              <Button asChild size="lg">
                <Link href="/clientes/nuevo">
                  <UserPlus /> Nuevo socio
                </Link>
              </Button>
            )}
          </>
        }
      />
      <SociosTabla socios={filas} filtroInicial={inicial} exigirApto={gym.config.exigirApto} ultimos={ultimos} />
    </>
  )
}
