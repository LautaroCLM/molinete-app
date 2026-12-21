import { BotonAvisar } from "@/features/avisos/boton-avisar"
import { aAviso } from "@/features/avisos/a-aviso"
import { EntrenamientosSocio } from "@/features/socios/entrenamientos-socio"
import { RutinasSocio } from "@/features/socios/rutinas-socio"
import { PinSocio } from "@/features/socios/pin-socio"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ContactoEmergencia } from "@/features/socios/contacto-emergencia"
import { AptoFisico } from "@/features/socios/apto-fisico"
import { ArrowLeft, Banknote, DoorOpen, Pencil, Phone, Mail, CalendarDays, IdCard, StickyNote, Cake } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Panel } from "@/components/shared/page-header"
import { ESTILO_ESTADO, Disco } from "@/components/shared/estado-badge"
import { BotonAccion } from "@/components/shared/boton-accion"
import { CalendarioAsistencias } from "@/features/socios/calendario-asistencias"
import { BajaSocioBoton } from "@/features/socios/baja-socio"
import { BorrarDatosSocio } from "@/features/socios/borrar-datos-socio"
import { AvisosEmailSocio } from "@/features/socios/avisos-email-socio"
import { AbrirCobro } from "@/features/cobros/abrir-cobro"
import { getEntrenamientosSocio, getMpConectado, getRutinas, getRutinasDeSocio, exigirPermiso, getSocio, getTareas, getUltimosAvisos, getUsuarios, socioTienePin, getMediciones } from "@/lib/data"
import { LinkPagoSocio } from "@/features/cobros/link-pago"
import { puede } from "@/lib/permissions"
import { dni, fecha, fechaHora, hace, pesos } from "@/lib/format"
import { edad, proximoCumple } from "@/lib/domain/cumpleanos"
import { ESTADOS_CUOTA, MEDIOS_PAGO } from "@/lib/labels"
import { cn } from "@/lib/utils"
import { CongelarCuota } from "@/features/socios/congelar-cuota"
import { LineaTiempo } from "@/features/socios/linea-tiempo"
import { MedicionesSocio } from "@/features/mediciones/mediciones-socio"
import { TareasPanel } from "@/features/tareas/tareas-panel"
import { congelamiento } from "@/lib/domain/cuota"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const data = await getSocio((await params).id)
  return { title: data ? `${data.socio.nombre} ${data.socio.apellido}` : "Socio" }
}

