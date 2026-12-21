"use client"
/**
 * Operaciones hechas sin conexión que todavía no están en el servidor: las que esperan internet y las que
 * el servidor rechazó ("con problema", p. ej. sin stock o la caja ya cerrada). Las rechazadas se pueden
 * reintentar (después de arreglar la causa) o descartar; nunca se borran solas.
 */
import { useState } from "react"
import { isToday } from "date-fns"
import { Banknote, CircleAlert, CloudUpload, DoorOpen, RotateCw, ShoppingBag, Trash2, Wallet } from "@/components/iconos"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { descartarPendiente, enviarPendientes, reintentarPendiente, useConexion, usePendientes, type Pendiente } from "@/lib/offline"
import { fechaHora, hora } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useAmbito } from "./panel-context"

const ICONO: Record<string, typeof Banknote> = { cobro: Banknote, venta: ShoppingBag, movimiento: Wallet, asistencia: DoorOpen }
const NOMBRE: Record<string, string> = { cobro: "Cobro", venta: "Venta", movimiento: "Movimiento de caja", asistencia: "Llegada" }

export function PendientesDialog({ abierto, onOpenChange }: { abierto: boolean; onOpenChange: (v: boolean) => void }) {
  const ambito = useAmbito()
  const pendientes = usePendientes(ambito)
  const conProblema = pendientes.filter((p) => p.estado === "con-problema")
  const esperando = pendientes.filter((p) => p.estado === "pendiente")

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="px-6 pt-5 pb-4">
          <DialogTitle className="font-display text-2xl font-semibold">Operaciones sin enviar</DialogTitle>
          <DialogDescription>Lo que se hizo sin conexión en esta computadora y todavía no está registrado.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[min(32rem,70vh)] space-y-5 overflow-y-auto px-6 pb-6">
          {pendientes.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Está todo enviado.</p>}
          {conProblema.length > 0 && (
            <Grupo titulo="No se pudieron aplicar" ayuda="Revisá el motivo. Si lo arreglaste (p. ej. cargaste stock), reintentá; si no corresponde, descartalo.">
              {conProblema.map((p) => (
                <Fila key={p.id} p={p} ambito={ambito} />
              ))}
            </Grupo>
          )}
          {esperando.length > 0 && (
            <Grupo titulo="Esperando conexión" ayuda="Se envían solas, en orden, cuando vuelve internet.">
              {esperando.map((p) => (
                <Fila key={p.id} p={p} ambito={ambito} />
              ))}
            </Grupo>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Grupo({ titulo, ayuda, children }: { titulo: string; ayuda: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <p className="mb-2 text-xs text-muted-foreground">{ayuda}</p>
      <ul className="divide-y rounded-lg border">{children}</ul>
    </section>
  )
}

function Fila({ p, ambito }: { p: Pendiente; ambito: string }) {
  const conectado = useConexion()
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const Icono = ICONO[p.tipo] ?? CloudUpload
  const cuando = new Date(p.creado)
  const problema = p.estado === "con-problema"

  async function reintentar() {
    setOcupado(true)
    try {
      await reintentarPendiente(p.id)
      const r = await enviarPendientes(ambito)
      if (r.enviados) toast.success("Se envió.")
      else if (r.conProblema) toast.error("Sigue sin poder aplicarse.")
    } finally {
      setOcupado(false)
    }
  }

  async function descartar() {
    await descartarPendiente(p.id)
    toast.success("Descartada: no se va a registrar.")
  }

  return (
    <li className="flex flex-col gap-2 px-3 py-2.5">
      <div className="flex items-start gap-3">
        <Icono className={cn("mt-0.5 size-4 shrink-0", problema ? "text-bad" : "text-muted-foreground")} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{p.resumen ?? NOMBRE[p.tipo] ?? p.tipo}</p>
          <p className="text-xs text-muted-foreground">
            {isToday(cuando) ? `Hoy a las ${hora(cuando)}` : fechaHora(cuando)}
          </p>
          {problema && p.error && (
            <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-bad">
              <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden /> {p.error}
            </p>
          )}
        </div>
        {problema && !confirmar && (
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" variant="outline" onClick={reintentar} disabled={!conectado || ocupado} title={conectado ? undefined : "Hace falta conexión"}>
              <RotateCw className={cn(ocupado && "animate-spin")} /> Reintentar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmar(true)} aria-label="Descartar">
              <Trash2 />
            </Button>
          </div>
        )}
      </div>
      {confirmar && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-md bg-bad-soft px-3 py-2 text-xs text-bad">
          <span className="mr-auto font-medium">¿Descartarla? No se va a registrar (si cobraste, registralo de nuevo).</span>
          <Button size="sm" variant="ghost" onClick={() => setConfirmar(false)}>
            Volver
          </Button>
          <Button size="sm" variant="destructive" onClick={descartar}>
            Descartar
          </Button>
        </div>
      )}
    </li>
  )
}
