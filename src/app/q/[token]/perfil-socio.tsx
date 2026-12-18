"use client"

import { BotonVideo } from "@/components/shared/video-tecnica"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useEffect, useState } from "react"
import { ArrowLeft, Cake, CalendarClock, ChartLine, ChevronDown, ChevronRight, Ellipsis, ListChecks, CreditCard, Megaphone, CalendarCheck2, Plus, Delete, Dumbbell, Flame, House, IdCard, Mail, Pencil, Phone, PersonStanding, ShieldCheck, Snowflake, Store, Trash2, Trophy, UserRound } from "lucide-react"
import { Disco, ESTILO_ESTADO } from "@/components/shared/estado-badge"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import { CalendarioAsistencias } from "@/features/socios/calendario-asistencias"
import { fecha, fechaLarga, haceDias, num } from "@/lib/format"
import type { PerfilSocio, ProgresoEjercicio, ResultadoMiProgreso, ResultadoClases, ResultadoPagar, ResultadoProductos, ResultadoSimple, RecordEjercicio, ResultadoMusculos, ResultadoProgreso, ResultadoRecords, RutinaPerfil } from "@/lib/actions/qr"
import { FiguraMusculos } from "@/components/shared/figura-musculos"
import { BotonFigura } from "@/components/shared/figura-preferida"
import { musculosDeEjercicios, type MusculoPropio } from "@/lib/musculos"
import { GraficoProgreso } from "./grafico-progreso"
import { NombreEjercicio } from "./detalle-ejercicio"
import { MiProgreso } from "./mi-progreso"
import { MedicionesApp, type AccionesMediciones } from "./mediciones-app"
import { ProductosSocio } from "./productos-socio"
import { ClasesSocio } from "./clases-socio"
import { rutinaLibre } from "./entrenamiento"
import { cn } from "@/lib/utils"
import { ejercicioPorNombre } from "@/lib/catalogo-ejercicios"
import { Miniatura } from "@/components/shared/selector-ejercicio"

/** Pantalla del PIN: elegirlo (primera vez: código de alta de recepción y el PIN dos veces) o ingresarlo. */
export function PinPantalla({
  modo,
  error,
  bloqueado,
  pendiente,
  onEnviar,
  onVolver,
}: {
  modo: "crear" | "entrar"
  error?: string
  bloqueado: boolean
  pendiente: boolean
  onEnviar: (pin: string, codigo?: string) => void
  onVolver?: () => void
}) {
  const [pin, setPin] = useState("")
  const [primero, setPrimero] = useState<string | null>(null)
  const [codigo, setCodigo] = useState<string | null>(null)
  const pideCodigo = modo === "crear" && codigo === null
  const largo = pideCodigo ? 6 : 4
  const [aviso, setAviso] = useState<string | undefined>()
  const deshabilitado = pendiente || bloqueado

  function digito(d: string) {
    if (deshabilitado) return
    setAviso(undefined)
    setPin((p) => (p.length < largo ? p + d : p))
  }
  const borrar = () => !deshabilitado && setPin((p) => p.slice(0, -1))

  // Completo se envía solo (al crear: primero el código, después el PIN y su repetición).
  useEffect(() => {
    if (pin.length !== largo) return
    if (pideCodigo) {
      const t = setTimeout(() => {
        setCodigo(pin)
        setPin("")
      }, 150)
      return () => clearTimeout(t)
    }
    if (modo === "crear" && primero === null) {
      const t = setTimeout(() => {
        setPrimero(pin)
        setPin("")
      }, 150)
      return () => clearTimeout(t)
    }
    if (modo === "crear" && primero !== null && primero !== pin) {
      const t = setTimeout(() => {
        setPrimero(null)
        setPin("")
        setAviso("Los PIN no coinciden. Elegí uno de nuevo.")
      }, 250)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      onEnviar(pin, codigo ?? undefined)
      setPin("")
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin])

  // Teclado físico (compu) además del teclado de pantalla.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) digito(e.key)
      else if (e.key === "Backspace") borrar()
    }
    window.addEventListener("keydown", alTeclear)
    return () => window.removeEventListener("keydown", alTeclear)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deshabilitado, largo])

  const titulo = modo === "entrar" ? "Ingresá tu PIN" : pideCodigo ? "Ingresá tu código" : primero === null ? "Elegí tu PIN" : "Repetí tu PIN"
  const mensaje = error ?? aviso

  return (
    <div className="flex flex-1 flex-col">
      {onVolver && (
        <button onClick={onVolver} className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start pr-3 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Volver
        </button>
      )}

      <div className="mt-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-ok-soft text-ok">
          <ShieldCheck className="size-6" />
        </span>
        <h1 className="mt-4 font-display text-4xl leading-tight font-semibold tracking-tight">{titulo}</h1>
        <p className="mt-2 text-muted-foreground">
          {pideCodigo
            ? "Te lo dan en recepción la primera vez. Son 6 números y vale 48 horas."
            : modo === "crear"
            ? "Son 4 números. Con este PIN vas a ver tu perfil; solo lo sabés vos."
            : "Es el PIN que elegiste la primera vez."}
        </p>
      </div>

      <div className="mt-8 flex justify-center gap-4" role="status" aria-label={`${pin.length} de ${largo} dígitos`}>
        {Array.from({ length: largo }, (_, i) => (
          <span key={i} className={cn("size-4 rounded-full border-2 transition-colors", i < pin.length ? "border-primary bg-primary" : "border-muted-foreground/40")} />
        ))}
      </div>

      <p role="alert" className={cn("mx-auto mt-5 min-h-12 max-w-xs text-center text-sm font-medium", mensaje ? "text-bad" : "text-transparent")}>
        {mensaje ?? "."}
      </p>

      <div className="mx-auto mt-2 grid w-full max-w-xs grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Tecla key={d} onClick={() => digito(d)} disabled={deshabilitado}>
            {d}
          </Tecla>
        ))}
        <span />
        <Tecla onClick={() => digito("0")} disabled={deshabilitado}>
          0
        </Tecla>
        <Tecla onClick={borrar} disabled={deshabilitado} etiqueta="Borrar">
          <Delete className="size-6" />
        </Tecla>
      </div>
    </div>
  )
}

