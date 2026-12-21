"use client"

import { useEffect, useRef, useState } from "react"
import { Camera } from "@/components/iconos"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"

/** Detector de códigos de Chrome (Android); no está en los tipos de TypeScript. */
interface Detector {
  detect: (fuente: HTMLVideoElement) => Promise<{ rawValue: string }[]>
}
type ConstructorDetector = { new (opciones: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> }

/** Solo acepta QR de ingreso de esta app (`/q/<código>`, con o sin el código rotativo `?c=`). */
export function destinoDelQR(texto: string): string | null {
  try {
    const u = new URL(texto, window.location.origin)
    if (u.origin !== window.location.origin || !/^\/q\/[A-Za-z0-9_-]+\/?$/.test(u.pathname) || u.pathname.startsWith("/q/inicio")) return null
    const c = u.searchParams.get("c")
    return u.pathname + (c ? `?c=${encodeURIComponent(c)}` : "")
  } catch {
    return null
  }
}

type Estado = "iniciando" | "escaneando" | "sin_soporte" | "sin_permiso" | "no_es_del_gym" | "abriendo"

const MENSAJES: Partial<Record<Estado, string>> = {
  iniciando: "Abriendo la cámara…",
  escaneando: "Apuntá al QR de la entrada del gimnasio.",
  sin_soporte: "Este celular no permite escanear desde la app. Abrí la cámara del celular y apuntá al QR de la entrada.",
  sin_permiso: "No pudimos usar la cámara. Revisá el permiso de cámara en los ajustes del celular y probá de nuevo.",
  no_es_del_gym: "Ese QR no es el de ingreso de un gimnasio. Buscá el cartel de la entrada.",
  abriendo: "¡Listo! Abriendo tu gimnasio…",
}

/** Escáner de QR con la cámara trasera (BarcodeDetector de Chrome). Al leer un QR válido, lo abre. */
export function EscanerQR({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="gap-3">
        <DialogTitle className="text-lg">Escaneá el QR</DialogTitle>
        {abierto && <Camara />}
      </DialogContent>
    </Dialog>
  )
}

function Camara() {
  const video = useRef<HTMLVideoElement>(null)
  const [estado, setEstado] = useState<Estado>("iniciando")

  useEffect(() => {
    let cancelado = false
    let flujo: MediaStream | null = null
    let timer: number | undefined
    const Clase = (window as unknown as { BarcodeDetector?: ConstructorDetector }).BarcodeDetector

    ;(async () => {
      if (!Clase || !navigator.mediaDevices?.getUserMedia) return setEstado("sin_soporte")
      const formatos = (await Clase.getSupportedFormats?.().catch(() => [])) ?? ["qr_code"]
      if (!formatos.includes("qr_code")) return setEstado("sin_soporte")
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      } catch {
        if (!cancelado) setEstado("sin_permiso")
        return
      }
      if (cancelado || !video.current) return flujo.getTracks().forEach((t) => t.stop())
      video.current.srcObject = flujo
      await video.current.play().catch(() => {})
      setEstado("escaneando")
      const detector = new Clase({ formats: ["qr_code"] })
      const buscar = async () => {
        if (cancelado || !video.current) return
        const leidos = await detector.detect(video.current).catch(() => [])
        if (cancelado) return
        if (leidos.length) {
          const destino = destinoDelQR(leidos[0].rawValue)
          if (destino) {
            setEstado("abriendo")
            window.location.assign(destino)
            return
          }
          setEstado("no_es_del_gym")
        }
        timer = window.setTimeout(buscar, 250)
      }
      void buscar()
    })()

    return () => {
      cancelado = true
      window.clearTimeout(timer)
      flujo?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const sinCamara = estado === "sin_soporte" || estado === "sin_permiso"
  return (
    <>
      {sinCamara ? (
        <div className="grid aspect-square place-items-center rounded-xl bg-muted text-muted-foreground">
          <Camera className="size-10" />
        </div>
      ) : (
        <div className="relative aspect-square overflow-hidden rounded-xl bg-black">
          <video ref={video} className="size-full object-cover" playsInline muted aria-hidden="true" />
          {/* Marco de referencia */}
          <div className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-white/80" />
        </div>
      )}
      <DialogDescription className="text-base" role="status">
        {MENSAJES[estado]}
      </DialogDescription>
    </>
  )
}
