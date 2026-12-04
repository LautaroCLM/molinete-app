import { armarLibro } from "@/lib/exportar"
import { getPlanes, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"

export const dynamic = "force-dynamic"

/** Plantilla .xlsx para importar socios, con las columnas que se reconocen y un ejemplo. */
export async function GET() {
  const { usuario } = await getSesion()
  if (!puede(usuario.rol, "socios.importar")) return new Response("No tenés permiso.", { status: 403 })
  const plan = (await getPlanes()).find((p) => p.activo)?.nombre ?? "Mensual"
  const buffer = await armarLibro("Plantilla de socios", [
    {
      nombre: "Socios",
      columnas: [
        { titulo: "Nombre", ancho: 18 },
        { titulo: "Apellido", ancho: 18 },
        { titulo: "DNI", ancho: 12 },
        { titulo: "Teléfono", ancho: 16 },
        { titulo: "Email", ancho: 26 },
        { titulo: "Plan", ancho: 18 },
        { titulo: "Vencimiento", tipo: "fecha", ancho: 14 },
        { titulo: "Fecha de alta", tipo: "fecha", ancho: 14 },
        { titulo: "Fecha de nacimiento", tipo: "fecha", ancho: 14 },
        { titulo: "Observaciones", ancho: 30 },
      ],
      filas: [["Juana", "Gómez", "30123456", "11 5555-1234", "juana@email.com", plan, new Date(Date.UTC(2026, 11, 31)), new Date(Date.UTC(2026, 0, 15)), new Date(Date.UTC(1995, 4, 20)), "Borrá esta fila de ejemplo"]],
    },
  ])
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-socios-molinete.xlsx"',
      "Cache-Control": "no-store",
    },
  })
}
