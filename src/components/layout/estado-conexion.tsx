"use client"
/**
 * Uso sin conexión en el panel:
 * - Barra "Sin conexión" con la hora de los datos que se están viendo y los pendientes por enviar.
 * - Al volver la conexión: envía los pendientes, avisa el resultado y trae los datos nuevos.
 * - Con conexión: precarga en segundo plano los módulos del menú y la copia de socios (recepción sin conexión).
 * - Una acción que falla por falta de conexión muestra un aviso claro en lugar de un error técnico.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { isToday } from "date-fns"
import { CloudUpload, TriangleAlert, Wifi, WifiOff } from "@/components/iconos"
import { toast } from "sonner"
import { enviarPendientes, useCola, useConexion, verificarConexion } from "@/lib/offline"
import { horaDeCopia, precargarPaginas } from "@/lib/offline/paginas"
// Además de la copia de socios, registran cómo se envían las operaciones guardadas sin conexión.
import { actualizarCopiaSocios } from "@/lib/offline/recepcion"
import "@/lib/offline/caja"
import { fechaHora, hora } from "@/lib/format"
import { useAmbito } from "./panel-context"
import { useOrdenMenu } from "./orden-menu"
import { PendientesDialog } from "./pendientes-dialog"


const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const REINTENTO_MS = 30_000
/** Espera antes del primer envío al cargar, para no competir con la carga de la página. */
const PRIMER_ENVIO_MS = 1500
const PRECARGA_TRAS_MS = 4000
/** Cada cuánto se revisa si la copia de socios está vieja (se renueva cada 10 minutos). */
const REVISAR_COPIA_MS = 2 * 60_000

