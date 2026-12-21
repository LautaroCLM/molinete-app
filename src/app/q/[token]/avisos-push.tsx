"use client"

import { useEffect, useRef, useState } from "react"
import { Bell, BellOff, BellRing } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import type { ResultadoSimple } from "@/lib/actions/qr"

export type EstadoPush = "cargando" | "sin_soporte" | "ios_instalar" | "bloqueado" | "apagado" | "activado"

function claveABytes(base64: string) {
  const b64 = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  const bin = atob(b64)
  const bytes = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

const esIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export type AccionesPush = {
  onClave: () => Promise<string | null>
  onActivar: (sub: PushSubscriptionJSON) => Promise<ResultadoSimple>
  onDesactivar: (endpoint: string) => Promise<ResultadoSimple>
}

export type Push = { estado: EstadoPush; error: string | null; pendiente: boolean; activar: () => Promise<void>; desactivar: () => Promise<void> }

/**
 * Estado de las notificaciones push de este celular. Vive arriba de la barra (la campana marca si faltan activar)
 * y del panel de la campana, que muestra AvisosPush. Con acciones null (sin perfil abierto) no consulta nada.
 */
export function usePush(acciones: AccionesPush | null): Push {
  const ref = useRef(acciones)
  useEffect(() => {
    ref.current = acciones
  })
  const activo = acciones !== null
  const [estado, setEstado] = useState<EstadoPush>("cargando")
  const [clave, setClave] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)

  useEffect(() => {
    if (!activo) return
    let vivo = true
    ;(async () => {
      const k = await ref.current!.onClave()
      if (!vivo) return
      setClave(k)
      if (!k) return setEstado("sin_soporte")
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setEstado(esIOS() && !instalada() ? "ios_instalar" : "sin_soporte")
      }
      if (Notification.permission === "denied") return setEstado("bloqueado")
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      if (!vivo) return
      if (sub && Notification.permission === "granted") {
        setEstado("activado")
        // La vuelve a asociar a este socio por si el celular cambió de dueño o se borró del servidor.
        void ref.current?.onActivar(sub.toJSON())
      } else setEstado("apagado")
    })().catch(() => vivo && setEstado("sin_soporte"))
    return () => {
      vivo = false
    }
    // Una vez por perfil abierto.
  }, [activo])

  async function activar() {
    if (!clave) return
    setPendiente(true)
    setError(null)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== "granted") return setEstado(permiso === "denied" ? "bloqueado" : "apagado")
      await navigator.serviceWorker.register("/sw.js")
      const reg = await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) }))
      const r = await ref.current!.onActivar(sub.toJSON())
      if (!r.ok) {
        await sub.unsubscribe()
        return setError(r.mensaje)
      }
      setEstado("activado")
    } catch {
      setError("No se pudieron activar los avisos en este navegador.")
    } finally {
      setPendiente(false)
    }
  }

  async function desactivar() {
    setPendiente(true)
    setError(null)
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await ref.current?.onDesactivar(sub.endpoint)
        await sub.unsubscribe()
      }
      setEstado("apagado")
    } catch {
      setError("No se pudo. Probá de nuevo.")
    } finally {
      setPendiente(false)
    }
  }

  return { estado, error, pendiente, activar, desactivar }
}

/** "Avisos en este celular", dentro del panel de la campana: activar o apagar las notificaciones push. */
export function AvisosPush({ push }: { push: Push }) {
  const { estado, error, pendiente, activar, desactivar } = push
  if (estado === "cargando" || estado === "sin_soporte") return null

  const Icono = estado === "activado" ? BellRing : estado === "bloqueado" ? BellOff : Bell
  const detalle = {
    activado: "Te avisamos cuando tu cuota esté por vencer y los días que tengas clase.",
    apagado: "Activalos y te avisamos cuando tu cuota esté por vencer y los días que tengas clase.",
    bloqueado: "Los bloqueaste en este navegador. Para activarlos, permití las notificaciones en la configuración del sitio.",
    ios_instalar: "En iPhone, primero agregá esta app a tu pantalla de inicio (Compartir → Agregar a inicio) y abrila desde ahí.",
  }[estado]

  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className={estado === "activado" ? "grid size-10 shrink-0 place-items-center rounded-xl bg-ok/12 text-ok" : "grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary"}>
          <Icono className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{estado === "activado" ? "Avisos activados en este celular" : "Avisos en este celular"}</p>
          <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{detalle}</p>
          {error && <p className="mt-1 text-sm font-medium text-bad">{error}</p>}
        </div>
      </div>
      {estado === "apagado" && (
        <Button onClick={activar} disabled={pendiente} className="self-start">
          <Bell /> Activar avisos
        </Button>
      )}
      {estado === "activado" && (
        <Button variant="ghost" size="sm" onClick={desactivar} disabled={pendiente} className="self-start">
          Desactivar
        </Button>
      )}
    </section>
  )
}
