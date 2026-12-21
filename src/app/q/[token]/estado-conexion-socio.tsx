"use client"

import { useEffect, useRef, useState } from "react"
import { CircleAlert, CloudUpload, RotateCw, Trash2, WifiOff } from "@/components/iconos"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { fechaHora } from "@/lib/format"
import { descartarPendiente, enviarPendientes, reintentarPendiente, useConexion, usePendientes, type Pendiente } from "@/lib/offline"

/** Reintento de envío mientras quedan entrenamientos sin enviar (además de al volver la conexión). */
const REINTENTO_MS = 30_000

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * Aviso de conexión de la app del socio y envío de los entrenamientos guardados sin conexión.
 * `ambito`: el del perfil abierto (null si no hay perfil abierto: no se envía nada, hace falta el PIN).
 * `copiaDe`: hora de la copia que se está mostrando, si el perfil se abrió sin conexión.
 * `onActualizar`: se llama al volver la conexión o tras enviar pendientes, para traer los datos al día.
 */
export function EstadoConexionSocio({ ambito, copiaDe, onActualizar }: { ambito: string | null; copiaDe: number | null; onActualizar: () => void }) {
  const conectado = useConexion()
  const pendientes = usePendientes(ambito ?? "")
  const enEspera = pendientes.filter((p) => p.estado === "pendiente").length
  const conProblema = pendientes.filter((p) => p.estado === "con-problema")

  const actualizar = useRef(onActualizar)
  useEffect(() => {
    actualizar.current = onActualizar
  })

  // Con conexión y perfil abierto: envía lo pendiente (al abrir, al volver la conexión y cada tanto).
  const estabaConectado = useRef(conectado)
  useEffect(() => {
    const volvio = conectado && !estabaConectado.current
    estabaConectado.current = conectado
    if (!conectado || !ambito) return
    let vivo = true
    const enviar = async () => {
      const r = await enviarPendientes(ambito)
      if (!vivo) return
      if (r.enviados) toast.success(r.enviados === 1 ? "Se guardó el entrenamiento que hiciste sin conexión." : `Se guardaron ${r.enviados} entrenamientos que hiciste sin conexión.`)
      if (r.conProblema) toast.error(r.conProblema === 1 ? "Un entrenamiento no se pudo guardar." : `${r.conProblema} entrenamientos no se pudieron guardar.`)
      if (r.enviados || volvio) actualizar.current()
    }
    const primero = setTimeout(() => void enviar(), 1000)
    const cada = setInterval(() => void enviar(), REINTENTO_MS)
    return () => {
      vivo = false
      clearTimeout(primero)
      clearInterval(cada)
    }
  }, [conectado, ambito])

  if (conectado && enEspera === 0 && conProblema.length === 0) return null

  return (
    // mb-8: las pantallas con encabezado fijo (entrenamiento) lo suben 2rem con -mt-8.
    <div className="mb-8 space-y-3">
      {!conectado && (
        <div role="status" aria-live="polite" className="enter flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">Sin conexión.</span>{" "}
            <span className="text-foreground/80">
              {copiaDe ? `Ves tus datos guardados el ${fechaHora(new Date(copiaDe))}.` : "Lo que necesite internet va a esperar a que vuelva."}
            </span>
          </p>
        </div>
      )}
      {enEspera > 0 && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm">
          <CloudUpload className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p>
            {plural(enEspera, "entrenamiento guardado en el celular", "entrenamientos guardados en el celular")}.{" "}
            <span className="text-muted-foreground">{conectado ? "Enviando…" : "Se envía solo cuando vuelva internet."}</span>
          </p>
        </div>
      )}
      {conProblema.map((p) => (
        <ConProblema key={p.id} p={p} conectado={conectado} />
      ))}
    </div>
  )
}

function ConProblema({ p, conectado }: { p: Pendiente; conectado: boolean }) {
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  async function reintentar() {
    setOcupado(true)
    await reintentarPendiente(p.id)
    const r = await enviarPendientes(p.ambito)
    setOcupado(false)
    if (r.enviados) toast.success("Se guardó tu entrenamiento.")
  }

  return (
    <div role="alert" className="rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm">
      <p className="font-medium text-foreground">No se pudo guardar: {p.resumen ?? "entrenamiento"}</p>
      <p className="text-xs text-muted-foreground">Lo hiciste el {fechaHora(new Date(p.creado))}</p>
      {p.error && (
        <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-bad">
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden /> {p.error}
        </p>
      )}
      {confirmar ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-auto text-xs font-medium text-bad">¿Descartarlo? No se va a guardar.</span>
          <Button size="sm" variant="ghost" onClick={() => setConfirmar(false)}>
            No
          </Button>
          <Button size="sm" variant="destructive" onClick={() => void descartarPendiente(p.id)}>
            Descartar
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" disabled={!conectado || ocupado} onClick={() => void reintentar()}>
            <RotateCw className={ocupado ? "animate-spin" : undefined} aria-hidden /> Reintentar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmar(true)}>
            <Trash2 aria-hidden /> Descartar
          </Button>
        </div>
      )}
    </div>
  )
}
