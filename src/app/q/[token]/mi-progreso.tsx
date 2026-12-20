"use client"

import { useEffect, useState } from "react"
import { CalendarClock, CalendarHeart, DoorOpen, Dumbbell, Flame, Trophy, Weight, type LucideIcon, TrendingUp } from "lucide-react"
import type { ResultadoMiProgreso } from "@/lib/actions/qr"
import { calcularLogros, type CategoriaLogro, type TotalesProgreso } from "@/lib/domain/logros"
import { num } from "@/lib/format"
import { NumeroAnimado } from "@/components/shared/numero-animado"
import { cn } from "@/lib/utils"

export const ICONO_LOGRO: Record<CategoriaLogro, LucideIcon> = {
  visitas: DoorOpen,
  racha: Flame,
  antiguedad: CalendarHeart,
  entrenamientos: Dumbbell,
  records: Trophy,
  kilos: Weight,
  clases: CalendarClock,
}

export const kilos = (k: number) => (k >= 10_000 ? `${num(Math.round(k / 100) / 10)} t` : `${num(k)} kg`)

/** "Tu progreso": totales de toda su historia, logros conseguidos y los próximos. */
export function MiProgreso({ onCargar, rachaActual }: { onCargar: () => Promise<ResultadoMiProgreso>; rachaActual: number }) {
  const [t, setT] = useState<TotalesProgreso | null | "error">(null)
  const [verTodos, setVerTodos] = useState(false)

  useEffect(() => {
    let vivo = true
    onCargar()
      .then((r) => vivo && setT(r.ok ? r.totales : "error"))
      .catch(() => vivo && setT("error"))
    return () => {
      vivo = false
    }
    // Se carga una vez al abrir el perfil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (t === "error") return null
  if (t === null)
    return (
      <section className="surface rounded-2xl border bg-card p-5" aria-busy="true" aria-label="Cargando tu progreso">
        <div className="carga-brillo h-5 w-32 rounded" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="carga-brillo h-16 rounded-xl" />
          <div className="carga-brillo h-16 rounded-xl" />
        </div>
      </section>
    )

  const { logrados, proximos } = calcularLogros(t, new Date())
  const dif = t.visitasMes - t.visitasMesAnterior
  const cuarto =
    t.entrenamientos > 0
      ? { etiqueta: "Levantaste", valor: <NumeroAnimado valor={t.kilos} formato={kilos} />, detalle: `en ${t.entrenamientos} ${t.entrenamientos === 1 ? "entrenamiento" : "entrenamientos"}` }
      : t.clases > 0
        ? { etiqueta: "Clases", valor: <NumeroAnimado valor={t.clases} />, detalle: "reservadas y hechas" }
        : null
  const tiles = [
    { etiqueta: "Visitas", valor: <NumeroAnimado valor={t.visitas} />, detalle: "desde que te sumaste" },
    {
      etiqueta: "Este mes",
      valor: <NumeroAnimado valor={t.visitasMes} />,
      detalle: t.visitasMesAnterior === 0 && t.visitasMes === 0 ? "todavía sin visitas" : dif === 0 ? "igual que el mes pasado a esta altura" : `${dif > 0 ? "+" : ""}${dif} vs. el mes pasado a esta altura`,
      tono: dif > 0 ? "ok" : undefined,
    },
    {
      etiqueta: "Mejor racha",
      valor: (
        <>
          <NumeroAnimado valor={t.mejorRachaSemanas} /> {t.mejorRachaSemanas === 1 ? "semana" : "semanas"}
        </>
      ), detalle: rachaActual > 0 ? `ahora vas ${rachaActual}` : "seguidas viniendo" },
    ...(cuarto ? [cuarto] : []),
  ]
  const visibles = verTodos ? logrados : logrados.slice(0, 6)

  return (
    <section className="enter surface rounded-2xl border bg-card p-5">
      <h2 className="flex items-center gap-2.5 font-semibold">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden>
          <TrendingUp className="size-4" />
        </span>
        Tu progreso
      </h2>
      <dl className="stagger mt-3 grid grid-cols-2 gap-3">
        {tiles.map((x) => (
          <div key={x.etiqueta} className="rounded-xl bg-muted/60 px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">{x.etiqueta}</dt>
            <dd className="num-display text-2xl tabular-nums">{x.valor}</dd>
            <dd className={cn("text-xs text-muted-foreground", "tono" in x && x.tono === "ok" && "font-medium text-ok")}>{x.detalle}</dd>
          </div>
        ))}
      </dl>

      {logrados.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">
            Tus logros <span className="font-normal text-muted-foreground">· {logrados.length}</span>
          </h3>
          <ul className="stagger mt-2 grid gap-2 sm:grid-cols-2">
            {visibles.map((l) => {
              const Icono = ICONO_LOGRO[l.categoria]
              return (
                <li key={l.id} className="flex items-center gap-2 rounded-xl border px-2.5 py-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-warn-soft text-warn">
                    <Icono className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{l.titulo}</span>
                    <span className="block truncate text-xs text-muted-foreground">{l.detalle}</span>
                  </span>
                </li>
              )
            })}
          </ul>
          {logrados.length > 6 && (
            <button type="button" onClick={() => setVerTodos((v) => !v)} aria-expanded={verTodos} className="mt-2 min-h-11 text-sm font-medium text-muted-foreground hover:text-foreground">
              {verTodos ? "Ver menos" : `Ver todos (${logrados.length})`}
            </button>
          )}
        </>
      )}

      {proximos.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Lo que viene</h3>
          <ul className="mt-2 flex flex-col gap-3">
            {proximos.map(({ logro, actual, avance }) => {
              const Icono = ICONO_LOGRO[logro.categoria]
              const falta = logro.meta - actual
              return (
                <li key={logro.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate font-medium">{logro.titulo}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {logro.categoria === "kilos" ? `faltan ${kilos(falta)}` : logro.categoria === "antiguedad" ? `faltan ${falta} ${falta === 1 ? "mes" : "meses"}` : `${num(actual)} de ${num(logro.meta)}`}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={logro.detalle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}>
                    <div className="barra-crece h-full rounded-full bg-primary" style={{ width: `${Math.max(3, avance * 100)}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
