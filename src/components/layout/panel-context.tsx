"use client"

import { createContext, useCallback, useContext, useMemo, useState } from "react"
import type { SedesSesion } from "@/lib/data"
import type { Descuento, Gym, Plan, Producto, Usuario } from "@/types/domain"
import { puede, type Permiso } from "@/lib/permissions"

export type AccionRapida =
  | { tipo: "llegada"; socioId?: string }
  | { tipo: "cobro"; socioId?: string; planId?: string }
  | { tipo: "venta" }
  | null

interface PanelData {
  usuario: Usuario
  gym: Gym
  planes: Plan[]
  descuentos: Descuento[]
  productos: Producto[]
  cajaAbierta: boolean
  /** Id de la caja abierta del usuario: las operaciones hechas sin conexión se anotan en esa caja. */
  cajaId: string | null
  sedes: SedesSesion
}

interface PanelContextValue extends PanelData {
  puede: (p: Permiso) => boolean
  accion: AccionRapida
  abrir: (a: Exclude<AccionRapida, null>) => void
  cerrar: () => void
}

const Ctx = createContext<PanelContextValue | null>(null)

export function PanelProvider({ children, ...data }: PanelData & { children: React.ReactNode }) {
  const [accion, setAccion] = useState<AccionRapida>(null)
  const abrir = useCallback((a: Exclude<AccionRapida, null>) => setAccion(a), [])
  const cerrar = useCallback(() => setAccion(null), [])
  const value = useMemo<PanelContextValue>(
    // Llegada (Asistencias) y cobro o venta (Caja) solo abren con permiso de editar (atajos F2–F4 incluidos).
    () => ({
      ...data,
      puede: (p) => puede(data.usuario, p),
      accion,
      abrir: (a) => {
        if (puede(data.usuario, a.tipo === "llegada" ? "asistencias.editar" : "caja.editar")) abrir(a)
      },
      cerrar,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.usuario, data.gym, data.planes, data.descuentos, data.productos, data.cajaAbierta, data.cajaId, data.sedes, accion, abrir, cerrar],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePanel() {
  const v = useContext(Ctx)
  if (!v) throw new Error("usePanel debe usarse dentro de <PanelProvider>")
  return v
}

/** Ámbito de la cola de pendientes sin conexión: lo que hace este usuario en este gimnasio. */
export function useAmbito() {
  const { usuario, gym } = usePanel()
  return `${gym.id}:${usuario.id}`
}
