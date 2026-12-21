"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Copy, CreditCard, MessageCircle } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { usePanel } from "@/components/layout/panel-context"
import { crearLinkPago, type LinkPago } from "@/lib/actions"
import { enlaceWhatsApp, normalizarTelefono } from "@/lib/whatsapp"
import { fechaHora, pesos } from "@/lib/format"

/** Genera un link de Mercado Pago por la cuota del socio, para copiar o mandar por WhatsApp. Se acredita solo al pagarse. */
export function LinkPagoSocio({ socioId, nombre, planId, size = "lg" }: { socioId: string; nombre: string; planId: string; size?: "sm" | "lg" }) {
  const { planes, gym } = usePanel()
  const pagables = planes.filter((p) => p.activo && p.precio > 0)
  const [abierto, setAbierto] = useState(false)
  const [plan, setPlan] = useState(pagables.some((p) => p.id === planId) ? planId : (pagables[0]?.id ?? ""))
  const [link, setLink] = useState<LinkPago | null>(null)
  const [pendiente, start] = useTransition()
  const elegido = pagables.find((p) => p.id === plan)
  const tel = link ? normalizarTelefono(link.telefono) : null

  return (
    <>
      <Button
        variant="outline"
        size={size}
        onClick={() => {
          setLink(null)
          setAbierto(true)
        }}
      >
        <CreditCard /> Link de pago
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Link de pago para {nombre}</DialogTitle>
            <DialogDescription>Paga con Mercado Pago (tarjeta, dinero en cuenta o efectivo) y la cuota se acredita sola. El link vence en 48 horas.</DialogDescription>
          </DialogHeader>
          {link ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm break-all">{link.link}</p>
              <p className="text-sm text-muted-foreground">
                {pesos(link.monto)}
                {link.descuento && ` con ${link.descuento} (lista ${pesos(link.montoLista)})`} · vence el {fechaHora(link.venceEn)}
              </p>
              <DialogFooter className="gap-2 sm:justify-start">
                <Button
                  variant="outline"
                  onClick={() => navigator.clipboard.writeText(link.link).then(() => toast.success("Link copiado."), () => toast.error("No se pudo copiar."))}
                >
                  <Copy /> Copiar
                </Button>
                {tel && (
                  <Button asChild>
                    <a
                      href={enlaceWhatsApp(tel, `Hola ${nombre}! Te paso el link para pagar tu cuota de ${gym.nombre} (${elegido?.nombre ?? "tu plan"}, ${pesos(link.monto)}): ${link.link}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle /> Enviar por WhatsApp
                    </a>
                  </Button>
                )}
              </DialogFooter>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {pagables.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay planes activos con precio.</p>
              ) : (
                <Field label="Plan a cobrar" htmlFor="link-plan">
                  <Select value={plan} onValueChange={setPlan}>
                    <SelectTrigger id="link-plan" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {pagables.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nombre} · {pesos(p.precio)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setAbierto(false)}>
                  Cancelar
                </Button>
                <Button
                  disabled={pendiente || !elegido}
                  onClick={() =>
                    start(async () => {
                      const r = await crearLinkPago(socioId, plan)
                      if (!r.ok || !r.data) return void toast.error(r.ok ? "No se pudo generar el link." : r.error)
                      setLink(r.data)
                    })
                  }
                >
                  {pendiente ? "Generando…" : `Generar link${elegido ? ` por ${pesos(elegido.precio)}` : ""}`}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
