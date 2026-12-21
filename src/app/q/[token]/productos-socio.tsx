"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, ChevronLeft, ChevronRight, Pointer, CircleAlert } from "@/components/iconos"
import { pesos } from "@/lib/format"
import { CATEGORIAS_PRODUCTO, UBICACIONES_PRODUCTO } from "@/lib/labels"
import { cn } from "@/lib/utils"
import type { ProductoSocio, ResultadoProductos } from "@/lib/actions/qr"
import type { CategoriaProducto, UbicacionProducto } from "@/types/domain"

type Estado = { tipo: "cargando" } | { tipo: "error"; mensaje: string } | { tipo: "listo"; productos: ProductoSocio[] }

/** Precios de los productos que el gimnasio quiere mostrar: el socio elige heladera o mostrador y toca un producto para ver su precio. Solo consulta. */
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
        <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">{lugar ? UBICACIONES_PRODUCTO[lugar] : "Productos"}</h1>
        <p className="text-muted-foreground">{lugar ? "Tocá un producto para ver su precio." : "Elegí dónde mirar. Los precios son solo de consulta: se pagan en recepción."}</p>
      </div>

      {estado.tipo === "cargando" && (
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3" aria-busy="true" aria-label="Cargando productos">
          <div className="carga-brillo h-56 rounded-2xl" />
          <div className="carga-brillo h-56 rounded-2xl" />
        </div>
      )}
      {estado.tipo === "error" && <p role="alert" className="flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
          {estado.mensaje}
        </p>}
      {estado.tipo === "listo" && estado.productos.length === 0 && (
        <p className="rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm text-muted-foreground">El gimnasio todavía no cargó productos para mostrar.</p>
      )}
      {estado.tipo === "listo" && estado.productos.length > 0 && !lugar && <ElegirLugar productos={estado.productos} onElegir={setLugar} />}
      {estado.tipo === "listo" && lugar && <Escena key={lugar} lugar={lugar} productos={estado.productos.filter((p) => p.ubicacion === lugar)} />}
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
            className="flex min-h-56 min-w-0 flex-col items-center justify-between gap-3 surface rounded-2xl border bg-card p-4 text-center transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-none hover:bg-muted active:scale-[0.97] disabled:opacity-50"
          >
            {u === "heladera" ? <IconoHeladera className="h-36 max-w-full" /> : <IconoMostrador className="h-36 max-w-full" />}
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

