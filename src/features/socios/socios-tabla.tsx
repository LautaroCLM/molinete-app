"use client"

import { useAvisar } from "@/features/avisos/use-avisar"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table"
import { ArrowDownUp, Search, MoreHorizontal, ChevronLeft, ChevronRight, Snowflake, X, UserCheck } from "@/components/iconos"
import { congelamiento } from "@/lib/domain/cuota"
import { differenceInCalendarDays, parseISO, startOfMonth, subMonths, subYears } from "date-fns"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { BarraMasiva } from "./socios-masivo"
import { estadoApto, sinApto } from "@/lib/domain/apto"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { usePanel } from "@/components/layout/panel-context"
import { dni, fecha, hace, normalizar } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { FiltroSocios } from "@/lib/data"
import type { SocioParaAvisar } from "@/features/avisos/avisos-cuotas"

/** Lo mínimo de cada socio para la tabla (y para avisar por WhatsApp desde el menú de la fila). */
export interface FilaSocio extends SocioParaAvisar {
  dni: string
  activo: boolean
  ultimaAsistencia: string | null
  congeladoDesde: string | null
  congeladoHasta: string | null
  altaQr: boolean
  aptoVence: string | null
  planId: string
  fechaAlta: string
}

type FiltroPlan = "todos" | "sin_plan" | (string & {})
type FiltroVisita = "todas" | "semana" | "15" | "30" | "60" | "nunca"
type FiltroAlta = "todas" | "mes" | "3m" | "1a"

const VISITAS: { id: FiltroVisita; label: string }[] = [
  { id: "todas", label: "Cualquier última visita" },
  { id: "semana", label: "Vino en los últimos 7 días" },
  { id: "15", label: "No viene hace más de 15 días" },
  { id: "30", label: "No viene hace más de 30 días" },
  { id: "60", label: "No viene hace más de 60 días" },
  { id: "nunca", label: "Nunca vino" },
]
const ALTAS: { id: FiltroAlta; label: string }[] = [
  { id: "todas", label: "Cualquier antigüedad" },
  { id: "mes", label: "Se sumaron este mes" },
  { id: "3m", label: "Hace menos de 3 meses" },
  { id: "1a", label: "Hace más de 1 año" },
]

/** Filtros extra (plan, última visita, antigüedad), combinables con la pestaña. */
function pasaExtra(s: FilaSocio, plan: FiltroPlan, visita: FiltroVisita, alta: FiltroAlta, hoy: Date) {
  if (plan === "sin_plan" ? !!s.planTipo : plan !== "todos" && s.planId !== plan) return false
  if (visita !== "todas") {
    const dias = s.ultimaAsistencia ? differenceInCalendarDays(hoy, parseISO(s.ultimaAsistencia)) : null
    if (visita === "nunca" ? dias !== null : dias === null || (visita === "semana" ? dias > 7 : dias <= Number(visita))) return false
  }
  if (alta !== "todas") {
    const f = parseISO(s.fechaAlta)
    if (alta === "mes" && f < startOfMonth(hoy)) return false
    if (alta === "3m" && f < subMonths(hoy, 3)) return false
    if (alta === "1a" && f > subYears(hoy, 1)) return false
  }
  return true
}

/** Filtros de la tabla: los del servidor más "nuevos" (se registraron solos por el QR y todavía no tienen plan). */
export type FiltroTabla = FiltroSocios | "nuevos" | "sin_apto"

/** Se registró desde el QR y nadie le cobró todavía: recepción tiene que "aprobarlo" cobrándole el plan. */
export function esNuevoQr(s: Pick<FilaSocio, "altaQr" | "activo" | "planTipo">) {
  return s.altaQr && s.activo && !s.planTipo
}

const FILTROS: { id: FiltroTabla; label: string }[] = [
  { id: "nuevos", label: "Nuevos por QR" },
  { id: "todos", label: "Todos" },
  { id: "activos", label: "Activos" },
  { id: "por_vencer", label: "Por vencer" },
  { id: "vencidos", label: "Vencidos" },
  { id: "inactivos", label: "Inactivos" },
  { id: "sin_apto", label: "Sin apto" },
]

function pasaFiltro(s: FilaSocio, f: FiltroTabla) {
  const e = s.estado
  if (f === "nuevos") return esNuevoQr(s)
  if (f === "activos") return s.activo
  if (f === "por_vencer") return e === "por_vencer"
  if (f === "vencidos") return e === "vencido" || e === "en_gracia"
  if (f === "inactivos") return !s.activo
  if (f === "sin_apto") return s.activo && sinApto(estadoApto(s.aptoVence))
  return true
}

