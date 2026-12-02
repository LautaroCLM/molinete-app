/** Manda al monitoreo propio un error que vio el usuario (se ve en /admin/errores). Nunca falla. */
export function reportarError(error: unknown) {
  try {
    const mensaje = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : undefined
    fetch("/api/errores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensaje, digest, ruta: location.pathname }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // sin red o sin fetch: no hay nada que hacer
  }
}
