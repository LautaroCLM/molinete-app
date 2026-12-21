import type { Metadata } from "next"
import { CircleCheck, Clock, CircleX } from "@/components/iconos"
import { LogoMarca } from "@/components/layout/logo"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { buscarPorReferencia } from "@/lib/mercadopago"
import { fecha, pesos } from "@/lib/format"

export const metadata: Metadata = { title: "Pago", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** Adonde vuelve el socio después de pagar en Mercado Pago. Si el aviso de MP todavía no llegó, lo consulta. */
export default async function PagoPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams
  const sa = supabaseAdmin()
  const leer = async () =>
    r && /^[0-9a-f-]{36}$/i.test(r)
      ? (await sa.from("pagos_online").select("id, gym_id, socio_id, estado, monto, plan:planes(nombre), gym:gyms(nombre)").eq("id", r).maybeSingle()).data
      : null
  let po = await leer()
  if (po?.estado === "pendiente") {
    try {
      await buscarPorReferencia(po.gym_id, po.id)
      po = await leer()
    } catch {
      // Si Mercado Pago no responde, se muestra "procesando": el aviso llega igual y acredita.
    }
  }
  const venc = po?.estado === "aprobado" ? (await sa.from("socios").select("vencimiento").eq("id", po.socio_id).single()).data?.vencimiento : null
  const gimnasio = (po?.gym as { nombre?: string } | null)?.nombre ?? "tu gimnasio"
  const plan = (po?.plan as { nombre?: string } | null)?.nombre ?? "tu plan"

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center [--logo-hole:var(--background)]">
      <LogoMarca className="size-12" />
      {!po ? (
        <>
          <h1 className="font-display text-3xl font-semibold">No encontramos ese pago</h1>
          <p className="max-w-sm text-muted-foreground">Si pagaste, la cuota se acredita sola en unos minutos. Ante cualquier duda, consultá en recepción.</p>
        </>
      ) : po.estado === "aprobado" ? (
        <>
          <CircleCheck className="size-12 text-ok" />
          <h1 className="font-display text-3xl font-semibold">¡Pago acreditado!</h1>
          <p className="max-w-sm text-muted-foreground">
            Pagaste {pesos(Number(po.monto))} de {plan} en {gimnasio}.{venc ? ` Tu cuota vence el ${fecha(venc)}.` : ""}
          </p>
        </>
      ) : po.estado === "rechazado" ? (
        <>
          <CircleX className="size-12 text-bad" />
          <h1 className="font-display text-3xl font-semibold">El pago no se aprobó</h1>
          <p className="max-w-sm text-muted-foreground">Mercado Pago rechazó el pago. Podés intentar de nuevo con otro medio o pagar en recepción.</p>
        </>
      ) : (
        <>
          <Clock className="size-12 text-warn" />
          <h1 className="font-display text-3xl font-semibold">Estamos esperando la confirmación</h1>
          <p className="max-w-sm text-muted-foreground">
            Cuando Mercado Pago confirme el pago, tu cuota de {gimnasio} se acredita sola. Si pagaste en efectivo (Rapipago, Pago Fácil), puede tardar un poco.
          </p>
        </>
      )}
    </main>
  )
}
