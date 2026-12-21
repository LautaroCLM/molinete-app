"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Maximize } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { pantallaQR, type PantallaQR } from "@/lib/actions"

/**
 * QR de ingreso que se renueva solo. Pide el código vigente al servidor cuando vence el anterior,
 * mantiene la pantalla encendida (si el navegador lo permite) y se puede poner en pantalla completa.
 */
export function PantallaQRVista({ gymNombre, logoUrl }: { gymNombre: string; logoUrl: string | null }) {
  const [qr, setQr] = useState<PantallaQR | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [restan, setRestan] = useState(0)
  const [vuelta, setVuelta] = useState(0)

  // Trae el QR vigente y agenda el próximo pedido para cuando cambie.
  useEffect(() => {
    let vigente = true
    let espera: ReturnType<typeof setTimeout>
    pantallaQR().then((r) => {
      if (!vigente) return
      if (!r.ok || !r.data) {
        setError(r.ok ? "No se pudo generar el QR." : r.error)
        espera = setTimeout(() => setVuelta((v) => v + 1), 5000)
        return
      }
      setError(null)
      setQr(r.data)
      setRestan(r.data.restan)
      espera = setTimeout(() => setVuelta((v) => v + 1), r.data.restan * 1000 + 400)
    })
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [vuelta])

  // Cuenta regresiva visible.
  useEffect(() => {
    const t = setInterval(() => setRestan((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])

  // Pantalla siempre encendida mientras esté abierta (tablets).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const pedir = () => navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {})
    pedir()
    const alVolver = () => document.visibilityState === "visible" && pedir()
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      document.removeEventListener("visibilitychange", alVolver)
      lock?.release().catch(() => {})
    }
  }, [])

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-sidebar px-6 py-10 text-center text-white">
      {/* Discreto: la pantalla queda en una tablet; en la app de escritorio se abre en la misma ventana y hace falta volver. */}
      <Link
        href="/configuracion/qr"
        className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-sidebar-foreground/50 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
      >
        <ArrowLeft className="size-4" /> Volver
      </Link>
      <div className="flex items-center gap-3">
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- logo del Storage propio, ya achicado al subirlo
          <img src={logoUrl} alt="" className="size-14 rounded-2xl object-cover" />
        )}
        <p className="font-display text-3xl font-semibold">{gymNombre}</p>
      </div>
      <h1 className="font-display text-5xl leading-tight font-bold tracking-tight sm:text-6xl">Registrá tu ingreso</h1>
      <p className="max-w-md text-lg text-sidebar-foreground">Escaneá el código con la cámara de tu celular. Cambia cada 30 segundos.</p>

      <div className="relative w-[min(70vw,60vh)] rounded-3xl bg-white p-5 shadow-2xl" aria-live="polite">
        {qr ? (
          <div key={qr.svg} className="enter-fade [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Código QR de ingreso" dangerouslySetInnerHTML={{ __html: qr.svg }} />
        ) : (
          <div className="carga-brillo aspect-square w-full rounded-xl" />
        )}
        <div className="absolute inset-x-5 bottom-2 h-1.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear" style={{ width: `${(restan / 30) * 100}%` }} />
        </div>
      </div>

      {error && <p className="rounded-xl bg-white/10 px-4 py-2 text-sm">{error} Reintentando…</p>}
      {qr && !qr.activo && <p className="rounded-xl bg-white/10 px-4 py-2 text-sm">El ingreso con QR está pausado en Configuración.</p>}
      {qr?.modo === "fijo" && (
        <p className="max-w-md rounded-xl bg-white/10 px-4 py-2 text-sm">
          El gimnasio usa el cartel fijo: este QR funciona, pero el impreso también. Elegí “Pantalla” en Configuración → Ingreso con QR para que solo sirva este.
        </p>
      )}

      <Button variant="ghost" className="text-sidebar-foreground hover:text-white" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
        <Maximize /> Pantalla completa
      </Button>
    </main>
  )
}
