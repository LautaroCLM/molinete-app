import { SedesConfig } from "@/features/configuracion/sedes-config"
import { getSedesConfig } from "@/lib/data"

export const metadata = { title: "Sedes" }

export default async function SedesPage() {
  return <SedesConfig sedes={await getSedesConfig()} />
}
