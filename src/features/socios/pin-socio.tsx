"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Copy, KeyRound } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { generarCodigoApp } from "@/lib/actions"

/**
 * PIN con el que el socio entra a su perfil desde el QR. Para elegirlo necesita un código de alta
 * que genera el personal (así nadie toma su perfil sabiendo solo su DNI). Si ya tenía PIN, se restablece.
 */
export function PinSocio({ socioId, nombre, tienePin }: { socioId: string; nombre: string; tienePin: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)
  const [pendiente, start] = useTransition()

  const generar = () =>
    start(async () => {
      const r = await generarCodigoApp(socioId)
      if (!r.ok) return void toast.error(r.error)
      setCodigo(r.data?.codigo ?? null)
    })

  return (
    <div className="flex items-center gap-3">
      <span className="text-muted-foreground">
        <KeyRound className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">PIN de su perfil</dt>
        <dd className="font-medium">{tienePin ? "Configurado" : "Sin configurar"}</dd>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setCodigo(null)
          setAbierto(true)
        }}
      >
        {tienePin ? "Restablecer" : "Código para la app"}
      </Button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          {codigo ? (
            <>
              <DialogHeader>
                <DialogTitle>Código de {nombre}</DialogTitle>
                <DialogDescription>
                  Dáselo al socio: lo pide la app al elegir su PIN. Vale por 48 horas y sirve una sola vez. No se puede volver a ver; si lo pierde, generá otro.
                </DialogDescription>
              </DialogHeader>
              <p className="num-display py-2 text-center text-5xl tracking-[0.2em] tabular-nums" aria-label={`Código ${codigo.split("").join(" ")}`}>
                {codigo}
              </p>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => navigator.clipboard.writeText(codigo).then(() => toast.success("Código copiado."), () => toast.error("No se pudo copiar."))}
                >
                  <Copy className="size-4" /> Copiar
                </Button>
                <DialogClose asChild>
                  <Button>Listo</Button>
                </DialogClose>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{tienePin ? `¿Restablecer el PIN de ${nombre}?` : `Código para la app de ${nombre}`}</DialogTitle>
                <DialogDescription>
                  {tienePin
                    ? "Se borra su PIN y se cierra la sesión en sus celulares. Te damos un código para que elija un PIN nuevo."
                    : "Para ver su perfil en el celular, el socio elige un PIN con este código. Generalo cuando esté en recepción."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Cancelar</Button>
                </DialogClose>
                <Button disabled={pendiente} onClick={generar}>
                  {tienePin ? "Restablecer y generar código" : "Generar código"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
