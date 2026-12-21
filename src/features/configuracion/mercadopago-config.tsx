"use client"

import { useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CircleCheck, CreditCard, Unplug } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { desconectarMercadoPago } from "@/lib/actions"
import type { PagoOnline } from "@/lib/data"
import { fecha, fechaHora, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"

const ESTADOS: Record<PagoOnline["estado"], { texto: string; clase: string }> = {
  pendiente: { texto: "Esperando pago", clase: "bg-warn-soft text-warn" },
  aprobado: { texto: "Acreditado", clase: "bg-ok-soft text-ok" },
  rechazado: { texto: "Rechazado", clase: "bg-bad-soft text-bad" },
  vencido: { texto: "Vencido", clase: "bg-muted text-muted-foreground" },
}

/** Conexión con Mercado Pago (la plata va a la cuenta del gimnasio) y los últimos links de pago. */
export function MercadoPagoConfig({
  configurado,
  conectado,
  desde,
  pagos,
  recienConectado,
  error,
}: {
  configurado: boolean
  conectado: boolean
  desde: string | null
  pagos: PagoOnline[]
  recienConectado: boolean
  error: string | null
}) {
  const [pendiente, start] = useTransition()

  return (
    <div className="flex flex-col gap-6">
      <Panel
        titulo="Mercado Pago"
        descripcion="Con la cuenta conectada, recepción genera links de pago desde la ficha del socio y los socios pagan su cuota desde la app. Cuando Mercado Pago aprueba el pago, la cuota se acredita sola. La plata va directo a tu cuenta."
      >
        {error && <p className="mb-4 rounded-lg border-l-4 border-bad bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{error}</p>}
        {recienConectado && !error && (
          <p className="mb-4 flex items-center gap-2 rounded-lg bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
            <CircleCheck className="size-4" /> ¡Listo! Tu cuenta de Mercado Pago quedó conectada.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
          <div>
            <p className="font-semibold">{conectado ? "Cuenta conectada" : "Sin conectar"}</p>
            <p className="text-sm text-muted-foreground">
              {conectado ? `Conectada desde el ${fecha(desde ?? new Date().toISOString())}.` : configurado ? "Te va a pedir que entres a tu cuenta de Mercado Pago y autorices a Molinete." : "La conexión todavía no está configurada en el servidor. Avisale a Molinete."}
            </p>
          </div>
          {conectado ? (
            <Button
              variant="outline"
              disabled={pendiente}
              onClick={() =>
                start(async () => {
                  const r = await desconectarMercadoPago()
                  if (r.ok) toast.success("Mercado Pago desconectado. Los links que ya mandaste dejan de acreditarse solos.")
                  else toast.error(r.error)
                })
              }
            >
              <Unplug /> Desconectar
            </Button>
          ) : configurado ? (
            <Button asChild>
              {/* Ruta del servidor que redirige a Mercado Pago: no es una página de la app. */}
              <a href="/api/mercadopago/conectar">
                <CreditCard /> Conectar Mercado Pago
              </a>
            </Button>
          ) : (
            <Button disabled>
              <CreditCard /> Conectar Mercado Pago
            </Button>
          )}
        </div>
      </Panel>

      <Panel titulo="Últimos links de pago" contenidoClassName={pagos.length ? "px-0 pb-0 pt-0" : undefined}>
        {pagos.length === 0 ? (
          <EmptyState icono={<CreditCard />} titulo="Todavía no hay links de pago" descripcion="Se generan desde la ficha de cada socio (“Link de pago”) o desde la app del socio." />
        ) : (
          <ul className="divide-y">
            {pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <Link href={`/clientes/${p.socioId}`} className="font-medium hover:underline">
                    {p.socio}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {fechaHora(p.fecha)} · {p.origen === "socio" ? "desde la app" : "desde recepción"}
                    {p.acreditadoEn && ` · acreditado ${fechaHora(p.acreditadoEn)}`}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{pesos(p.monto)}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", ESTADOS[p.estado].clase)}>{ESTADOS[p.estado].texto}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
