import { MensajesWhatsApp } from "@/features/configuracion/mensajes-whatsapp"
import { LogoGimnasio } from "@/features/configuracion/logo-gimnasio"
import { MarcaAppSocio } from "@/features/configuracion/marca-app-socio"
import { ComunidadConfig } from "@/features/configuracion/comunidad-config"
import { GimnasioForm } from "@/features/configuracion/gimnasio-form"
import { AvisosEmail } from "@/features/configuracion/avisos-email"
import { getAvisosEmail, getSesion } from "@/lib/data"

export const metadata = { title: "Configuración" }

export default async function ConfigGimnasioPage() {
  const [{ gym }, avisos] = await Promise.all([getSesion(), getAvisosEmail()])
  return (
    <div className="flex flex-col gap-6">
      <LogoGimnasio gym={gym} />
      <MarcaAppSocio gym={gym} />
      <ComunidadConfig activa={gym.comunidadActiva} />
      <GimnasioForm gym={gym} />
      <MensajesWhatsApp gym={gym} />
      <AvisosEmail {...avisos} />
    </div>
  )
}
