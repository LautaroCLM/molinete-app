import Link from "next/link"
import { addDays, format, parseISO, subDays } from "date-fns"
import { es } from "date-fns/locale"
import { CalendarCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { ClasesDelDia } from "@/features/clases/clases-dia"
import { TiraDias } from "@/features/clases/tira-dias"
import { getClasesDelDia, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"
import { cn } from "@/lib/utils"

export const metadata = { title: "Clases" }

export default async function ClasesPage({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { usuario } = await getSesion()
  const hoy = format(new Date(), "yyyy-MM-dd")
  // Una semana para atrás (marcar quién vino) y una para adelante (reservas).
  const dias = Array.from({ length: 15 }, (_, i) => format(addDays(subDays(parseISO(hoy), 7), i), "yyyy-MM-dd"))
  const pedido = (await searchParams).dia
  const dia = pedido && dias.includes(pedido) ? pedido : hoy
  const clases = await getClasesDelDia(dia)
  const esDueno = puede(usuario.rol, "configuracion.ver")

  return (
    <>
      <PageHeader
        titulo="Clases"
        descripcion="Quiénes reservaron cada clase y quiénes vinieron. Los socios reservan desde su app; acá también podés anotarlos."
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
      <TiraDias>
        {dias.map((d) => {
          const f = parseISO(d)
          const desdeHoy = Math.round((f.getTime() - parseISO(hoy).getTime()) / 86400000)
          return (
            <Link
              key={d}
              href={`/clases?dia=${d}`}
              aria-current={d === dia ? "date" : undefined}
              className={cn(
                "flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-sm transition-colors",
                d === dia ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted",
                desdeHoy < 0 && d !== dia && "border-dashed text-muted-foreground",
              )}
            >
              <span className="text-xs text-muted-foreground first-letter:uppercase">{desdeHoy === 0 ? "Hoy" : desdeHoy === 1 ? "Mañana" : desdeHoy === -1 ? "Ayer" : format(f, "EEE", { locale: es })}</span>
              <span className="num-display text-xl">{format(f, "d")}</span>
            </Link>
          )
        })}
      </TiraDias>
      <ClasesDelDia key={dia} fecha={dia} esHoy={dia === hoy} pasado={dia < hoy} minutosAhora={new Date().getHours() * 60 + new Date().getMinutes()} clases={clases} esDueno={esDueno} />
    </>
  )
}
