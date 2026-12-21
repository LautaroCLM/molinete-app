"use client"

import Link from "next/link"
import { useEffect, useState, useTransition, type CSSProperties } from "react"
import { estiloAcento } from "@/lib/color"
import { Check, Clock, Info, UserRound } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Disco, ESTILO_ESTADO } from "@/components/shared/estado-badge"
import { LogoMarca } from "@/components/layout/logo"
import { TarjetaInstalarSocio } from "@/components/layout/boton-instalar"
import { toast } from "sonner"
import { olvidarPerfil, recordarPerfil } from "@/lib/perfil-guardado"
import { EntrenamientoVista } from "./entrenamiento"
import { IslaEntrenamiento } from "./isla-entrenamiento"
import { RutinaPropiaEditor } from "./rutina-propia-editor"
import { DetalleEjercicioProvider } from "./detalle-ejercicio"
import { PerfilVista, PinPantalla } from "./perfil-socio"
import { usePush } from "./avisos-push"
import { CampanaSocio, NovedadSinLeer, useNovedades } from "./novedades-socio"
import { RegistroSocio } from "./registro-socio"
import { MenuSocio } from "./menu-socio"
import { EstadoConexionSocio } from "./estado-conexion-socio"
import {
  abrirPerfilLocal,
  ambitoSocio,
  conConexion,
  conCopia,
  fijarSesionSocio,
  guardarEntrenamientoSocio,
  guardarPerfilLocal,
  hayPerfilLocal,
  olvidarSocioLocal,
  siHayConexion,
} from "@/lib/offline/app-socio"
import type { PaletaSocio } from "@/lib/preferencias"
import {
  abrirPerfil,
  crearPin,
  desvincularDispositivo,
  estadoPerfil,
  ingresarConDispositivo,
  ingresarConDni,
  registrarSocioQR,
  cargarHistorial,
  cargarProgreso,
  cargarMiProgreso,
  cargarProgresoMensual,
  cargarMediciones,
  cargarNovedades,
  cargarComunidad,
  cargarPerfilComunidad,
  cambiarVisibilidadComunidad,
  guardarMedicionSocio,
  borrarMedicionSocio,
  cargarMusculos,
  cargarProductos,
  cargarClases,
  cambiarReservaClase,
  cambiarEsperaClase,
  pagarCuota,
  cargarRecords,
  cargarBiblioteca,
  guardarRutinaPropia,
  eliminarRutinaPropia,
  type EjercicioBibliotecaSocio,
  type Historial,
  type PerfilSocio,
  type RutinaPerfil,
  type ResultadoPerfil,
  type ResultadoQR,
  clavePush,
  activarPush,
  desactivarPush,
} from "@/lib/actions/qr"
import { cn } from "@/lib/utils"

type Listo = Extract<ResultadoQR, { ok: true }>
type Vista =
  | { tipo: "cargando" }
  | { tipo: "dni"; error?: string; dni?: string; noEncontrado?: boolean }
  | { tipo: "registro"; dni: string; error?: string }
  | { tipo: "listo"; r: Listo }
  | { tipo: "pin"; dispositivo: string; r: Listo | null; modo: "crear" | "entrar"; error?: string; bloqueado: boolean; intento?: number }
  | { tipo: "perfil"; dispositivo: string; r: Listo | null; perfil: PerfilSocio; pin: string }
  | { tipo: "entrenando"; dispositivo: string; r: Listo | null; perfil: PerfilSocio; pin: string; rutina: RutinaPerfil; diaIdx: number; historial: Historial; biblioteca: EjercicioBibliotecaSocio[] }
  | { tipo: "editando"; dispositivo: string; r: Listo | null; perfil: PerfilSocio; pin: string; rutina: RutinaPerfil | null; biblioteca: EjercicioBibliotecaSocio[] }
  | { tipo: "sin-dispositivo" }
  | { tipo: "error"; mensaje: string }

const MSG_SIN_CONEXION_INGRESO = "No hay conexión, así que no se pudo registrar tu ingreso. Avisá en recepción que llegaste."
const MSG_SIN_CONEXION_APP = "No hay conexión. Para usar la app sin internet, abrí tu perfil una vez con conexión."
const MSG_BLOQUEADO = "Tu perfil está bloqueado por varios intentos. Probá más tarde o pedí en recepción que restablezcan tu PIN."
/** Minutos en segundo plano tras los cuales el perfil se vuelve a bloquear con el PIN. */
const AUTOBLOQUEO_MIN = 5