export function SociosTabla({
  socios,
  filtroInicial,
  exigirApto,
  ultimos,
}: {
  socios: FilaSocio[]
  filtroInicial: FiltroTabla
  exigirApto: boolean
  ultimos: Record<string, string>
}) {
  const [filtro, setFiltro] = useState<FiltroTabla>(filtroInicial)
  const [q, setQ] = useState("")
  const [sorting, setSorting] = useState<SortingState>([])
  const [plan, setPlan] = useState<FiltroPlan>("todos")
  const [visita, setVisita] = useState<FiltroVisita>("todas")
  const [alta, setAlta] = useState<FiltroAlta>("todas")
  const [elegidos, setElegidos] = useState<Set<string>>(() => new Set())
  const { abrir, puede, planes } = usePanel()
  const hayExtra = plan !== "todos" || visita !== "todas" || alta !== "todas"
  // La casilla para elegir varios aparece si hay alguna acción masiva para hacer.
  const masivas = puede("socios.editar") || puede("exportar") || puede("mensajes.editar")
  // Cada acción depende de su módulo: llegada (Asistencias), cobro (Caja), edición y aviso de cuota (Socios).
  const llega = puede("asistencias.editar")
  const cobra = puede("caja.editar")
  const edita = puede("socios.editar")
  const router = useRouter()
  const { aplica, avisar } = useAvisar()

  // Los conteos de las pestañas respetan los filtros extra.
  const base = useMemo(() => {
    const hoy = new Date()
    return socios.filter((s) => pasaExtra(s, plan, visita, alta, hoy))
  }, [socios, plan, visita, alta])
  const conteos = useMemo(
    () => Object.fromEntries(FILTROS.map((f) => [f.id, base.filter((s) => pasaFiltro(s, f.id)).length])) as Record<FiltroTabla, number>,
    [base],
  )

  const datos = useMemo(() => {
    const n = normalizar(q)
    // Los nuevos por QR van primero (hasta que se ordene por una columna): son los que esperan aprobación.
    return base
      .filter((s) => pasaFiltro(s, filtro) && (!n || normalizar(`${s.nombre} ${s.apellido} ${s.apellido} ${s.nombre} ${s.dni}`).includes(n)))
      .sort((a, b) => Number(esNuevoQr(b)) - Number(esNuevoQr(a)))
  }, [base, filtro, q])
  const todosElegidos = datos.length > 0 && datos.every((s) => elegidos.has(s.id))
  const algunoElegido = datos.some((s) => elegidos.has(s.id))
  const filasElegidas = useMemo(() => socios.filter((s) => elegidos.has(s.id)), [socios, elegidos])
  const alternar = (id: string, v: boolean) =>
    setElegidos((xs) => {
      const n = new Set(xs)
      if (v) n.add(id)
      else n.delete(id)
      return n
    })

  const columnas = useMemo<ColumnDef<FilaSocio>[]>(
    () => [
      {
        id: "elegir",
        enableSorting: false,
        header: () => null,
        cell: ({ row: { original: s } }) => (
          <Checkbox checked={elegidos.has(s.id)} onCheckedChange={(v) => alternar(s.id, v === true)} aria-label={`Elegir a ${s.nombre} ${s.apellido}`} />
        ),
      },
      {
        id: "socio",
        accessorFn: (s) => `${s.apellido} ${s.nombre}`,
        header: "Socio",
        cell: ({ row: { original: s } }) => (
          <Link href={`/clientes/${s.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
            <SocioAvatar id={s.id} nombre={s.nombre} apellido={s.apellido} />
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-semibold">
                  {s.apellido}, {s.nombre}
                </span>
                {esNuevoQr(s) && (
                  <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">Nuevo · por QR</span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">
                DNI {dni(s.dni)}
                {s.altaQr && !esNuevoQr(s) && " · Se registró desde el QR"}
              </span>
            </span>
          </Link>
        ),
      },
      {
        id: "plan",
        accessorFn: (s) => s.plan,
        header: "Plan",
        cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
      },
      {
        id: "estado",
        accessorFn: (s) => s.dias ?? (s.estado === "por_clase" ? 999 : -999),
        header: "Estado",
        cell: ({ row: { original: s } }) =>
          esNuevoQr(s) ? (
            <span className="text-sm text-muted-foreground">Sin plan todavía</span>
          ) : (
          <div className="flex flex-col items-start gap-0.5">
            <span className="flex items-center gap-1.5">
              <EstadoBadge estado={s.estado} />
              {congelamiento(s)?.estado === "congelada" && (
                <span title={congelamiento(s)!.texto} role="img" aria-label={congelamiento(s)!.texto}>
                  <Snowflake className="size-4 text-clase" />
                </span>
              )}
            </span>
            {s.vencimiento && s.estado !== "inactivo" && (
              <span className="text-xs text-muted-foreground">
                {s.estado === "vencido" || s.estado === "en_gracia" ? "Venció" : "Vence"} {fecha(s.vencimiento)}
              </span>
            )}
          </div>
          ),
      },
      {
        id: "ultima",
        accessorFn: (s) => s.ultimaAsistencia ?? "",
        header: "Última visita",
        cell: ({ row: { original: s } }) =>
          s.ultimaAsistencia ? (
            <span className="text-muted-foreground first-letter:uppercase">{hace(s.ultimaAsistencia)}</span>
          ) : (
            <span className="text-muted-foreground">Nunca</span>
          ),
      },
      {
        id: "telefono",
        accessorKey: "telefono",
        header: "Teléfono",
        enableSorting: false,
        cell: ({ getValue }) => <span className="whitespace-nowrap text-muted-foreground tabular-nums">{getValue<string>()}</span>,
      },
      {
        id: "acciones",
        header: () => <span className="sr-only">Acciones</span>,
        enableSorting: false,
        cell: ({ row: { original: s } }) => (
          <div className="flex items-center justify-end gap-1">
            {!cobra && !llega ? null : esNuevoQr(s) ? (
              cobra && <Button size="sm" className="hidden sm:inline-flex" onClick={() => abrir({ tipo: "cobro", socioId: s.id })}>
                <UserCheck /> Aprobar y cobrar
              </Button>
            ) : (
              <>
                {llega && (
                  <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => abrir({ tipo: "llegada", socioId: s.id })}>
                    Llegó
                  </Button>
                )}
                {cobra && (
                  <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => abrir({ tipo: "cobro", socioId: s.id })}>
                    Cobrar
                  </Button>
                )}
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Más acciones para ${s.nombre} ${s.apellido}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {llega && <DropdownMenuItem className="sm:hidden" onSelect={() => abrir({ tipo: "llegada", socioId: s.id })}>Registrar llegada</DropdownMenuItem>}
                {cobra && (
                  <DropdownMenuItem className="sm:hidden" onSelect={() => abrir({ tipo: "cobro", socioId: s.id })}>
                    {esNuevoQr(s) ? "Aprobar y cobrar" : "Cobrar"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => router.push(`/clientes/${s.id}`)}>Ver ficha</DropdownMenuItem>
                {edita && <DropdownMenuItem onSelect={() => router.push(`/clientes/${s.id}/editar`)}>Editar datos</DropdownMenuItem>}
                <DropdownMenuSeparator />
                {edita && aplica(s)?.telefonoOk && <DropdownMenuItem onSelect={() => avisar(s)}>Avisar la cuota por WhatsApp</DropdownMenuItem>}
                <DropdownMenuItem asChild>
                  <a href={`https://wa.me/549${s.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                    Escribir por WhatsApp
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [abrir, router, aplica, avisar, llega, cobra, edita, elegidos],
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const tabla = useReactTable({
    data: datos,
    columns: columnas,
    state: { sorting, columnVisibility: { elegir: masivas } },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
    autoResetPageIndex: true,
  })

  function elegirFiltro(f: FiltroTabla) {
    setFiltro(f)
    const url = new URL(window.location.href)
    if (f === "todos") url.searchParams.delete("filtro")
    else url.searchParams.set("filtro", f)
    window.history.replaceState(null, "", url)
  }

  const pagina = tabla.getState().pagination
  const desde = datos.length === 0 ? 0 : pagina.pageIndex * pagina.pageSize + 1
  const hasta = Math.min(datos.length, (pagina.pageIndex + 1) * pagina.pageSize)

  return (
    <div className="surface rounded-xl border bg-card">
      <div className="flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Filtrar socios" className="flex gap-1 overflow-x-auto">
          {FILTROS.filter((f) => (f.id !== "nuevos" || conteos.nuevos > 0 || filtro === "nuevos") && (f.id !== "sin_apto" || exigirApto || filtro === "sin_apto")).map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filtro === f.id}
              onClick={() => elegirFiltro(f.id)}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                filtro === f.id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
              <span className={cn("text-xs tabular-nums", filtro === f.id ? "opacity-70" : "opacity-60")}>{conteos[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre o DNI"
            className="pr-9 pl-9"
            aria-label="Buscar socios"
            autoFocus
          />
          {q && (
            <button
              onClick={() => setQ("")}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
        <Select value={plan} onValueChange={(v) => setPlan(v)}>
          <SelectTrigger size="sm" className="w-full sm:w-auto" aria-label="Filtrar por plan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los planes</SelectItem>
            {planes.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nombre}
                {!p.activo && " (archivado)"}
              </SelectItem>
            ))}
            <SelectItem value="sin_plan">Sin plan</SelectItem>
          </SelectContent>
        </Select>
        <Select value={visita} onValueChange={(v) => setVisita(v as FiltroVisita)}>
          <SelectTrigger size="sm" className="w-full sm:w-auto" aria-label="Filtrar por última visita">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VISITAS.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={alta} onValueChange={(v) => setAlta(v as FiltroAlta)}>
          <SelectTrigger size="sm" className="w-full sm:w-auto" aria-label="Filtrar por antigüedad">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ALTAS.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hayExtra && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPlan("todos")
              setVisita("todas")
              setAlta("todas")
            }}
          >
            <X /> Limpiar filtros
          </Button>
        )}
      </div>

      <Table>
        <TableHeader>
          {tabla.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id} className="hover:bg-transparent">
              {hg.headers.map((h) => (
                <TableHead
                  key={h.id}
                  className={cn(
                    "h-10 text-xs text-muted-foreground first:pl-4 last:pr-4",
                    h.column.id === "elegir" && "w-10 pr-0",
                    (h.column.id === "telefono" || h.column.id === "ultima") && "hidden xl:table-cell",
                    h.column.id === "plan" && "hidden md:table-cell",
                  )}
                >
                  {h.column.id === "elegir" ? (
                    <Checkbox
                      checked={todosElegidos ? true : algunoElegido ? "indeterminate" : false}
                      onCheckedChange={(v) =>
                        setElegidos((xs) => {
                          const n = new Set(xs)
                          for (const s of datos) {
                            if (v === true) n.add(s.id)
                            else n.delete(s.id)
                          }
                          return n
                        })
                      }
                      aria-label={todosElegidos ? "Quitar a todos los de la lista" : `Elegir a los ${datos.length} de la lista`}
                    />
                  ) : h.column.getCanSort() ? (
                    <button onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-foreground">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      <ArrowDownUp className={cn("size-3", h.column.getIsSorted() ? "opacity-100" : "opacity-40")} />
                    </button>
                  ) : (
                    flexRender(h.column.columnDef.header, h.getContext())
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {tabla.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columnas.length} className="py-12 text-center text-muted-foreground">
                {q ? `No hay socios que coincidan con “${q}”.` : "No hay socios en este filtro."}
              </TableCell>
            </TableRow>
          ) : (
            tabla.getRowModel().rows.map((row) => (
              <TableRow key={row.id} data-state={elegidos.has(row.original.id) ? "selected" : undefined} className={cn(!row.original.activo && "opacity-60")}>
                {row.getVisibleCells().map((c) => (
                  <TableCell
                    key={c.id}
                    className={cn(
                      "py-2.5 first:pl-4 last:pr-4",
                      c.column.id === "elegir" && "w-10 pr-0",
                      (c.column.id === "telefono" || c.column.id === "ultima") && "hidden xl:table-cell",
                      c.column.id === "plan" && "hidden md:table-cell",
                    )}
                  >
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {filasElegidas.length > 0 && <BarraMasiva elegidos={filasElegidas} limpiar={() => setElegidos(new Set())} ultimos={ultimos} />}

      <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
        <span>
          {desde}–{hasta} de {datos.length} socios
        </span>
        <div className="flex gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => tabla.previousPage()} disabled={!tabla.getCanPreviousPage()} aria-label="Página anterior">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => tabla.nextPage()} disabled={!tabla.getCanNextPage()} aria-label="Página siguiente">
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  )
}
