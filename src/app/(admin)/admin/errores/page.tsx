import Link from "next/link"
import { ArrowLeft, Bug, Monitor, Server } from "@/components/iconos"
import { EmptyState, PageHeader, Panel } from "@/components/shared/page-header"
import { listarErrores } from "@/lib/data/admin"
import { hace, num } from "@/lib/format"

export const metadata = { title: "Errores · Molinete" }

/** Monitoreo propio: errores del servidor y de los navegadores de los últimos 7 días, agrupados. */
export default async function ErroresPage() {
  const { grupos, ultimas24 } = await listarErrores(7)
  return (
    <>
      <Link href="/admin" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Gimnasios
      </Link>
      <PageHeader titulo="Errores" descripcion={`${num(ultimas24)} en las últimas 24 horas · se muestran los últimos 7 días, agrupados por mensaje.`} />
      <Panel contenidoClassName={grupos.length ? "px-0 pb-0 pt-0" : undefined}>
        {grupos.length === 0 ? (
          <EmptyState icono={<Bug />} titulo="Sin errores" descripcion="No se registró ningún error en los últimos 7 días." />
        ) : (
          <ul className="divide-y">
            {grupos.map((g) => (
              <li key={`${g.origen}|${g.mensaje}`} className="flex gap-3 px-5 py-4">
                <span className="mt-0.5 text-muted-foreground" title={g.origen === "servidor" ? "Servidor" : "Navegador"}>
                  {g.origen === "servidor" ? <Server className="size-4" /> : <Monitor className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{g.mensaje}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {g.origen === "servidor" ? "Servidor" : "Navegador"}
                    {g.ruta && ` · ${g.ruta}`}
                    {g.tipo && ` · ${g.tipo}`}
                    {g.gimnasios.length > 0 && ` · ${g.gimnasios.join(", ")}`}
                    {g.digest && ` · código ${g.digest}`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums">{num(g.veces)}×</p>
                  <p className="text-xs text-muted-foreground first-letter:uppercase">{hace(g.ultima)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  )
}
