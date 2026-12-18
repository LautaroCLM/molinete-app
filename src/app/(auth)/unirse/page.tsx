import Link from "next/link"
import { AuthLayout } from "../auth-layout"
import { UnirseForm } from "./unirse-form"

export const metadata = { title: "Unirme a un gimnasio" }

export default function UnirsePage() {
  return (
    <AuthLayout titulo="Unite a tu gimnasio" bajada="Con el email con el que te invitaron y el código que te pasó el dueño.">
      <UnirseForm />
      <p className="mt-6 text-center text-sm">
        ¿Ya tenés usuario?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Ingresá
        </Link>
      </p>
    </AuthLayout>
  )
}
