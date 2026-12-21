"use client"

import { useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CircleCheck, Download, FileSpreadsheet, Upload } from "@/components/iconos"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Panel } from "@/components/shared/page-header"
import { analizarImportacion, confirmarImportacion } from "@/lib/actions"
import type { AnalisisImportacion, FilaImportada } from "@/lib/importar-socios"
import { fecha, num } from "@/lib/format"
import { cn } from "@/lib/utils"

type Paso = { tipo: "elegir" } | { tipo: "revisar"; analisis: AnalisisImportacion; archivo: string } | { tipo: "listo"; creados: number; existentes: number }

const ESTADOS: Record<FilaImportada["estado"], { texto: string; clase: string }> = {
  ok: { texto: "Lista", clase: "bg-ok-soft text-ok" },
  existe: { texto: "Ya cargado", clase: "bg-muted text-muted-foreground" },
  repetido: { texto: "Repetido", clase: "bg-warn-soft text-warn" },
  error: { texto: "Con error", clase: "bg-bad-soft text-bad" },
}

const CAMPOS: Record<string, string> = {
  nombre: "Nombre",
  apellido: "Apellido",
  dni: "DNI",
  telefono: "Teléfono",
  email: "Email",
  plan: "Plan",
  vencimiento: "Vencimiento",
  fechaAlta: "Fecha de alta",
  fechaNacimiento: "Fecha de nacimiento",
  observaciones: "Observaciones",
  emergenciaNombre: "Contacto de emergencia",
  emergenciaTelefono: "Teléfono de emergencia",
}

const SIN_PLAN = "sin-plan"

/** Importación de socios desde Excel o CSV: elegir archivo → revisar la vista previa → importar. */
export function ImportarSocios({ planes }: { planes: { id: string; nombre: string }[] }) {
  const [paso, setPaso] = useState<Paso>({ tipo: "elegir" })
  const [pendiente, start] = useTransition()
  const entrada = useRef<HTMLInputElement>(null)

  const analizar = (archivo: File) =>
    start(async () => {
      const fd = new FormData()
      fd.append("archivo", archivo)
      const r = await analizarImportacion(fd)
      if (!r.ok || !r.data) return void toast.error(r.ok ? "No se pudo leer el archivo." : r.error)
      setPaso({ tipo: "revisar", analisis: r.data, archivo: archivo.name })
    })

  if (paso.tipo === "listo")
    return (
      <Panel>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-ok-soft text-ok">
            <CircleCheck className="size-6" />
          </span>
          <h2 className="font-display text-2xl font-semibold">
            {num(paso.creados)} {paso.creados === 1 ? "socio importado" : "socios importados"}
          </h2>
          {paso.existentes > 0 && <p className="text-muted-foreground">{num(paso.existentes)} ya estaban cargados y no se tocaron.</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/clientes">Ver socios</Link>
            </Button>
            <Button variant="outline" onClick={() => setPaso({ tipo: "elegir" })}>
              Importar otro archivo
            </Button>
          </div>
        </div>
      </Panel>
    )

  if (paso.tipo === "revisar") return <Revision analisis={paso.analisis} archivo={paso.archivo} planes={planes} onOtro={() => setPaso({ tipo: "elegir" })} onListo={(c, e) => setPaso({ tipo: "listo", creados: c, existentes: e })} />

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel titulo="1. Prepará la planilla" descripcion="Podés usar tu propia planilla o nuestra plantilla.">
        <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
          <li>
            La primera fila tiene que tener los nombres de las columnas. <strong className="text-foreground">Nombre y DNI son obligatorios</strong>; el apellido puede
            venir en su propia columna o junto al nombre (“Apellido, Nombre”).
          </li>
          <li>También reconocemos: teléfono, email, plan (con el mismo nombre que en Configuración), vencimiento, fecha de alta, fecha de nacimiento, observaciones, contacto de emergencia y teléfono de emergencia.</li>
          <li>Las fechas van como dd/mm/aaaa. Los DNI que ya están cargados se saltean: no se pisa ningún dato.</li>
        </ul>
        <Button variant="outline" asChild className="mt-4">
          <a href="/clientes/importar/plantilla" download>
            <Download /> Descargar plantilla
          </a>
        </Button>
      </Panel>

      <Panel titulo="2. Elegí el archivo" descripcion="Excel (.xlsx) o CSV, hasta 2000 socios por vez.">
        <label
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors hover:bg-muted/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            pendiente && "pointer-events-none opacity-60",
          )}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files[0]
            if (f) analizar(f)
          }}
        >
          <FileSpreadsheet className="size-8 text-primary" />
          <span className="font-semibold">{pendiente ? "Leyendo el archivo…" : "Tocá para elegir el archivo o arrastralo acá"}</span>
          <span className="text-sm text-muted-foreground">Primero te mostramos una vista previa; no se guarda nada hasta que confirmes.</span>
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) analizar(f)
              e.target.value = ""
            }}
          />
        </label>
      </Panel>
    </div>
  )
}

