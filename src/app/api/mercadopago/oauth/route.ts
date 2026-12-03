import { NextResponse, type NextRequest } from "next/server"
import { getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"
import { conectarCuenta, gymDeState } from "@/lib/mercadopago"

export const dynamic = "force-dynamic"

/** Vuelta de Mercado Pago después de que el dueño autoriza: cambiamos el código por los tokens y los guardamos cifrados. */
export async function GET(request: NextRequest) {
  const { usuario, gym } = await getSesion()
  const volver = new URL("/configuracion/mercadopago", request.nextUrl)
  const code = request.nextUrl.searchParams.get("code")
  const state = request.nextUrl.searchParams.get("state") ?? ""
  if (!puede(usuario.rol, "configuracion.ver") || !code || gymDeState(state) !== gym.id) {
    volver.searchParams.set("error", "autorizacion")
    return NextResponse.redirect(volver)
  }
  try {
    const base = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin
    await conectarCuenta(gym.id, code, `${base.replace(/\/$/, "")}/api/mercadopago/oauth`, usuario.id)
    volver.searchParams.set("conectado", "1")
  } catch {
    volver.searchParams.set("error", "token")
  }
  return NextResponse.redirect(volver)
}
