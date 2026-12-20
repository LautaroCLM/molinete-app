import { cn } from "@/lib/utils"

/**
 * "Tablero": una tira de indicadores unidos en un solo bloque, separados por
 * divisores, como el marcador de un gimnasio. Evita la grilla de tarjetas sueltas.
 */
export function Tablero({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "surface stagger grid grid-cols-2 overflow-hidden rounded-xl border bg-card",
        "[&>*]:border-b [&>*]:border-r [&>*]:-mb-px [&>*]:-mr-px",
        // En dos columnas, un último indicador impar ocupa la fila entera (sin celda vacía).
        "max-sm:[&>*:last-child:nth-child(odd)]:col-span-2",
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Indicador({
  etiqueta,
  valor,
  detalle,
  tono,
  destacado,
  className,
}: {
  etiqueta: string
  valor: React.ReactNode
  detalle?: React.ReactNode
  tono?: "ok" | "warn" | "bad"
  destacado?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 px-5 py-4",
        destacado && "bg-brand glow-brand col-span-2 justify-between py-5 text-primary-foreground sm:col-span-1 sm:row-span-2",
        className,
      )}
    >
      <span className={cn("text-sm font-medium", destacado ? "text-primary-foreground/80" : "text-muted-foreground")}>
        {etiqueta}
      </span>
      <span
        className={cn(
          "num-display truncate text-[1.5rem] sm:text-[1.9rem]",
          destacado && "text-[2.75rem] sm:mt-auto",
          tono === "ok" && "text-ok",
          tono === "warn" && "text-warn",
          tono === "bad" && "text-bad",
        )}
      >
        {valor}
      </span>
      {detalle && (
        <span className={cn("truncate text-xs", destacado ? "text-primary-foreground/75" : "text-muted-foreground")}>{detalle}</span>
      )}
    </div>
  )
}

/**
 * Variación porcentual contra un período anterior ("▲ 12 %"), en verde si mejora y en rojo si empeora.
 * Sin dato anterior no hay con qué comparar: no muestra nada.
 */
export function Variacion({ actual, anterior, sufijo }: { actual: number; anterior: number; sufijo?: string }) {
  if (anterior <= 0) return null
  const pct = Math.round(((actual - anterior) / anterior) * 100)
  const sube = pct > 0
  return (
    <span>
      <span className={cn("font-semibold", pct === 0 ? "" : sube ? "text-ok" : "text-bad")}>
        {pct === 0 ? "=" : sube ? "▲" : "▼"} {pct === 0 ? "igual" : `${Math.abs(pct)} %`}
      </span>
      {sufijo && ` ${sufijo}`}
    </span>
  )
}
