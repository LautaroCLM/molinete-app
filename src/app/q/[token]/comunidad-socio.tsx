"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { ArrowLeft, CalendarCheck2, CircleAlert, Dumbbell, Flame, Trophy, Users } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import { SocioAvatar } from "@/components/shared/socio-avatar"
import type { EstadoComunidad, PerfilComunidad, PerfilComunidadResumen, ResultadoComunidad, ResultadoPerfilComunidad, ResultadoSimple } from "@/lib/actions/qr"
import { num } from "@/lib/format"
import { cn } from "@/lib/utils"

export type AccionesComunidad = {
  cargar: () => Promise<ResultadoComunidad>
  perfil: (socioId: string) => Promise<ResultadoPerfilComunidad>
  visibilidad: (visible: boolean, mayor: boolean) => Promise<ResultadoSimple>
}

export type Comunidad = {
  estado: EstadoComunidad | null
  cambiar: (visible: boolean, mayor: boolean) => Promise<boolean>
}

/** Estado de la comunidad del gimnasio para este socio (si está activa, si se muestra y a quiénes ve). */
export function useComunidad(acciones: AccionesComunidad | undefined): Comunidad {
  const [estado, setEstado] = useState<EstadoComunidad | null>(null)
  const ref = useRef(acciones)
  useEffect(() => {
    ref.current = acciones
  })
  const hay = acciones !== undefined

  useEffect(() => {
    if (!hay) return
    let vivo = true
    ref.current!.cargar().then((r) => {
      if (!vivo || !r.ok) return
      const { ok: _ok, ...resto } = r
      void _ok
      setEstado(resto)
    })
    return () => {
      vivo = false
    }
  }, [hay])

  async function cambiar(visible: boolean, mayor: boolean) {
    const a = ref.current
    if (!a) return false
    const r = await a.visibilidad(visible, mayor)
    if (!r.ok) {
      toast.error(r.mensaje)
      return false
    }
    const nuevo = await a.cargar()
    if (nuevo.ok) {
      const { ok: _ok, ...resto } = nuevo
      void _ok
      setEstado(resto)
    }
    toast.success(visible ? "Listo: ya aparecés en la comunidad de tu gimnasio." : "Listo: ya no aparecés en la comunidad.")
    return true
  }

  return { estado, cambiar }
}

const mesAnio = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("es-AR", { month: "long", year: "numeric" })

/** El dato de cada card: por qué te lo recomendamos. */
function motivo(p: PerfilComunidadResumen) {
  if (p.claseComun) return `Va a ${p.claseComun}, como vos`
  if (p.rachaSemanas >= 2) return `${p.rachaSemanas} semanas seguidas`
  if (p.visitas30 > 0) return `Vino ${p.visitas30} ${p.visitas30 === 1 ? "vez" : "veces"} este mes`
  return `Entrena acá desde ${mesAnio(p.socioDesde)}`
}

/** Activarse: si el gimnasio no tiene cargada la fecha de nacimiento, el socio confirma que es mayor de edad. */
function Activar({ comunidad, texto = "Mostrarme" }: { comunidad: Comunidad; texto?: string }) {
  const [mayor, setMayor] = useState(false)
  const [pendiente, start] = useTransition()
  const estado = comunidad.estado
  if (!estado?.activa) return null
  const falta = !estado.edadConocida && !mayor
  return (
    <div className="flex flex-col gap-3">
      {!estado.edadConocida && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox checked={mayor} onCheckedChange={(v) => setMayor(v === true)} />
          Tengo 18 años o más
        </label>
      )}
      <Button className="self-start" disabled={pendiente || falta} onClick={() => start(async () => void (await comunidad.cambiar(true, mayor)))}>
        <Users /> {pendiente ? "Activando…" : texto}
      </Button>
    </div>
  )
}

