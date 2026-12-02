import type { Instrumentation } from "next"

/**
 * Corre una vez al arrancar el servidor. Vercel usa UTC: fijamos la zona horaria de
 * Argentina para que "hoy", los vencimientos y las horas coincidan con las del gimnasio.
 * (Cuando haya gimnasios en otras zonas, se pasa a usar gyms.zona_horaria.)
 */
export function register() {
  process.env.TZ = process.env.ZONA_HORARIA ?? "America/Argentina/Buenos_Aires"
}

/** Monitoreo propio: guarda cada error del servidor en `errores_app` (se ven en /admin/errores). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME === "edge" || !process.env.SUPABASE_SECRET_KEY) return
  try {
    const mensaje = err instanceof Error ? `${err.name}: ${err.message}` : String(err)
    const digest = typeof err === "object" && err !== null && "digest" in err ? String(err.digest) : undefined
    const { createClient } = await import("@supabase/supabase-js")
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    await sb.rpc("registrar_error", {
      p_origen: "servidor",
      p_mensaje: mensaje,
      p_digest: digest,
      p_ruta: `${request.method} ${request.path.split("?")[0]}`,
      p_tipo: context.routeType,
    })
  } catch {
    // Si no se puede registrar, no hay que romper nada más.
  }
}
