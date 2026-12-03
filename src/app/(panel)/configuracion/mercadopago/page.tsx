import { MercadoPagoConfig } from "@/features/configuracion/mercadopago-config"
import { getMercadoPago } from "@/lib/data"

export const metadata = { title: "Mercado Pago" }

const ERRORES: Record<string, string> = {
  config: "La conexión con Mercado Pago todavía no está configurada en el servidor. Avisale a Molinete.",
  autorizacion: "No se pudo completar la autorización. Probá conectar de nuevo.",
  token: "Mercado Pago no confirmó la conexión. Probá de nuevo en un momento.",
}

export default async function MercadoPagoPage({ searchParams }: { searchParams: Promise<{ conectado?: string; error?: string }> }) {
  const [{ conectado, error }, mp] = await Promise.all([searchParams, getMercadoPago()])
  return <MercadoPagoConfig {...mp} recienConectado={conectado === "1"} error={error ? (ERRORES[error] ?? ERRORES.autorizacion) : null} />
}
