import type { Metadata, Viewport } from "next"
import { getGimnasiosPublicos } from "@/lib/data"
import { ElegirGimnasio } from "./elegir-gimnasio"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Elegí tu gimnasio",
  robots: { index: false, follow: false },
}


// La app dibuja su fondo detrás de la barra de navegación de Android: así esa barra queda
// del color del tema (y no la pinta Chrome con otro color). La barra de abajo ya reserva ese espacio.
export const viewport: Viewport = { viewportFit: "cover" }

/**
 * Inicio de la app del socio (start_url del manifest). Si el celular conoce un solo gimnasio, entra
 * directo a su perfil antes de pintar (script del layout raíz, en splash-app.tsx); con varios o ninguno,
 * se elige (o se escanea el QR). Con `?elegir=1` (botón "Cambiar de gimnasio") siempre muestra la lista.
 */
export default async function InicioSocioPage() {
  const gimnasios = await getGimnasiosPublicos()
  return <ElegirGimnasio gimnasios={gimnasios} />
}
