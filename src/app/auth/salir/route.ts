import { NextResponse, type NextRequest } from "next/server"
import { supabaseServer } from "@/lib/supabase/server"

/** Cierra la sesión (por ejemplo, de un usuario desactivado) y vuelve al ingreso. */
export async function GET(request: NextRequest) {
  const sb = await supabaseServer()
  await sb.auth.signOut()
  const motivo = request.nextUrl.searchParams.get("motivo")
  const conAviso = motivo === "inactivo" || motivo === "singym" || motivo === "suspendido"
  return NextResponse.redirect(new URL(conAviso ? `/login?aviso=${motivo}` : "/login", request.nextUrl))
}
