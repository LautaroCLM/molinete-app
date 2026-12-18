import { Skeleton } from "@/components/ui/skeleton"
import { EsqueletoCarga, EsqueletoPanel } from "@/components/shared/esqueletos"

/** Ficha del socio: avatar y nombre, acciones, columna de datos y columna de historial. */
export default function Loading() {
  return (
    <EsqueletoCarga>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-16" />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 shrink-0 rounded-full" />
            <div className="flex flex-col gap-2.5">
              <Skeleton className="h-9 w-64" />
              <Skeleton className="h-4 w-48" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {[28, 40, 28, 24].map((w, i) => (
              <Skeleton key={i} className="h-10 rounded-lg" style={{ width: `${w * 0.25}rem` }} />
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-40 rounded-xl" />
          <EsqueletoPanel filas={5} avatar={false} />
        </div>
        <div className="flex flex-col gap-6">
          <EsqueletoPanel filas={4} />
          <EsqueletoPanel filas={4} avatar={false} />
        </div>
      </div>
    </EsqueletoCarga>
  )
}
