import { procesarPago } from "@/lib/mercadopago"

export const dynamic = "force-dynamic"

/**
 * Aviso de Mercado Pago ("webhook"). No confiamos en lo que trae: con el id del pago lo consultamos
 * a la API de MP con el token del gimnasio y recién ahí acreditamos (una sola vez).
 */
export async function POST(request: Request) {
  const url = new URL(request.url)
  const gym = url.searchParams.get("g") ?? ""
  const cuerpo = (await request.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } }
  const tipo = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? cuerpo.type ?? cuerpo.topic
  const id = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? (cuerpo.data?.id !== undefined ? String(cuerpo.data.id) : null)
  if (!/^[0-9a-f-]{36}$/i.test(gym) || tipo !== "payment" || !id || !/^\d{1,30}$/.test(id)) return new Response(null, { status: 200 })
  await procesarPago(gym, id) // si falla, Mercado Pago reintenta (y el error queda en el monitoreo)
  return new Response(null, { status: 200 })
}
