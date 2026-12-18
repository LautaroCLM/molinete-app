import { cookies } from "next/headers"
import { AvisoActualizacion } from "@/components/layout/aviso-actualizacion"
import { Sidebar } from "@/components/layout/sidebar"
import { SonidosPanel } from "@/components/layout/sonidos-panel"
import { Header } from "@/components/layout/header"
import { EstadoConexion } from "@/components/layout/estado-conexion"
import { PanelProvider } from "@/components/layout/panel-context"
import { BusquedaProvider } from "@/components/layout/command-search"
import { LlegadaDialog } from "@/features/asistencias/llegada-dialog"
import { CobroDialog } from "@/features/cobros/cobro-dialog"
import { VentaDialog } from "@/features/inventario/venta-dialog"
import { COOKIE_ORDEN_MENU, COOKIE_PALETA, COOKIE_TAMANO, escalaDe, ordenMenuValido, paletaValida, tamanoValido } from "@/lib/preferencias"
import { OrdenMenuProvider } from "@/components/layout/orden-menu"
import { getCajaAbierta, getDescuentos, getPlanes, getProductos, getSedes, getSesion, ponerPreciosAlDia } from "@/lib/data"

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await getSesion()
  const galletas = await cookies()
  const menuCompacto = galletas.get("menu-compacto")?.value === "1" // ver Sidebar
  const tamano = tamanoValido(galletas.get(COOKIE_TAMANO)?.value)
  const ordenMenu = ordenMenuValido(galletas.get(COOKIE_ORDEN_MENU)?.value)
  const paleta = paletaValida(galletas.get(COOKIE_PALETA)?.value)
  await ponerPreciosAlDia() // aumentos programados para hoy, antes de leer planes y productos
  const [planes, productos, caja, sedes, descuentos] = await Promise.all([
    getPlanes(),
    getProductos(),
    getCajaAbierta(sesion.usuario.id),
    getSedes(),
    getDescuentos(),
  ])

  return (
    <PanelProvider
      usuario={sesion.usuario}
      gym={sesion.gym}
      planes={planes}
      descuentos={descuentos}
      productos={productos}
      cajaAbierta={!!caja}
      cajaId={caja?.caja.id ?? null}
      sedes={sedes}
    >
      <OrdenMenuProvider inicial={ordenMenu}>
      <BusquedaProvider>
        {/* Tamaño de interfaz (Preferencias): escala los rem de todo el panel desde el primer render */}
        {tamano !== "normal" && <style>{`html{font-size:${escalaDe(tamano)}%}`}</style>}
        {/* data-paleta: color del modo oscuro elegido en Preferencias (ver globals.css) */}
        <div className="flex min-h-svh" data-paleta={paleta}>
          <Sidebar compactoInicial={menuCompacto} />
          <SonidosPanel />
          <div className="flex min-w-0 flex-1 flex-col">
            <Header />
            <EstadoConexion />
            <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
          </div>
        </div>
        <AvisoActualizacion />
        <LlegadaDialog />
        <CobroDialog />
        <VentaDialog />
      </BusquedaProvider>
      </OrdenMenuProvider>
    </PanelProvider>
  )
}
