"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ejercicioPorNombre,
  etiquetaEquipo,
  etiquetaMusculo,
  fotoEjercicio,
  musculosDeNombre,
} from "@/lib/catalogo-ejercicios";
import { claveEjercicio } from "@/lib/ejercicios-base";
import { fecha } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Historial,
  ProgresoEjercicio,
  RecordEjercicio,
  ResultadoProgreso,
  ResultadoRecords,
} from "@/lib/actions/qr";
import { GraficoProgreso } from "./grafico-progreso";

interface Datos {
  progreso: ProgresoEjercicio[];
  records: RecordEjercicio[];
}

const Ctx = createContext<((nombre: string) => void) | null>(null);

/**
 * Detalle de un ejercicio en la app del socio: foto, músculos, gráfico, récords e historial.
 * Envuelve el perfil o el entrenamiento; los datos se piden una vez al abrir el primer detalle.
 */
export function DetalleEjercicioProvider({
  onProgreso,
  onRecords,
  historial,
  children,
}: {
  onProgreso: () => Promise<ResultadoProgreso>;
  onRecords: () => Promise<ResultadoRecords>;
  /** Si está, muestra "La última vez" (en el entrenamiento ya se cargó). */
  historial?: Historial;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [datos, setDatos] = useState<Datos | "cargando" | "error" | null>(null);
  const pedido = useRef(false);

  function abrir(nombre: string) {
    setAbierto(nombre);
    if (pedido.current) return;
    pedido.current = true;
    setDatos("cargando");
    // Si falla, se reintenta al abrir otro detalle.
    const fallo = () => {
      pedido.current = false;
      setDatos("error");
    };
    Promise.all([onProgreso(), onRecords()])
      .then(([p, r]) =>
        p.ok && r.ok
          ? setDatos({ progreso: p.ejercicios, records: r.ejercicios })
          : fallo(),
      )
      .catch(fallo);
  }

  return (
    <Ctx.Provider value={abrir}>
      {children}
      {abierto && (
        <DetalleDialogo
          nombre={abierto}
          datos={datos}
          historial={historial}
          onCerrar={() => setAbierto(null)}
        />
      )}
    </Ctx.Provider>
  );
}

/** Nombre del ejercicio que abre su detalle (si hay proveedor; si no, texto común). */
export function NombreEjercicio({
  nombre,
  className,
}: {
  nombre: string;
  className?: string;
}) {
  const abrir = useContext(Ctx);
  if (!abrir) return <span className={className}>{nombre}</span>;
  return (
    <button
      type="button"
      onClick={() => abrir(nombre)}
      className={cn(
        "text-left text-primary underline-offset-4 hover:underline",
        className,
      )}
    >
      {nombre}
    </button>
  );
}

const kg = (n: number | null) =>
  n === null ? "—" : `${Math.round(n * 10) / 10}`.replace(".", ",") + " kg";

function DetalleDialogo({
  nombre,
  datos,
  historial,
  onCerrar,
}: {
  nombre: string;
  datos: Datos | "cargando" | "error" | null;
  historial?: Historial;
  onCerrar: () => void;
}) {
  const clave = claveEjercicio(nombre);
  const catalogo = ejercicioPorNombre(nombre);
  const musculos = musculosDeNombre(nombre);
  const listo = datos && typeof datos === "object" ? datos : null;
  const progreso = listo?.progreso.find(
    (p) => claveEjercicio(p.nombre) === clave,
  );
  const record = listo?.records.find((r) => claveEjercicio(r.nombre) === clave);
  const ultima = historial?.[nombre.trim().toLowerCase()];
  const sesiones = progreso ? [...progreso.puntos].reverse() : [];

  return (
    <Dialog open onOpenChange={(a) => !a && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none bg-background p-0 sm:top-1/2 sm:left-1/2 sm:h-[min(46rem,92dvh)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:shadow-2xl"
      >
        <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2 border-b px-2 py-1.5">
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Volver"
            className="grid size-11 place-items-center rounded-full hover:bg-muted"
          >
            <ArrowLeft className="size-5" />
          </button>
          <DialogTitle className="truncate text-center text-base font-semibold">
            {nombre}
          </DialogTitle>
          <span className="size-11" />
        </header>
        <DialogDescription className="sr-only">
          Fotos, músculos, progreso y récords de {nombre}.
        </DialogDescription>

        <div className="flex-1 overflow-y-auto pb-10">
          {catalogo && <FotoAnimada id={catalogo.id} nombre={nombre} />}

          <div className="flex flex-col gap-6 px-5 pt-5">
            <div>
              <h2 className="font-display text-2xl leading-tight font-semibold">
                {nombre}
              </h2>
              {musculos && (
                <div className="mt-1.5 text-sm text-muted-foreground">
                  <p>Principal: {etiquetaMusculo(musculos.musculo)}</p>
                  {musculos.secundarios.length > 0 && (
                    <p>
                      Secundarios:{" "}
                      {musculos.secundarios.map(etiquetaMusculo).join(", ")}
                    </p>
                  )}
                  {catalogo && (
                    <p>Equipamiento: {etiquetaEquipo(catalogo.equipo)}</p>
                  )}
                </div>
              )}
            </div>

            {datos === "cargando" || datos === null ? (
              <div
                aria-busy="true"
                aria-label="Cargando tu progreso"
                className="flex flex-col gap-3"
              >
                <div className="shimmer h-40 rounded-xl" />
                <div className="shimmer h-24 rounded-xl" />
              </div>
            ) : datos === "error" ? (
              <p role="alert" className="text-sm text-bad">
                No pudimos cargar tu progreso. Cerrá y volvé a intentar.
              </p>
            ) : (
              <>
                <section>
                  <h3 className="font-semibold">Tu progreso</h3>
                  {progreso && progreso.puntos.length > 0 ? (
                    <GraficoProgreso nombre={nombre} puntos={progreso.puntos} />
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Cuando anotes pesos de este ejercicio en un entrenamiento,
                      acá vas a ver cómo avanzás.
                    </p>
                  )}
                </section>

                {record && (
                  <section>
                    <h3 className="flex items-center gap-2 font-semibold">
                      <Trophy className="size-4 text-warn" /> Récords personales
                    </h3>
                    <dl className="mt-2 divide-y rounded-2xl border bg-card">
                      <Fila
                        etiqueta="Mayor peso"
                        valor={kg(record.mejorPeso)}
                        detalle={`× ${record.repsMejorPeso ?? "—"} reps · ${fecha(record.fechaMejorPeso)}`}
                      />
                      <Fila
                        etiqueta="Mejor 1RM estimado"
                        valor={kg(record.e1rm)}
                        detalle={`${kg(record.pesoE1rm)} × ${record.repsE1rm ?? "—"} · ${fecha(record.fechaE1rm)}`}
                      />
                      <Fila
                        etiqueta="Sesiones"
                        valor={String(record.sesiones)}
                        detalle={
                          record.records > 0
                            ? `${record.records} ${record.records === 1 ? "récord batido" : "récords batidos"}`
                            : undefined
                        }
                      />
                    </dl>
                  </section>
                )}

                {ultima && ultima.series.length > 0 && (
                  <section>
                    <h3 className="font-semibold">La última vez</h3>
                    <p className="text-sm text-muted-foreground">
                      {fecha(ultima.fecha)}
                    </p>
                    <ol className="mt-2 flex flex-wrap gap-2">
                      {ultima.series.map((s, i) => (
                        <li
                          key={i}
                          className="rounded-lg bg-muted px-2.5 py-1 text-sm tabular-nums"
                        >
                          {kg(s.peso)} × {s.reps ?? "—"}
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {sesiones.length > 0 && (
                  <section>
                    <h3 className="font-semibold">Historial</h3>
                    <ul className="mt-2 divide-y rounded-2xl border bg-card">
                      {sesiones.slice(0, 12).map((p, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm tabular-nums"
                        >
                          <span className="text-muted-foreground">
                            {fecha(p.fecha)}
                          </span>
                          <span>
                            {kg(p.peso)}{" "}
                            <span className="text-muted-foreground">
                              · 1RM {kg(p.e1rm)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Fila({
  etiqueta,
  valor,
  detalle,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div>
        <dt>{etiqueta}</dt>
        {detalle && (
          <dd className="text-xs text-muted-foreground tabular-nums">
            {detalle}
          </dd>
        )}
      </div>
      <dd className="font-semibold text-primary tabular-nums">{valor}</dd>
    </div>
  );
}

/** Alterna la foto de posición inicial y final (como una animación). Quieta si el sistema pide menos movimiento. */
function FotoAnimada({ id, nombre }: { id: string; nombre: string }) {
  const [n, setN] = useState<0 | 1>(0);
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN((x) => (x ? 0 : 1)), 1100);
    return () => clearInterval(t);
  }, []);
  if (falla) return null;
  return (
    <div className="relative aspect-[4/3] w-full bg-white">
      {([0, 1] as const).map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={fotoEjercicio(id, i)}
          alt={i === 0 ? `${nombre}: posición inicial y final` : ""}
          onError={() => setFalla(true)}
          className={cn(
            "absolute inset-0 size-full object-contain transition-opacity duration-300 motion-reduce:transition-none",
            n === i ? "opacity-100" : "opacity-0",
          )}
        />
      ))}
    </div>
  );
}