const clave = (gymId: string) => `molinete:ingreso:${gymId}`

function leer(gymId: string): string | null {
  try {
    return localStorage.getItem(clave(gymId))
  } catch {
    return null
  }
}
function guardar(gymId: string, valor: string | null, token: string, gimnasio: string) {
  if (valor) recordarPerfil({ token, gimnasio, gymId })
  else olvidarPerfil(token)
  try {
    if (valor) localStorage.setItem(clave(gymId), valor)
    else localStorage.removeItem(clave(gymId))
  } catch {
    // Navegador sin almacenamiento (modo privado): se pedirá el DNI cada vez.
  }
}

export interface MarcaGym {
  logoUrl: string | null
  color: string | null
  bienvenida: string | null
}

export function IngresoQR({
  token,
  gymId,
  gymNombre,
  modoApp,
  codigo,
  mpConectado,
  marca,
  paletaInicial,
}: {
  token: string
  gymId: string
  gymNombre: string
  modoApp: boolean
  /** Código del QR rotativo (pantalla del gimnasio); null con el cartel fijo. */
  codigo: string | null
  /** El gimnasio cobra con Mercado Pago: el perfil muestra "Pagar mi cuota". */
  mpConectado: boolean
  marca: MarcaGym
  /** Color elegido por el socio en su menú (cookie); "gimnasio" usa el del gimnasio. */
  paletaInicial: PaletaSocio
}) {
  const [vista, setVista] = useState<Vista>({ tipo: "cargando" })
  const [paleta, setPaleta] = useState<PaletaSocio>(paletaInicial)
  const [pendiente, start] = useTransition()
  /** Hora de la copia del perfil que se está mostrando (abierto sin conexión); null si vino del servidor. */
  const [copiaDe, setCopiaDe] = useState<number | null>(null)

  function mostrar(r: ResultadoQR) {
    if (r.ok) {
      guardar(gymId, r.dispositivo, token, gymNombre)
      setVista({ tipo: "listo", r })
    } else if (r.codigo === "DISPOSITIVO_DESCONOCIDO") {
      guardar(gymId, null, token, gymNombre)
      setVista({ tipo: "dni" })
    } else if (r.codigo === "NO_ENCONTRADO" || r.codigo === "DNI" || r.codigo === "DEMASIADOS_INTENTOS") {
      setVista((v) => ({ tipo: "dni", error: r.mensaje, dni: v.tipo === "dni" ? v.dni : undefined, noEncontrado: r.codigo === "NO_ENCONTRADO" }))
    } else {
      setVista({ tipo: "error", mensaje: r.mensaje })
    }
  }

  useEffect(() => {
    const disp = leer(gymId)
    let vigente = true
    if (modoApp) {
      // App instalada: abre en el PIN/perfil. NO registra asistencia (eso es solo al escanear el QR).
      const tareaApp = disp ? siHayConexion(() => estadoPerfil(token, disp)) : Promise.resolve(undefined)
      tareaApp.then(async (e) => {
        if (!vigente) return
        if (!disp || e === undefined) return setVista({ tipo: "sin-dispositivo" })
        if (!e) {
          // Sin conexión: el PIN abre la copia del perfil guardada en el celular.
          const hay = await hayPerfilLocal(gymId, disp)
          if (vigente) setVista(hay ? { tipo: "pin", dispositivo: disp, r: null, modo: "entrar", bloqueado: false } : { tipo: "error", mensaje: MSG_SIN_CONEXION_APP })
          return
        }
        if (!e.ok) {
          if (e.codigo === "DISPOSITIVO_DESCONOCIDO") {
            void olvidarSocioLocal(gymId, disp)
            guardar(gymId, null, token, gymNombre)
            setVista({ tipo: "sin-dispositivo" })
          } else setVista({ tipo: "error", mensaje: e.mensaje })
          return
        }
        // Lo deja primero en "Tus gimnasios" (y completa el id en los guardados con la versión anterior).
        recordarPerfil({ token, gimnasio: gymNombre, gymId })
        setVista({ tipo: "pin", dispositivo: disp, r: null, modo: e.tienePin ? "entrar" : "crear", bloqueado: !!e.bloqueadoHasta, error: e.bloqueadoHasta ? MSG_BLOQUEADO : undefined })
      })
      return () => {
        vigente = false
      }
    }
    // El ingreso lo valida el servidor: sin conexión no se registra (la recepción sí puede hacerlo sin conexión).
    const tarea = disp ? siHayConexion(() => ingresarConDispositivo(token, disp, codigo)) : Promise.resolve(undefined)
    tarea.then((r) => {
      if (!vigente) return
      if (r === undefined) setVista({ tipo: "dni" })
      else if (r) mostrar(r)
      else setVista({ tipo: "error", mensaje: MSG_SIN_CONEXION_INGRESO })
    })
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, gymId, modoApp, codigo])

  /** Si el celular ya no está vinculado (p. ej. el gimnasio restableció el PIN), vuelve a pedir el DNI. */
  function sesionPerdida() {
    void olvidarSocioLocal(gymId, leer(gymId))
    guardar(gymId, null, token, gymNombre)
    setVista(modoApp ? { tipo: "sin-dispositivo" } : { tipo: "dni" })
  }

  function verPerfil(r: Listo) {
    start(async () => {
      const e = await conConexion(() => estadoPerfil(token, r.dispositivo))
      if (!e.ok) {
        if (e.codigo === "DISPOSITIVO_DESCONOCIDO") return sesionPerdida()
        return e.codigo === "SIN_CONEXION" ? void toast.error(e.mensaje) : setVista({ tipo: "error", mensaje: e.mensaje })
      }
      setVista({ tipo: "pin", dispositivo: r.dispositivo, r, modo: e.tienePin ? "entrar" : "crear", bloqueado: !!e.bloqueadoHasta, error: e.bloqueadoHasta ? MSG_BLOQUEADO : undefined })
    })
  }

  function enviarPin(actual: Extract<Vista, { tipo: "pin" }>, pin: string, codigo?: string) {
    start(async () => {
      let res: ResultadoPerfil
      if (actual.modo === "crear") res = await conConexion(() => crearPin(token, actual.dispositivo, pin, codigo ?? ""))
      else {
        const delServidor = await siHayConexion(() => abrirPerfil(token, actual.dispositivo, pin))
        if (!delServidor) {
          // Sin conexión: el mismo PIN abre la copia guardada en el celular.
          const local = await abrirPerfilLocal(gymId, actual.dispositivo, pin)
          if (local.ok) {
            setCopiaDe(local.guardado)
            return setVista({ tipo: "perfil", dispositivo: actual.dispositivo, r: actual.r, perfil: local.perfil, pin })
          }
          return setVista({ ...actual, error: local.mensaje, intento: (actual.intento ?? 0) + 1 })
        }
        res = delServidor
      }
      if (res.ok) {
        setCopiaDe(null)
        void guardarPerfilLocal(gymId, actual.dispositivo, pin, res.perfil)
        return setVista({ tipo: "perfil", dispositivo: actual.dispositivo, r: actual.r, perfil: res.perfil, pin })
      }
      if (res.codigo === "DISPOSITIVO_DESCONOCIDO") return sesionPerdida()
      setVista({
        tipo: "pin",
        dispositivo: actual.dispositivo,
        r: actual.r,
        modo: res.codigo === "YA_TIENE_PIN" ? "entrar" : res.codigo === "SIN_PIN" ? "crear" : actual.modo,
        error: res.mensaje,
        bloqueado: res.codigo === "BLOQUEADO",
        // Vuelve a montar la pantalla: al crear, se reingresa el código desde el principio.
        intento: (actual.intento ?? 0) + 1,
      })
    })
  }

  function empezarEntrenamiento(v: Extract<Vista, { tipo: "perfil" }>, rutina: RutinaPerfil, diaIdx: number) {
    start(async () => {
      // La biblioteca del gimnasio (con videos) alimenta "Agregar ejercicio" durante el entrenamiento.
      // Sin conexión se usa lo último guardado; si nunca se cargó, se entrena igual sin "la última vez".
      const [h, b] = await Promise.all([
        conCopia(gymId, "historial", () => cargarHistorial(token, v.dispositivo, v.pin)),
        conCopia(gymId, "biblioteca", () => cargarBiblioteca(token, v.dispositivo, v.pin)),
      ])
      if (!h.ok && h.codigo === "DISPOSITIVO_DESCONOCIDO") return sesionPerdida()
      if (!h.ok && h.codigo !== "SIN_CONEXION") return void toast.error(h.mensaje)
      setVista({ tipo: "entrenando", dispositivo: v.dispositivo, r: v.r, perfil: v.perfil, pin: v.pin, rutina, diaIdx, historial: h.ok ? h.historial : {}, biblioteca: b.ok ? b.ejercicios : [] })
    })
  }

  /** Abre el armado de una rutina propia (nueva o la que ya tiene), trayendo la biblioteca del gimnasio para sugerir ejercicios. */
  function abrirEditor(v: Extract<Vista, { tipo: "perfil" }>, rutina: RutinaPerfil | null) {
    start(async () => {
      const b = await conCopia(gymId, "biblioteca", () => cargarBiblioteca(token, v.dispositivo, v.pin))
      if (!b.ok && b.codigo === "DISPOSITIVO_DESCONOCIDO") return sesionPerdida()
      setVista({ tipo: "editando", dispositivo: v.dispositivo, r: v.r, perfil: v.perfil, pin: v.pin, rutina, biblioteca: b.ok ? b.ejercicios : [] })
    })
  }

  /** Vuelve al perfil trayendo los datos de nuevo (para que se vea lo que cambió). */
  /** Sin conexión (o si falla) queda el que se estaba mostrando; con conexión se actualiza también la copia. */
  async function recargarPerfil(v: { dispositivo: string; r: Listo | null; perfil: PerfilSocio; pin: string }) {
    const res = await siHayConexion(() => abrirPerfil(token, v.dispositivo, v.pin))
    if (res?.ok) {
      setCopiaDe(null)
      void guardarPerfilLocal(gymId, v.dispositivo, v.pin, res.perfil)
    }
    setVista({ tipo: "perfil", dispositivo: v.dispositivo, r: v.r, perfil: res?.ok ? res.perfil : v.perfil, pin: v.pin })
  }

  /** Vuelve al perfil, trayendo de nuevo los datos para que se vea el entrenamiento recién guardado. */
  function volverAlPerfil(v: Extract<Vista, { tipo: "entrenando" }>) {
    start(() => recargarPerfil(v))
  }

  function noSoyYo() {
    const disp = leer(gymId)
    void olvidarSocioLocal(gymId, disp)
    guardar(gymId, null, token, gymNombre)
    if (disp) void desvincularDispositivo(disp).catch(() => {})
    setVista(modoApp ? { tipo: "sin-dispositivo" } : { tipo: "dni" })
  }

  // Perfil abierto (con su PIN en memoria): con él se envían los entrenamientos guardados sin conexión.
  const sesion = vista.tipo === "perfil" || vista.tipo === "entrenando" || vista.tipo === "editando" ? vista : null
  const sesionDisp = sesion?.dispositivo ?? null
  const sesionPin = sesion?.pin ?? null

  // Campana de la barra: mensajes del gimnasio y avisos push de este celular, mientras haya un perfil abierto.
  const novedades = useNovedades(sesion?.perfil.socioId ?? null, () =>
    sesion ? conCopia(gymId, "novedades", () => cargarNovedades(token, sesion.dispositivo, sesion.pin)) : Promise.resolve({ ok: true as const, mensajes: [] }),
  )
  const push = usePush(
    sesion
      ? {
          onClave: () => clavePush().catch(() => null),
          onActivar: (sub) => conConexion(() => activarPush(token, sesion.dispositivo, sesion.pin, sub)),
          onDesactivar: (endpoint) => conConexion(() => desactivarPush(token, sesion.dispositivo, sesion.pin, endpoint)),
        }
      : null,
  )
  useEffect(() => {
    fijarSesionSocio(sesionDisp && sesionPin ? { token, gymId, dispositivo: sesionDisp, pin: sesionPin } : null)
    return () => fijarSesionSocio(null)
  }, [token, gymId, sesionDisp, sesionPin])

  /** Volvió la conexión o se enviaron pendientes: si se ve el perfil, se trae al día. */
  function alActualizar() {
    if (vista.tipo === "perfil") start(() => recargarPerfil(vista))
  }

  // Si la app queda en segundo plano un rato, el perfil vuelve a pedir el PIN.
  const enPerfil = vista.tipo === "perfil" ? vista : null
  useEffect(() => {
    if (!enPerfil) return
    let oculto: number | null = null
    const alCambiar = () => {
      if (document.visibilityState === "hidden") oculto = Date.now()
      else if (oculto && Date.now() - oculto > AUTOBLOQUEO_MIN * 60000) {
        oculto = null
        setVista({ tipo: "pin", dispositivo: enPerfil.dispositivo, r: enPerfil.r, modo: "entrar", bloqueado: false })
      }
    }
    document.addEventListener("visibilitychange", alCambiar)
    return () => document.removeEventListener("visibilitychange", alCambiar)
  }, [enPerfil])

  // Al bajar, las pastillas de arriba toman sombra para separarse del contenido que pasa por debajo.
  const [conScroll, setConScroll] = useState(false)
  useEffect(() => {
    const alScroll = () => setConScroll(window.scrollY > 4)
    alScroll()
    window.addEventListener("scroll", alScroll, { passive: true })
    return () => window.removeEventListener("scroll", alScroll)
  }, [])

  return (
    <main
      // overflow-x-clip: el contenido entra deslizándose 28 px al cambiar de pestaña; sin recortar, la página
      // se ensancha un instante y en el celular la barra de abajo salta. clip (no hidden) no rompe lo sticky.
      className="flex min-h-svh flex-col overflow-x-clip bg-background"
      data-app-socio=""
      data-paleta={paleta === "gimnasio" ? undefined : paleta}
      style={paleta === "gimnasio" ? (estiloAcento(marca.color) as CSSProperties) : undefined}
    >
      {/* Barra superior: dos pastillas flotantes (marca del gimnasio y menú) que siguen el tema claro/oscuro; el logo no cambia.
          Acompañan el scroll; con un encabezado propio arriba (entrenando, editando una rutina) suben con el contenido
          (globals.css, "Barra del socio"). */}
      <header
        data-barra-socio=""
        data-scroll={conScroll ? "" : undefined}
        // La franja (before:) tapa la zona de la hora y la batería, donde también se dibuja la app: al hacer scroll,
        // el contenido no pasa por detrás del reloj y esa barra queda del color del tema.
        className="pointer-events-none sticky top-0 z-40 flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1 before:absolute before:inset-x-0 before:top-0 before:h-[env(safe-area-inset-top)] before:bg-background"
      >
        <div className="barra-pastilla surface pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full border bg-card py-1.5 pr-4 pl-1.5">
          {marca.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={marca.logoUrl} alt="" className="size-8 shrink-0 rounded-full bg-white object-cover" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar [--logo-hole:var(--sidebar)]">
              <LogoMarca className="size-[1.1rem]" />
            </span>
          )}
          <span className="truncate font-display text-base font-semibold tracking-wide uppercase">{gymNombre}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {sesion && <CampanaSocio novedades={novedades} push={push} />}
          <MenuSocio
            modoApp={modoApp}
            paleta={paleta}
            onPaleta={setPaleta}
            colorGimnasio={marca.color}
            // Cerrar sesión: desvincula este celular (como el viejo "No soy …"); solo con un perfil abierto en la app.
            onCerrarSesion={modoApp && (vista.tipo === "perfil" || vista.tipo === "pin" || vista.tipo === "listo") ? noSoyYo : undefined}
          />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
        <EstadoConexionSocio ambito={sesionDisp ? ambitoSocio(gymId, sesionDisp) : null} copiaDe={copiaDe} onActualizar={alActualizar} />
        {vista.tipo === "cargando" && (
          <div className="enter-fade flex flex-1 items-center justify-center text-muted-foreground" role="status">
            <span className="animate-pulse">{modoApp ? "Abriendo tu perfil…" : "Registrando tu ingreso…"}</span>
          </div>
        )}

        {vista.tipo === "dni" && (
          <form
            method="post"
            className="flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault()
              const dni = String(new FormData(e.currentTarget).get("dni") ?? "")
              setVista({ tipo: "dni", dni })
              start(async () => {
                const r = await conConexion(() => ingresarConDni(token, dni, codigo))
                if (!r.ok && r.codigo === "SIN_CONEXION") setVista({ tipo: "dni", dni, error: MSG_SIN_CONEXION_INGRESO })
                else mostrar(r)
              })
            }}
          >
            <h1 className="font-display text-4xl leading-tight font-semibold tracking-tight">Registrá tu ingreso</h1>
            <p className="mt-2 text-muted-foreground">Es solo la primera vez: después este celular te recuerda y alcanza con escanear el QR.</p>
            <label htmlFor="dni" className="mt-8 text-sm font-medium">
              Tu DNI
            </label>
            <Input
              id="dni"
              name="dni"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              defaultValue={vista.dni}
              placeholder="Sin puntos"
              className="mt-1.5 h-14 text-center text-2xl font-semibold tracking-widest tabular-nums"
              maxLength={10}
            />
            {vista.error && (
              <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2.5 text-sm font-medium text-bad">
                {vista.error}
              </p>
            )}
            <Button type="submit" size="lg" className="mt-6 h-14 text-lg" disabled={pendiente}>
              {pendiente ? "Registrando…" : "Registrar ingreso"}
            </Button>
            <Button
              type="button"
              variant={vista.noEncontrado ? "outline" : "ghost"}
              className={cn("mt-3 h-auto min-h-12 py-2 whitespace-normal", vista.noEncontrado && "border-primary text-base")}
              onClick={() => setVista({ tipo: "registro", dni: vista.dni ?? "" })}
              disabled={pendiente}
            >
              ¿Es tu primera vez en {gymNombre}? Registrate
            </Button>
            <p className="mt-auto pt-10 text-center text-xs text-muted-foreground">
              Solo guardamos en este celular un código para reconocerte. No se registran pagos. Tus datos los usa el gimnasio solo para gestionar tu
              membresía:{" "}
              <a href="/privacidad" target="_blank" className="underline underline-offset-4">
                política de privacidad
              </a>
              .
            </p>
          </form>
        )}

        {vista.tipo === "registro" && (
          <RegistroSocio
            gymNombre={gymNombre}
            dniInicial={vista.dni}
            error={vista.error}
            pendiente={pendiente}
            onVolver={() => setVista({ tipo: "dni", dni: vista.dni })}
            onEnviar={(datos) =>
              start(async () => {
                const r = await conConexion(() => registrarSocioQR(token, datos, codigo))
                if (r.ok) mostrar(r)
                else if (["QR_INVALIDO", "QR_INACTIVO", "QR_VENCIDO"].includes(r.codigo)) setVista({ tipo: "error", mensaje: r.mensaje })
                else setVista({ tipo: "registro", dni: datos.dni, error: r.mensaje })
              })
            }
          />
        )}

        {vista.tipo === "listo" && <Resultado gymNombre={gymNombre} iconoUrl={marca.logoUrl ? `/q/${encodeURIComponent(token)}/icono/192` : null} bienvenida={marca.bienvenida} r={vista.r} noSoyYo={noSoyYo} verPerfil={() => verPerfil(vista.r)} pendiente={pendiente} />}

        {vista.tipo === "pin" && (
          <PinPantalla
            key={`${vista.modo}:${vista.intento ?? 0}`}
            modo={vista.modo}
            error={vista.error}
            bloqueado={vista.bloqueado}
            pendiente={pendiente}
            onEnviar={(pin, codigo) => enviarPin(vista, pin, codigo)}
            onVolver={vista.r ? () => setVista({ tipo: "listo", r: vista.r! }) : undefined}
          />
        )}

        {vista.tipo === "perfil" && (
          <DetalleEjercicioProvider
            onProgreso={() => conCopia(gymId, "progreso", () => cargarProgreso(token, vista.dispositivo, vista.pin))}
            onRecords={() => conCopia(gymId, "records", () => cargarRecords(token, vista.dispositivo, vista.pin))}
          >
            <PerfilVista
              perfil={vista.perfil}
              etiquetaVolver={vista.r ? "Volver" : "Cerrar perfil"}
              onVolver={() =>
                vista.r
                  ? setVista({ tipo: "listo", r: vista.r })
                  : setVista({ tipo: "pin", dispositivo: vista.dispositivo, r: null, modo: "entrar", bloqueado: false })
              }
              onEmpezar={(rutina, diaIdx) => empezarEntrenamiento(vista, rutina, diaIdx)}
              onProgresoMensual={() => conCopia(gymId, "progreso-mensual", () => cargarProgresoMensual(token, vista.dispositivo, vista.pin))}
              onMiProgreso={() => conCopia(gymId, "mi-progreso", () => cargarMiProgreso(token, vista.dispositivo, vista.pin))}
              mediciones={{
                cargar: () => conCopia(gymId, "mediciones", () => cargarMediciones(token, vista.dispositivo, vista.pin)),
                guardar: (d) => conConexion(() => guardarMedicionSocio(token, vista.dispositivo, vista.pin, d)),
                borrar: (id) => conConexion(() => borrarMedicionSocio(token, vista.dispositivo, vista.pin, id)),
              }}
              onRecords={() => conCopia(gymId, "records", () => cargarRecords(token, vista.dispositivo, vista.pin))}
              onMusculos={(dias) => conCopia(gymId, `musculos-${dias}`, () => cargarMusculos(token, vista.dispositivo, vista.pin, dias))}
              onProductos={() => conCopia(gymId, "productos", () => cargarProductos(token, vista.dispositivo, vista.pin))}
              onClases={() => conCopia(gymId, "clases", () => cargarClases(token, vista.dispositivo, vista.pin))}
              onPagar={mpConectado ? () => conConexion(() => pagarCuota(token, vista.dispositivo, vista.pin)) : undefined}
              onCambiarClase={(h, f, r) => conConexion(() => cambiarReservaClase(token, vista.dispositivo, vista.pin, h, f, r))}
              onEsperarClase={(h, f, e) => conConexion(() => cambiarEsperaClase(token, vista.dispositivo, vista.pin, h, f, e))}
              onCrearRutina={() => abrirEditor(vista, null)}
              onEditarRutina={(rutina) => abrirEditor(vista, rutina)}
              onEliminarRutina={async (rutina) => {
                const r = await conConexion(() => eliminarRutinaPropia(token, vista.dispositivo, vista.pin, rutina.id))
                if (!r.ok) return void toast.error(r.mensaje)
                toast.success("Rutina eliminada.")
                await recargarPerfil(vista)
              }}
              novedades={<NovedadSinLeer novedades={novedades} />}
              comunidad={{
                cargar: () => conConexion(() => cargarComunidad(token, vista.dispositivo, vista.pin)),
                perfil: (socioId) => conConexion(() => cargarPerfilComunidad(token, vista.dispositivo, vista.pin, socioId)),
                visibilidad: (visible, mayor) => conConexion(() => cambiarVisibilidadComunidad(token, vista.dispositivo, vista.pin, visible, mayor)),
              }}
              isla={<IslaEntrenamiento gymId={gymId} socioId={vista.perfil.socioId} rutinas={vista.perfil.rutinas} onAbrir={(rutina, diaIdx) => empezarEntrenamiento(vista, rutina, diaIdx)} />}
              pendiente={pendiente}
            />
          </DetalleEjercicioProvider>
        )}

        {vista.tipo === "editando" && (
          <RutinaPropiaEditor
            key={vista.rutina?.id ?? "nueva"}
            rutina={vista.rutina}
            biblioteca={vista.biblioteca}
            onCancelar={() => setVista({ tipo: "perfil", dispositivo: vista.dispositivo, r: vista.r, perfil: vista.perfil, pin: vista.pin })}
            onGuardar={async (datos) => {
              const r = await conConexion(() => guardarRutinaPropia(token, vista.dispositivo, vista.pin, datos, vista.rutina?.id))
              if (r.ok) {
                toast.success(vista.rutina ? "Rutina actualizada." : "¡Listo! Tu rutina quedó guardada.")
                await recargarPerfil(vista)
              }
              return r
            }}
          />
        )}

        {vista.tipo === "entrenando" && (
          <DetalleEjercicioProvider
            onProgreso={() => conCopia(gymId, "progreso", () => cargarProgreso(token, vista.dispositivo, vista.pin))}
            onRecords={() => conCopia(gymId, "records", () => cargarRecords(token, vista.dispositivo, vista.pin))}
            historial={vista.historial}
          >
            <EntrenamientoVista
              key={`${vista.rutina.id}:${vista.diaIdx}`}
              gymId={gymId}
              socioId={vista.perfil.socioId}
              rutina={vista.rutina}
              diaIdx={vista.diaIdx}
              historial={vista.historial}
              bibliotecaMusculos={vista.perfil.bibliotecaMusculos}
              biblioteca={vista.biblioteca}
              onGuardar={(datos) => guardarEntrenamientoSocio(gymId, vista.dispositivo, datos)}
              onSalir={() => setVista({ tipo: "perfil", dispositivo: vista.dispositivo, r: vista.r, perfil: vista.perfil, pin: vista.pin })}
              onMinimizar={() => setVista({ tipo: "perfil", dispositivo: vista.dispositivo, r: vista.r, perfil: vista.perfil, pin: vista.pin })}
              onTerminado={() => volverAlPerfil(vista)}
              gym={{ nombre: gymNombre, logoUrl: marca.logoUrl, color: marca.color }}
            />
          </DetalleEjercicioProvider>
        )}

        {vista.tipo === "sin-dispositivo" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <Info className="size-8 text-muted-foreground" />
            <p className="text-lg font-medium">Todavía no vinculaste este celular</p>
            <p className="max-w-xs text-muted-foreground">
              La próxima vez que vengas a {gymNombre}, escaneá el QR de la entrada y registrá tu ingreso con tu DNI. Después vas a poder abrir tu perfil desde acá.
            </p>
            <Button asChild variant="outline" className="mt-4 h-12">
              <Link href="/q/inicio?elegir=1">Elegir otro gimnasio</Link>
            </Button>
          </div>
        )}

        {vista.tipo === "error" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <Info className="size-8 text-muted-foreground" />
            <p className="text-lg font-medium">{vista.mensaje}</p>
          </div>
        )}
      </div>
    </main>
  )
}

