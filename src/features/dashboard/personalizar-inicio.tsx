"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, SlidersHorizontal } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { guardarInicio } from "@/lib/actions"
import { SECCIONES_INICIO, type PreferenciasInicio, type SeccionInicio } from "@/lib/inicio"
import { cn } from "@/lib/utils"

/** Botón y diálogo para elegir qué bloques de Inicio se ven y en qué orden (solo para quien lo usa). */
export function PersonalizarInicio({ disponibles, prefs }: { disponibles: SeccionInicio[]; prefs: PreferenciasInicio }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setAbierto(true)}>
        <SlidersHorizontal /> Personalizar
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Personalizar inicio</DialogTitle>
            <DialogDescription>Elegí qué ver y en qué orden. Es solo para vos: el resto del equipo tiene el suyo.</DialogDescription>
          </DialogHeader>
          {abierto && <Editor disponibles={disponibles} prefs={prefs} cerrar={() => setAbierto(false)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function Editor({ disponibles, prefs, cerrar }: { disponibles: SeccionInicio[]; prefs: PreferenciasInicio; cerrar: () => void }) {
  const [orden, setOrden] = useState(() => prefs.orden.filter((id) => disponibles.includes(id)))
  const [ocultas, setOcultas] = useState(() => new Set(prefs.ocultas))
  const [pendiente, start] = useTransition()
  const info = new Map(SECCIONES_INICIO.map((s) => [s.id as SeccionInicio, s]))

  const mover = (i: number, d: -1 | 1) =>
    setOrden((xs) => {
      const j = i + d
      if (j < 0 || j >= xs.length) return xs
      const copia = [...xs]
      ;[copia[i], copia[j]] = [copia[j], copia[i]]
      return copia
    })

  const guardar = (datos: PreferenciasInicio | null, mensaje: string) =>
    start(async () => {
      const res = await guardarInicio(datos)
      if (!res.ok) return void toast.error(res.error)
      toast.success(mensaje)
      cerrar()
    })

  return (
    <>
      <ol className="divide-y rounded-lg border">
        {orden.map((id, i) => {
          const s = info.get(id)!
          const visible = !ocultas.has(id)
          return (
            <li key={id} className="flex items-center gap-3 px-3 py-2.5">
              <Switch
                id={`ini-${id}`}
                checked={visible}
                onCheckedChange={(v) =>
                  setOcultas((xs) => {
                    const n = new Set(xs)
                    if (v) n.delete(id)
                    else n.add(id)
                    return n
                  })
                }
                aria-describedby={`ini-${id}-desc`}
              />
              <label htmlFor={`ini-${id}`} className={cn("min-w-0 flex-1 cursor-pointer", !visible && "text-muted-foreground")}>
                <span className="block text-sm font-medium">{s.label}</span>
                <span id={`ini-${id}-desc`} className="block text-xs text-muted-foreground">
                  {s.descripcion}
                </span>
              </label>
              <div className="flex shrink-0 gap-0.5">
                <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${s.label}`}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === orden.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar ${s.label}`}>
                  <ArrowDown />
                </Button>
              </div>
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-muted-foreground">Algunos bloques aparecen solo cuando hay algo para mostrar (por ejemplo, Cumpleaños o Clases de hoy).</p>
      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="ghost" disabled={pendiente} onClick={() => guardar(null, "Inicio volvió a como viene.")}>
          Volver a como viene
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={cerrar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={pendiente}
            onClick={() => {
              // Lo que esta persona no puede ver queda como estaba, al final del orden.
              const resto = prefs.orden.filter((id) => !orden.includes(id))
              guardar({ orden: [...orden, ...resto], ocultas: [...ocultas] }, "Listo, tu inicio quedó así.")
            }}
          >
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
