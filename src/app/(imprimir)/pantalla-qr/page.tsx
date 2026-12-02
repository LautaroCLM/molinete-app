import { getSesion } from "@/lib/data"
import { PantallaQRVista } from "./pantalla-qr-vista"

export const metadata = { title: "Pantalla del QR" }

/** Pantalla para una tablet o TV en la entrada: muestra el QR de ingreso, que cambia cada 30 segundos. */
export default async function PantallaQRPage() {
  const { gym } = await getSesion()
  return <PantallaQRVista gymNombre={gym.nombre} logoUrl={gym.logoUrl} />
}