function Tecla({ children, onClick, disabled, etiqueta }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; etiqueta?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      className="grid h-16 place-items-center rounded-2xl border bg-card text-2xl font-semibold tabular-nums transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-muted active:scale-95 disabled:opacity-50"
    >
      {children}
    </button>
  )
}

/** Perfil del socio: su estado, constancia, pagos (sin montos) y sus datos enmascarados. */
type Pestana = "inicio" | "entrenar" | "perfil"
const PESTANAS: { id: Pestana; etiqueta: string; Icono: typeof House }[] = [
  { id: "inicio", etiqueta: "Inicio", Icono: House },
  { id: "entrenar", etiqueta: "Entrenamiento", Icono: Dumbbell },
  { id: "perfil", etiqueta: "Perfil", Icono: UserRound },
]
const CLAVE_PESTANA = "molinete:pestana-perfil"

// La pestaña se recuerda mientras dure la sesión: al volver de editar una rutina o de entrenar, sigue donde estaba.
function leerPestana(): Pestana {
  try {
    const p = sessionStorage.getItem(CLAVE_PESTANA)
    return p === "entrenar" || p === "perfil" ? p : "inicio"
  } catch {
    return "inicio"
  }
}
function guardarPestana(p: Pestana) {
  try {
    sessionStorage.setItem(CLAVE_PESTANA, p)
  } catch {
    // Sin almacenamiento: no pasa nada.
  }
}

