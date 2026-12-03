import { NextResponse, type NextRequest } from "next/server"
import { getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"
import { mpConfigurado, urlAutorizacion } from "@/lib/mercadopago"

export const dynamic = "force-dynamic"

/** El dueño toca "Conectar Mercado Pago": lo mandamos a autorizar a Molinete en su cuenta de MP. */
export async function GET(request: NextRequest) {
  const { usuario, gym } = await getSesion()
  const volver = new URL("/configuracion/mercadopago", request.nextUrl)
  if (!puede(usuario.rol, "configuracion.ver")) return NextResponse.redirect(volver)
  if (!mpConfigurado()) {
    volver.searchParams.set("error", "config")
    return NextResponse.redirect(volver)
  }
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin
  return NextResponse.redirect(urlAutorizacion(gym.id, `${base.replace(/\/$/, "")}/api/mercadopago/oauth`))
}