function Revision({
  analisis,
  archivo,
  planes,
  onOtro,
  onListo,
}: {
  analisis: AnalisisImportacion
  archivo: string
  planes: { id: string; nombre: string }[]
  onOtro: () => void
  onListo: (creados: number, existentes: number) => void
}) {
  const [planDefecto, setPlanDefecto] = useState(SIN_PLAN)
  const [soloProblemas, setSoloProblemas] = useState(false)
  const [pendiente, start] = useTransition()
  const nombrePlan = useMemo(() => new Map(planes.map((p) => [p.id, p.nombre])), [planes])

  const cuenta = { ok: 0, existe: 0, repetido: 0, error: 0 }
  for (const f of analisis.filas) cuenta[f.estado]++
  const listas = analisis.filas.filter((f) => f.estado === "ok")
  const sinPlan = listas.filter((f) => !f.planId).length
  const visibles = (soloProblemas ? analisis.filas.filter((f) => f.estado !== "ok") : analisis.filas).slice(0, 300)

  const importar = () =>
    start(async () => {
      const r = await confirmarImportacion(
        listas.map((f) => ({
          nombre: f.nombre,
          apellido: f.apellido,
          dni: f.dni,
          telefono: f.telefono,
          email: f.email,
          observaciones: f.observaciones,
          fechaAlta: f.fechaAlta,
          vencimiento: f.vencimiento,
          fechaNacimiento: f.fechaNacimiento,
          emergenciaNombre: f.emergenciaNombre,
          emergenciaTelefono: f.emergenciaTelefono,
          planId: f.planId,
        })),
        planDefecto === SIN_PLAN ? null : planDefecto,
      )
      if (!r.ok || !r.data) return void toast.error(r.ok ? "No se pudo importar." : r.error)
      onListo(r.data.creados, r.data.existentes)
    })

  return (
    <div className="flex flex-col gap-6">
      <Panel titulo={`Vista previa de ${archivo}`} descripcion={`Columnas reconocidas: ${Object.keys(analisis.columnas).map((c) => CAMPOS[c] ?? c).join(", ")}.`}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(Object.keys(cuenta) as FilaImportada["estado"][]).map((e) => (
            <div key={e} className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">{e === "ok" ? "Listos para importar" : ESTADOS[e].texto}</dt>
              <dd className={cn("num-display text-3xl", e === "ok" ? "text-ok" : e === "error" && cuenta.error ? "text-bad" : "")}>{num(cuenta[e])}</dd>
            </div>
          ))}
        </dl>

        {sinPlan > 0 && (
          <div className="mt-5 flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              <strong>{num(sinPlan)}</strong> {sinPlan === 1 ? "socio no tiene" : "socios no tienen"} un plan que coincida
              {analisis.planesSinCoincidir.length > 0 && <span className="text-muted-foreground"> (en el archivo: {analisis.planesSinCoincidir.slice(0, 4).join(", ")})</span>}. Asignarles:
            </p>
            <Select value={planDefecto} onValueChange={setPlanDefecto}>
              <SelectTrigger className="w-full sm:w-56" aria-label="Plan para los socios sin plan">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN_PLAN}>Sin plan (lo elegís después)</SelectItem>
                {planes.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={importar} disabled={pendiente || listas.length === 0}>
            <Upload /> {pendiente ? "Importando…" : `Importar ${num(listas.length)} ${listas.length === 1 ? "socio" : "socios"}`}
          </Button>
          <Button variant="outline" onClick={onOtro} disabled={pendiente}>
            Elegir otro archivo
          </Button>
        </div>
      </Panel>

      <Panel
        contenidoClassName="px-0 pb-0 pt-0"
        titulo="Filas del archivo"
        accion={
          cuenta.existe + cuenta.repetido + cuenta.error > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setSoloProblemas((v) => !v)}>
              {soloProblemas ? "Ver todas" : "Ver solo las que no se importan"}
            </Button>
          ) : undefined
        }
      >
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 text-xs">Fila</TableHead>
              <TableHead className="text-xs">Socio</TableHead>
              <TableHead className="text-xs">DNI</TableHead>
              <TableHead className="hidden text-xs md:table-cell">Plan</TableHead>
              <TableHead className="hidden text-xs md:table-cell">Vence</TableHead>
              <TableHead className="pr-5 text-xs">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((f) => (
              <TableRow key={f.fila}>
                <TableCell className="pl-5 text-muted-foreground tabular-nums">{f.fila}</TableCell>
                <TableCell className="font-medium">
                  {f.nombre} {f.apellido}
                </TableCell>
                <TableCell className="tabular-nums">{f.dni || "—"}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {f.planId ? nombrePlan.get(f.planId) : f.planTexto ? <span className="line-through">{f.planTexto}</span> : "—"}
                </TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">{f.vencimiento ? fecha(f.vencimiento) : "—"}</TableCell>
                <TableCell className="pr-5">
                  <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold", ESTADOS[f.estado].clase)}>{ESTADOS[f.estado].texto}</span>
                  {f.motivo && f.estado !== "ok" && <p className="mt-1 text-xs text-muted-foreground">{f.motivo}</p>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {analisis.filas.length > visibles.length && !soloProblemas && (
          <p className="px-5 py-3 text-sm text-muted-foreground">Se muestran las primeras {visibles.length} filas de {num(analisis.filas.length)}.</p>
        )}
      </Panel>
    </div>
  )
}