/** Inicio: invitación a sumarse o carrusel de socios recomendados del mismo gimnasio. */
export function ComunidadInicio({ comunidad, titulo, onAbrir }: { comunidad: Comunidad; titulo: React.ReactNode; onAbrir: (socioId: string) => void }) {
  const estado = comunidad.estado
  if (!estado?.activa || estado.menor) return null

  if (!estado.visible)
    return (
      <section aria-label="Comunidad del gimnasio" className="surface flex flex-col gap-3 rounded-2xl border bg-card p-5">
        {titulo}
        <p className="text-sm text-pretty text-muted-foreground">
          Conocé a otros socios de tu gimnasio. Para verlos, mostrate vos también: solo se ve tu nombre con la inicial del apellido, tu racha, tus clases y tus mejores marcas.
        </p>
        <Activar comunidad={comunidad} />
      </section>
    )

  return (
    <section aria-label="Comunidad del gimnasio" className="flex flex-col gap-3">
      {titulo}
      {estado.perfiles.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed px-4 py-5 text-center text-sm text-muted-foreground">Todavía nadie más se muestra. Cuando otros socios lo activen, aparecen acá.</p>
      ) : (
        <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {estado.perfiles.map((p) => (
            <li key={p.id} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => onAbrir(p.id)}
                className="surface flex h-full w-36 flex-col items-center rounded-2xl border bg-card px-3 pt-4 pb-3.5 text-center transition-[transform,background-color] duration-150 ease-(--ease-out) hover:bg-none hover:bg-muted active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <SocioAvatar id={p.id} className="size-16 ring-1 ring-border" />
                <span className="mt-3 w-full truncate font-semibold">{p.nombre}</span>
                <span className="mt-1 line-clamp-2 text-xs text-pretty text-muted-foreground">{motivo(p)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Perfil: el socio decide si aparece en la comunidad. */
export function ComunidadAjuste({ comunidad, titulo }: { comunidad: Comunidad; titulo: React.ReactNode }) {
  const [pendiente, start] = useTransition()
  const estado = comunidad.estado
  if (!estado?.activa) return null
  return (
    <section className="surface rounded-2xl border bg-card p-5">
      {titulo}
      {estado.menor ? (
        <p className="mt-2 text-sm text-muted-foreground">La comunidad del gimnasio es solo para mayores de 18 años.</p>
      ) : estado.visible ? (
        <label className="mt-3 flex items-start justify-between gap-4">
          <span className="text-sm text-pretty text-muted-foreground">
            Aparecés para otros socios de tu gimnasio con tu nombre e inicial, tu racha, tus clases y tus mejores marcas. Nunca tus datos, tu cuota ni tus horarios.
          </span>
          <Switch
            checked
            disabled={pendiente}
            aria-label="Mostrarme en la comunidad"
            onCheckedChange={(v) => start(async () => void (await comunidad.cambiar(v, false)))}
          />
        </label>
      ) : (
        <div className="mt-2 flex flex-col gap-3">
          <p className="text-sm text-pretty text-muted-foreground">No aparecés para otros socios. Si te mostrás, vos también ves a los que se muestran.</p>
          <Activar comunidad={comunidad} texto="Mostrarme en la comunidad" />
        </div>
      )}
    </section>
  )
}

/** Perfil público de otro socio: solo lo que eligió compartir. */
export function PerfilComunidadVista({ socioId, onCargar, onVolver }: { socioId: string; onCargar: (socioId: string) => Promise<ResultadoPerfilComunidad>; onVolver: () => void }) {
  const [estado, setEstado] = useState<{ tipo: "cargando" } | { tipo: "error"; mensaje: string } | { tipo: "listo"; perfil: PerfilComunidad }>({ tipo: "cargando" })
  const cargar = useRef(onCargar)
  useEffect(() => {
    cargar.current = onCargar
  })
  useEffect(() => {
    let vivo = true
    cargar.current(socioId).then((r) => {
      if (vivo) setEstado(r.ok ? { tipo: "listo", perfil: r.perfil } : { tipo: "error", mensaje: r.mensaje })
    })
    return () => {
      vivo = false
    }
  }, [socioId])

  return (
    <div className="enter-fade flex flex-1 flex-col gap-6 pb-20">
      <button onClick={onVolver} className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start pr-3 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Volver
      </button>

      {estado.tipo === "cargando" && (
        <div aria-busy="true" aria-label="Cargando perfil" className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <div className="carga-brillo size-20 rounded-full" />
            <div className="carga-brillo h-9 w-40 rounded-lg" />
          </div>
          <div className="carga-brillo h-28 rounded-2xl" />
        </div>
      )}
      {estado.tipo === "error" && (
        <p role="alert" className="flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium">
          <CircleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
          {estado.mensaje}
        </p>
      )}
      {estado.tipo === "listo" && <Perfil p={estado.perfil} />}
    </div>
  )
}

function Perfil({ p }: { p: PerfilComunidad }) {
  const datos = [
    { Icono: Flame, valor: p.rachaSemanas, etiqueta: p.rachaSemanas === 1 ? "semana seguida" : "semanas seguidas", tono: "text-warn" },
    { Icono: CalendarCheck2, valor: p.visitasMes, etiqueta: p.visitasMes === 1 ? "visita este mes" : "visitas este mes", tono: "text-primary" },
    { Icono: Dumbbell, valor: p.entrenamientosMes, etiqueta: p.entrenamientosMes === 1 ? "entreno este mes" : "entrenos este mes", tono: "text-primary" },
  ]
  return (
    <>
      <div className="flex items-center gap-4">
        <SocioAvatar id={p.id} className="size-20 ring-1 ring-border" />
        <div className="min-w-0">
          <h1 className="font-display text-[2.5rem] leading-[0.95] font-semibold tracking-tight break-words">{p.nombre}</h1>
          <p className="mt-1.5 text-muted-foreground">Entrena acá desde {mesAnio(p.socioDesde)}</p>
        </div>
      </div>

      <ul className="grid grid-cols-3 gap-3">
        {datos.map(({ Icono, valor, etiqueta, tono }) => (
          <li key={etiqueta} className="surface flex flex-col rounded-2xl border bg-card p-3.5">
            <Icono className={cn("size-5", tono)} aria-hidden />
            <span className="num-display mt-2 text-3xl tabular-nums">{num(valor)}</span>
            <span className="text-xs leading-snug text-muted-foreground">{etiqueta}</span>
          </li>
        ))}
      </ul>

      {p.clases.length > 0 && (
        <section aria-labelledby="comunidad-clases">
          <h2 id="comunidad-clases" className="font-semibold">
            Sus clases
          </h2>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {p.clases.map((c) => (
              <li key={c} className="rounded-full bg-clase-soft px-3 py-1.5 text-sm font-semibold text-clase">
                {c}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="comunidad-marcas" className="surface rounded-2xl border bg-card p-5">
        <h2 id="comunidad-marcas" className="flex items-center gap-2.5 font-semibold">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary" aria-hidden>
            <Trophy className="size-4" />
          </span>
          Mejores marcas
        </h2>
        {p.marcas.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Todavía no registró entrenamientos con peso.</p>
        ) : (
          <ul className="mt-3 divide-y">
            {p.marcas.map((m) => (
              <li key={m.ejercicio} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate font-medium">{m.ejercicio}</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {num(m.peso)} kg{m.reps ? <span className="font-normal text-muted-foreground"> × {m.reps}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-center text-xs text-pretty text-muted-foreground">Ves solo lo que {p.nombre.split(" ")[0]} eligió compartir con la comunidad del gimnasio.</p>
    </>
  )
}

