"use client"

import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { PackagePlus, Search, ShoppingCart, Trash2, TriangleAlert } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Panel } from "@/components/shared/page-header"
import { Field } from "@/components/shared/field"
import { anularCompra, registrarCompra } from "@/lib/actions"
import { anularCompraSchema, compraSchema } from "@/lib/schemas"
import { MEDIOS_PAGO } from "@/lib/labels"
import { fecha, fechaHora, normalizar, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Compra, Proveedor, Reposicion } from "@/lib/data"
import type { MedioPago, Producto } from "@/types/domain"

const PAGOS: Record<Compra["pago"], { label: string; detalle: string }> = {
  caja: { label: "Con la caja", detalle: "Sale de tu caja abierta como egreso." },
  sin_caja: { label: "Por fuera de la caja", detalle: "Transferencia o pago desde otra cuenta: cuenta como gasto, sin tocar la caja." },
  ninguno: { label: "Sin registrar el pago", detalle: "Solo suma el stock y actualiza costos (por ejemplo, si lo pagás después)." },
}

type Linea = { productoId: string; cantidad: string; costo: string }
type Borrador = { proveedorId: string | null; items: Linea[] }

const margen = (precio: number, costo: number) => (precio > 0 ? Math.round(((precio - costo) / precio) * 100) : 0)

