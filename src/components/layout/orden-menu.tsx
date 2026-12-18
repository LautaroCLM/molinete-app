"use client"

import { createContext, useContext, useMemo, useState } from "react"
import { COOKIE_ORDEN_MENU } from "@/lib/preferencias"
import { idNav, NAV, ordenarNav, type ItemNav } from "./nav"

type Valor = { items: ItemNav[]; cambiar: (items: ItemNav[]) => void; restablecer: () => void }

const OrdenMenu = createContext<Valor | null>(null)

/** Orden de los módulos del menú (Preferencias). Arranca con la cookie leída en el servidor: sin parpadeo. */
export function OrdenMenuProvider({ inicial, children }: { inicial: string[]; children: React.ReactNode }) {
  const [items, setItems] = useState(() => ordenarNav(inicial))

  const valor = useMemo<Valor>(() => {
    const guardar = (nuevos: ItemNav[], cookie: string) => {
      setItems(nuevos)
      document.cookie = cookie
    }
    return {
      items,
      cambiar: (nuevos) => guardar(nuevos, `${COOKIE_ORDEN_MENU}=${nuevos.map(idNav).join(",")}; path=/; max-age=31536000; samesite=lax`),
      restablecer: () => guardar(NAV, `${COOKIE_ORDEN_MENU}=; path=/; max-age=0; samesite=lax`),
    }
  }, [items])

  return <OrdenMenu.Provider value={valor}>{children}</OrdenMenu.Provider>
}

export function useOrdenMenu() {
  const v = useContext(OrdenMenu)
  if (!v) throw new Error("useOrdenMenu fuera de OrdenMenuProvider")
  return v
}
