import { supabaseServer } from "@/lib/supabase/server"
import { COLOR_RE } from "@/lib/color"

export const dynamic = "force-dynamic"

/**
 * Manifest de la app del socio: al instalarla desde el QR de su gimnasio, el ícono abre directo su perfil.
 * Abre en /q/inicio, que lleva a /q/<token>?app=1: en ese modo NO se registra asistencia (solo al escanear el QR).
 * Es UNA sola app para todos los gimnasios (id y alcance `/q/`), separada de la del personal (`/`):
 * el ícono y el nombre son los del gimnasio donde se instaló.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const sb = await supabaseServer()
  const { data } = await sb.rpc("qr_gimnasio", { p_token: token })
  const gym = data?.[0]
  if (!gym) return new Response("No encontrado", { status: 404 })

  const nombre = gym.nombre as string
  const color = gym.color_acento && COLOR_RE.test(gym.color_acento) ? gym.color_acento : "#0b100e"
  const manifiesto = {
    id: "/q/",
    name: `${nombre} · Mi perfil`,
    short_name: nombre.length > 12 ? nombre.slice(0, 12).trim() : nombre,
    description: `Tu perfil, tu cuota y tu rutina en ${nombre}.`,
    lang: "es-AR",
    // Abre en "Elegí tu gimnasio" (/q/inicio), que entra directo si el celular conoce un solo gimnasio.
    start_url: "/q/inicio",
    scope: "/q/",
    display: "standalone",
    orientation: "portrait",
    // Fondo de la pantalla de carga de Android: el mismo de la app, para que no haya salto de color.
    background_color: "#0b100e",
    theme_color: color,
    categories: ["health", "fitness"],
    icons: gym.logo_url
      ? [
          { src: `/q/${token}/icono/192`, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: `/q/${token}/icono/512`, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: `/q/${token}/icono/512?maskable=1`, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ]
      : [
          { src: "/icon-192.png?v=2", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
  }
  return new Response(JSON.stringify(manifiesto), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" },
  })
}
