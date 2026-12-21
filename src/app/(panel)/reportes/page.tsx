import { SocioAvatar } from "@/components/shared/socio-avatar"
import Link from "next/link"
import { MessageCircle } from "@/components/iconos"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeader, Panel } from "@/components/shared/page-header"
import { Tablero, Indicador } from "@/components/shared/tablero"
import { Barras } from "@/components/shared/barras"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { SinAcceso } from "@/components/shared/sin-acceso"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { GraficoIngresosPeriodo, GraficoMeses, MapaCalor } from "@/features/reportes/graficos"
import { getFinanzas, getReportes, getSesion } from "@/lib/data"
import { tasaRenovacion } from "@/lib/domain/finanzas"
import { puede } from "@/lib/permissions"
import { CATEGORIAS_MOVIMIENTO, MEDIOS_PAGO } from "@/lib/labels"
import { fechaCorta, hace, num, pesos } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { CategoriaMovimiento, MedioPago } from "@/types/domain"

export const metadata = { title: "Reportes" }

const PERIODOS = [7, 30, 60] as const

function variacion(actual: number, anterior: number) {
  if (!anterior) return null
  return Math.round(((actual - anterior) / anterior) * 100)
}

export default async function ReportesPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { usuario, gym } = await getSesion()
  if (!puede(usuario, "reportes.ver"))
    return (
      <>
        <PageHeader titulo="Reportes" />
        <SinAcceso seccion="Reportes" />
      </>
    )

  const pedido = Number((await searchParams).dias)
  const dias = (PERIODOS as readonly number[]).includes(pedido) ? pedido : 30
  const [r, f] = await Promise.all([getReportes(dias), getFinanzas(dias)])
  const resultado = r.actual.ingresos - r.actual.egresos
  const vIng = variacion(r.actual.ingresos, r.anterior.ingresos)
  const ingresosPorCategoria = (Object.entries(r.actual.porCategoria) as [CategoriaMovimiento, number][])
    .filter(([c]) => CATEGORIAS_MOVIMIENTO[c].tipo === "ingreso")
    .map(([c, v]) => ({ label: CATEGORIAS_MOVIMIENTO[c].label, valor: v }))
  const egresosPorCategoria = (Object.entries(r.actual.porCategoria) as [CategoriaMovimiento, number][])
    .filter(([c]) => CATEGORIAS_MOVIMIENTO[c].tipo === "egreso")
    .map(([c, v]) => ({ label: CATEGORIAS_MOVIMIENTO[c].label, valor: v }))
  const gananciaTotal = r.ganancias.reduce((s, g) => s + g.ganancia, 0)
  const cuotas = f.porPlan.reduce((t, p) => ({ cantidad: t.cantidad + p.cantidad, total: t.total + p.total, descuentos: t.descuentos + p.descuentos }), {
    cantidad: 0,
    total: 0,
    descuentos: 0,
  })
  const maxTramo = Math.max(...f.cobros.tramos.map((t) => t.monto), 1)
  const nombreMes = (mes: string, patron: string) => format(parseISO(`${mes}-01`), patron, { locale: es })

  return (
    <>
      <PageHeader
        titulo="Reportes"
        descripcion="Cómo viene el gimnasio: plata, horarios y socios."
        acciones={
          <div role="tablist" aria-label="Período" className="inline-flex rounded-lg border bg-card p-1">
            {PERIODOS.map((p) => (
              <Link
                key={p}
                href={`/reportes?dias=${p}`}
                role="tab"
                aria-selected={dias === p}
                className={cn(
                  "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                  dias === p ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="hidden sm:inline">Últimos </span>
                {p} días
              </Link>
            ))}
          </div>
        }
      />

      <Tablero className="mb-6 sm:grid-cols-4">
        <Indicador
          etiqueta="Ingresos"
          valor={pesos(r.actual.ingresos)}
          detalle={vIng === null ? undefined : `${vIng >= 0 ? "+" : ""}${vIng}% vs. los ${dias} días anteriores`}
        />
        <Indicador etiqueta="Egresos" valor={pesos(r.actual.egresos)} />
        <Indicador etiqueta="Resultado" valor={pesos(resultado)} tono={resultado >= 0 ? "ok" : "bad"} />
        <Indicador etiqueta="Asistencias" valor={num(r.totalAsistencias)} detalle={`${num(Math.round(r.totalAsistencias / dias))} por día en promedio`} />
      </Tablero>

      <Panel titulo="Ingresos por día" className="mb-6">
        <GraficoIngresosPeriodo datos={r.porDia} />
      </Panel>

      <Panel
        titulo="Mes a mes"
        descripcion="Lo que entró y salió en los últimos 6 meses, los socios nuevos y cuántos renovaron su cuota."
        className="mb-6"
        contenidoClassName="px-0 pb-0"
      >
        <div className="px-5 pb-4">
          <GraficoMeses datos={f.porMes.map((m) => ({ etiqueta: nombreMes(m.mes, "MMM"), ingresos: m.ingresos, egresos: m.egresos }))} />
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-xs">Mes</TableHead>
                <TableHead className="text-right text-xs">Ingresos</TableHead>
                <TableHead className="text-right text-xs">Egresos</TableHead>
                <TableHead className="text-right text-xs">Resultado</TableHead>
                <TableHead className="text-right text-xs">Socios nuevos</TableHead>
                <TableHead className="pr-5 text-right text-xs">
                  <abbr title="De las cuotas que vencían ese mes, cuántas se volvieron a pagar." className="no-underline">
                    Renovaron
                  </abbr>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...f.porMes].reverse().map((m) => {
                const tasa = tasaRenovacion(m.renovacion)
                const definidas = m.renovacion.renovaron + m.renovacion.noRenovaron
                return (
                  <TableRow key={m.mes}>
                    <TableCell className="pl-5 font-medium">
                      <span className="first-letter:uppercase inline-block">{nombreMes(m.mes, "MMMM yyyy")}</span>
                      {m.enCurso && <span className="ml-2 text-xs font-normal text-muted-foreground">en curso</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{pesos(m.ingresos)}</TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">{pesos(m.egresos)}</TableCell>
                    <TableCell className={cn("text-right font-semibold tabular-nums", m.resultado >= 0 ? "text-ok" : "text-bad")}>{pesos(m.resultado)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(m.altas)}</TableCell>
                    <TableCell className="pr-5 text-right tabular-nums">
                      {tasa === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className={cn("font-semibold", tasa >= 80 ? "text-ok" : tasa >= 60 ? "text-warn" : "text-bad")}>{tasa}%</span>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {definidas > 0 && `${num(m.renovacion.renovaron)} de ${num(definidas)}`}
                        {definidas > 0 && m.renovacion.pendientes > 0 && " · "}
                        {m.renovacion.pendientes > 0 && `${num(m.renovacion.pendientes)} a tiempo`}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </Panel>

      <Panel
        titulo="Cobros esperados"
        descripcion="Cuotas mensuales y semanales que vencen en los próximos 30 días, a precio de lista. Los paquetes y las clases sueltas no se pueden prever."
        className="mb-6"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,16rem)_1fr]">
          <dl className="flex flex-col gap-4">
            <div>
              <dt className="text-sm text-muted-foreground">Próximos 30 días</dt>
              <dd className="num-display text-[1.9rem]">{pesos(f.cobros.total)}</dd>
              <dd className="text-xs text-muted-foreground">{num(f.cobros.cantidad)} cuotas</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Por recuperar</dt>
              <dd className={cn("num-display text-[1.5rem]", f.cobros.porRecuperar.cantidad > 0 && "text-warn")}>{pesos(f.cobros.porRecuperar.monto)}</dd>
              <dd className="text-xs text-muted-foreground">
                {f.cobros.porRecuperar.cantidad > 0 ? (
                  <>
                    {num(f.cobros.porRecuperar.cantidad)} socios vencieron en los últimos 30 días y no renovaron.{" "}
                    <Link href="/clientes?filtro=vencidos" className="font-medium text-primary hover:underline">
                      Ver vencidos
                    </Link>
                  </>
                ) : (
                  "Nadie quedó debiendo en los últimos 30 días."
                )}
              </dd>
            </div>
          </dl>
          <ul className="flex flex-col justify-center gap-3" aria-label="Cobros esperados por semana">
            {f.cobros.tramos.map((t) => (
              <li key={t.desde} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[7.5rem_1fr_auto]">
                <span className="text-muted-foreground">
                  {t.desde === t.hasta ? fechaCorta(t.desde) : `${fechaCorta(t.desde)} al ${fechaCorta(t.hasta)}`}
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${(t.monto / maxTramo) * 100}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums sm:w-40">
                  {pesos(t.monto)}
                  <span className="ml-1.5 hidden w-14 text-xs font-normal text-muted-foreground sm:inline-block">{num(t.cantidad)} cuotas</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel titulo="Ingresos por medio de pago">
          <Barras filas={(Object.keys(MEDIOS_PAGO) as MedioPago[]).map((m) => ({ label: MEDIOS_PAGO[m], valor: r.actual.porMedio[m] }))} total={r.actual.ingresos} />
        </Panel>
        <Panel titulo="Ingresos por categoría">
          <Barras filas={ingresosPorCategoria} total={r.actual.ingresos} />
        </Panel>
        <Panel titulo="Egresos por categoría" descripcion="En qué se fue la plata del período.">
          {egresosPorCategoria.length ? (
            <Barras filas={egresosPorCategoria} total={r.actual.egresos} />
          ) : (
            <p className="text-sm text-muted-foreground">No hubo egresos en el período.</p>
          )}
        </Panel>
        <Panel
          titulo="Ingresos por plan"
          descripcion={
            cuotas.cantidad
              ? `${num(cuotas.cantidad)} cuotas cobradas, ${pesos(Math.round(cuotas.total / cuotas.cantidad))} en promedio${f.variasSedes ? " (todas las sedes)" : ""}.`
              : "Cuotas cobradas en el período."
          }
          contenidoClassName="px-0 pb-0"
        >
          {f.porPlan.length ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 text-xs">Plan</TableHead>
                  <TableHead className="text-right text-xs">Cuotas</TableHead>
                  <TableHead className="hidden text-right text-xs sm:table-cell">Promedio</TableHead>
                  <TableHead className="pr-5 text-right text-xs">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {f.porPlan.map((p) => (
                  <TableRow key={p.planId}>
                    <TableCell className="pl-5 font-medium">{p.nombre}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(p.cantidad)}</TableCell>
                    <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{pesos(Math.round(p.total / p.cantidad))}</TableCell>
                    <TableCell className="pr-5 text-right font-semibold tabular-nums">{pesos(p.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="px-5 pb-4 text-sm text-muted-foreground">No se cobraron cuotas en el período.</p>
          )}
          {cuotas.descuentos > 0 && (
            <p className="border-t px-5 py-3 text-xs text-muted-foreground">{pesos(cuotas.descuentos)} en descuentos sobre el precio de lista.</p>
          )}
        </Panel>
      </div>

      <Panel titulo="Horarios pico" descripcion="Cuánta gente llega, en promedio, cada día y hora." className="mb-6">
        <MapaCalor datos={r.calor} />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          titulo="Socios que dejaron de venir"
          descripcion={`Activos sin asistencias en los últimos ${gym.config.diasInactividad} días. Un mensaje a tiempo puede evitar una baja.`}
          contenidoClassName="px-0 pb-0"
          accion={
            <Link href="/clientes/riesgo" className="shrink-0 text-sm font-medium text-primary hover:underline">
              Contactar
            </Link>
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-xs">Socio</TableHead>
                <TableHead className="text-xs">Última visita</TableHead>
                <TableHead className="hidden text-xs sm:table-cell">Cuota</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.dejaronDeVenir.slice(0, 12).map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="pl-5">
                    <Link href={`/clientes/${s.id}`} className="inline-flex items-center gap-2.5 font-medium hover:underline">
                      <SocioAvatar id={s.id} nombre={s.nombre} apellido={s.apellido} className="size-7 text-[0.65rem]" />
                      {s.nombre} {s.apellido}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground first-letter:uppercase">{s.ultimaAsistencia ? hace(s.ultimaAsistencia) : "Nunca"}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <EstadoBadge estado={s.estado.estado} />
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <a
                      href={`https://wa.me/549${s.telefono.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                      <MessageCircle className="size-4" /> WhatsApp
                    </a>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {r.dejaronDeVenir.length > 12 && <p className="border-t px-5 py-3 text-xs text-muted-foreground">Y {r.dejaronDeVenir.length - 12} más.</p>}
        </Panel>

        <Panel titulo="Ganancia de productos" descripcion={`${pesos(gananciaTotal)} de ganancia en el período (precio de venta menos costo).`} contenidoClassName="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-xs">Producto</TableHead>
                <TableHead className="text-right text-xs">Unidades</TableHead>
                <TableHead className="hidden text-right text-xs sm:table-cell">Vendido</TableHead>
                <TableHead className="pr-5 text-right text-xs">Ganancia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.ganancias.map((g) => (
                <TableRow key={g.producto.id}>
                  <TableCell className="pl-5 font-medium">{g.producto.nombre}</TableCell>
                  <TableCell className="text-right tabular-nums">{g.unidades}</TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{pesos(g.ingresos)}</TableCell>
                  <TableCell className="pr-5 text-right font-semibold text-ok tabular-nums">{pesos(g.ganancia)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
    </>
  )
}