export function PerfilVista({
  perfil,
  bienvenida,
  onVolver,
  etiquetaVolver = "Volver",
  onEmpezar,
  onProgreso,
  onMiProgreso,
  mediciones,
  onRecords,
  onMusculos,
  onProductos,
  onClases,
  onCambiarClase,
  onEsperarClase,
  onPagar,
  onCrearRutina,
  onEditarRutina,
  onEliminarRutina,
  avisos,
  isla,
  pendiente = false,
}: {
  perfil: PerfilSocio
  bienvenida?: string | null
  onVolver: () => void
  etiquetaVolver?: string
  onEmpezar?: (rutina: RutinaPerfil, diaIdx: number) => void
  onProgreso?: () => Promise<ResultadoProgreso>
  onMiProgreso?: () => Promise<ResultadoMiProgreso>
  mediciones?: AccionesMediciones
  onRecords?: () => Promise<ResultadoRecords>
  onMusculos?: (dias: 7 | 30 | 90) => Promise<ResultadoMusculos>
  onProductos?: () => Promise<ResultadoProductos>
  onClases?: () => Promise<ResultadoClases>
  onPagar?: () => Promise<ResultadoPagar>
  onCambiarClase?: (horarioId: string, fecha: string, reservar: boolean) => Promise<ResultadoSimple>
  onEsperarClase?: (horarioId: string, fecha: string, esperar: boolean) => Promise<ResultadoSimple>
  onCrearRutina?: () => void
  onEditarRutina?: (rutina: RutinaPerfil) => void
  onEliminarRutina?: (rutina: RutinaPerfil) => Promise<void>
  /** Tarjeta para activar las notificaciones push en este celular. */
  avisos?: React.ReactNode
  /** Isla flotante del entrenamiento minimizado, arriba de la barra de pestañas. */
  isla?: React.ReactNode
  pendiente?: boolean
}) {
  const [verProductos, setVerProductos] = useState(false)
  const [verClases, setVerClases] = useState(false)
  const [pestana, setPestana] = useState<Pestana>(leerPestana)
  // Hacia dónde se movió la última vez (para que el contenido entre desde ese lado).
  const [direccion, setDireccion] = useState<"der" | "izq" | null>(null)
  const e = ESTILO_ESTADO[perfil.estado]
  const ultimos30 = perfil.ultimos30
  const datos = [
    { icono: <IdCard className="size-4" />, etiqueta: "DNI", valor: perfil.dni },
    { icono: <Phone className="size-4" />, etiqueta: "Teléfono", valor: perfil.telefono },
    { icono: <Mail className="size-4" />, etiqueta: "Email", valor: perfil.email },
  ].filter((d) => d.valor)

  if (verProductos && onProductos) return <ProductosSocio onCargar={onProductos} onVolver={() => setVerProductos(false)} />
  if (verClases && onClases && onCambiarClase && onEsperarClase)
    return <ClasesSocio onCargar={onClases} onCambiar={onCambiarClase} onEsperar={onEsperarClase} onVolver={() => setVerClases(false)} />

  const indice = PESTANAS.findIndex((t) => t.id === pestana)
  const irA = (p: Pestana) => {
    if (p === pestana) return window.scrollTo({ top: 0, behavior: "smooth" })
    setDireccion(PESTANAS.findIndex((t) => t.id === p) > indice ? "der" : "izq")
    setPestana(p)
    guardarPestana(p)
    window.scrollTo({ top: 0 })
  }
  const volver = (
    <button onClick={onVolver} className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start pr-3 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> {etiquetaVolver}
    </button>
  )
  const filaBoton =
    "flex min-h-16 items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-left transition-[transform,background-color,border-color] duration-150 ease-(--ease-out) hover:border-foreground/20 hover:bg-muted active:scale-[0.98] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
  // Ícono de cada acceso dentro de una baldosa con el color del gimnasio.
  const baldosa = "grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary"

  return (
    <div className={cn("flex flex-1 flex-col gap-6", isla ? "pb-40" : "pb-20")}>
      {volver}

      {pestana === "inicio" && (
        <div key="inicio" className={cn("flex flex-col gap-6", direccion === "der" ? "pestana-der" : direccion === "izq" ? "pestana-izq" : "enter-fade")}>
          {bienvenida && (
            <p className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-sm font-medium tracking-wide">
              <Megaphone className="size-5 shrink-0 text-primary" aria-hidden />
              {bienvenida}
            </p>
          )}

          <div className="flex items-center gap-3">
            <SocioAvatar id={perfil.socioId} className="size-12 ring-1 ring-border" />
            <div className="min-w-0">
              <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">Hola, {perfil.nombre.split(" ")[0]}</h1>
              {perfil.rachaSemanas > 0 && (
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-warn tabular-nums">
                  <Flame className="size-4 fill-current" aria-hidden /> {perfil.rachaSemanas} {perfil.rachaSemanas === 1 ? "semana seguida" : "semanas seguidas"}
                </p>
              )}
            </div>
          </div>

          {perfil.cumpleHoy && (
            <p className="flex items-center gap-3 rounded-2xl bg-ok-soft px-4 py-3 font-semibold text-ok">
              <Cake className="size-6 shrink-0" aria-hidden /> ¡Feliz cumpleaños, {perfil.nombre.split(" ")[0]}! Que tengas un gran día.
            </p>
          )}
          <section aria-label="Tu cuota" className={cn("rounded-2xl border border-current/15 p-5", e.fondo, e.texto)}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-[0.12em] uppercase opacity-80">Tu cuota</p>
                <p className="num-display mt-1 text-4xl">{perfil.titulo}</p>
              </div>
              <Disco estado={perfil.estado} className="size-8 border-[8px]" />
            </div>
            <p className="mt-2 font-medium tabular-nums">{perfil.detalle}</p>
            {perfil.vencimiento && perfil.estado !== "por_clase" && (
              <p className="mt-4 flex items-center justify-between gap-3 border-t border-current/15 pt-3 text-sm">
                <span className="text-muted-foreground">{perfil.estado === "vencido" || perfil.estado === "en_gracia" ? "Venció" : "Próximo vencimiento"}</span>
                <strong className="font-semibold text-foreground tabular-nums">{fecha(perfil.vencimiento)}</strong>
              </p>
            )}
            {perfil.congelada && (
              <p className="mt-2 flex items-center gap-2 text-sm font-medium text-clase">
                <Snowflake className="size-4" /> {perfil.congelada}. Si venís antes, se descongela sola.
              </p>
            )}
          </section>
          {perfil.recordatorio && <p className="rounded-xl border-2 border-dashed px-4 py-3 text-center font-semibold">{perfil.recordatorio}</p>}
          {onPagar && <BotonPagar onPagar={onPagar} />}

          {onClases && (
            <button onClick={() => setVerClases(true)} className={filaBoton}>
              <span className="flex items-center gap-3">
                <span className={baldosa}>
                  <CalendarClock className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">Clases</span>
                  <span className="mt-0.5 block text-sm text-pretty text-muted-foreground">Reservá tu lugar en las clases de la semana</span>
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          )}

          {onProductos && (
            <button onClick={() => setVerProductos(true)} className={filaBoton}>
              <span className="flex items-center gap-3">
                <span className={baldosa}>
                  <Store className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">Productos</span>
                  <span className="mt-0.5 block text-sm text-pretty text-muted-foreground">Mirá los precios de la heladera y el mostrador</span>
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          )}

          {avisos}

          <section aria-labelledby="ultimos-entrenamientos">
            <TituloSeccion id="ultimos-entrenamientos" icono={Dumbbell}>
              Tus últimos entrenamientos
            </TituloSeccion>
            <p className="mt-1 text-sm text-muted-foreground">
              {perfil.entrenamientos30 === 0 ? "Ninguno en los últimos 30 días." : `${perfil.entrenamientos30} ${perfil.entrenamientos30 === 1 ? "registrado" : "registrados"} en los últimos 30 días.`}
            </p>
            {perfil.entrenamientos.length === 0 ? (
              <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-5 py-8 text-center">
                <Dumbbell className="size-8 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">Cuando termines un entrenamiento lo vas a ver acá.</p>
                <Button type="button" variant="outline" onClick={() => irA("entrenar")}>
                  Ir a mis rutinas
                </Button>
              </div>
            ) : (
              <ul className="stagger mt-3 flex flex-col gap-3">
                {perfil.entrenamientos.map((t, i) => (
                  <li key={i} className="rounded-2xl border bg-card p-4">
                    {/* Encabezado tipo publicación: avatar, nombre y hace cuánto fue. */}
                    <div className="mb-3 flex items-center gap-2.5">
                      <SocioAvatar id={perfil.socioId} className="size-9 ring-1 ring-border" />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-sm font-semibold">{perfil.nombre}</p>
                        <time dateTime={t.fecha} title={fechaLarga(t.fecha)} className="text-xs text-muted-foreground">
                          {haceDias(t.fecha)}
                        </time>
                      </div>
                    </div>
                    <p className="truncate text-lg font-semibold">{t.dia || "Entrenamiento"}</p>
                    {t.rutina && t.rutina !== t.dia && <p className="truncate text-sm text-muted-foreground">{t.rutina}</p>}
                    <dl className="mt-3 grid grid-cols-3 gap-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">Series</dt>
                        <dd className="num-display text-xl">{num(t.series)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Volumen</dt>
                        <dd className="num-display text-xl">{t.volumen > 0 ? `${num(Math.round(t.volumen))} kg` : "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Récords</dt>
                        <dd className="num-display flex items-center gap-1 text-xl">
                          {t.records > 0 && <Trophy className="size-4 text-warn" aria-hidden />}
                          {num(t.records)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {pestana === "entrenar" && (
        <div key="entrenar" className={cn("flex flex-col gap-6", direccion === "der" ? "pestana-der" : direccion === "izq" ? "pestana-izq" : "enter-fade")}>
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">Entrenamiento</h1>
          <SeccionRutinas rutinas={perfil.rutinas} onEmpezar={onEmpezar} onCrear={onCrearRutina} onEditar={onEditarRutina} onEliminar={onEliminarRutina} pendiente={pendiente} />
        </div>
      )}

      {pestana === "perfil" && (
        <div key="perfil" className={cn("flex flex-col gap-6", direccion === "der" ? "pestana-der" : direccion === "izq" ? "pestana-izq" : "enter-fade")}>
          <div className="flex items-center gap-4">
            <SocioAvatar id={perfil.socioId} className="size-20 ring-1 ring-border" />
            <div className="min-w-0">
              <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">
                {perfil.nombre} {perfil.apellido}
              </h1>
              <p className="text-muted-foreground">
                {perfil.plan ?? "Sin plan"}
                {perfil.fechaAlta && ` · socio desde el ${fecha(perfil.fechaAlta)}`}
              </p>
              {perfil.rachaSemanas > 0 && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn">
                  <Flame className="size-3.5 fill-current" aria-hidden /> {perfil.rachaSemanas} {perfil.rachaSemanas === 1 ? "semana seguida" : "semanas seguidas"}
                </p>
              )}
            </div>
          </div>

          {onMiProgreso && <MiProgreso onCargar={onMiProgreso} rachaActual={perfil.rachaSemanas} />}

          {perfil.entrenamientos.length > 0 && (onProgreso || onRecords || onMusculos) && (
            <section className="rounded-2xl border bg-card p-5">
              <TituloSeccion icono={ChartLine}>Tus estadísticas</TituloSeccion>
              {onProgreso && <SeccionProgreso onProgreso={onProgreso} />}
              {onRecords && <SeccionRecords onRecords={onRecords} />}
              {onMusculos && <SeccionMusculos onMusculos={onMusculos} propios={perfil.bibliotecaMusculos} />}
            </section>
          )}

          {mediciones && <MedicionesApp acciones={mediciones} />}

          <section className="rounded-2xl border bg-card p-5">
            <TituloSeccion icono={CalendarCheck2}>Tus asistencias</TituloSeccion>
            <p className="mt-1 text-sm text-muted-foreground">
              {ultimos30 === 0 ? "No viniste en los últimos 30 días." : `${ultimos30} ${ultimos30 === 1 ? "vez" : "veces"} en los últimos 30 días.`}
            </p>
            <div className="mt-4">
              <CalendarioAsistencias fechas={perfil.asistencias} />
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-5">
            <TituloSeccion icono={CreditCard}>Tus pagos</TituloSeccion>
            {perfil.pagos.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>
            ) : (
              <ul className="mt-2 divide-y">
                {perfil.pagos.map((p, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span>
                      <span className="block font-medium">{p.plan ?? "Pago"}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{fecha(p.fecha)}</span>
                    </span>
                    {p.hasta && <span className="text-right text-xs text-muted-foreground tabular-nums">Cubre hasta el {fecha(p.hasta)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {datos.length > 0 && (
            <section className="rounded-2xl border bg-card p-5">
              <TituloSeccion icono={ShieldCheck}>Tus datos</TituloSeccion>
              <dl className="mt-3 flex flex-col gap-2.5 text-sm">
                {datos.map((d) => (
                  <div key={d.etiqueta} className="flex items-center gap-3">
                    <dt className="flex w-28 shrink-0 items-center gap-3 text-muted-foreground">
                      {d.icono}
                      {d.etiqueta}
                    </dt>
                    <dd className="font-medium tabular-nums">{d.valor}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">
                Por tu seguridad se muestran ocultos en parte. Para corregirlos o pedir que se borren, hablá con recepción.{" "}
                <a href="/privacidad" target="_blank" className="underline underline-offset-4">
                  Política de privacidad
                </a>
              </p>
            </section>
          )}

        </div>
      )}

      {isla}
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="relative mx-auto grid max-w-md grid-cols-3">
          <li aria-hidden className="pastilla-pestana pointer-events-none absolute top-2 left-0 flex h-8 w-1/3 justify-center" style={{ transform: `translateX(${indice * 100}%)` }}>
            <span className="h-8 w-14 rounded-full bg-primary/15" />
          </li>
          {PESTANAS.map(({ id, etiqueta, Icono }) => {
            const activa = pestana === id
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => irA(id)}
                  aria-current={activa ? "page" : undefined}
                  className={cn("group/pestana relative flex min-h-16 w-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-200", activa ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground")}
                >
                  <span className={cn("grid h-8 w-14 place-items-center transition-transform duration-200 ease-(--ease-out) group-active/pestana:scale-90", activa && "icono-activo")}>
                    <Icono className="size-5" aria-hidden />
                  </span>
                  {etiqueta}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}

/** Pestaña Entrenamiento: tarjetas de rutinas agrupadas, cada una con "Empezar rutina". */
/** Título de sección con el ícono en una baldosa del color del gimnasio. */
function TituloSeccion({ icono: Icono, id, children }: { icono: React.ComponentType<{ className?: string }>; id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 font-semibold">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden>
        <Icono className="size-4" />
      </span>
      {children}
    </h2>
  )
}

function SeccionRutinas({
  rutinas,
  onEmpezar,
  onCrear,
  onEditar,
  onEliminar,
  pendiente,
}: {
  rutinas: RutinaPerfil[]
  onEmpezar?: (rutina: RutinaPerfil, diaIdx: number) => void
  onCrear?: () => void
  onEditar?: (rutina: RutinaPerfil) => void
  onEliminar?: (rutina: RutinaPerfil) => Promise<void>
  pendiente: boolean
}) {
  const propias = rutinas.filter((r) => r.propia)
  const grupos = [
    { titulo: "Mis rutinas", lista: propias },
    { titulo: "De tu entrenador", lista: rutinas.filter((r) => !r.propia && !r.del_gimnasio) },
    { titulo: "Del gimnasio", lista: rutinas.filter((r) => r.del_gimnasio) },
  ].filter((g) => g.lista.length > 0)

  return (
    <section aria-labelledby="titulo-rutinas" className="flex flex-col gap-4">
      {onEmpezar && (
        <Button type="button" size="lg" className="h-14 w-full rounded-2xl text-base" onClick={() => onEmpezar(rutinaLibre(), 0)} disabled={pendiente}>
          <Plus className="size-5" /> Empezar entrenamiento vacío
        </Button>
      )}
      <h2 id="titulo-rutinas" className="text-xl font-semibold">
        Rutinas
      </h2>
      {onCrear && (
        <button
          type="button"
          onClick={onCrear}
          disabled={pendiente || propias.length >= 10}
          className="flex min-h-16 items-center gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4 text-left transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-primary/10 active:scale-[0.98] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <Plus className="size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold leading-tight">Nueva rutina</span>
            <span className="mt-0.5 block text-sm text-muted-foreground tabular-nums">Armá la tuya · {propias.length} de 10</span>
          </span>
        </button>
      )}

      {grupos.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-5 py-8 text-center">
          <Dumbbell className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">Todavía no tenés rutinas. Armá la tuya o pedile una a tu entrenador.</p>
        </div>
      )}

      {grupos.map((g) => {
        // Cada día de una rutina es una tarjeta: el socio elige cuál hacer, sin rotación.
        const tarjetas = g.lista.flatMap((r) => r.dias.map((_, di) => ({ r, di })))
        return (
          <details key={g.titulo} open className="group/grupo">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-4 transition-transform group-open/grupo:rotate-0 -rotate-90" aria-hidden />
              {g.titulo}
              <span className="rounded-full border px-2 py-0.5 text-[11px] tracking-normal tabular-nums">{tarjetas.length}</span>
            </summary>
            <ul className="stagger mt-2 flex flex-col gap-3">
              {tarjetas.map(({ r, di }) => (
                <li key={`${r.id}-${di}`}>
                  <TarjetaRutina rutina={r} di={di} onEmpezar={onEmpezar} onEditar={onEditar} onEliminar={onEliminar} pendiente={pendiente} />
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </section>
  )
}

function TarjetaRutina({
  rutina,
  di,
  onEmpezar,
  onEditar,
  onEliminar,
  pendiente,
}: {
  rutina: RutinaPerfil
  di: number
  onEmpezar?: (rutina: RutinaPerfil, diaIdx: number) => void
  onEditar?: (rutina: RutinaPerfil) => void
  onEliminar?: (rutina: RutinaPerfil) => Promise<void>
  pendiente: boolean
}) {
  const [verEjercicios, setVerEjercicios] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const dia = rutina.dias[di]
  const varios = rutina.dias.length > 1
  const titulo = varios ? dia.nombre || `Día ${di + 1}` : rutina.nombre
  const editable = rutina.propia && (onEditar || onEliminar)

  return (
    <article className="rounded-2xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold tracking-[0.12em] text-primary uppercase tabular-nums">
            {varios && `${rutina.nombre} · `}
            {dia.ejercicios.length} {dia.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}
          </p>
          <h3 className="mt-0.5 truncate text-lg font-semibold">{titulo}</h3>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="-mt-1 -mr-1 size-10 shrink-0" aria-label={`Opciones de ${titulo}`}>
              <Ellipsis className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setVerEjercicios((v) => !v)}>
              <ListChecks /> {verEjercicios ? "Ocultar ejercicios" : "Ver ejercicios"}
            </DropdownMenuItem>
            {editable && onEditar && (
              <DropdownMenuItem onSelect={() => onEditar(rutina)}>
                <Pencil /> Editar
              </DropdownMenuItem>
            )}
            {editable && onEliminar && (
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {dia.ejercicios.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Todavía no tiene ejercicios cargados.</p>
      ) : (
        <button type="button" onClick={() => setVerEjercicios((v) => !v)} aria-expanded={verEjercicios} className="mt-1 line-clamp-2 text-left text-sm text-muted-foreground">
          {dia.ejercicios.map((e) => e.nombre).join(", ")}
        </button>
      )}

      {confirmando && onEliminar && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm">
          <span className="flex-1 font-medium text-bad">¿Eliminar “{rutina.nombre}”? No se puede deshacer.</span>
          <Button
            type="button"
            size="lg"
            variant="destructive"
            disabled={pendiente}
            onClick={async () => {
              await onEliminar(rutina)
              setConfirmando(false)
            }}
          >
            Eliminar
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={() => setConfirmando(false)}>
            Cancelar
          </Button>
        </div>
      )}

      {verEjercicios && dia.ejercicios.length > 0 && (
        <ol className="enter mt-3 flex flex-col gap-2">
          {dia.ejercicios.map((e, i) => (
            <li key={i} className="flex items-start gap-3 rounded-xl bg-muted/50 px-3.5 py-3">
              {ejercicioPorNombre(e.nombre) && <Miniatura id={ejercicioPorNombre(e.nombre)!.id} nombre={e.nombre} className="size-12" />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>
                  <NombreEjercicio nombre={e.nombre} />
                </p>
                {(e.series || e.repeticiones || e.descanso) && (
                  <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                    {[e.series && `${e.series} series`, e.repeticiones && `${e.repeticiones} reps`, e.descanso && `descanso ${e.descanso}`].filter(Boolean).join(" · ")}
                  </p>
                )}
                {e.nota && <p className="mt-1 text-sm">{e.nota}</p>}
                {e.video && <BotonVideo url={e.video} nombre={e.nombre} className="mt-2" />}
              </div>
            </li>
          ))}
        </ol>
      )}

      {onEmpezar && dia.ejercicios.length > 0 && (
        <Button size="lg" className="mt-4 h-12 w-full text-base" onClick={() => onEmpezar(rutina, di)} disabled={pendiente}>
          {pendiente ? "Abriendo…" : "Empezar rutina"}
        </Button>
      )}
    </article>
  )
}

/** Botón "Ver mi progreso": carga la evolución por ejercicio y la muestra con un gráfico. */
function SeccionProgreso({ onProgreso }: { onProgreso: () => Promise<ResultadoProgreso> }) {
  const [estado, setEstado] = useState<{ tipo: "cerrado" } | { tipo: "cargando" } | { tipo: "listo"; ejercicios: ProgresoEjercicio[] } | { tipo: "error"; mensaje: string }>({ tipo: "cerrado" })
  const [elegido, setElegido] = useState(0)

  if (estado.tipo === "cerrado" || estado.tipo === "cargando" || estado.tipo === "error") {
    return (
      <div className="mt-3">
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={estado.tipo === "cargando"}
          onClick={async () => {
            setEstado({ tipo: "cargando" })
            const r = await onProgreso()
            setEstado(r.ok ? { tipo: "listo", ejercicios: r.ejercicios } : { tipo: "error", mensaje: r.mensaje })
          }}
        >
          <ChartLine className="size-4" /> {estado.tipo === "cargando" ? "Cargando…" : "Ver mi progreso"}
        </Button>
        {estado.tipo === "error" && (
          <p role="alert" className="mt-2 text-sm font-medium text-bad">
            {estado.mensaje}
          </p>
        )}
      </div>
    )
  }

  const ej = estado.ejercicios[elegido] ?? estado.ejercicios[0]
  return (
    <div className="mt-4 border-t pt-4">
      <h3 className="font-semibold">Tu progreso</h3>
      {estado.ejercicios.length === 0 || !ej ? (
        <p className="mt-1 text-sm text-muted-foreground">Todavía no hay datos para mostrar.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Ejercicios">
            {estado.ejercicios.slice(0, 12).map((e, i) => (
              <button
                key={e.nombre}
                role="tab"
                aria-selected={i === elegido}
                onClick={() => setElegido(i)}
                className={cn("min-h-10 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors", i === elegido ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {e.nombre}
              </button>
            ))}
          </div>
          <GraficoProgreso key={ej.nombre} nombre={ej.nombre} puntos={ej.puntos} />
        </>
      )}
    </div>
  )
}

/** "Ver mis récords": la mejor marca de cada ejercicio (fuerza estimada y mayor peso) con su fecha. */
const PERIODOS_MUSCULOS = [
  { dias: 7 as const, label: "7 días" },
  { dias: 30 as const, label: "30 días" },
  { dias: 90 as const, label: "3 meses" },
]

/** Figura del cuerpo con los músculos que trabajó en el período elegido. */
function SeccionMusculos({ onMusculos, propios }: { onMusculos: (dias: 7 | 30 | 90) => Promise<ResultadoMusculos>; propios: MusculoPropio[] }) {
  const [dias, setDias] = useState<7 | 30 | 90>(30)
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState<{ tipo: "cargando" } | { tipo: "listo"; datos: ReturnType<typeof musculosDeEjercicios> } | { tipo: "error"; mensaje: string }>({ tipo: "cargando" })

  async function cargar(d: 7 | 30 | 90) {
    setDias(d)
    setEstado({ tipo: "cargando" })
    const r = await onMusculos(d)
    setEstado(r.ok ? { tipo: "listo", datos: musculosDeEjercicios(r.ejercicios, propios) } : { tipo: "error", mensaje: r.mensaje })
  }

  if (!abierto) {
    return (
      <div className="mt-3">
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => {
            setAbierto(true)
            void cargar(dias)
          }}
        >
          <PersonStanding className="size-4" /> Ver mis músculos
        </Button>
      </div>
    )
  }

  return (
    <div className="mt-4 border-t pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <PersonStanding className="size-4 text-primary" /> Músculos que trabajaste
        </h3>
        <BotonFigura className="-my-1.5" />
      </div>
      <div className="mt-3 flex gap-2" role="group" aria-label="Período">
        {PERIODOS_MUSCULOS.map((p) => (
          <button
            key={p.dias}
            type="button"
            aria-pressed={dias === p.dias}
            onClick={() => void cargar(p.dias)}
            className={cn("min-h-10 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors", dias === p.dias ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-4" aria-live="polite">
        {estado.tipo === "cargando" && <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>}
        {estado.tipo === "error" && (
          <p role="alert" className="text-sm font-medium text-bad">
            {estado.mensaje}
          </p>
        )}
        {estado.tipo === "listo" && (estado.datos.total === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No registraste entrenamientos en este período.</p> : <FiguraMusculos valores={estado.datos.valores} sinMusculo={estado.datos.sinMusculo} />)}
      </div>
    </div>
  )
}

function SeccionRecords({ onRecords }: { onRecords: () => Promise<ResultadoRecords> }) {
  const [estado, setEstado] = useState<{ tipo: "cerrado" } | { tipo: "cargando" } | { tipo: "listo"; ejercicios: RecordEjercicio[] } | { tipo: "error"; mensaje: string }>({ tipo: "cerrado" })
  const kg = (n: number | null) => (n === null ? "—" : `${Math.round(n * 10) / 10}`.replace(".", ","))

  if (estado.tipo !== "listo") {
    return (
      <div className="mt-3">
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={estado.tipo === "cargando"}
          onClick={async () => {
            setEstado({ tipo: "cargando" })
            const r = await onRecords()
            setEstado(r.ok ? { tipo: "listo", ejercicios: r.ejercicios } : { tipo: "error", mensaje: r.mensaje })
          }}
        >
          <Trophy className="size-4" /> {estado.tipo === "cargando" ? "Cargando…" : "Ver mis récords"}
        </Button>
        {estado.tipo === "error" && (
          <p role="alert" className="mt-2 text-sm font-medium text-bad">
            {estado.mensaje}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="mt-4 border-t pt-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <Trophy className="size-4 text-warn" /> Tus récords
      </h3>
      {estado.ejercicios.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Cuando registres pesos en tus entrenamientos, tus mejores marcas aparecen acá.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {estado.ejercicios.map((e) => (
            <li key={e.nombre} className="rounded-xl bg-muted/50 px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{e.nombre}</p>
                {e.records > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">
                    <Trophy className="size-3" /> {e.records} {e.records === 1 ? "récord" : "récords"}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm tabular-nums">
                <span className="text-muted-foreground">Mejor marca:</span> <strong>{kg(e.mejorPeso)} kg</strong> × {e.repsMejorPeso ?? "—"} <span className="text-xs text-muted-foreground">({fecha(e.fechaMejorPeso)})</span>
              </p>
              <p className="text-sm tabular-nums">
                <span className="text-muted-foreground">Fuerza estimada:</span> <strong>{kg(e.e1rm)} kg</strong> <span className="text-xs text-muted-foreground">({kg(e.pesoE1rm)} × {e.repsE1rm ?? "—"}, {fecha(e.fechaE1rm)})</span>
              </p>
              <p className="text-xs text-muted-foreground">{e.sesiones} {e.sesiones === 1 ? "sesión" : "sesiones"} registradas</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Lleva al socio a pagar su cuota en Mercado Pago (la cuota se acredita sola cuando MP aprueba el pago). */
function BotonPagar({ onPagar }: { onPagar: () => Promise<ResultadoPagar> }) {
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-2">
      <Button
        size="lg"
        className="h-12 text-base"
        disabled={cargando}
        onClick={async () => {
          setCargando(true)
          setError(null)
          const r = await onPagar()
          if (r.ok) return void window.location.assign(r.link)
          setError(r.mensaje)
          setCargando(false)
        }}
      >
        <CreditCard className="size-5" /> {cargando ? "Abriendo Mercado Pago…" : "Pagar mi cuota con Mercado Pago"}
      </Button>
      {error && (
        <p role="alert" className="text-center text-sm font-medium text-bad">
          {error}
        </p>
      )}
    </div>
  )
}
