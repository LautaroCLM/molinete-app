import { DescuentosConfig } from "@/features/configuracion/descuentos-config"
import { getDescuentos, getPlanes, getUsoDescuentos } from "@/lib/data"

export const metadata = { title: "Descuentos y promociones" }

export default async function DescuentosPage() {
  const [descuentos, planes, uso] = await Promise.all([getDescuentos(), getPlanes(), getUsoDescuentos()])
  return <DescuentosConfig descuentos={descuentos} planes={planes} uso={uso} />
}