export default async function SocioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ cobrar?: string }>
}) {
  const { id } = await params
  const cobrar = (await searchParams).cobrar === "1"
  const data = await getSocio(id)
  if (!data) notFound()
  const { socio, pagos, asistencias, ultimos30, congelamientos, linea, clases } = data
  const congelada = congelamiento(socio)
  const [tienePin, rutinasAsignadas, rutinasTodas, entrenamientos, ultimosAvisos, { usuario, gym }] = await Promise.all([socioTienePin(id), getRutinasDeSocio(id), getRutinas(), getEntrenamientosSocio(id), getUltimosAvisos(), exigirPermiso("socios.ver")])
  const [mpConectado, tareas, usuarios, mediciones] = await Promise.all([getMpConectado(), getTareas(id), getUsuarios(), getMediciones(id)])
  const equipo = usuarios.filter((u) => u.activo).map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim() }))
  const borrado = !!socio.anonimizado
  const e = ESTILO_ESTADO[socio.estado.estado]
  const debe = socio.estado.estado === "vencido" || socio.estado.estado === "en_gracia"
  // Cada parte de la ficha depende de su módulo: editar el socio, cobrar y ver pagos (Caja), llegadas, rutinas.
  const edita = puede(usuario, "socios.editar")
  const cobra = puede(usuario, "caja.editar")
  const llega = puede(usuario, "asistencias.editar")
  const verRutinas = puede(usuario, "rutinas.ver")

  return (
    <>
      {cobrar && cobra && <AbrirCobro socioId={socio.id} />}
      <Link href="/clientes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Socios
      </Link>

      <div className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <SocioAvatar id={socio.id} nombre={socio.nombre} apellido={socio.apellido} className="size-16 text-xl" />
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-semibold tracking-tight">
              {socio.nombre} {socio.apellido}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {socio.plan?.nombre ?? "Sin plan"} · {socio.altaQr ? "se registró desde el QR el" : "socio desde el"} {fecha(socio.fechaAlta)}
            </p>
          </div>
        </div>
        {borrado ? (
          <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
            Sus datos personales se borraron a pedido. Quedan sus pagos y asistencias, sin datos que lo identifiquen.
          </p>
        ) : edita || cobra || llega ? (
          <div className="flex flex-wrap gap-2">
            {edita && <BotonAvisar socio={aAviso(socio)} ultimoAviso={ultimosAvisos[socio.id]} size="lg" />}
            {llega && (
              <BotonAccion accion={{ tipo: "llegada", socioId: socio.id }} variant={debe && cobra ? "outline" : "default"} size="lg">
                <DoorOpen /> Registrar llegada
              </BotonAccion>
            )}
            {cobra && (
              <BotonAccion accion={{ tipo: "cobro", socioId: socio.id }} variant={debe || !llega ? "default" : "outline"} size="lg">
                <Banknote /> Cobrar
              </BotonAccion>
            )}
            {cobra && mpConectado && <LinkPagoSocio socioId={socio.id} nombre={socio.nombre} planId={socio.planId} />}
            {edita && (
              <Button asChild variant="outline" size="lg">
                <Link href={`/clientes/${socio.id}/editar`}>
                  <Pencil /> Editar
                </Link>
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="flex flex-col gap-6">
          <section className={cn("rounded-xl p-5", e.fondo)}>
            <div className="flex items-start justify-between">
              <span className="text-sm font-medium text-muted-foreground">Estado de la cuota</span>
              <Disco estado={socio.estado.estado} className="size-8 border-[8px]" />
            </div>
            <p className={cn("num-display mt-3 text-5xl", e.texto)}>{ESTADOS_CUOTA[socio.estado.estado]}</p>
            <p className={cn("mt-1 font-medium", e.texto)}>{socio.estado.resumen}</p>
            {socio.vencimiento && socio.plan?.tipo !== "por_clase" && (
              <p className="mt-4 border-t border-current/10 pt-3 text-sm text-muted-foreground">
                {debe ? "Venció" : "Vence"} el <strong className="text-foreground">{fecha(socio.vencimiento)}</strong>
              </p>
            )}
            {edita && !borrado && socio.activo && socio.vencimiento && socio.plan?.tipo !== "por_clase" && socio.plan?.tipo !== "paquete" && (congelada || !debe) && (
              <CongelarCuota socioId={socio.id} nombre={socio.nombre} vencimiento={socio.vencimiento} actual={congelada} historial={congelamientos} />
            )}
          </section>

          {!borrado && (gym.config.exigirApto || socio.aptoVence) && <AptoFisico socioId={socio.id} vence={socio.aptoVence ?? null} edita={edita} />}

          {!borrado && (edita || socio.emergenciaTelefono) && <ContactoEmergencia socioId={socio.id} nombre={socio.emergenciaNombre ?? ""} telefono={socio.emergenciaTelefono ?? ""} />}

          <Panel titulo="Datos">
            <dl className="flex flex-col gap-3 text-sm">
              <Dato icono={<IdCard />} etiqueta="DNI" valor={dni(socio.dni)} />
              <Dato icono={<Phone />} etiqueta="Teléfono" valor={socio.telefono || "Sin cargar"} />
              <Dato icono={<Mail />} etiqueta="Email" valor={socio.email || "Sin cargar"} />
              {edita && !borrado && socio.email && <AvisosEmailSocio socioId={socio.id} activos={socio.avisosEmail !== false} />}
              {socio.fechaNacimiento && <Dato icono={<Cake />} etiqueta="Nacimiento" valor={textoNacimiento(socio.fechaNacimiento)} />}
              <Dato icono={<CalendarDays />} etiqueta="Alta" valor={fecha(socio.fechaAlta)} />
              {edita && !borrado && <PinSocio socioId={socio.id} nombre={socio.nombre} tienePin={tienePin} />}
              {socio.observaciones && <Dato icono={<StickyNote />} etiqueta="Observaciones" valor={socio.observaciones} />}
            </dl>
          </Panel>

          {!borrado && <TareasPanel tareas={tareas} equipo={equipo} socioId={socio.id} />}

          {!borrado && (
            <>
              {verRutinas && (
                <RutinasSocio
                  socioId={socio.id}
                  asignadas={rutinasAsignadas}
                  disponibles={rutinasTodas.filter((r) => r.activo).map((r) => ({ id: r.id, nombre: r.nombre }))}
                  edita={puede(usuario, "rutinas.editar")}
                />
              )}
              {edita && <BajaSocioBoton id={socio.id} nombre={`${socio.nombre} ${socio.apellido}`} activo={socio.activo} />}
              {puede(usuario, "socios.eliminar") && <BorrarDatosSocio id={socio.id} nombre={socio.nombre} />}
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            titulo="Asistencias"
            descripcion={
              socio.ultimaAsistencia
                ? `${ultimos30} en los últimos 30 días · la última fue ${hace(socio.ultimaAsistencia)}`
                : "Todavía no registró asistencias"
            }
          >
            <CalendarioAsistencias fechas={asistencias.map((a) => a.fecha)} />
            {clases.vino + clases.falto > 0 && (
              <p className="mt-4 border-t pt-3 text-sm text-muted-foreground">
                Clases reservadas en los últimos 60 días:{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {clases.vino} {clases.vino === 1 ? "asistencia" : "asistencias"}
                </strong>
                {" · "}
                <strong className={cn("font-semibold tabular-nums", clases.falto > 0 ? "text-bad" : "text-foreground")}>
                  {clases.falto} {clases.falto === 1 ? "falta" : "faltas"}
                </strong>
              </p>
            )}
          </Panel>

          {entrenamientos.sesiones.length > 0 && <EntrenamientosSocio datos={entrenamientos} />}

          {!borrado && verRutinas && <MedicionesSocio socioId={socio.id} mediciones={mediciones} />}

          <Tabs defaultValue="linea" className="surface rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 pt-3 pb-3">
              <TabsList>
                <TabsTrigger value="linea">Historia</TabsTrigger>
                {puede(usuario, "caja.ver") && <TabsTrigger value="pagos">Pagos ({pagos.length})</TabsTrigger>}
                <TabsTrigger value="asistencias">Historial de asistencias ({asistencias.length})</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="linea" className="m-0">
              <LineaTiempo eventos={linea} />
            </TabsContent>
            <TabsContent value="pagos" className="m-0">
              {pagos.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">No hay pagos registrados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-4 text-xs">Fecha</TableHead>
                      <TableHead className="text-xs">Concepto</TableHead>
                      <TableHead className="hidden text-xs sm:table-cell">Medio</TableHead>
                      <TableHead className="hidden text-xs md:table-cell">Cubre hasta</TableHead>
                      <TableHead className="hidden text-xs lg:table-cell">Cobró</TableHead>
                      <TableHead className="pr-4 text-right text-xs">Monto</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagos.slice(0, 30).map((p) => (
                      <TableRow key={p.id} className={p.anulado ? "text-muted-foreground line-through" : undefined}>
                        <TableCell className="pl-4 tabular-nums">{fechaHora(p.fecha)}</TableCell>
                        <TableCell>
                          {p.plan?.nombre}
                          {p.descuento && (
                            <span className="block text-xs text-muted-foreground">
                              {p.descuento}
                              {p.montoLista !== null && p.montoLista > p.monto && ` · ${pesos(p.montoLista - p.monto)} menos`}
                            </span>
                          )}
                          {p.anulado && <span className="ml-2 rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad inline-block no-underline">Anulado</span>}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground sm:table-cell">{MEDIOS_PAGO[p.medio]}</TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">
                          {p.vencimientoHasta ? fecha(p.vencimientoHasta) : "—"}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground lg:table-cell">{p.usuario?.nombre}</TableCell>
                        <TableCell className="pr-4 text-right font-semibold tabular-nums">{pesos(p.monto)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
            <TabsContent value="asistencias" className="m-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4 text-xs">Fecha y hora</TableHead>
                    <TableHead className="text-xs">Cómo ingresó</TableHead>
                    <TableHead className="pr-4 text-xs">Registró</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {asistencias.slice(0, 40).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="pl-4 tabular-nums">{fechaHora(a.fecha)}</TableCell>
                      <TableCell className="text-muted-foreground">{a.origen === "qr" ? "QR en la entrada" : "Recepción"}</TableCell>
                      <TableCell className="pr-4 text-muted-foreground">{a.usuarioId ? "Recepción" : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  )
}

/** "12/03/1990 · 35 años · ¡Hoy cumple!" o "… · cumple en 5 días". */
function textoNacimiento(nacimiento: string) {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const p = proximoCumple(nacimiento, hoy)
  const extra = p.dias === 0 ? " · ¡Hoy cumple!" : p.dias === 1 ? " · cumple mañana" : p.dias <= 30 ? ` · cumple en ${p.dias} días` : ""
  return `${fecha(nacimiento)} · ${edad(nacimiento, hoy)} años${extra}`
}

function Dato({ icono, etiqueta, valor }: { icono: React.ReactNode; etiqueta: string; valor: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-4">{icono}</span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
        <dd className="break-words">{valor}</dd>
      </div>
    </div>
  )
}
