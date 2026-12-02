"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Copy, MonitorSmartphone, Printer, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cambiarEstadoQR, cambiarModoQR, regenerarQR } from "@/lib/actions"
import { cn } from "@/lib/utils"

const MODOS = [
  { id: "fijo", titulo: "Cartel impreso", texto: "Un QR fijo pegado en la entrada. Simple, pero una foto del cartel sirve desde cualquier lado." },
  { id: "pantalla", titulo: "Pantalla con QR que cambia", texto: "Una tablet o TV en la entrada muestra un QR nuevo cada 30 s. Hay que estar en el gimnasio para marcar." },
] as const

export function QRControles({ activo, modo, url }: { activo: boolean; modo: "fijo" | "pantalla"; url: string }) {
  const [confirmar, setConfirmar] = useState(false)
  const [pendiente, start] = useTransition()

  return (
    <div className="flex flex-col gap-5">
      <label className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <span>
          <span className="block font-semibold">Ingreso con QR activado</span>
          <span className="text-sm text-muted-foreground">Si lo pausás, el QR muestra un aviso para pasar por recepción.</span>
        </span>
        <Switch
          checked={activo}
          disabled={pendiente}
          onCheckedChange={(v) =>
            start(async () => {
              const r = await cambiarEstadoQR(v)
              if (r.ok) toast.success(v ? "Ingreso con QR activado." : "Ingreso con QR pausado.")
              else toast.error(r.error)
            })
          }
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Cómo se muestra el QR</legend>
        {MODOS.map((m) => (
          <label
            key={m.id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              modo === m.id ? "border-primary bg-primary/5" : "hover:bg-muted/50",
            )}
          >
            <input
              type="radio"
              name="qr-modo"
              value={m.id}
              checked={modo === m.id}
              disabled={pendiente}
              className="mt-1 accent-(--primary)"
              onChange={() =>
                start(async () => {
                  const r = await cambiarModoQR(m.id)
                  if (r.ok) toast.success(m.id === "pantalla" ? "Listo: abrí la pantalla del QR en la tablet de la entrada." : "Listo: se usa el cartel impreso.")
                  else toast.error(r.error)
                })
              }
            />
            <span>
              <span className="block text-sm font-semibold">{m.titulo}</span>
              <span className="text-sm text-muted-foreground">{m.texto}</span>
            </span>
          </label>
        ))}
        {modo === "pantalla" && <p className="text-sm text-muted-foreground">En este modo el cartel impreso ya no registra ingresos: sacalo de la entrada.</p>}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        {modo === "pantalla" ? (
          <Button asChild>
            <Link href="/pantalla-qr" target="_blank">
              <MonitorSmartphone /> Abrir pantalla del QR
            </Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href="/cartel-qr" target="_blank">
              <Printer /> Imprimir cartel
            </Link>
          </Button>
        )}
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              toast.success("Enlace copiado.")
            } catch {
              toast.error("No se pudo copiar. Seleccioná el enlace a mano.")
            }
          }}
        >
          <Copy /> Copiar enlace
        </Button>
        <Button variant="ghost" onClick={() => setConfirmar(true)}>
          <RefreshCw /> Generar QR nuevo
        </Button>
      </div>

      <Dialog open={confirmar} onOpenChange={setConfirmar}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Generar un QR nuevo?</DialogTitle>
            <DialogDescription>
              El QR que está pegado deja de funcionar y vas a tener que imprimir el cartel otra vez. Usalo si el QR se difundió fuera del gimnasio.
              Los celulares ya vinculados siguen reconocidos con el QR nuevo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={pendiente}
              onClick={() =>
                start(async () => {
                  const r = await regenerarQR()
                  if (!r.ok) return void toast.error(r.error)
                  toast.success("QR nuevo generado. Imprimí el cartel de nuevo.")
                  setConfirmar(false)
                })
              }
            >
              Generar QR nuevo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
