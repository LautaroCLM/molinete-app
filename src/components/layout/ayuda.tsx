"use client"

import { useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import { ChevronDown, CircleHelp, Search } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ATAJOS, ayudaDeRuta, buscarAyuda, visible, type TemaAyuda } from "@/lib/ayuda"
import { usePanel } from "./panel-context"

const escribiendo = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))

/** Botón "?" de la barra: ayuda de la pantalla actual, buscador en toda la ayuda y atajos. */
export function Ayuda() {
  const { usuario } = usePanel()
  const pathname = usePathname()
  const [abierta, setAbierta] = useState(false)
  const [texto, setTexto] = useState("")
  const esDueno = usuario.rol === "dueno"

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendo(e.target) && !document.querySelector("[role=dialog]")) {
        e.preventDefault()
        setAbierta(true)
      }
    }
    window.addEventListener("keydown", alPresionar)
    return () => window.removeEventListener("keydown", alPresionar)
  }, [])

  const seccion = ayudaDeRuta(pathname)
  const temas = seccion.temas.filter((t) => visible(t, esDueno))
  const resultados = useMemo(() => buscarAyuda(texto, esDueno), [texto, esDueno])
  const buscando = texto.trim().length > 1

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => setAbierta(true)} aria-label="Ayuda" aria-keyshortcuts="?">
            <CircleHelp />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Ayuda (?)</TooltipContent>
      </Tooltip>

      <Sheet
        open={abierta}
        onOpenChange={(v) => {
          setAbierta(v)
          if (!v) setTexto("")
        }}
      >
        <SheetContent
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
          // En pantallas táctiles no enfocar el buscador: abriría el teclado tapando la ayuda.
          onOpenAutoFocus={(e) => {
            if (!window.matchMedia("(pointer: coarse)").matches) return
            e.preventDefault()
            ;(e.currentTarget as HTMLElement | null)?.focus()
          }}
        >
          <SheetHeader className="border-b px-5 pt-5 pb-4">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Ayuda</p>
            <SheetTitle className="text-lg">{seccion.titulo}</SheetTitle>
            <SheetDescription>{seccion.resumen}</SheetDescription>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Buscar en toda la ayuda"
                aria-label="Buscar en toda la ayuda"
                className="pl-9"
              />
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {buscando ? (
              resultados.length ? (
                <ListaTemas temas={resultados} />
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No encontramos nada con “{texto.trim()}”. Probá con otra palabra.</p>
              )
            ) : (
              <>
                <h3 className="mb-2 text-sm font-semibold">En esta pantalla</h3>
                <ListaTemas temas={temas} />
                <h3 className="mt-6 mb-2 text-sm font-semibold">Atajos de teclado</h3>
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
                  {ATAJOS.map((a) => (
                    <div key={a.tecla} className="contents">
                      <dt>
                        <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded border bg-muted px-1.5 font-sans text-xs font-medium">{a.tecla}</kbd>
                      </dt>
                      <dd className="text-muted-foreground">{a.accion}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

function ListaTemas({ temas }: { temas: (TemaAyuda & { seccion?: string })[] }) {
  return (
    <ul className="divide-y rounded-xl border">
      {temas.map((t) => (
        <li key={`${t.seccion ?? ""}${t.pregunta}`}>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 text-sm font-medium outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
              <span className="flex-1">
                {t.pregunta}
                {t.seccion && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{t.seccion}</span>}
              </span>
              <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">{t.respuesta}</p>
          </details>
        </li>
      ))}
    </ul>
  )
}
