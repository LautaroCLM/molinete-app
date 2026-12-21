import { cache } from "react"
import { cookies } from "next/headers"
import { COOKIE_PALETA_SOCIO, paletaSocioValida } from "@/lib/preferencias"
import type { Metadata, Viewport } from "next"
import { supabaseServer } from "@/lib/supabase/server"
import Link from "next/link"
import { LogoMarca } from "@/components/layout/logo"
import { SplashGimnasio } from "@/components/layout/splash-app"
import { COLOR_RE } from "@/lib/color"
import { IngresoQR } from "./ingreso-qr"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { mpConfigurado } from "@/lib/mercadopago"

const gimnasioDelQR = cache(async (token: string) => {
  const sb = await supabaseServer()
  const { data } = await sb.rpc("qr_gimnasio", { p_token: token })
  return data?.[0] ?? null
})

// La app dibuja su fondo detrás de la barra de navegación de Android: así esa barra queda
// del color del tema (y no la pinta Chrome con otro color). La barra de abajo ya reserva ese espacio.
export const viewport: Viewport = { viewportFit: "cover" }

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  const gym = await gimnasioDelQR(token)
  return {
    title: "Ingreso",
    robots: { index: false, follow: false },
    // La app que el socio instala desde su QR abre directo su perfil.
    manifest: `/q/${encodeURIComponent(token)}/manifest.webmanifest`,
    ...(gym?.logo_url ? { icons: { icon: `/q/${encodeURIComponent(token)}/icono/192`, apple: `/q/${encodeURIComponent(token)}/icono/180` } } : {}),
  }
}

export default async function IngresoQRPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ app?: string; c?: string }>
}) {
  const { token } = await params
  const { app, c } = await searchParams
  const gym = await gimnasioDelQR(token)

  if (!gym)
    return (
      <Aviso titulo="Este QR ya no funciona" texto="Puede que el gimnasio haya generado uno nuevo. Pedilo en recepción.">
        {/* En la app instalada: volver a elegir gimnasio o escanear el QR nuevo. */}
        {app === "1" && (
          <Link href="/q/inicio?elegir=1" className="mt-2 rounded-lg bg-white px-5 py-3 font-semibold text-sidebar focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            Escanear el QR nuevo
          </Link>
        )}
      </Aviso>
    )
  if (!gym.activo)
    return <Aviso titulo={gym.nombre} texto="El ingreso con QR está pausado. Avisá en recepción que llegaste." />

  // ¿El gimnasio cobra con Mercado Pago? (muestra "Pagar mi cuota" en el perfil)
  const mpConectado = mpConfigurado() && !!(await supabaseAdmin().from("mp_cuentas").select("gym_id").eq("gym_id", gym.id).maybeSingle()).data

  return (
    <>
      {/* Pantalla de carga de la app instalada, con la marca del gimnasio (solo en modo app). */}
      <SplashGimnasio
        nombre={gym.nombre}
        iconoUrl={gym.logo_url ? `/q/${encodeURIComponent(token)}/icono/512?solo=1` : null}
        frase={gym.msg_bienvenida}
        color={gym.color_acento && COLOR_RE.test(gym.color_acento) ? gym.color_acento : null}
      />
      <IngresoQR
        token={token}
        gymId={gym.id}
        gymNombre={gym.nombre}
        modoApp={app === "1"}
        codigo={typeof c === "string" ? c : null}
        mpConectado={mpConectado}
        marca={{ logoUrl: gym.logo_url, color: gym.color_acento, bienvenida: gym.msg_bienvenida }}
        paletaInicial={paletaSocioValida((await cookies()).get(COOKIE_PALETA_SOCIO)?.value)}
      />
    </>
  )
}

function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-sidebar px-6 text-center text-white [--logo-hole:var(--sidebar)]">
      <LogoMarca className="size-12" />
      <h1 className="font-display text-3xl font-semibold">{titulo}</h1>
      <p className="max-w-xs text-sidebar-foreground">{texto}</p>
      {children}
    </main>
  )
}
