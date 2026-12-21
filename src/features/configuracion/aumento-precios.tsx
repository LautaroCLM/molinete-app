"use client"

import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { CalendarClock, TrendingUp } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { Panel } from "@/components/shared/page-header"
import { cancelarAumento, programarAumento } from "@/lib/actions"
import type { AumentoPrecios as Aumento } from "@/lib/data"
import { CATEGORIAS_PRODUCTO } from "@/lib/labels"
import { fecha, num, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { CategoriaProducto } from "@/types/domain"

const REDONDEOS = [
  { valor: 1, texto: "Sin redondeo (al peso)" },
  { valor: 10, texto: "A los $ 10" },
  { valor: 50, texto: "A los $ 50" },
  { valor: 100, texto: "A los $ 100" },
  { valor: 500, texto: "A los $ 500" },
  { valor: 1000, texto: "A los $ 1.000" },
]

/** Mismo cálculo que la base (_precio_aumentado): porcentaje y redondeo al múltiplo más cercano. */
const aumentar = (precio: number, pct: number, r: number) => Math.max(r, Math.round((precio * (1 + pct / 100)) / r) * r)

type Item = { id: string; nombre: string; precio: number }

export function AumentoPrecios({
  hoy,
  planes,
  productos,
  aumentos,
  nombresPlanes,
}: {
  hoy: string
  planes: Item[]
  productos: (Item & { categoria: CategoriaProducto })[]
  aumentos: Aumento[]
  nombresPlanes: Record<string, string>
}) {
  const [pct, setPct] = useState("10")
  const [redondeo, setRedondeo] = useState("100")
  const [elegidosPlanes, setElegidosPlanes] = useState<Set<string>>(() => new Set(planes.map((p) => p.id)))
  const [elegidasCat, setElegidasCat] = useState<Set<CategoriaProducto>>(() => new Set())
  const [cuando, setCuando] = useState<"ahora" | "fecha">("ahora")
  const [desde, setDesde] = useState(hoy)
  const [confirmar, setConfirmar] = useState(false)
  const [pendiente, start] = useTransition()

  const porcentaje = Number(pct.replace(",", "."))
  const valido = Number.isFinite(porcentaje) && porcentaje !== 0 && porcentaje >= -50 && porcentaje <= 200
  const r = Number(redondeo)
  const categorias = useMemo(() => {
    const cuenta = new Map<CategoriaProducto, number>()
    for (const p of productos) cuenta.set(p.categoria, (cuenta.get(p.categoria) ?? 0) + 1)
    return [...cuenta.entries()]
  }, [productos])

  const vista = [
    ...planes.filter((p) => elegidosPlanes.has(p.id)).map((p) => ({ ...p, grupo: "Plan" })),
    ...productos.filter((p) => elegidasCat.has(p.categoria)).map((p) => ({ ...p, grupo: CATEGORIAS_PRODUCTO[p.categoria] })),
  ]
  const fechaFinal = cuando === "ahora" ? hoy : desde
  const pendientes = aumentos.filter((a) => a.estado === "pendiente")
  const historial = aumentos.filter((a) => a.estado !== "pendiente").slice(0, 8)

  const alternar = <T,>(set: Set<T>, v: T, cambiar: (s: Set<T>) => void) => {
    const n = new Set(set)
    if (n.has(v)) n.delete(v)
    else n.add(v)
    cambiar(n)
  }

  const enviar = () =>
    start(async () => {
      const res = await programarAumento({ porcentaje, redondeo: r, planes: [...elegidosPlanes], categorias: [...elegidasCat], desde: fechaFinal })
      if (!res.ok) return void toast.error(res.error)
      toast.success(fechaFinal === hoy ? "Listo: los precios ya están actualizados." : `Aumento programado para el ${fecha(fechaFinal)}.`)
      setConfirmar(false)
    })

  return (
    <div className="flex flex-col gap-6">
      <Panel titulo="Aumento de precios" descripcion="Actualizá de una vez los planes y los productos. Los cobros y ventas que ya se hicieron no cambian.">
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(17rem,1fr))]">
          <Field label="Porcentaje" htmlFor="aum-pct" hint="Usá un número negativo para bajar precios." error={pct && !valido ? "Entre -50 % y 200 %, distinto de 0." : undefined}>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-24 flex-1">
                <Input id="aum-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d,.-]/g, ""))} className="pr-8 tabular-nums" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
              {[5, 10, 15, 20].map((n) => (
                <Button key={n} type="button" variant="outline" className={cn("tabular-nums", porcentaje === n && "border-primary")} onClick={() => setPct(String(n))}>
                  {n}
                </Button>
              ))}
            </div>
          </Field>
          <Field label="Redondear" htmlFor="aum-red">
            <Select value={redondeo} onValueChange={setRedondeo}>
              <SelectTrigger id="aum-red" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REDONDEOS.map((o) => (
                  <SelectItem key={o.valor} value={String(o.valor)}>
                    {o.texto}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="mt-6 grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))]">
          <fieldset>
            <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
              Planes
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setElegidosPlanes(elegidosPlanes.size === planes.length ? new Set() : new Set(planes.map((p) => p.id)))}>
                {elegidosPlanes.size === planes.length ? "Ninguno" : "Todos"}
              </button>
            </legend>
            {planes.length === 0 && <p className="text-sm text-muted-foreground">No hay planes activos con precio.</p>}
            <div className="flex flex-col gap-2">
              {planes.map((p) => (
                <label key={p.id} className="flex items-center gap-2.5 text-sm">
                  <Checkbox checked={elegidosPlanes.has(p.id)} onCheckedChange={() => alternar(elegidosPlanes, p.id, setElegidosPlanes)} />
                  <span className="flex-1">{p.nombre}</span>
                  <span className="text-muted-foreground tabular-nums">{pesos(p.precio)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Productos por categoría</legend>
            {categorias.length === 0 && <p className="text-sm text-muted-foreground">No hay productos activos.</p>}
            <div className="flex flex-col gap-2">
              {categorias.map(([c, n]) => (
                <label key={c} className="flex items-center gap-2.5 text-sm">
                  <Checkbox checked={elegidasCat.has(c)} onCheckedChange={() => alternar(elegidasCat, c, setElegidasCat)} />
                  <span className="flex-1">{CATEGORIAS_PRODUCTO[c]}</span>
                  <span className="text-muted-foreground">
                    {n} {n === 1 ? "producto" : "productos"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <fieldset className="mt-6">
          <legend className="mb-2 text-sm font-semibold">¿Desde cuándo?</legend>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="aum-cuando" value="ahora" checked={cuando === "ahora"} onChange={() => setCuando("ahora")} className="accent-(--primary)" /> Ahora
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="aum-cuando" value="fecha" checked={cuando === "fecha"} onChange={() => setCuando("fecha")} className="accent-(--primary)" /> Desde el
            </label>
            <Input
              type="date"
              aria-label="Fecha desde la que rige el aumento"
              value={desde}
              min={hoy}
              disabled={cuando !== "fecha"}
              onChange={(e) => setDesde(e.target.value)}
              className="w-44"
            />
          </div>
          {cuando === "fecha" && <p className="mt-2 text-xs text-muted-foreground">Se aplica solo ese día, la primera vez que alguien use Molinete.</p>}
        </fieldset>

        <div className="mt-6">
          <Button disabled={!valido || vista.length === 0 || (cuando === "fecha" && (!desde || desde < hoy))} onClick={() => setConfirmar(true)}>
            {cuando === "ahora" ? <TrendingUp /> : <CalendarClock />}
            {cuando === "ahora" ? `Aplicar a ${num(vista.length)}` : `Programar para ${num(vista.length)}`} {vista.length === 1 ? "precio" : "precios"}
          </Button>
        </div>
      </Panel>

      {vista.length > 0 && valido && (
        <Panel titulo="Vista previa" contenidoClassName="px-0 pb-0 pt-0">
          <ul className="divide-y">
            {vista.map((p) => {
              const nuevo = aumentar(p.precio, porcentaje, r)
              return (
                <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.nombre}</span>
                    <span className="text-xs text-muted-foreground">{p.grupo}</span>
                  </span>
                  <span className="text-muted-foreground tabular-nums line-through">{pesos(p.precio)}</span>
                  <span className="w-28 text-right font-semibold tabular-nums">{pesos(nuevo)}</span>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      {(pendientes.length > 0 || historial.length > 0) && (
        <Panel titulo="Aumentos">
          <ul className="flex flex-col divide-y text-sm">
            {[...pendientes, ...historial].map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", a.estado === "pendiente" ? "bg-warn-soft text-warn" : a.estado === "aplicado" ? "bg-ok-soft text-ok" : "bg-muted text-muted-foreground")}>
                  {a.estado === "pendiente" ? "Programado" : a.estado === "aplicado" ? "Aplicado" : "Cancelado"}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="tabular-nums">
                    {a.porcentaje > 0 ? "+" : ""}
                    {num(a.porcentaje)} %
                  </strong>{" "}
                  desde el {fecha(a.desde)}
                  <span className="block text-xs text-muted-foreground">
                    {[a.planes.map((id) => nombresPlanes[id]).filter(Boolean).join(", "), a.categorias.map((c) => CATEGORIAS_PRODUCTO[c as CategoriaProducto] ?? c).join(", ")].filter(Boolean).join(" · ")}
                    {a.resumen && ` · ${a.resumen}`}
                  </span>
                </span>
                {a.estado === "pendiente" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pendiente}
                    onClick={() =>
                      start(async () => {
                        const res = await cancelarAumento(a.id)
                        if (res.ok) toast.success("Aumento cancelado.")
                        else toast.error(res.error)
                      })
                    }
                  >
                    Cancelar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Dialog open={confirmar} onOpenChange={setConfirmar}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {porcentaje > 0 ? "¿Aumentar" : "¿Bajar"} {num(vista.length)} {vista.length === 1 ? "precio" : "precios"} un {num(Math.abs(porcentaje))} %?
            </DialogTitle>
            <DialogDescription>
              {cuando === "ahora" ? "Se actualizan ahora mismo." : `Se aplica el ${fecha(desde)}; hasta entonces lo podés cancelar.`} Los cobros y las ventas ya registrados no
              cambian.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(false)}>
              Cancelar
            </Button>
            <Button disabled={pendiente} onClick={enviar}>
              {cuando === "ahora" ? "Aplicar ahora" : "Programar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
