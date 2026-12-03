import type { Metadata } from "next"
import { LogoMarca } from "@/components/layout/logo"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { firmaBajaValida } from "@/lib/email"

export const metadata: Metadata = { title: "Avisos por email", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** Enlace del pie de los avisos: el socio deja de recibir avisos de cuota por email (sin iniciar sesión). */
export default async function BajaAvisosPage({ searchParams }: { searchParams: Promise<{ s?: string; f?: string }> }) {
  const { s, f } = await searchParams
  const valido = typeof s === "string" && typeof f === "string" && /^[0-9a-f-]{36}$/i.test(s) && firmaBajaValida(s, f)
  let gimnasio: string | null = null
  if (valido) {
    const sa = supabaseAdmin()
    const { data } = await sa.from("socios").update({ avisos_email: false }).eq("id", s).select("gym:gyms(nombre)").maybeSingle()
    gimnasio = (data?.gym as { nombre?: string } | null)?.nombre ?? null
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center [--logo-hole:var(--background)]">
      <LogoMarca className="size-12" />
      {valido ? (
        <>
          <h1 className="font-display text-3xl font-semibold">Listo, no vas a recibir más avisos</h1>
          <p className="max-w-sm text-muted-foreground">
            {gimnasio ? `${gimnasio} ya no te va a mandar` : "Ya no vas a recibir"} avisos de cuota por email. Si querés volver a recibirlos, pedilo en recepción.
          </p>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-semibold">Este enlace no es válido</h1>
          <p className="max-w-sm text-muted-foreground">Usá el enlace completo que está al pie del email, o pedí la baja en recepción.</p>
        </>
      )}
    </main>
  )
}
