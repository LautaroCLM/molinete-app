import { supabaseServer } from "@/lib/supabase/server"

/**
 * Recibe los errores que ven los usuarios en el navegador (pantallas de error) y los guarda.
 * Público (también lo usan los socios desde el QR); la base limita a 300 por hora.
 */
/** Host de un Origin; null si no es una URL ("null" en iframes aislados o file://), que se rechaza. */
function hostDe(origen: string) {
  try {
    return new URL(origen).host
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const origen = request.headers.get("origin")
  if (origen && hostDe(origen) !== new URL(request.url).host) return new Response(null, { status: 403 })
  const texto = await request.text()
  if (texto.length > 4000) return new Response(null, { status: 413 })

  let datos: { mensaje?: unknown; digest?: unknown; ruta?: unknown }
  try {
    datos = JSON.parse(texto)
  } catch {
    return new Response(null, { status: 400 })
  }
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined)
  const mensaje = str(datos.mensaje, 500)
  if (!mensaje) return new Response(null, { status: 400 })

  const sb = await supabaseServer()
  await sb.rpc("registrar_error", {
    p_origen: "navegador",
    p_mensaje: mensaje,
    p_digest: str(datos.digest, 40),
    p_ruta: str(datos.ruta, 300),
    p_navegador: str(request.headers.get("user-agent"), 200),
  })
  return new Response(null, { status: 204 })
}
