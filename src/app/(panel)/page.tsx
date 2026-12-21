import { BotonAvisar } from "@/features/avisos/boton-avisar"
import { aAviso } from "@/features/avisos/a-aviso"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import Link from "next/link"
import { PackageOpen, Wallet, DoorOpen, ChevronRight, HeartHandshake, UserCheck, LockKeyhole, SlidersHorizontal, FileHeart } from "@/components/iconos"
import { redirect } from "next/navigation"
import { EmptyState, PageHeader, Panel } from "@/components/shared/page-header"
import { Tablero, Indicador, Variacion } from "@/components/shared/tablero"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { BotonAccion } from "@/components/shared/boton-accion"
import { Button } from "@/components/ui/button"
import { GraficoAsistenciasHora, GraficoIngresosMes } from "@/features/dashboard/graficos"
import { getAsistencias, getCajaAbierta, getClasesDelDia, getMeta, getPreferenciasInicio, getCumpleanos, getDashboard, getPrimerosPasos, getSesion, getSociosEnRiesgo, getTareas, getUltimosAvisos, getUsuarios } from "@/lib/data"
import { TareasPanel } from "@/features/tareas/tareas-panel"
import { CumpleanosPanel } from "@/features/socios/cumpleanos-panel"
import { PrimerosPasos } from "@/features/dashboard/primeros-pasos"
import { ClasesHoy } from "@/features/dashboard/clases-hoy"
import { AhoraEnGimnasio, MINUTOS_ADENTRO } from "@/features/dashboard/ahora-gimnasio"
import { MetaMes } from "@/features/dashboard/meta-mes"
import { PersonalizarInicio } from "@/features/dashboard/personalizar-inicio"
import { SECCIONES_INICIO, type SeccionInicio } from "@/lib/inicio"
import { cn } from "@/lib/utils"
import { format, getDaysInMonth, subMinutes } from "date-fns"
import { pantallaInicial, puede } from "@/lib/permissions"
import { fechaLarga, hora, num, pesos, fechaHora } from "@/lib/format"
import { MEDIOS_PAGO } from "@/lib/labels"
import type { MedioPago } from "@/types/domain"

export const metadata = { title: "Inicio" }

function saludo() {
  const h = new Date().getHours()
  return h < 13 ? "Buen día" : h < 20 ? "Buenas tardes" : "Buenas noches"
}

