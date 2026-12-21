"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Check, HeartHandshake, MessageCircle } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { EmptyState, Panel } from "@/components/shared/page-header"
import { EstadoBadge } from "@/components/shared/estado-badge"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import { usePanel } from "@/components/layout/panel-context"
import { registrarContactoRiesgo } from "@/lib/actions"
import type { MotivoRiesgo, SocioRiesgo } from "@/lib/data"
import { enlaceWhatsApp, mensajeRiesgo, normalizarTelefono } from "@/lib/whatsapp"
import { hace } from "@/lib/format"
import { cn } from "@/lib/utils"

export const MOTIVOS: Record<MotivoRiesgo, { texto: string; clase: string }> = {
  no_renovo: { texto: "No renovó", clase: "bg-bad-soft text-bad" },
  dejo_de_venir: { texto: "Dejó de venir", clase: "bg-warn-soft text-warn" },
  viene_menos: { texto: "Viene menos", clase: "bg-warn-soft text-warn" },
  nuevo_sin_arrancar: { texto: "Nuevo que no arrancó", clase: "bg-muted text-foreground" },
}

type Filtro = "todos" | MotivoRiesgo

/** Lista de socios en riesgo con contacto por WhatsApp (o en persona) que queda registrado. */
export function SociosRiesgo({ pendientes, contactados }: { pendientes: SocioRiesgo[]; contactados: SocioRiesgo[] }) {
  const [vista, setVista] = useState<"pendientes" | "contactados">("pendientes")
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const base = vista === "pendientes" ? pendientes : contactados
  const lista = filtro === "todos" ? base : base.filter((s) => s.motivo === filtro)
  const cuenta = (m: MotivoRiesgo) => base.filter((s) => s.motivo === m).length

  return (
    <Panel
      titulo={
        <div role="tablist" aria-label="Vista" className="inline-flex rounded-lg border bg-background p-1">
          {(
            [
              ["pendientes", `Para contactar (${pendientes.length})`],
              ["contactados", `Ya contactados (${contactados.length})`],
            ] as const
          ).map(([v, texto]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={vista === v}
              onClick={() => setVista(v)}
              className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition-colors", vista === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {texto}
            </button>
          ))}
        </div>
      }
      contenidoClassName="px-0 pb-0"
    >
      <div className="flex flex-wrap gap-2 border-b px-5 pb-3">
        {(["todos", "no_renovo", "dejo_de_venir", "viene_menos", "nuevo_sin_arrancar"] as const).map((f) => {
          const n = f === "todos" ? base.length : cuenta(f)
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filtro === f}
              onClick={() => setFiltro(f)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                filtro === f ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "todos" ? "Todos" : MOTIVOS[f].texto} · {n}
            </button>
          )
        })}
      </div>

      {lista.length === 0 ? (
        <EmptyState
          icono={<HeartHandshake />}
          titulo={vista === "pendientes" ? "No hay socios para contactar" : "Nadie contactado en las últimas 2 semanas"}
          descripcion={vista === "pendientes" ? "Cuando alguien deje de venir o no renueve, aparece acá." : "Los socios que contactes pasan a esta lista por 14 días."}
        />
      ) : (
        <ul className="divide-y">
          {lista.map((s) => (
            <FilaRiesgo key={s.id} socio={s} />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function FilaRiesgo({ socio: s }: { socio: SocioRiesgo }) {
  const { gym } = usePanel()
  const [pendiente, start] = useTransition()
  const tel = normalizarTelefono(s.telefono)

  function registrar(canal: "whatsapp" | "otro") {
    start(async () => {
      const r = await registrarContactoRiesgo(s.id, canal)
      if (r.ok) toast.success(`Contacto registrado: ${s.nombre}.`)
      else toast.error(r.error)
    })
  }

  function whatsapp() {
    if (!tel) return
    window.open(enlaceWhatsApp(tel, mensajeRiesgo(s.motivo, { nombre: s.nombre.split(" ")[0], gimnasio: gym.nombre })), "_blank", "noopener,noreferrer")
    registrar("whatsapp")
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <Link href={`/clientes/${s.id}`} className="flex min-w-0 flex-1 basis-64 items-center gap-3">
        <SocioAvatar id={s.id} nombre={s.nombre} apellido={s.apellido} className="size-9 text-xs" />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium hover:underline">
              {s.nombre} {s.apellido}
            </span>
            <span className={cn("rounded-full px-2 py-0.5 text-[0.7rem] font-semibold", MOTIVOS[s.motivo].clase)}>{MOTIVOS[s.motivo].texto}</span>
          </span>
          <span className="block text-sm text-muted-foreground">{s.detalle}</span>
          <span className="block text-xs text-muted-foreground">
            {s.plan}
            {s.contactadoEn && ` · contactado ${hace(s.contactadoEn)}`}
          </span>
        </span>
      </Link>
      <EstadoBadge estado={s.estado} className="hidden md:inline-flex" />
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={s.contactadoEn ? "outline" : "default"}
          disabled={pendiente || !tel}
          title={tel ? "Abre WhatsApp con un mensaje escrito y lo registra como contactado" : "El teléfono no sirve para WhatsApp: revisalo en su ficha"}
          onClick={whatsapp}
        >
          <MessageCircle /> {tel ? "WhatsApp" : "Sin teléfono"}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pendiente} title="Ya hablaste con el socio en persona o por teléfono" onClick={() => registrar("otro")}>
          <Check /> Ya lo hablé
        </Button>
      </div>
    </li>
  )
}
