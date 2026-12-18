"use client"
/**
 * Uso sin conexión en el panel:
 * - Barra "Sin conexión" con la hora de los datos que se están viendo y los pendientes por enviar.
 * - Al volver la conexión: envía los pendientes, avisa el resultado y trae los datos nuevos.
 * - Con conexión: precarga en segundo plano los módulos del menú para tenerlos sin conexión.
 * - Una acción que falla por falta de conexión muestra un aviso claro en lugar de un error técnico.
 */
import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { isToday } from "date-fns"
import { CloudUpload, TriangleAlert, Wifi, WifiOff } from "lucide-react"
import { toast } from "sonner"
import { enviarPendientes, useCola, useConexion, verificarConexion } from "@/lib/offline"
import { horaDeCopia, precargarPaginas } from "@/lib/offline/paginas"
import { fechaHora, hora } from "@/lib/format"
import { usePanel } from "./panel-context"
import { useOrdenMenu } from "./orden-menu"

/** Ámbito de la cola de pendientes: lo que hace este usuario en este gimnasio. */
export function useAmbito() {
  const { usuario, gym } = usePanel()
  return `${gym.id}:${usuario.id}`
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const REINTENTO_MS = 30_000
const PRECARGA_TRAS_MS = 4000

export function EstadoConexion() {
  const conectado = useConexion()
  const ambito = useAmbito()
  const { pendientes, conProblema } = useCola(ambito)
  const router = useRouter()
  const ruta = usePathname()
  const { items } = useOrdenMenu()
  const [copia, setCopia] = useState<Date | null>(null)
  const [recuperada, setRecuperada] = useState(false)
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

  // Vuelve la conexión: enviar pendientes, avisar y traer los datos nuevos.
  useEffect(() => {
    const antes = estabaConectado.current
    estabaConectado.current = conectado
    if (!conectado || antes) return
    let vivo = true
    setRecuperada(true)
    const ocultar = setTimeout(() => vivo && setRecuperada(false), 3500)
    enviarPendientes(ambito)
      .then((r) => {
        if (r.enviados) toast.success(`Se ${r.enviados === 1 ? "envió" : "enviaron"} ${plural(r.enviados, "operación pendiente", "operaciones pendientes")}.`)
        if (r.conProblema) toast.warning(`${plural(r.conProblema, "operación no se pudo aplicar", "operaciones no se pudieron aplicar")}: quedaron para revisar.`)
      })
      .catch(() => {})
      .finally(() => router.refresh())
    return () => {
      vivo = false
      clearTimeout(ocultar)
    }
  }, [conectado, ambito, router])

  // Con conexión y pendientes (p. ej. falló un envío por un error pasajero): reintentar cada tanto.
  useEffect(() => {
    if (!conectado || pendientes === 0) return
    const id = setInterval(() => void enviarPendientes(ambito).catch(() => {}), REINTENTO_MS)
    return () => clearInterval(id)
  }, [conectado, pendientes, ambito])

  // Con conexión: precargar los módulos del menú en segundo plano, cuando la página ya está tranquila.
  useEffect(() => {
    if (!conectado) return
    const id = setTimeout(() => precargarPaginas(items.map((i) => i.href)), PRECARGA_TRAS_MS)
    return () => clearTimeout(id)
  }, [conectado, items])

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

  if (!conectado) {
    return (
      <div role="status" aria-live="polite" className="enter flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warn/30 bg-warn-soft px-4 py-2 text-sm text-warn sm:px-6 lg:px-8">
        <span className="inline-flex items-center gap-2 font-semibold">
          <WifiOff className="size-4 shrink-0" aria-hidden /> Sin conexión
        </span>
        <span className="text-foreground/80">
          {copia ? `Estás viendo los datos guardados ${isToday(copia) ? `a las ${hora(copia)}` : `el ${fechaHora(copia)}`}.` : "Podés seguir consultando lo que ya se cargó."}
        </span>
        {(pendientes > 0 || conProblema > 0) && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CloudUpload className="size-4" aria-hidden /> {plural(pendientes, "pendiente por enviar", "pendientes por enviar")}
          </span>
        )}
      </div>
    )
  }

  if (recuperada || conProblema > 0) {
    return (
      <div role="status" aria-live="polite" className={recuperada ? "enter flex items-center gap-2 border-b border-ok/30 bg-ok-soft px-4 py-2 text-sm font-medium text-ok sm:px-6 lg:px-8" : "flex items-center gap-2 border-b border-bad/30 bg-bad-soft px-4 py-2 text-sm font-medium text-bad sm:px-6 lg:px-8"}>
        {recuperada ? (
          <>
            <Wifi className="size-4" aria-hidden /> Conexión recuperada{pendientes > 0 ? ` · enviando ${plural(pendientes, "pendiente", "pendientes")}…` : ""}
          </>
        ) : (
          <>
            <TriangleAlert className="size-4" aria-hidden /> {plural(conProblema, "operación hecha sin conexión no se pudo aplicar", "operaciones hechas sin conexión no se pudieron aplicar")}.
          </>
        )}
      </div>
    )
  }

  return null
}