export default async function DashboardPage() {
  const { usuario, gym } = await getSesion()
  // Inicio es el tablero de mostrador: quien no ve Asistencias ni Caja arranca en su primer módulo.
  if (!puede(usuario, "inicio")) {
    const destino = pantallaInicial(usuario)
    if (destino) redirect(destino)
    return (
      <>
        <PageHeader titulo={`${saludo()}, ${usuario.nombre}`} />
        <EmptyState
          icono={<LockKeyhole />}
          titulo="Tu rol todavía no tiene módulos"
          descripcion={`Pedile al dueño del gimnasio que le dé permisos a “${usuario.rolNombre}” en Configuración → Roles.`}
        />
      </>
    )
  }
  const esDueno = puede(usuario, "configuracion.ver")
  const hoy = format(new Date(), "yyyy-MM-dd")
  const verLlegadas = puede(usuario, "asistencias.ver")
  const [d, llegadas, miCaja, ultimos, riesgo, tareas, usuarios, cumples, pasos, clasesHoy, adentro, meta, prefs] = await Promise.all([
    getDashboard(),
    getAsistencias({ limite: 8 }),
    getCajaAbierta(usuario.id),
    getUltimosAvisos(),
    getSociosEnRiesgo(),
    getTareas(),
    getUsuarios(),
    getCumpleanos(),
    esDueno ? getPrimerosPasos() : null,
    puede(usuario, "clases.ver") ? getClasesDelDia(hoy) : [],
    verLlegadas ? getAsistencias({ desde: subMinutes(new Date(), MINUTOS_ADENTRO), limite: 300 }) : [],
    puede(usuario, "reportes.ver") ? getMeta() : null,
    getPreferenciasInicio(),
  ])
  const ahora = new Date()
  const equipo = usuarios.filter((u) => u.activo).map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim() }))
  // Cada aviso, solo para quien puede hacer algo con él.
  const enRiesgo = puede(usuario, "socios.ver") ? riesgo.pendientes.length : 0
  const nuevosQr = puede(usuario, "caja.editar") ? d.nuevosQr : 0
  const sinAptoFisico = puede(usuario, "socios.ver") ? d.sinApto : 0
  const cajasViejas = puede(usuario, "reportes.ver") ? d.cajasViejas : []
  const stockBajo = puede(usuario, "inventario.ver") ? d.stockBajo : []
  const verTotales = puede(usuario, "reportes.ver")
  const dif = d.asistenciasHoy - d.asistenciasAyer
  const mesNombre = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date())
  const cmp = d.comparacion
  const vsMesAnt = `vs. ${cmp.mesAnterior} a esta altura`
  // Bloques que esta persona puede ver según su rol (los que elige en Personalizar).
  const disponibles = SECCIONES_INICIO.map((x) => x.id as SeccionInicio).filter(
    (id) => !(["meta", "ingresos"].includes(id) && !verTotales) && !(["ahora", "llegadas"].includes(id) && !verLlegadas) && !(id === "clases" && !puede(usuario, "clases.ver")),
  )

  return (
    <>
      <PageHeader
        titulo={`${saludo()}, ${usuario.nombre}`}
        descripcion={<span className="first-letter:uppercase inline-block">{fechaLarga(new Date())}</span>}
        acciones={
          <>
            <PersonalizarInicio disponibles={disponibles} prefs={prefs} />
            <BotonAccion accion={{ tipo: "llegada" }} size="lg">
              <DoorOpen /> Registrar llegada
            </BotonAccion>
          </>
        }
      />

      {pasos && <PrimerosPasos pasos={pasos} gymId={gym.id} />}

      {(() => {
        // Cada bloque de Inicio (null si no aplica o no hay nada para mostrar), en el orden que eligió la persona.
        const bloques: Record<SeccionInicio, React.ReactNode> = {
          avisos: ((cajasViejas.length > 0 || stockBajo.length > 0 || enRiesgo > 0 || nuevosQr > 0 || sinAptoFisico > 0) && (
            <div className="grid gap-2 md:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
              {nuevosQr > 0 && (
                <Link
                  href="/clientes?filtro=nuevos"
                  className="group flex flex-1 items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm"
                >
                  <UserCheck className="size-5 shrink-0 text-primary" />
                  <span className="flex-1">
                    <strong className="font-semibold text-primary">
                      {nuevosQr === 1 ? "1 socio nuevo se registró por QR." : `${nuevosQr} socios nuevos se registraron por QR.`}
                    </strong>{" "}
                    Aprobalos cobrándoles el plan.
                  </span>
                  <ChevronRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
              {cajasViejas.map((c) => (
                <Link
                  key={c.caja.id}
                  href="/caja"
                  className="group flex flex-1 items-center gap-3 rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-sm"
                >
                  <Wallet className="size-5 shrink-0 text-bad" />
                  <span className="flex-1">
                    <strong className="font-semibold text-bad">Caja sin cerrar.</strong>{" "}
                    La caja de {c.usuario?.nombre} {c.usuario?.apellido} está abierta desde el {fechaHora(c.caja.apertura)}.
                  </span>
                  <ChevronRight className="size-4 text-bad transition-transform group-hover:translate-x-0.5" />
                </Link>
              ))}
              {stockBajo.length > 0 && (
                <Link
                  href="/inventario?filtro=bajo"
                  className="group flex flex-1 items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm"
                >
                  <PackageOpen className="size-5 shrink-0 text-warn" />
                  <span className="flex-1">
                    <strong className="font-semibold text-warn">Stock bajo en {stockBajo.length} productos:</strong>{" "}
                    {stockBajo
                      .slice(0, 3)
                      .map((p) => p.nombre)
                      .join(", ")}
                    {stockBajo.length > 3 && " y más"}.
                  </span>
                  <ChevronRight className="size-4 text-warn transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
              {sinAptoFisico > 0 && (
                <Link href="/clientes?filtro=sin_apto" className="group flex flex-1 items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
                  <FileHeart className="size-5 shrink-0 text-warn" />
                  <span className="flex-1">
                    <strong className="font-semibold text-warn">
                      {sinAptoFisico === 1 ? "1 socio activo sin apto físico vigente." : `${sinAptoFisico} socios activos sin apto físico vigente.`}
                    </strong>{" "}
                    Pediles el certificado.
                  </span>
                  <ChevronRight className="size-4 text-warn transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
              {enRiesgo > 0 && (
                <Link href="/clientes/riesgo" className="group flex flex-1 items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
                  <HeartHandshake className="size-5 shrink-0 text-warn" />
                  <span className="flex-1">
                    <strong className="font-semibold text-warn">
                      {enRiesgo === 1 ? "1 socio en riesgo de irse." : `${enRiesgo} socios en riesgo de irse.`}
                    </strong>{" "}
                    Un mensaje a tiempo puede evitar la baja.
                  </span>
                  <ChevronRight className="size-4 text-warn transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
            </div>
          )) || null,
          indicadores: (
            <Tablero className="sm:grid-cols-3">
              {verTotales ? (
                <>
                  <Indicador destacado className="sm:row-span-1" etiqueta="Ingresos de hoy" valor={pesos(d.ingresos.dia)} detalle={resumenMedios(d.ingresos.diaPorMedio)} />
                  <Indicador
                    etiqueta={`Ingresos de ${mesNombre}`}
                    valor={pesos(d.ingresos.mes)}
                    detalle={cmp.ingresos.anterior > 0 ? <Variacion actual={cmp.ingresos.actual} anterior={cmp.ingresos.anterior} sufijo={vsMesAnt} /> : `Sin ingresos en ${cmp.mesAnterior} para comparar`}
                  />
                  <Indicador
                    etiqueta={`Ganancia de ${mesNombre}`}
                    valor={pesos(d.ingresos.mes - d.ingresos.mesEgresos)}
                    tono={d.ingresos.mes - d.ingresos.mesEgresos >= 0 ? "ok" : "bad"}
                    detalle={`Ingresos menos egresos (${pesos(d.ingresos.mesEgresos)})`}
                  />
                  <Indicador
                    etiqueta="En caja ahora"
                    valor={pesos(d.efectivoEnCaja)}
                    detalle={d.cantidadCajasAbiertas === 0 ? "No hay cajas abiertas" : `Efectivo de ${d.cantidadCajasAbiertas} ${d.cantidadCajasAbiertas === 1 ? "caja abierta" : "cajas abiertas"}`}
                  />
                  <Indicador etiqueta="Ingresos totales" valor={pesos(d.ingresos.total)} detalle="Desde que usás Molinete" />
                </>
              ) : (
                <Indicador
                  destacado
                  etiqueta="Tu caja"
                  valor={miCaja ? pesos(miCaja.ingresos) : "Cerrada"}
                  detalle={miCaja ? `${miCaja.cantidad} movimientos en este turno` : "Abrila para empezar a cobrar"}
                />
              )}
              <Indicador
                etiqueta="Asistencias hoy"
                valor={num(d.asistenciasHoy)}
                detalle={
                  <>
                    {dif === 0 ? "Igual que ayer" : `${dif > 0 ? "+" : ""}${dif} vs. ayer`}
                    {cmp.asistencias.anterior > 0 && (
                      <>
                        {" · "}
                        <Variacion actual={cmp.asistencias.actual} anterior={cmp.asistencias.anterior} sufijo="en el mes" />
                      </>
                    )}
                  </>
                }
              />
              <Indicador
                etiqueta="Socios activos"
                valor={num(d.sociosActivos)}
                detalle={`${cmp.altas.actual === 0 ? "Sin altas" : `+${cmp.altas.actual} ${cmp.altas.actual === 1 ? "alta" : "altas"}`} en ${mesNombre} · ${cmp.altas.anterior} en ${cmp.mesAnterior} a esta altura`}
              />
              <Indicador etiqueta="Vencen en 7 días" valor={num(d.porVencer.length)} tono="warn" />
              <Indicador
                etiqueta="Cuotas vencidas"
                valor={num(d.vencidos.length)}
                tono="bad"
                detalle={cmp.vencieronSinRenovar > 0 ? `${cmp.vencieronSinRenovar} vencieron en ${mesNombre} sin renovar` : `Ninguna venció en ${mesNombre} sin renovar`}
              />
            </Tablero>
          ),
          meta: verTotales ? (
            <MetaMes
              meta={meta}
              ingresos={d.ingresos.mes}
              altas={cmp.altas.actual}
              dia={ahora.getDate()}
              diasMes={getDaysInMonth(ahora)}
              mes={mesNombre}
              puedeEditar={esDueno}
            />
          ) : null,
          clases: clasesHoy.length > 0 ? <ClasesHoy clases={clasesHoy} dia={hoy} /> : null,
          ahora: verLlegadas ? <AhoraEnGimnasio llegadas={adentro} /> : null,
          llegadas: verLlegadas ? <UltimasLlegadas llegadas={llegadas} /> : null,
          ingresos: verTotales ? (
            <Panel titulo={`Ingresos de ${mesNombre}`} descripcion="Por día. La barra más oscura es hoy.">
              <GraficoIngresosMes datos={d.ingresosPorDia} />
            </Panel>
          ) : null,
          asistencias: (
            <Panel titulo="Asistencias por horario" descripcion="Hoy comparado con el promedio de este mismo día.">
              <GraficoAsistenciasHora datos={d.porHora} />
            </Panel>
          ),
          tareas: <TareasPanel tareas={tareas} equipo={equipo} />,
          cumpleanos: cumples.length > 0 ? <CumpleanosPanel cumples={cumples} gimnasio={gym.nombre} /> : null,
          por_vencer: (
            <Panel
              titulo="Cuotas por vencer"
              descripcion="Próximos 7 días"
              accion={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/clientes?filtro=por_vencer">Ver todas</Link>
                </Button>
              }
              contenidoClassName="px-2 pb-2"
            >
              <ListaSocios socios={d.porVencer.slice(0, 7)} accion="Cobrar" ultimos={ultimos} />
            </Panel>
          ),
          vencidas: (
            <Panel
              titulo="Cuotas vencidas"
              descripcion="Incluye a quienes están en días de gracia"
              accion={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/clientes?filtro=vencidos">Ver todas</Link>
                </Button>
              }
              contenidoClassName="px-2 pb-2"
            >
              <ListaSocios
                socios={d.vencidos.sort((a, b) => (b.estado.dias ?? -999) - (a.estado.dias ?? -999)).slice(0, 7)}
                accion="Cobrar"
                ultimos={ultimos}
              />
            </Panel>
          ),
        }
        const ancho = new Map(SECCIONES_INICIO.map((x) => [x.id as SeccionInicio, x.ancho]))
        const visibles = prefs.orden.filter((id) => !prefs.ocultas.includes(id) && bloques[id])
        if (visibles.length === 0)
          return <EmptyState icono={<SlidersHorizontal />} titulo="Ocultaste todo" descripcion="Con “Personalizar” volvés a elegir qué ver en Inicio." />
        return (
          <div className="stagger grid grid-flow-row-dense gap-6 lg:grid-cols-2">
            {visibles.map((id) => (
              <div key={id} className={cn("min-w-0 [&>*]:h-full", ancho.get(id) && "lg:col-span-2")}>
                {bloques[id]}
              </div>
            ))}
          </div>
        )
      })()}
    </>
  )
}

function resumenMedios(porMedio: Record<MedioPago, number>) {
  const top = (Object.entries(porMedio) as [MedioPago, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
  if (top.length === 0) return "Todavía no hubo cobros"
  return top.map(([m, v]) => `${MEDIOS_PAGO[m]} ${pesos(v)}`).join(" · ")
}

type SocioLista = Awaited<ReturnType<typeof getDashboard>>["porVencer"][number]

function ListaSocios({ socios, accion, ultimos }: { socios: SocioLista[]; accion: string; ultimos: Record<string, string> }) {
  if (socios.length === 0) return <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nadie por acá. Todo en orden.</p>
  return (
    <ul className="divide-y">
      {socios.map((s) => (
        <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
          <SocioAvatar id={s.id} nombre={s.nombre} apellido={s.apellido} />
          <Link href={`/clientes/${s.id}`} className="min-w-0 flex-1 hover:underline">
            <p className="truncate text-sm font-semibold">
              {s.nombre} {s.apellido}
            </p>
            <p className="truncate text-xs text-muted-foreground">{s.plan?.nombre}</p>
          </Link>
          <EstadoBadge estado={s.estado.estado} className="hidden sm:inline-flex">
            {s.estado.resumen.replace(", está en días de gracia", "")}
          </EstadoBadge>
          <BotonAvisar socio={aAviso(s)} ultimoAviso={ultimos[s.id]} compacto />
          <BotonAccion accion={{ tipo: "cobro", socioId: s.id }} variant="outline" size="sm">
            {accion}
          </BotonAccion>
        </li>
      ))}
    </ul>
  )
}

function UltimasLlegadas({ llegadas }: { llegadas: Awaited<ReturnType<typeof getAsistencias>> }) {
  return (
    <Panel
      titulo="Últimas llegadas"
      accion={
        <Button asChild variant="ghost" size="sm">
          <Link href="/asistencias">Ver todas</Link>
        </Button>
      }
      contenidoClassName="px-2 pb-2"
    >
      {llegadas.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">Todavía no llegó nadie hoy.</p>
      ) : (
        <ul className="divide-y">
          {llegadas.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{hora(a.fecha)}</span>
              <SocioAvatar id={a.socio.id} nombre={a.socio.nombre} apellido={a.socio.apellido} className="size-7 text-[0.65rem]" />
              <Link href={`/clientes/${a.socio.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                {a.socio.nombre} {a.socio.apellido}
              </Link>
              <EstadoBadge estado={a.socio.estado.estado} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
