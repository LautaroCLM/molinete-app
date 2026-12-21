"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { ChevronRight, ScanLine, Search } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LogoMarca } from "@/components/layout/logo"
import { leerGimnasiosGuardados, type PerfilGuardado } from "@/lib/perfil-guardado"
import type { GimnasioPublico } from "@/lib/data"
import { EscanerQR } from "./escaner-qr"

const sinSuscripcion = () => () => {}
const leer = () => JSON.stringify(leerGimnasiosGuardados())

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** "Elegí tu gimnasio": escanear el QR, los gimnasios de este celular y la lista completa. */
export function ElegirGimnasio({ gimnasios }: { gimnasios: GimnasioPublico[] }) {
  const guardadosJson = useSyncExternalStore(sinSuscripcion, leer, () => "[]")
  const guardados = useMemo(() => JSON.parse(guardadosJson) as PerfilGuardado[], [guardadosJson])
  const [escaneando, setEscaneando] = useState(false)
  const [busqueda, setBusqueda] = useState("")
  const [elegido, setElegido] = useState<GimnasioPublico | null>(null)

  const porId = useMemo(() => new Map(gimnasios.map((g) => [g.id, g])), [gimnasios])
  // Los guardados con la versión anterior no tienen id: se reconocen por el nombre si no hay otro igual.
  const deGuardado = (g: PerfilGuardado) => {
    if (g.gymId) return porId.get(g.gymId)
    const iguales = gimnasios.filter((p) => p.nombre === g.gimnasio)
    return iguales.length === 1 ? iguales[0] : undefined
  }
  const idsGuardados = new Set(guardados.map((g) => deGuardado(g)?.id).filter(Boolean))
  const q = normalizar(busqueda.trim())
  const otros = gimnasios.filter((g) => !idsGuardados.has(g.id) && (!q || normalizar(`${g.nombre} ${g.localidad ?? ""}`).includes(q)))

  if (elegido)
    return (
      <Pantalla>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <LogoGym nombre={elegido.nombre} logoUrl={elegido.logoUrl} className="size-20 rounded-2xl" />
          <h1 className="mt-5 font-display text-3xl font-semibold">{elegido.nombre}</h1>
          <p className="mt-3 max-w-xs text-muted-foreground">
            Para entrar por primera vez, escaneá el QR de la entrada de {elegido.nombre} y registrá tu ingreso con tu DNI. Después lo vas a tener en esta app.
          </p>
          <Button size="lg" className="mt-8 h-14 w-full text-lg" onClick={() => setEscaneando(true)}>
            <ScanLine className="size-5" /> Escanear el QR
          </Button>
          <Button variant="ghost" className="mt-3 h-12" onClick={() => setElegido(null)}>
            Elegir otro gimnasio
          </Button>
        </div>
        <EscanerQR abierto={escaneando} onCerrar={() => setEscaneando(false)} />
      </Pantalla>
    )

  return (
    <Pantalla>
      <h1 className="font-display text-4xl leading-none font-semibold tracking-tight">Elegí tu gimnasio</h1>
      <p className="mt-3 text-muted-foreground">Si estás en el gimnasio, escaneá el QR de la entrada: registra tu ingreso y te abre tu perfil.</p>

      <Button size="lg" className="mt-6 h-14 text-lg" onClick={() => setEscaneando(true)}>
        <ScanLine className="size-5" /> Escanear el QR de la entrada
      </Button>

      {guardados.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">Tus gimnasios</h2>
          <ul className="mt-2 space-y-2">
            {guardados.map((g) => {
              const pub = deGuardado(g)
              return (
                <li key={g.token}>
                  <a href={`/q/${encodeURIComponent(g.token)}?app=1`} className={FILA}>
                    <LogoGym nombre={g.gimnasio} logoUrl={pub?.logoUrl ?? null} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{pub?.nombre ?? g.gimnasio}</span>
                      <span className="block text-sm text-muted-foreground">Ver mi perfil</span>
                    </span>
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-muted-foreground">{guardados.length ? "Otros gimnasios" : "Todos los gimnasios"}</h2>
        {gimnasios.length > 6 && (
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o localidad" aria-label="Buscar gimnasio" className="h-12 pl-9" />
          </div>
        )}
        {otros.length ? (
          <ul className="mt-2 space-y-2">
            {otros.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => setElegido(g)} className={FILA}>
                  <LogoGym nombre={g.nombre} logoUrl={g.logoUrl} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{g.nombre}</span>
                    {g.localidad && <span className="block truncate text-sm text-muted-foreground">{g.localidad}</span>}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">{q ? "No encontramos gimnasios con ese nombre." : "No hay otros gimnasios."}</p>
        )}
      </section>

      <EscanerQR abierto={escaneando} onCerrar={() => setEscaneando(false)} />
    </Pantalla>
  )
}

const FILA = "surface flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 transition-colors hover:bg-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"

function Pantalla({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col bg-background">
      {/* Misma barra en pastilla que la app del socio (ingreso-qr.tsx). */}
      <header className="pointer-events-none sticky top-0 z-40 flex px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1">
        <div className="barra-pastilla surface pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full border bg-card py-1.5 pr-4 pl-1.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar [--logo-hole:var(--sidebar)]">
            <LogoMarca className="size-[1.1rem]" />
          </span>
          <span className="font-semibold">Mi gimnasio</span>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">{children}</div>
    </main>
  )
}

function LogoGym({ nombre, logoUrl, className = "size-11 rounded-lg" }: { nombre: string; logoUrl: string | null; className?: string }) {
  if (logoUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" className={`${className} shrink-0 bg-white object-cover`} />
  return (
    <span className={`${className} grid shrink-0 place-items-center bg-muted font-semibold text-muted-foreground`} aria-hidden="true">
      {nombre.trim().slice(0, 2).toUpperCase()}
    </span>
  )
}
