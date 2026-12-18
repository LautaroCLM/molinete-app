import { Skeleton } from "@/components/ui/skeleton"
import { EsqueletoCarga, EsqueletoEncabezado, EsqueletoPanel } from "@/components/shared/esqueletos"

export default function Loading() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado titulo="Clases" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-16 shrink-0 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <EsqueletoPanel filas={3} />
        <EsqueletoPanel filas={3} />
        <EsqueletoPanel filas={3} />
        <EsqueletoPanel filas={3} />
      </div>
    </EsqueletoCarga>
  )
}