function Resultado({ gymNombre, iconoUrl, bienvenida, r, noSoyYo, verPerfil, pendiente }: { gymNombre: string; iconoUrl: string | null; bienvenida: string | null; r: Extract<ResultadoQR, { ok: true }>; noSoyYo: () => void; verPerfil: () => void; pendiente: boolean }) {
  const e = ESTILO_ESTADO[r.estado]
  return (
    <div className="cascada flex flex-1 flex-col">
      <p className={cn("inline-flex items-center gap-2 self-start rounded-full px-3 py-1 text-sm font-semibold", r.yaRegistrado ? "bg-muted text-muted-foreground" : "bg-ok-soft text-ok")}>
        {r.yaRegistrado ? <Clock className="size-4" /> : <Check className="size-4" />}
        {r.yaRegistrado ? `Ya registraste tu ingreso a las ${r.hora}` : `Ingreso registrado ${r.hora}`}
      </p>

      <h1 className="desenfoca mt-6 font-display text-5xl leading-none font-semibold tracking-tight [animation-delay:60ms]">¡Hola, {r.nombre}!</h1>

      <section className={cn("mt-8 rounded-2xl p-6", e.fondo)}>
        <div className="flex items-start justify-between gap-4">
          <p className={cn("num-display text-5xl", e.texto)}>{r.titulo}</p>
          <Disco estado={r.estado} className="sello size-10 border-[10px] [animation-delay:320ms]" />
        </div>
        <p className={cn("mt-3 text-lg font-medium", e.texto)}>{r.detalle}</p>
      </section>

      {r.recordatorio && (
        <p className="mt-4 rounded-xl border-2 border-dashed px-4 py-3.5 text-center text-lg font-semibold">{r.recordatorio}</p>
      )}

      <Button size="lg" className="mt-6 h-14 text-lg" onClick={verPerfil} disabled={pendiente}>
        <UserRound className="size-5" /> {pendiente ? "Abriendo…" : "Ver mi perfil"}
      </Button>
      <TarjetaInstalarSocio gymNombre={gymNombre} iconoUrl={iconoUrl} className="mt-4" />

      <p className="mt-5 text-center text-muted-foreground">{bienvenida ?? "¡Buen entrenamiento!"}</p>

      <button onClick={noSoyYo} className="mt-auto pt-10 text-center text-sm text-muted-foreground underline underline-offset-4">
        No soy {r.nombre}
      </button>
    </div>
  )
}
