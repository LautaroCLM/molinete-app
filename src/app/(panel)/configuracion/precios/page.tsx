import { format } from "date-fns"
import { AumentoPrecios } from "@/features/configuracion/aumento-precios"
import { getAumentos, getPlanes, getProductos } from "@/lib/data"

export const metadata = { title: "Precios" }

export default async function PreciosPage() {
  const [planes, productos, aumentos] = await Promise.all([getPlanes(), getProductos(), getAumentos()])
  return (
    <AumentoPrecios
      hoy={format(new Date(), "yyyy-MM-dd")}
      planes={planes.filter((p) => p.activo && p.precio > 0).map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio }))}
      productos={productos.filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio, categoria: p.categoria }))}
      aumentos={aumentos}
      nombresPlanes={Object.fromEntries(planes.map((p) => [p.id, p.nombre]))}
    />
  )
}
