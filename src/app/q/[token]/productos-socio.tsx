"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react"
import { pesos } from "@/lib/format"
import { CATEGORIAS_PRODUCTO, UBICACIONES_PRODUCTO } from "@/lib/labels"
import { cn } from "@/lib/utils"
import type { ProductoSocio, ResultadoProductos } from "@/lib/actions/qr"
import type { CategoriaProducto, UbicacionProducto } from "@/types/domain"

type Estado = { tipo: "cargando" } | { tipo: "error"; mensaje: string } | { tipo: "listo"; productos: ProductoSocio[] }

/** Precios de los productos que el gimnasio quiere mostrar: primero elige heladera o mostrador, después recorre los productos. Solo consulta. */
export function ProductosSocio({ onCargar, onVolver }: { onCargar: () => Promise<ResultadoProductos>; onVolver: () => void }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" })
  const [lugar, setLugar] = useState<UbicacionProducto | null>(null)

  useEffect(() => {
    let vigente = true
    onCargar().then((r) => {
      if (vigente) setEstado(r.ok ? { tipo: "listo", productos: r.productos } : { tipo: "error", mensaje: r.mensaje })
    })
    return () => {
      vigente = false
    }
    // Se carga una sola vez al abrir la sección.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-1 flex-col gap-5">
      <button
        onClick={() => (lugar ? setLugar(null) : onVolver())}
        className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start pr-3 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {lugar ? "Elegir otro lugar" : "Volver a mi perfil"}
      </button>

      <div>
        <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">Productos</h1>
        <p className="text-muted-foreground">{lugar ? `Lo que hay en la ${UBICACIONES_PRODUCTO[lugar].toLowerCase()}.` : "Elegí dónde mirar. Los precios son solo de consulta: se pagan en recepción."}</p>
      </div>

      {estado.tipo === "cargando" && (
        <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="Cargando productos">
          <div className="shimmer h-56 rounded-2xl" />
          <div className="shimmer h-56 rounded-2xl" />
        </div>
      )}
      {estado.tipo === "error" && <p className="rounded-xl border-l-4 border-destructive bg-muted/50 px-4 py-3 text-sm font-medium">{estado.mensaje}</p>}
      {estado.tipo === "listo" && estado.productos.length === 0 && (
        <p className="rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm text-muted-foreground">El gimnasio todavía no cargó productos para mostrar.</p>
      )}
      {estado.tipo === "listo" && estado.productos.length > 0 && !lugar && <ElegirLugar productos={estado.productos} onElegir={setLugar} />}
      {estado.tipo === "listo" && lugar && <Recorrido key={lugar} lugar={lugar} productos={estado.productos.filter((p) => p.ubicacion === lugar)} />}
    </div>
  )
}

function ElegirLugar({ productos, onElegir }: { productos: ProductoSocio[]; onElegir: (u: UbicacionProducto) => void }) {
  return (
    <div className="stagger grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
      {(["heladera", "mostrador"] as const).map((u) => {
        const cant = productos.filter((p) => p.ubicacion === u).length
        return (
          <button
            key={u}
            onClick={() => onElegir(u)}
            disabled={cant === 0}
            className="flex min-h-56 min-w-0 flex-col items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-center transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-muted active:scale-[0.97] disabled:opacity-50"
          >
            {u === "heladera" ? <Heladera className="h-36 max-w-full" /> : <Mostrador className="h-36 max-w-full" />}
            <span>
              <span className="block font-semibold">{UBICACIONES_PRODUCTO[u]}</span>
              <span className="text-xs text-muted-foreground">{cant === 0 ? "Sin productos" : `${cant} ${cant === 1 ? "producto" : "productos"}`}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

function Recorrido({ lugar, productos }: { lugar: UbicacionProducto; productos: ProductoSocio[] }) {
  const [i, setI] = useState(0)
  const [dir, setDir] = useState<"next" | "prev">("next")
  const inicioX = useRef<number | null>(null)
  const total = productos.length
  const p = productos[i]

  const ir = useCallback(
    (paso: 1 | -1) => {
      setDir(paso === 1 ? "next" : "prev")
      setI((x) => (x + paso + total) % total)
    },
    [total],
  )

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1)
      if (e.key === "ArrowLeft") ir(-1)
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [ir])

  return (
    <div className="flex flex-col gap-4">
      <div className="enter flex justify-center rounded-2xl bg-muted/50 py-5">{lugar === "heladera" ? <Heladera abierta className="h-44" /> : <Mostrador className="h-44" />}</div>

      <div
        className="touch-pan-y select-none"
        onPointerDown={(e) => (inicioX.current = e.clientX)}
        onPointerUp={(e) => {
          if (inicioX.current === null) return
          const dx = e.clientX - inicioX.current
          inicioX.current = null
          if (Math.abs(dx) > 48) ir(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => (inicioX.current = null)}
      >
        <article key={i} className={cn("rounded-2xl border bg-card p-6 text-center", dir === "next" ? "prod-next" : "prod-prev")} aria-live="polite">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{CATEGORIAS_PRODUCTO[p.categoria as CategoriaProducto] ?? p.categoria}</p>
          <h2 className="mt-1 font-display text-2xl leading-tight font-semibold text-balance">{p.nombre}</h2>
          <p className="num-display mt-4 text-5xl tabular-nums">{pesos(p.precio)}</p>
        </article>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => ir(-1)}
          disabled={total < 2}
          aria-label="Producto anterior"
          className="grid size-14 place-items-center rounded-full border bg-card transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-muted active:scale-95 disabled:opacity-40"
        >
          <ChevronLeft className="size-6" />
        </button>
        <p className="text-sm text-muted-foreground tabular-nums" aria-label={`Producto ${i + 1} de ${total}`}>
          {i + 1} de {total}
        </p>
        <button
          onClick={() => ir(1)}
          disabled={total < 2}
          aria-label="Producto siguiente"
          className="grid size-14 place-items-center rounded-full border bg-card transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-muted active:scale-95 disabled:opacity-40"
        >
          <ChevronRight className="size-6" />
        </button>
      </div>
    </div>
  )
}

/** Heladera vertical con puerta de vidrio; si está abierta, la puerta se abre al aparecer. */
function Heladera({ abierta = false, className }: { abierta?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 150" className={className} role="img" aria-label="Heladera">
      <rect x="14" y="6" width="72" height="138" rx="8" className="fill-primary/15 stroke-primary" strokeWidth="3" />
      {[44, 78, 112].map((y) => (
        <line key={y} x1="20" x2="80" y1={y} y2={y} className="stroke-primary/50" strokeWidth="2" />
      ))}
      {[
        [24, 24],
        [44, 24],
        [62, 24],
        [28, 58],
        [58, 58],
        [24, 92],
        [48, 92],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="13" height="20" rx="3" className="fill-primary/60" />
      ))}
      <g
        className={cn("origin-[14px_75px] fill-card/70 stroke-primary transition-transform duration-500 ease-(--ease-out)", abierta && "[transform:perspective(300px)_rotateY(-62deg)]")}
        style={{ transformBox: "view-box" }}
        strokeWidth="3"
      >
        <rect x="14" y="6" width="72" height="138" rx="8" />
        <rect x="76" y="62" width="4" height="26" rx="2" className="fill-primary" />
      </g>
    </svg>
  )
}

/** Mostrador con vitrina y productos arriba. */
function Mostrador({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 110" className={className} role="img" aria-label="Mostrador">
      <rect x="10" y="50" width="120" height="52" rx="6" className="fill-primary/15 stroke-primary" strokeWidth="3" />
      <rect x="10" y="44" width="120" height="10" rx="4" className="fill-primary stroke-primary" strokeWidth="2" />
      {[30, 58, 86].map((x) => (
        <rect key={x} x={x} y="64" width="24" height="26" rx="4" className="fill-card/70 stroke-primary/60" strokeWidth="2" />
      ))}
      <rect x="22" y="18" width="14" height="26" rx="4" className="fill-primary/60" />
      <rect x="42" y="26" width="16" height="18" rx="3" className="fill-primary/40" />
      <rect x="82" y="14" width="12" height="30" rx="4" className="fill-primary/60" />
      <rect x="100" y="24" width="18" height="20" rx="4" className="fill-primary/40" />
    </svg>
  )
}