/** La heladera o el mostrador con los productos adentro; abajo, la etiqueta con el precio del elegido. */
function Escena({ lugar, productos }: { lugar: UbicacionProducto; productos: ProductoSocio[] }) {
  const [sel, setSel] = useState<number | null>(null)
  const [dir, setDir] = useState<"next" | "prev">("next")
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const inicioX = useRef<number | null>(null)
  const total = productos.length
  const porFila = lugar === "heladera" ? 3 : 4
  // Siempre algunos estantes, aunque haya pocos productos, para que se lea como heladera o vitrina.
  const cantFilas = Math.max(Math.ceil(total / porFila), lugar === "heladera" ? 4 : 2)
  const filas = Array.from({ length: cantFilas }, (_, f) => productos.slice(f * porFila, f * porFila + porFila))

  const ir = useCallback(
    (paso: 1 | -1) => {
      setDir(paso === 1 ? "next" : "prev")
      setSel((x) => ((x ?? (paso === 1 ? -1 : 0)) + paso + total) % total)
    },
    [total],
  )

  // Con las flechas, el producto elegido queda a la vista dentro de la escena.
  useEffect(() => {
    if (sel === null) return
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    refs.current[sel]?.scrollIntoView({ block: "center", behavior: quieto ? "auto" : "smooth" })
  }, [sel])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1)
      if (e.key === "ArrowLeft") ir(-1)
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [ir])

  const items = filas.map((fila, f) => (
    <div
      key={f}
      className={cn(
        "grid min-h-[104px] items-end gap-1.5 pt-3",
        porFila === 3 ? "grid-cols-3" : "grid-cols-4",
        lugar === "heladera" ? "border-b-[5px] border-primary/35 pb-1" : "border-b-[3px] border-primary/25 pb-1",
      )}
    >
      {fila.map((p, j) => {
        const i = f * porFila + j
        const elegido = sel === i
        return (
          <button
            key={i}
            ref={(el) => {
              refs.current[i] = el
            }}
            onClick={() => {
              setDir(sel === null || i > sel ? "next" : "prev")
              setSel(i)
            }}
            aria-pressed={elegido}
            aria-label={`${p.nombre}: ver precio`}
            style={{ animationDelay: `${(lugar === "heladera" ? 560 : 120) + Math.min(i, 12) * 45}ms` }}
            className="item-cae flex min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "grid place-items-center rounded-full transition-[transform,opacity] duration-200 ease-(--ease-out) active:scale-95",
                elegido && "-translate-y-2 scale-110",
                sel !== null && !elegido && "opacity-45",
                sel === null && i === 0 && "pista",
              )}
            >
              <Figura producto={p} indice={i} />
            </span>
            <span className={cn("line-clamp-2 text-center text-[10px] leading-tight", elegido ? "font-semibold text-foreground" : "text-muted-foreground")}>{p.nombre}</span>
          </button>
        )
      })}
    </div>
  ))

  return (
    <div className="flex flex-col gap-4">
      {lugar === "heladera" ? <Heladera>{items}</Heladera> : <Mostrador>{items}</Mostrador>}

      <div
        className="sticky bottom-3 z-10 touch-pan-y select-none"
        onPointerDown={(e) => (inicioX.current = e.clientX)}
        onPointerUp={(e) => {
          if (inicioX.current === null) return
          const dx = e.clientX - inicioX.current
          inicioX.current = null
          if (Math.abs(dx) > 48) ir(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => (inicioX.current = null)}
      >
        <div className="flex items-center gap-2 rounded-2xl border bg-card/95 p-2 shadow-lg backdrop-blur" aria-live="polite">
          <FlechaBoton etiqueta="Producto anterior" onClick={() => ir(-1)} disabled={total < 2}>
            <ChevronLeft className="size-6" />
          </FlechaBoton>
          {sel === null ? (
            <p className="flex min-h-24 flex-1 items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <Pointer className="size-4 shrink-0" /> Tocá un producto
            </p>
          ) : (
            <div key={sel} className={cn("min-h-24 min-w-0 flex-1 py-1 text-center", dir === "next" ? "prod-next" : "prod-prev")}>
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {CATEGORIAS_PRODUCTO[productos[sel].categoria as CategoriaProducto] ?? productos[sel].categoria} · {sel + 1} de {total}
              </p>
              <p className="truncate font-semibold">{productos[sel].nombre}</p>
              <p className="precio-in num-display mt-0.5 text-4xl text-primary tabular-nums">{pesos(productos[sel].precio)}</p>
            </div>
          )}
          <FlechaBoton etiqueta="Producto siguiente" onClick={() => ir(1)} disabled={total < 2 && sel !== null}>
            <ChevronRight className="size-6" />
          </FlechaBoton>
        </div>
      </div>
    </div>
  )
}

function FlechaBoton({ etiqueta, onClick, disabled, children }: { etiqueta: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      className="grid size-12 shrink-0 place-items-center rounded-full border bg-background transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-muted active:scale-95 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

/** Heladera vertical: la puerta de vidrio se abre al entrar y adentro están los estantes. */
function Heladera({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[300px]">
      <div className="relative rounded-[26px] border-[6px] border-primary/70 bg-linear-to-b from-primary/15 via-card to-card px-3 pt-5 pb-4">
        <div aria-hidden className="absolute inset-x-8 top-1.5 h-1.5 rounded-full bg-primary/50 blur-[2px]" />
        {children}
        <div
          aria-hidden
          className="puerta-abre pointer-events-none absolute -inset-[6px] rounded-[26px] border-[6px] border-primary bg-primary/20 backdrop-blur-[2px]"
        >
          <span className="absolute top-1/2 right-3 h-16 w-2 -translate-y-1/2 rounded-full bg-primary" />
          <span className="absolute top-6 left-6 h-24 w-3 -rotate-12 rounded-full bg-white/15" />
        </div>
      </div>
      <div aria-hidden className="flex justify-between px-6">
        <span className="h-2.5 w-5 rounded-b-md bg-primary/60" />
        <span className="h-2.5 w-5 rounded-b-md bg-primary/60" />
      </div>
    </div>
  )
}

/** Mostrador con vitrina de vidrio arriba y frente del mueble abajo. */
function Mostrador({ children }: { children: React.ReactNode }) {
  return (
    <div className="enter mx-auto w-full max-w-[360px]">
      <div className="relative overflow-hidden rounded-t-2xl border-4 border-b-0 border-primary/60 bg-primary/5 px-2.5 pt-1 pb-2">
        <span aria-hidden className="pointer-events-none absolute -top-6 left-10 h-48 w-6 rotate-[24deg] bg-white/5" />
        {children}
      </div>
      <div aria-hidden className="-mx-2 h-3 rounded-md bg-primary" />
      <div aria-hidden className="mx-1 flex h-16 items-center justify-center gap-2 rounded-b-xl border-4 border-t-0 border-primary/60 bg-primary/15">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="h-9 w-1.5 rounded-full bg-primary/30" />
        ))}
      </div>
    </div>
  )
}