export function ComprasVista({
  compras,
  reposicion,
  proveedores,
  productos,
}: {
  compras: Compra[]
  reposicion: Reposicion[]
  proveedores: Proveedor[]
  productos: Producto[]
}) {
  const [q, setQ] = useState("")
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [detalle, setDetalle] = useState<Compra | null>(null)

  const visibles = useMemo(() => {
    const n = normalizar(q)
    if (!n) return compras
    return compras.filter((c) => normalizar(c.proveedor ?? "").includes(n) || c.items.some((i) => normalizar(i.producto).includes(n)))
  }, [compras, q])

  const armarReposicion = () => {
    const provs = new Set(reposicion.map((r) => r.ultimoProveedorId))
    setBorrador({
      proveedorId: provs.size === 1 ? [...provs][0] : null,
      items: reposicion.map((r) => ({ productoId: r.producto.id, cantidad: String(r.sugerido), costo: String(r.ultimoCosto ?? r.producto.costo) })),
    })
  }

  return (
    <div className="flex flex-col gap-5">
      {reposicion.length > 0 && (
        <Panel
          titulo={
            <span className="flex items-center gap-2">
              <TriangleAlert className="size-4 text-warn" aria-hidden /> Para reponer
            </span>
          }
          descripcion="Productos en el stock mínimo o por debajo. La cantidad sugerida cubre 30 días de ventas o el doble del mínimo."
          accion={
            <Button onClick={armarReposicion}>
              <ShoppingCart /> Armar compra
            </Button>
          }
          contenidoClassName="px-0 pb-0 pt-0"
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-xs">Producto</TableHead>
                <TableHead className="text-right text-xs">Stock</TableHead>
                <TableHead className="hidden text-right text-xs sm:table-cell">Vendidos (30 días)</TableHead>
                <TableHead className="text-right text-xs">Sugerido</TableHead>
                <TableHead className="hidden pr-5 text-right text-xs md:table-cell">Último costo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reposicion.map((r) => (
                <TableRow key={r.producto.id}>
                  <TableCell className="pl-5 font-medium">{r.producto.nombre}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="font-semibold text-bad">{r.producto.stock}</span>
                    <span className="text-muted-foreground"> / mín. {r.producto.stockMinimo}</span>
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{r.ventas30}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{r.sugerido}</TableCell>
                  <TableCell className="hidden pr-5 text-right text-muted-foreground tabular-nums md:table-cell">{pesos(r.ultimoCosto ?? r.producto.costo)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}

      <div className="surface rounded-xl border bg-card">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por producto o proveedor" className="pl-9" aria-label="Buscar compras" />
          </div>
          <Button onClick={() => setBorrador({ proveedorId: null, items: [] })}>
            <PackagePlus /> Nueva compra
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4 text-xs">Fecha</TableHead>
              <TableHead className="text-xs">Proveedor</TableHead>
              <TableHead className="hidden text-xs md:table-cell">Productos</TableHead>
              <TableHead className="text-right text-xs">Total</TableHead>
              <TableHead className="hidden pr-4 text-xs lg:table-cell">Pago</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  {q ? "No hay compras con esa búsqueda." : "Todavía no registraste compras. Con “Nueva compra” sumás stock y actualizás costos de una vez."}
                </TableCell>
              </TableRow>
            )}
            {visibles.map((c) => (
              <TableRow key={c.id} className={cn("cursor-pointer", c.anulada && "text-muted-foreground")} onClick={() => setDetalle(c)}>
                <TableCell className="pl-4 tabular-nums">
                  <button type="button" className="text-left font-medium underline-offset-4 hover:underline focus-visible:underline" onClick={() => setDetalle(c)}>
                    {fecha(c.fecha)}
                  </button>
                </TableCell>
                <TableCell>
                  {c.proveedor ?? <span className="text-muted-foreground">Sin proveedor</span>}
                  {c.anulada && <span className="ml-2 rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">Anulada</span>}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  <span className="block max-w-56 truncate xl:max-w-96">{c.items.map((i) => `${i.producto} ×${i.cantidad}`).join(", ")}</span>
                </TableCell>
                <TableCell className={cn("text-right font-semibold tabular-nums", c.anulada && "line-through")}>{pesos(c.total)}</TableCell>
                <TableCell className="hidden pr-4 text-muted-foreground lg:table-cell">{PAGOS[c.pago].label}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!borrador} onOpenChange={(o) => !o && setBorrador(null)}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nueva compra</DialogTitle>
            <DialogDescription>Suma el stock en esta sede y el costo de cada producto pasa a ser el de esta compra.</DialogDescription>
          </DialogHeader>
          {borrador && <CompraForm inicial={borrador} proveedores={proveedores} productos={productos} cerrar={() => setBorrador(null)} />}
        </DialogContent>
      </Dialog>

      <DetalleCompra compra={detalle} productos={productos} cerrar={() => setDetalle(null)} />
    </div>
  )
}

function CompraForm({ inicial, proveedores, productos, cerrar }: { inicial: Borrador; proveedores: Proveedor[]; productos: Producto[]; cerrar: () => void }) {
  const [proveedorId, setProveedorId] = useState<string | null>(inicial.proveedorId)
  const [items, setItems] = useState<Linea[]>(inicial.items)
  const [pago, setPago] = useState<Compra["pago"]>("caja")
  const [medio, setMedio] = useState<MedioPago>("efectivo")
  const [nota, setNota] = useState("")
  const [q, setQ] = useState("")
  const [error, setError] = useState("")
  const [pendiente, start] = useTransition()
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const total = items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.costo) || 0), 0)

  const candidatos = useMemo(() => {
    // Cada palabra tiene que aparecer en el nombre ("agua 500" encuentra "Agua mineral 500 ml").
    const palabras = normalizar(q).split(/\s+/).filter(Boolean)
    const ya = new Set(items.map((i) => i.productoId))
    return palabras.length ? productos.filter((p) => p.activo && !ya.has(p.id) && palabras.every((w) => normalizar(p.nombre).includes(w))).slice(0, 8) : []
  }, [productos, items, q])

  const cambiar = (id: string, k: "cantidad" | "costo", v: string) => setItems((xs) => xs.map((x) => (x.productoId === id ? { ...x, [k]: v.replace(k === "costo" ? /[^\d.,]/g : /\D/g, "").replace(",", ".") } : x)))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = compraSchema.safeParse({ proveedorId, items, pago, medio, nota })
        if (!r.success) {
          const issue = r.error.issues[0]
          const linea = issue?.path[0] === "items" && typeof issue.path[1] === "number" ? porId.get(items[issue.path[1]]?.productoId ?? "")?.nombre : null
          return setError(linea ? `${linea}: ${issue?.message}` : (issue?.message ?? "Revisá los datos."))
        }
        setError("")
        start(async () => {
          const res = await registrarCompra(r.data)
          if (!res.ok) return void setError(res.error)
          toast.success(`Compra registrada: ${pesos(total)}. Ya se sumó el stock.`)
          cerrar()
        })
      }}
    >
      <Field label="Proveedor" htmlFor="co-prov" hint={proveedores.length === 0 ? "Podés cargar tus proveedores en la pestaña Proveedores." : undefined}>
        <Select value={proveedorId ?? "ninguno"} onValueChange={(v) => setProveedorId(v === "ninguno" ? null : v)}>
          <SelectTrigger id="co-prov" className="w-full">
            <SelectValue>{proveedorId ? (proveedores.find((p) => p.id === proveedorId)?.nombre ?? "Proveedor") : "Sin proveedor"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ninguno">Sin proveedor</SelectItem>
            {proveedores
              .filter((p) => p.activo || p.id === proveedorId)
              .map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.nombre}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Productos</span>
        <Command shouldFilter={false} loop className="rounded-lg! border bg-card p-0">
          <CommandInput aria-label="Buscar un producto para agregar a la compra" value={q} onValueChange={setQ} placeholder="Buscá un producto para agregarlo…" />
          {q.trim() && (
            <CommandList className="max-h-56">
              <CommandEmpty>No hay productos con “{q}”.</CommandEmpty>
              {candidatos.map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.id}
                  onSelect={() => {
                    setItems((xs) => [...xs, { productoId: p.id, cantidad: String(Math.max(1, p.stockMinimo * 2 - p.stock)), costo: String(p.costo) }])
                    setQ("")
                  }}
                  className="justify-between gap-3"
                >
                  <span className="truncate font-medium">{p.nombre}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    stock {p.stock} · costo {pesos(p.costo)}
                  </span>
                </CommandItem>
              ))}
            </CommandList>
          )}
        </Command>

        {items.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {items.map((i) => {
              const p = porId.get(i.productoId)
              if (!p) return null
              const costo = Number(i.costo) || 0
              const cambio = costo > 0 && costo !== p.costo
              return (
                <li key={i.productoId} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 p-3 sm:grid-cols-[1fr_5.5rem_8rem_6.5rem_auto]">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.nombre}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {cambio ? (
                        <>
                          Costo {pesos(p.costo)} → {pesos(costo)} · margen {margen(p.precio, p.costo)} % → <span className={cn(margen(p.precio, costo) < margen(p.precio, p.costo) ? "text-warn" : "text-ok")}>{margen(p.precio, costo)} %</span>
                        </>
                      ) : (
                        <>
                          Stock {p.stock} · precio {pesos(p.precio)} · margen {margen(p.precio, costo || p.costo)} %
                        </>
                      )}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="sm:order-last" aria-label={`Quitar ${p.nombre}`} onClick={() => setItems((xs) => xs.filter((x) => x.productoId !== i.productoId))}>
                    <Trash2 />
                  </Button>
                  <div className="col-span-2 grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 sm:col-span-3 sm:grid-cols-[5.5rem_8rem_6.5rem]">
                    <Input inputMode="numeric" value={i.cantidad} onChange={(e) => cambiar(i.productoId, "cantidad", e.target.value)} aria-label={`Cantidad de ${p.nombre}`} className="text-right tabular-nums" />
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                      <Input inputMode="decimal" value={i.costo} onChange={(e) => cambiar(i.productoId, "costo", e.target.value)} aria-label={`Costo por unidad de ${p.nombre}`} className="pl-7 text-right tabular-nums" />
                    </div>
                    <span className="text-right font-semibold tabular-nums">{pesos((Number(i.cantidad) || 0) * costo)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {items.length > 0 && (
          <p className="flex items-baseline justify-between px-1 text-sm">
            <span className="text-muted-foreground">
              {items.length} {items.length === 1 ? "producto" : "productos"} · cantidad y costo por unidad
            </span>
            <span>
              Total <span className="text-lg font-semibold tabular-nums">{pesos(total)}</span>
            </span>
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Pago</legend>
        <RadioGroup
          value={pago}
          onValueChange={(v) => {
            setPago(v as Compra["pago"])
            // Por fuera de la caja casi nunca es efectivo.
            if (v === "sin_caja" && medio === "efectivo") setMedio("transferencia")
          }}
          className="gap-2"
        >
          {(Object.keys(PAGOS) as Compra["pago"][]).map((k) => (
            <Label key={k} htmlFor={`co-pago-${k}`} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal", pago === k && "border-primary bg-primary/5")}>
              <RadioGroupItem id={`co-pago-${k}`} value={k} className="mt-0.5" />
              <span>
                <span className="block font-medium">{PAGOS[k].label}</span>
                <span className="block text-xs text-muted-foreground">{PAGOS[k].detalle}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        {pago !== "ninguno" && (
          <Field label="Medio" htmlFor="co-medio">
            <Select value={medio} onValueChange={(v) => setMedio(v as MedioPago)}>
              <SelectTrigger id="co-medio" className="w-full">
                <SelectValue>{MEDIOS_PAGO[medio]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(MEDIOS_PAGO) as MedioPago[]).map((m) => (
                  <SelectItem key={m} value={m}>
                    {MEDIOS_PAGO[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field label="Nota (opcional)" htmlFor="co-nota" className={cn(pago === "ninguno" && "sm:col-span-2")}>
          <Input id="co-nota" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="N.º de factura, remito…" maxLength={200} />
        </Field>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente || items.length === 0}>
          {pendiente ? "Registrando…" : `Registrar compra${total > 0 ? ` · ${pesos(total)}` : ""}`}
        </Button>
      </DialogFooter>
    </form>
  )
}

function DetalleCompra({ compra, productos, cerrar }: { compra: Compra | null; productos: Producto[]; cerrar: () => void }) {
  const [motivo, setMotivo] = useState("")
  const [anulando, setAnulando] = useState(false)
  const [pendiente, start] = useTransition()
  const precio = new Map(productos.map((p) => [p.id, p.precio]))
  const salir = () => {
    setMotivo("")
    setAnulando(false)
    cerrar()
  }

  return (
    <Dialog open={!!compra} onOpenChange={(o) => !o && salir()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {compra && (
          <>
            <DialogHeader>
              <DialogTitle>
                Compra del {fecha(compra.fecha)}
                {compra.anulada && <span className="ml-2 rounded-full bg-bad-soft px-2 py-0.5 align-middle text-xs font-semibold text-bad">Anulada</span>}
              </DialogTitle>
              <DialogDescription>
                {compra.proveedor ?? "Sin proveedor"} · {PAGOS[compra.pago].label.toLowerCase()} · registró {compra.usuario || "—"} el {fechaHora(compra.fecha)}
              </DialogDescription>
            </DialogHeader>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4 text-xs">Producto</TableHead>
                    <TableHead className="text-right text-xs">Cant.</TableHead>
                    <TableHead className="text-right text-xs">Costo</TableHead>
                    <TableHead className="hidden text-right text-xs sm:table-cell">Margen</TableHead>
                    <TableHead className="pr-4 text-right text-xs">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {compra.items.map((i) => (
                    <TableRow key={i.productoId}>
                      <TableCell className="pl-4 font-medium">{i.producto}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.cantidad}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {pesos(i.costo)}
                        {i.costo > 0 && i.costo !== i.costoAnterior && <span className="block text-xs text-muted-foreground">antes {pesos(i.costoAnterior)}</span>}
                      </TableCell>
                      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{precio.has(i.productoId) ? `${margen(precio.get(i.productoId)!, i.costo)} %` : "—"}</TableCell>
                      <TableCell className="pr-4 text-right font-semibold tabular-nums">{pesos(i.cantidad * i.costo)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={3} className="pl-4 text-muted-foreground sm:hidden">
                      Total
                    </TableCell>
                    <TableCell colSpan={4} className="hidden pl-4 text-muted-foreground sm:table-cell">
                      Total
                    </TableCell>
                    <TableCell className="pr-4 text-right text-base font-semibold tabular-nums">{pesos(compra.total)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            {compra.nota && <p className="text-sm text-muted-foreground">Nota: {compra.nota}</p>}
            {compra.anulada ? (
              <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Anulada: {compra.motivoAnulacion}</p>
            ) : anulando ? (
              <form
                className="flex flex-col gap-3 rounded-lg border border-bad/40 p-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  const r = anularCompraSchema.safeParse({ compraId: compra.id, motivo })
                  if (!r.success) return void toast.error(r.error.issues[0]?.message)
                  start(async () => {
                    const res = await anularCompra(r.data)
                    if (!res.ok) return void toast.error(res.error)
                    toast.success("Compra anulada. Se descontó el stock.")
                    salir()
                  })
                }}
              >
                <p className="text-sm">Se descuenta el stock que sumó, el costo de cada producto vuelve al anterior y, si se pagó, se anula el egreso.</p>
                <Field label="Motivo" htmlFor="co-motivo">
                  <Textarea id="co-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={200} autoFocus />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setAnulando(false)}>
                    Volver
                  </Button>
                  <Button type="submit" variant="destructive" disabled={pendiente}>
                    {pendiente ? "Anulando…" : "Anular compra"}
                  </Button>
                </div>
              </form>
            ) : (
              <DialogFooter>
                <Button variant="outline" className="text-bad hover:text-bad" onClick={() => setAnulando(true)}>
                  Anular compra
                </Button>
                <Button onClick={salir}>Listo</Button>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
