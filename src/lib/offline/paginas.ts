/**
 * Copias de páginas del panel para usar sin conexión: las guarda el service worker (public/sw.js).
 * Desde la app: saber de qué hora es la copia que se está viendo, pedir que precargue módulos
 * y borrarlas al cerrar sesión.
 */

/** Mismos valores que en public/sw.js. */
const CACHE_PAGINAS = "molinete-paginas-v1"
const CABECERA_GUARDADO = "x-molinete-guardado"

const conServiceWorker = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && "caches" in globalThis

/** Hora en que se guardó la copia de esta ruta (p. ej. "/clientes"), o null si no hay copia. */
export async function horaDeCopia(ruta: string): Promise<Date | null> {
  if (!conServiceWorker()) return null
  try {
    const res = await (await caches.open(CACHE_PAGINAS)).match(ruta)
    const ms = Number(res?.headers.get(CABECERA_GUARDADO))
    return ms > 0 ? new Date(ms) : null
  } catch {
    return null
  }
}

/** Pide al service worker que guarde, en segundo plano, una copia de estas rutas (solo las que estén viejas). */
export function precargarPaginas(rutas: string[]) {
  if (!conServiceWorker()) return
  navigator.serviceWorker.controller?.postMessage({ tipo: "precargar", rutas })
}

/**
 * Borra todas las copias de páginas (tienen datos del gimnasio). Se llama al cerrar sesión.
 * Espera la confirmación del service worker, con un tope para no trabar el cierre de sesión.
 */
export async function borrarPaginasGuardadas(): Promise<void> {
  if (!conServiceWorker()) return
  const sw = navigator.serviceWorker.controller
  const confirmado = sw
    ? new Promise<void>((listo) => {
        const canal = new MessageChannel()
        canal.port1.onmessage = () => listo()
        sw.postMessage({ tipo: "borrar-paginas" }, [canal.port2])
      })
    : Promise.resolve()
  // Además se borra directo desde la página, por si el service worker no responde.
  await Promise.race([Promise.all([confirmado, caches.delete(CACHE_PAGINAS).catch(() => false)]), new Promise((r) => setTimeout(r, 1500))])
}
