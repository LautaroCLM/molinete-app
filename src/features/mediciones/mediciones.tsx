"use client"

import { useState, useTransition } from "react"
import { format } from "date-fns"
import { toast } from "sonner"
import { Plus, Ruler, Trash2 } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/shared/field"
import { medicionSchema } from "@/lib/schemas"
import { CAMPOS_MEDICION, imc, type CampoMedicion, type Medicion } from "@/lib/domain/mediciones"
import { fecha as fmtFecha, num } from "@/lib/format"
import { cn } from "@/lib/utils"

type Resultado = { ok: true } | { ok: false; error?: string; mensaje?: string }

const campo = (k: CampoMedicion) => CAMPOS_MEDICION.find((c) => c.k === k)!
const valor = (v: number, k: CampoMedicion) => `${num(v)} ${campo(k).unidad}`

/**
 * Mediciones corporales: lo último, la evolución en un gráfico, cargar una nueva y el historial.
 * La usa el personal (ficha del socio) y el socio (su app); cada uno pasa cómo guardar y borrar.
 */
export function Mediciones({
  mediciones,
  onGuardar,
  onBorrar,
  puedeBorrar,
  paraSocio = false,
  soloVer = false,
}: {
  mediciones: Medicion[]
  onGuardar: (datos: unknown) => Promise<Resultado>
  onBorrar: (id: string) => Promise<Resultado>
  puedeBorrar: (m: Medicion) => boolean
  /** Textos en segunda persona para la app del socio. */
  paraSocio?: boolean
  /** Sin permiso para cargar mediciones. */
  soloVer?: boolean
}) {
  const [cargando, setCargando] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)
  const [pendiente, start] = useTransition()
  // En la app del socio, solo peso y altura: más simple de cargar.
  const campos = paraSocio ? CAMPOS_MEDICION.filter((c) => c.k === "peso" || c.k === "altura") : CAMPOS_MEDICION
  const conDatos = campos.filter((c) => mediciones.some((m) => m[c.k] !== null))
  const [elegida, setMetrica] = useState<CampoMedicion>("peso")
  const graficables = conDatos.filter((c) => c.k !== "altura")
  const metrica = graficables.some((c) => c.k === elegida) ? elegida : (graficables[0]?.k ?? "peso")
  const ultima = mediciones[mediciones.length - 1]
  const alturaConocida = [...mediciones].reverse().find((m) => m.altura !== null)?.altura ?? null
  const ultimoDe = (k: CampoMedicion) => [...mediciones].reverse().find((m) => m[k] !== null)
  const primeroDe = (k: CampoMedicion) => mediciones.find((m) => m[k] !== null)

  return (
    <div className="flex flex-col gap-4">
      {mediciones.length === 0 ? (
        <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
          {/* En la app del socio el ícono ya está en el título de la sección. */}
          {!paraSocio && <Ruler className="size-5" aria-hidden />}
          {paraSocio ? "Todavía no hay mediciones. Cargá tu peso y tu altura y seguí tu evolución." : "Todavía no tiene mediciones. Cargá peso, % de grasa o perímetros para seguir su evolución."}
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {conDatos
              .filter((c) => c.k !== "altura")
              .map((c) => {
                const u = ultimoDe(c.k)!
                const p = primeroDe(c.k)!
                const dif = Math.round((u[c.k]! - p[c.k]!) * 10) / 10
                return (
                  <div key={c.k} className="rounded-xl bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">{c.nombre}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{valor(u[c.k]!, c.k)}</dd>
                    {u.id !== p.id && (
                      <dd className="text-xs text-muted-foreground tabular-nums">
                        {dif === 0 ? "sin cambios" : `${dif > 0 ? "+" : ""}${num(dif)} ${c.unidad}`} desde el {fmtFecha(p.fecha)}
                      </dd>
                    )}
                  </div>
                )
              })}
            {imc(ultimoDe("peso")?.peso ?? null, alturaConocida) !== null && (
              <div className="rounded-xl bg-muted/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">IMC</dt>
                <dd className="text-lg font-semibold tabular-nums">{num(imc(ultimoDe("peso")!.peso, alturaConocida)!)}</dd>
                <dd className="text-xs text-muted-foreground">con {num(alturaConocida!)} cm de altura</dd>
              </div>
            )}
          </dl>

          {conDatos.filter((c) => c.k !== "altura").length > 0 && (
            <div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Qué medida ver en el gráfico">
                {conDatos
                  .filter((c) => c.k !== "altura")
                  .map((c) => (
                    <button
                      key={c.k}
                      type="button"
                      role="tab"
                      aria-selected={metrica === c.k}
                      onClick={() => setMetrica(c.k)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        metrica === c.k ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {c.nombre}
                    </button>
                  ))}
              </div>
              <Grafico puntos={mediciones.filter((m) => m[metrica] !== null).map((m) => ({ fecha: m.fecha, v: m[metrica]! }))} campo={metrica} />
            </div>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!soloVer && (
          <Button size="sm" onClick={() => setCargando(true)}>
            <Plus /> Cargar medición
          </Button>
        )}
        {mediciones.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setVerHistorial((v) => !v)} aria-expanded={verHistorial}>
            {verHistorial ? "Ocultar historial" : `Ver historial (${mediciones.length})`}
          </Button>
        )}
        {ultima && <span className="text-xs text-muted-foreground">Última: {fmtFecha(ultima.fecha)}</span>}
      </div>

      {verHistorial && (
        <ul className="divide-y rounded-xl border">
          {[...mediciones].reverse().map((m) => (
            <li key={m.id} className={cn("flex items-start gap-3 px-3 py-2.5 text-sm", pendiente && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{fmtFecha(m.fecha)}</p>
                <p className="text-muted-foreground">
                  {campos.filter((c) => m[c.k] !== null)
                    .map((c) => `${c.nombre} ${valor(m[c.k]!, c.k)}`)
                    .join(" · ")}
                </p>
                {m.notas && <p className="text-xs text-muted-foreground italic">{m.notas}</p>}
                <p className="text-xs text-muted-foreground">
                  {m.origen === "socio" ? (paraSocio ? "La cargaste vos" : "La cargó el socio desde su app") : `La cargó ${m.cargadaPor?.split(" ")[0] ?? "el gimnasio"}`}
                </p>
              </div>
              {puedeBorrar(m) && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Borrar la medición del ${fmtFecha(m.fecha)}`}
                  disabled={pendiente}
                  onClick={() =>
                    start(async () => {
                      const r = await onBorrar(m.id)
                      if (r.ok) toast.success("Medición borrada.")
                      else toast.error(r.error ?? r.mensaje ?? "No se pudo borrar.")
                    })
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={cargando} onOpenChange={setCargando}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nueva medición</DialogTitle>
            <DialogDescription>Completá solo lo que {paraSocio ? "midas" : "midan"}. Con comas o puntos para los decimales.</DialogDescription>
          </DialogHeader>
          {cargando && (
            <FormMedicion
              alturaConocida={alturaConocida}
              campos={paraSocio ? campos : undefined}
              onGuardar={onGuardar}
              cerrar={() => setCargando(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function FormMedicion({
  alturaConocida,
  campos: soloEstos,
  onGuardar,
  cerrar,
}: {
  alturaConocida: number | null
  /** Campos a pedir (app del socio: peso y altura, siempre editable). */
  campos?: readonly (typeof CAMPOS_MEDICION)[number][]
  onGuardar: (datos: unknown) => Promise<Resultado>
  cerrar: () => void
}) {
  const [datos, setDatos] = useState<Record<string, string>>({ fecha: format(new Date(), "yyyy-MM-dd"), notas: "" })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [pendiente, start] = useTransition()
  const campos = soloEstos ?? CAMPOS_MEDICION.filter((c) => c.k !== "altura" || alturaConocida === null)

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const r = medicionSchema.safeParse(datos)
        if (!r.success) return setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
        setErrores({})
        start(async () => {
          const res = await onGuardar(datos)
          if (!res.ok) return void toast.error(res.error ?? res.mensaje ?? "No se pudo guardar.")
          toast.success("Medición guardada.")
          cerrar()
        })
      }}
    >
      <Field label="Fecha" htmlFor="med-fecha" error={errores.fecha}>
        <Input id="med-fecha" type="date" value={datos.fecha} max={format(new Date(), "yyyy-MM-dd")} onChange={(e) => setDatos((d) => ({ ...d, fecha: e.target.value }))} className="w-44" />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {campos.map((c) => (
          <Field key={c.k} label={c.nombre} htmlFor={`med-${c.k}`} error={errores[c.k]}>
            <div className="relative">
              <Input
                id={`med-${c.k}`}
                inputMode="decimal"
                autoComplete="off"
                value={datos[c.k] ?? ""}
                onChange={(e) => setDatos((d) => ({ ...d, [c.k]: e.target.value.replace(/[^\d.,]/g, "") }))}
                className="pr-10 tabular-nums"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{c.unidad}</span>
            </div>
          </Field>
        ))}
      </div>
      {!soloEstos && alturaConocida !== null && <p className="-mt-2 text-xs text-muted-foreground">La altura ya está cargada ({num(alturaConocida)} cm): se usa para el IMC.</p>}
      <Field label="Notas (opcional)" htmlFor="med-notas" error={errores.notas}>
        <Input id="med-notas" value={datos.notas} maxLength={300} onChange={(e) => setDatos((d) => ({ ...d, notas: e.target.value }))} placeholder="Ej.: en ayunas, con balanza del gimnasio" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={cerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  )
}

const W = 320
const H = 120
const PAD = { l: 8, r: 8, t: 12, b: 8 }

/** Línea simple (SVG propio, liviano para el celular). */
function Grafico({ puntos, campo: k }: { puntos: { fecha: string; v: number }[]; campo: CampoMedicion }) {
  if (puntos.length < 2) return <p className="mt-3 text-sm text-muted-foreground">Con la próxima medición vas a ver la evolución.</p>
  const vs = puntos.map((p) => p.v)
  const min = Math.min(...vs)
  const max = Math.max(...vs)
  const margen = (max - min || max || 1) * 0.15
  const lo = min - margen
  const hi = max + margen
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / (puntos.length - 1)
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)
  const linea = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")
  const c = campo(k)
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${c.nombre}: de ${valor(puntos[0].v, k)} a ${valor(puntos[puntos.length - 1].v, k)} en ${puntos.length} mediciones`}>
        <path d={linea} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {puntos.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.v)} r={i === puntos.length - 1 ? 5 : 3} fill={i === puntos.length - 1 ? "var(--primary)" : "var(--card)"} stroke="var(--primary)" strokeWidth="2" />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>
          {fmtFecha(puntos[0].fecha)} · {valor(puntos[0].v, k)}
        </span>
        <span>
          {fmtFecha(puntos[puntos.length - 1].fecha)} · {valor(puntos[puntos.length - 1].v, k)}
        </span>
      </div>
    </div>
  )
}
