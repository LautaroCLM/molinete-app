import Link from "next/link"
import { AuthLayout } from "../auth-layout"
import { LoginForm } from "./login-form"
import { AccesoSocio } from "./acceso-socio"

export const metadata = { title: "Ingresar" }

const AVISOS: Record<string, string> = {
  inactivo: "Tu usuario fue desactivado. Hablá con el dueño del gimnasio.",
  singym: "Tu usuario no está asociado a ningún gimnasio. Pedile el acceso a quien te dio el servicio.",
  enlace: "El enlace venció o ya se usó. Pedí uno nuevo.",
  suspendido: "El acceso de tu gimnasio está suspendido. El dueño tiene que comunicarse con Molinete para reactivarlo.",
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ volver?: string; aviso?: string }> }) {
  const { volver, aviso } = await searchParams
  return (
    <AuthLayout titulo="Ingresá a tu gimnasio" bajada="Usá el email y la contraseña de tu cuenta.">
      <LoginForm volver={volver ?? "/"} aviso={aviso ? AVISOS[aviso] : undefined} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        ¿Te invitaron a un gimnasio?{" "}
        <Link href="/unirse" className="font-medium text-primary hover:underline">
          Unirme con un código
        </Link>
      </p>
      <AccesoSocio />
    </AuthLayout>
  )
}
