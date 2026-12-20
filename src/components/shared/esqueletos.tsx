import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * Esqueletos de carga: la forma aproximada de cada pantalla mientras llegan los datos
 * (los usan los loading.tsx). Repiten la estructura de PageHeader, Tablero, Panel y TabsLink.
 */

const rango = (n: number) => Array.from({ length: n }, (_, i) => i)

/** Contenedor accesible: anuncia "Cargando" una vez y oculta las barras a lectores de pantalla. */
export function EsqueletoCarga({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col gap-6", className)}>
      <span className="sr-only">Cargando…</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  )
}

/** Encabezado de página: el título real (se conoce de antemano) y barras para el resto. */
export function EsqueletoEncabezado({ titulo, acciones = 1 }: { titulo?: string; acciones?: number }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-2.5">
        {titulo ? (
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight sm:text-[2.25rem]">{titulo}</h1>
        ) : (
          <Skeleton className="h-9 w-56" />
        )}
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      {acciones > 0 && (
        <div className="flex flex-wrap gap-2">
          {rango(acciones).map((i) => (
            <Skeleton key={i} className={cn("h-10 rounded-lg", i === acciones - 1 ? "w-40" : "w-28")} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Tira de indicadores (Tablero). */
export function EsqueletoTablero({ celdas = 4, className }: { celdas?: number; className?: string }) {
  return (
    <div className={cn("surface grid grid-cols-2 overflow-hidden rounded-xl border bg-card sm:grid-cols-4", className)}>
      {rango(celdas).map((i) => (
        <div key={i} className="-mr-px -mb-px flex flex-col gap-2.5 border-r border-b px-5 py-4">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  )
}

/** Pestañas por URL (TabsLink). */
export function EsqueletoPestanas({ cantidad = 3 }: { cantidad?: number }) {
  return (
    <div className="flex gap-4 border-b pb-2.5">
      {rango(cantidad).map((i) => (
        <Skeleton key={i} className={cn("h-4", i === 0 ? "w-20" : "w-28")} />
      ))}
    </div>
  )
}

/** Panel con título y filas tipo lista: ícono o avatar + dos líneas, como una bandeja de entrada. */
export function EsqueletoPanel({
  filas = 4,
  avatar = true,
  titulo = true,
  className,
}: {
  filas?: number
  avatar?: boolean
  titulo?: boolean
  className?: string
}) {
  return (
    <section className={cn("surface rounded-xl border bg-card", className)}>
      {titulo && (
        <header className="flex flex-col gap-2 px-5 pt-4 pb-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </header>
      )}
      <ul className={cn("divide-y px-5 pb-2", !titulo && "pt-2")}>
        {rango(filas).map((i) => (
          <li key={i} className="flex items-center gap-3 py-3">
            {avatar && <Skeleton className="size-9 shrink-0 rounded-full" />}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className={cn("h-3.5", i % 2 ? "w-2/5" : "w-1/2")} />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-3.5 w-16 shrink-0" />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Panel con un gráfico: título y barras de distinta altura. */
export function EsqueletoGrafico({ className }: { className?: string }) {
  const alturas = [40, 65, 50, 80, 55, 70, 35, 90, 60, 75, 45, 85]
  return (
    <section className={cn("surface rounded-xl border bg-card px-5 pt-4 pb-5", className)}>
      <div className="flex flex-col gap-2 pb-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-60 max-w-full" />
      </div>
      <div className="flex h-44 items-end gap-2">
        {alturas.map((h, i) => (
          <Skeleton key={i} className="flex-1 rounded-sm" style={{ height: `${h}%` }} />
        ))}
      </div>
    </section>
  )
}

/** Tabla con barra de filtros y buscador arriba. */
export function EsqueletoTabla({ filas = 8, columnas = 5, filtros = true }: { filas?: number; columnas?: number; filtros?: boolean }) {
  return (
    <section className="surface overflow-hidden rounded-xl border bg-card">
      {filtros && (
        <div className="flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1.5">
            {rango(4).map((i) => (
              <Skeleton key={i} className="h-9 w-24 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-9 w-full rounded-lg lg:w-72" />
        </div>
      )}
      <div className="flex gap-6 border-b px-5 py-3">
        {rango(columnas).map((i) => (
          <Skeleton key={i} className={cn("h-3", i === 0 ? "w-40" : "flex-1")} />
        ))}
      </div>
      <ul className="divide-y">
        {rango(filas).map((i) => (
          <li key={i} className="flex items-center gap-6 px-5 py-3">
            <div className="flex w-40 shrink-0 items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
            {rango(columnas - 1).map((c) => (
              <Skeleton key={c} className={cn("h-3.5 flex-1", (i + c) % 3 === 0 && "max-w-20")} />
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Grilla de tarjetas (rutinas, clases). */
export function EsqueletoTarjetas({ cantidad = 6, className }: { cantidad?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 md:grid-cols-2 xl:grid-cols-3", className)}>
      {rango(cantidad).map((i) => (
        <div key={i} className="surface flex flex-col gap-3 rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
          <div className="mt-2 flex gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Formulario: secciones con etiquetas y campos. */
export function EsqueletoFormulario({ secciones = 2 }: { secciones?: number }) {
  return (
    <div className="flex flex-col gap-6">
      {rango(secciones).map((s) => (
        <section key={s} className="surface flex flex-col gap-5 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-72 max-w-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {rango(4).map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Para pantallas secundarias (alta, edición, horarios, biblioteca…): encabezado y formulario. */
export function EsqueletoGenerico() {
  return (
    <EsqueletoCarga>
      <EsqueletoEncabezado />
      <EsqueletoFormulario />
    </EsqueletoCarga>
  )
}