const TONOS = ["text-primary", "text-warn", "text-clase", "text-ok"]

function variante(nombre: string) {
  let h = 0
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Dibujo plano del producto según su categoría (botella o lata, pote, paquete, remera, shaker). */
function Figura({ producto, indice }: { producto: ProductoSocio; indice: number }) {
  const v = variante(producto.nombre)
  const tono = TONOS[(v + indice) % TONOS.length]
  const etiqueta = "fill-card/75"
  let forma: React.ReactNode
  switch (producto.categoria) {
    case "bebidas":
      forma =
        v % 2 === 0 ? (
          <>
            <rect x="16" y="2" width="8" height="5" rx="1.5" className="fill-current" />
            <path d="M16 7h8v5c0 2 5 4 5 9v33a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4V21c0-5 5-7 5-9z" className="fill-current opacity-85" />
            <rect x="11" y="30" width="18" height="12" className={etiqueta} />
          </>
        ) : (
          <>
            <rect x="11" y="12" width="18" height="3" rx="1.5" className="fill-current opacity-60" />
            <rect x="10" y="14" width="20" height="44" rx="3" className="fill-current opacity-85" />
            <rect x="10" y="28" width="20" height="12" className={etiqueta} />
          </>
        )
      break
    case "suplementos":
      forma = (
        <>
          <rect x="5" y="20" width="30" height="7" rx="2" className="fill-current" />
          <path d="M7 27h26l-2 28a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" className="fill-current opacity-85" />
          <rect x="10" y="35" width="20" height="11" rx="1" className={etiqueta} />
        </>
      )
      break
    case "snacks":
      forma = (
        <>
          <path d="M9 16h22l1 38a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" className="fill-current opacity-85" />
          <path d="M9 16l2.75-4 2.75 4 2.75-4 2.75 4 2.75-4 2.75 4 2.75-4L31 16" className="fill-none stroke-current" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="20" cy="36" r="7" className={etiqueta} />
        </>
      )
      break
    case "merchandising":
      forma = (
        <>
          <path d="M14 18l-9 6 4 8 4-2v26h14V30l4 2 4-8-9-6c-1 3-3.5 5-6 5s-5-2-6-5z" className="fill-current opacity-85" />
          <rect x="15" y="34" width="10" height="6" rx="1" className={etiqueta} />
        </>
      )
      break
    default:
      forma = (
        <>
          <rect x="18" y="8" width="4" height="5" rx="1" className="fill-current" />
          <rect x="13" y="12" width="14" height="7" rx="2" className="fill-current" />
          <path d="M13 19h14l-1.5 36a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3z" className="fill-current opacity-85" />
          <path d="M17 28h6M17 34h6M17 40h6" className="stroke-card/75" strokeWidth="2" strokeLinecap="round" />
        </>
      )
  }
  return (
    <svg viewBox="0 0 40 60" className={cn("h-14 w-auto drop-shadow-sm", tono)} aria-hidden>
      {forma}
    </svg>
  )
}

function IconoHeladera({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden>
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
      <rect x="76" y="62" width="4" height="26" rx="2" className="fill-primary" />
    </svg>
  )
}

function IconoMostrador({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 110" className={className} aria-hidden>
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
