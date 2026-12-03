import Link from "next/link"
import { addDays, format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { CalendarCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { ClasesDelDia } from "@/features/clases/clases-dia"
import { getClasesDelDia, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"
import { cn } from "@/lib/utils"

export const metadata = { title: "Clases" }

export default async function ClasesPage({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { usuario } = await getSesion()
  const hoy = format(new Date(), "yyyy-MM-dd")
  const dias = Array.from({ length: 8 }, (_, i) => format(addDays(parseISO(hoy), i), "yyyy-MM-dd"))
  const pedido = (await searchParams).dia
  const dia = pedido && dias.includes(pedido) ? pedido : hoy
  const clases = await getClasesDelDia(dia)
  const esDueno = puede(usuario.rol, "configuracion.ver")

  return (
    <>
      <PageHeader
        titulo="Clases"
        descripcion="Quiénes reservaron cada clase. Los socios reservan desde su app; acá también podés anotarlos."
        acciones={
          esDueno ? (
            <Button asChild size="lg" variant="outline">
              <Link href="/clases/horarios">
                <CalendarCog /> Horarios
              </Link>
            </Button>
          ) : undefined
        }
      />
      <nav aria-label="Día" className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
        {dias.map((d, i) => {
          const f = parseISO(d)
          return (
            <Link
              key={d}
              href={`/clases?dia=${d}`}
              aria-current={d === dia ? "date" : undefined}
              className={cn(
                "flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-sm transition-colors",
                d === dia ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted",
              )}
            >
              <span className="text-xs text-muted-foreground first-letter:uppercase">{i === 0 ? "Hoy" : i === 1 ? "Mañana" : format(f, "EEE", { locale: es })}</span>
              <span className="num-display text-xl">{format(f, "d")}</span>
            </Link>
          )
        })}
      </nav>
      <ClasesDelDia key={dia} fecha={dia} esHoy={dia === hoy} minutosAhora={new Date().getHours() * 60 + new Date().getMinutes()} clases={clases} esDueno={esDueno} />
    </>
  )
}