export function EstadoConexion() {
  const conectado = useConexion()
  const ambito = useAmbito()
  const { pendientes, conProblema } = useCola(ambito)
  const router = useRouter()
  const ruta = usePathname()
  const { items } = useOrdenMenu()
  const [copia, setCopia] = useState<Date | null>(null)
  const [recuperada, setRecuperada] = useState(false)
  const [verLista, setVerLista] = useState(false)
  const estabaConectado = useRef(conectado)

  // Sin conexión: de qué hora es la copia de esta página.
  useEffect(() => {
    if (conectado) return
    let vivo = true
    // La copia se guarda por ruta y búsqueda (p. ej. /clientes?estado=vencido).
    horaDeCopia(ruta + window.location.search).then((d) => vivo && setCopia(d))
    return () => {
      vivo = false
    }
  }, [conectado, ruta])

  /** Envía los pendientes y avisa el resultado. Si se aplicó algo, trae los datos nuevos (y devuelve true). */
  const enviar = useCallback(async () => {
    const r = await enviarPendientes(ambito).catch(() => null)
    if (!r) return false
    if (r.enviados) toast.success(`Se ${r.enviados === 1 ? "envió" : "enviaron"} ${plural(r.enviados, "operación pendiente", "operaciones pendientes")}.`)
    if (r.conProblema) toast.warning(`${plural(r.conProblema, "operación no se pudo aplicar", "operaciones no se pudieron aplicar")}: quedaron para revisar.`)
    if (!r.enviados && !r.conProblema) return false
    router.refresh()
    void actualizarCopiaSocios({ forzar: true })
    return true
  }, [ambito, router])

  // Vuelve la conexión: avisar, enviar pendientes y traer los datos nuevos (los de la pantalla son de antes del corte).
  useEffect(() => {
    const antes = estabaConectado.current
    estabaConectado.current = conectado
    if (!conectado || antes) return
    let vivo = true
    setRecuperada(true)
    const ocultar = setTimeout(() => vivo && setRecuperada(false), 3500)
    void enviar().then((actualizado) => {
      if (actualizado) return
      router.refresh()
      void actualizarCopiaSocios({ forzar: true })
    })
    return () => {
      vivo = false
      clearTimeout(ocultar)
    }
  }, [conectado, enviar, router])

  // Con conexión y pendientes: enviarlos enseguida (p. ej. al abrir el programa con pendientes de otro día)
  // y reintentar cada tanto (si falló un envío por un error pasajero).
  useEffect(() => {
    if (!conectado || pendientes === 0) return
    const ya = setTimeout(() => void enviar(), PRIMER_ENVIO_MS)
    const cada = setInterval(() => void enviar(), REINTENTO_MS)
    return () => {
      clearTimeout(ya)
      clearInterval(cada)
    }
  }, [conectado, pendientes, enviar])

  // Con conexión: precargar los módulos del menú en segundo plano, cuando la página ya está tranquila.
  useEffect(() => {
    if (!conectado) return
    const id = setTimeout(() => precargarPaginas(items.map((i) => i.href)), PRECARGA_TRAS_MS)
    return () => clearTimeout(id)
  }, [conectado, items])

  // Con conexión: mantener al día la copia de socios para buscar y registrar llegadas sin conexión.
  useEffect(() => {
    if (!conectado) return
    const primera = setTimeout(() => void actualizarCopiaSocios(), PRECARGA_TRAS_MS)
    const cada = setInterval(() => void actualizarCopiaSocios(), REVISAR_COPIA_MS)
    return () => {
      clearTimeout(primera)
      clearInterval(cada)
    }
  }, [conectado])

  // Sin conexión, una acción (cobrar, guardar...) falla con un error de red: avisar en criollo.
  useEffect(() => {
    const alFallar = (e: PromiseRejectionEvent) => {
      // Solo errores de red (Chrome, Safari y Firefox los escriben así), no errores de la aplicación.
      if (!(e.reason instanceof TypeError) || !/failed to fetch|load failed|networkerror/i.test(e.reason.message)) return
      e.preventDefault()
      void verificarConexion().then((hay) => {
        if (!hay) toast.error("Sin conexión: esto se va a poder hacer cuando vuelva internet.", { id: "sin-conexion" })
      })
    }
    window.addEventListener("unhandledrejection", alFallar)
    return () => window.removeEventListener("unhandledrejection", alFallar)
  }, [])

  // La lista queda montada (cerrada) para poder abrirla desde cualquiera de las dos barras.
  const lista = <PendientesDialog abierto={verLista} onOpenChange={setVerLista} />

  if (!conectado) {
    return (
      <>
        <div role="status" aria-live="polite" className="enter flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warn/30 bg-warn-soft px-4 py-2 text-sm text-warn sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 font-semibold">
            <WifiOff className="size-4 shrink-0" aria-hidden /> Sin conexión
          </span>
          <span className="text-foreground/80">
            {copia ? `Estás viendo los datos guardados ${isToday(copia) ? `a las ${hora(copia)}` : `el ${fechaHora(copia)}`}.` : "Podés seguir consultando lo que ya se cargó."}
          </span>
          {pendientes + conProblema > 0 && (
            <button type="button" onClick={() => setVerLista(true)} className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline">
              <CloudUpload className="size-4" aria-hidden /> {plural(pendientes + conProblema, "pendiente por enviar", "pendientes por enviar")}
            </button>
          )}
        </div>
        {lista}
      </>
    )
  }

  if (recuperada || conProblema > 0) {
    return (
      <>
        <div role="status" aria-live="polite" className={recuperada ? "enter flex items-center gap-2 border-b border-ok/30 bg-ok-soft px-4 py-2 text-sm font-medium text-ok sm:px-6 lg:px-8" : "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-bad/30 bg-bad-soft px-4 py-2 text-sm font-medium text-bad sm:px-6 lg:px-8"}>
          {recuperada ? (
            <>
              <Wifi className="size-4" aria-hidden /> Conexión recuperada{pendientes > 0 ? ` · enviando ${plural(pendientes, "pendiente", "pendientes")}…` : ""}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-2">
                <TriangleAlert className="size-4 shrink-0" aria-hidden /> {plural(conProblema, "operación hecha sin conexión no se pudo aplicar", "operaciones hechas sin conexión no se pudieron aplicar")}.
              </span>
              <button type="button" onClick={() => setVerLista(true)} className="font-semibold underline underline-offset-2">
                Revisar
              </button>
            </>
          )}
        </div>
        {lista}
      </>
    )
  }

  return lista
}
