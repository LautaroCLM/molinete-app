/*
 * Service worker de Molinete (app instalable y uso sin conexión).
 *
 * Panel del gimnasio (rutas de RUTAS_PANEL):
 *   - Siempre se pide a la red. Si responde bien, se guarda una copia de la página (con la hora) y de sus archivos.
 *   - Sin conexión se muestra la última copia guardada; si no hay, la pantalla de aviso.
 *   - Al cerrar sesión la app pide borrar todas las copias (son datos del gimnasio).
 * Navegación interna de Next (pedidos RSC): si falla la red, se responde un error para que Next
 *   haga una navegación completa, que este mismo service worker atiende con la copia guardada.
 * App del socio (/q/inicio y /q/<gimnasio>): igual que el panel, pero en su propia caché (no se borra al cerrar
 *   la sesión del personal). La página no tiene datos personales: el perfil se abre con el PIN y la app guarda
 *   su propia copia (src/lib/offline/app-socio.ts).
 * Archivos estáticos con hash (/_next/static): se guardan para abrir más rápido y para funcionar sin conexión.
 * Nunca se guardan respuestas de la API, acciones (POST) ni páginas de otros sitios.
 *
 * Cambiar CACHE_PAGINAS también en src/lib/offline/paginas.ts.
 */
const CACHE_ESTATICO = "molinete-v2"
const CACHE_PAGINAS = "molinete-paginas-v1"
const CACHE_SOCIO = "molinete-socio-v1"
const OFFLINE = "/offline.html"
const PRECARGA = [OFFLINE, "/logo-molinete.png", "/icon-192.png"]
/** Módulos del panel que se pueden ver sin conexión (y sus subpáginas, p. ej. /clientes/123). */
const RUTAS_PANEL = ["/", "/clientes", "/asistencias", "/clases", "/caja", "/inventario", "/rutinas", "/reportes", "/configuracion"]
/** Una copia más nueva que esto no se vuelve a pedir al precargar o al navegar. */
const FRESCURA_MS = 10 * 60 * 1000
const CABECERA_GUARDADO = "x-molinete-guardado"

const esRutaPanel = (ruta) => RUTAS_PANEL.some((r) => (r === "/" ? ruta === "/" : ruta === r || ruta.startsWith(r + "/")))
/** App del socio: /q/inicio y /q/<gimnasio> (no el manifest ni los íconos, que cuelgan de esa ruta). */
const esRutaSocio = (ruta) => /^\/q\/[^/]+$/.test(ruta)
const cacheDe = (ruta) => (esRutaSocio(ruta) ? CACHE_SOCIO : CACHE_PAGINAS)
/**
 * Clave de la copia: ruta y búsqueda, sin el marcador interno de Next (_rsc).
 * En la app del socio solo cuenta si es la app instalada (?app=1): el código del QR o ?elegir cambian en cada uso.
 */
function claveDe(url) {
  const u = new URL(url, self.location.origin)
  if (esRutaSocio(u.pathname)) return u.pathname + (u.searchParams.get("app") === "1" ? "?app=1" : "")
  u.searchParams.delete("_rsc")
  u.hash = ""
  return u.pathname + u.search
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_ESTATICO).then((c) => c.addAll(PRECARGA)).then(() => self.skipWaiting()))
})

self.addEventListener("activate", (e) => {
  const vigentes = [CACHE_ESTATICO, CACHE_PAGINAS, CACHE_SOCIO]
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith("molinete-") && !vigentes.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// ---------- Copias de páginas ----------

/** Guarda una página (con su hora) y los archivos /_next/static que usa, para poder abrirla sin conexión. */
async function guardarPagina(clave, res) {
  const html = await res.clone().text()
  const cabeceras = new Headers(res.headers)
  cabeceras.delete("vary") // la copia se busca solo por ruta
  cabeceras.set(CABECERA_GUARDADO, String(Date.now()))
  const copia = new Response(html, { status: 200, statusText: "OK", headers: cabeceras })
  await (await caches.open(cacheDe(new URL(clave, self.location.origin).pathname))).put(clave, copia)
  await guardarArchivos(html)
}

/** Descarga y guarda los archivos estáticos que menciona la página (scripts, estilos, fuentes) que falten. */
async function guardarArchivos(html) {
  const rutas = new Set(html.match(/\/_next\/static\/[^"'\s\\)<>]+/g) ?? [])
  const cache = await caches.open(CACHE_ESTATICO)
  await Promise.all(
    [...rutas].map(async (ruta) => {
      if (await cache.match(ruta)) return
      try {
        const res = await fetch(ruta)
        if (res.ok) await cache.put(ruta, res)
      } catch {
        // sin red o archivo de una versión anterior: se intentará la próxima vez
      }
    }),
  )
}

/** Hora (ms) de la copia guardada de una página, o null si no hay. */
async function horaDeCopia(clave) {
  const res = await (await caches.open(cacheDe(new URL(clave, self.location.origin).pathname))).match(clave)
  return res ? Number(res.headers.get(CABECERA_GUARDADO)) || 0 : null
}

/** Pide la página completa en segundo plano y guarda la copia (si la que hay es vieja). */
async function refrescarCopia(clave) {
  const hora = await horaDeCopia(clave)
  if (hora !== null && Date.now() - hora < FRESCURA_MS) return
  try {
    const res = await fetch(clave, { credentials: "same-origin", headers: { Accept: "text/html" } })
    if (sirveParaCopia(res, clave)) await guardarPagina(clave, res)
  } catch {
    // sin red: queda la copia anterior
  }
}

/** Solo se guardan páginas que llegaron bien y sin redirigir (p. ej. sin sesión redirige a /login). */
function sirveParaCopia(res, clave) {
  return res.ok && res.status === 200 && !res.redirected && claveDe(res.url) === clave && (res.headers.get("content-type") ?? "").includes("text/html")
}

// ---------- Pedidos ----------

self.addEventListener("fetch", (e) => {
  const req = e.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  const clave = claveDe(req.url)

  // Página completa
  if (req.mode === "navigate") {
    if (!esRutaPanel(url.pathname) && !esRutaSocio(url.pathname)) {
      e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)))
      return
    }
    e.respondWith(
      (async () => {
        try {
          const res = await fetch(req)
          if (sirveParaCopia(res, clave)) e.waitUntil(guardarPagina(clave, res.clone()))
          return res
        } catch {
          const copia = await (await caches.open(cacheDe(url.pathname))).match(clave)
          return copia ?? (await caches.match(OFFLINE))
        }
      })(),
    )
    return
  }

  // Navegación interna de Next dentro del panel o de la app del socio
  if (req.headers.get("RSC") === "1" && (esRutaPanel(url.pathname) || esRutaSocio(url.pathname))) {
    const esPrecarga = req.headers.has("Next-Router-Prefetch")
    e.respondWith(
      (async () => {
        try {
          const res = await fetch(req)
          // Al navegar con conexión, se guarda también la página completa para tenerla sin conexión.
          if (res.ok && !esPrecarga) e.waitUntil(refrescarCopia(clave))
          return res
        } catch {
          // Next ante una respuesta que no es RSC hace una navegación completa: la atiende la copia guardada.
          return new Response("Sin conexión", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } })
        }
      })(),
    )
    return
  }

  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.open(CACHE_ESTATICO).then(async (c) => {
        const guardado = await c.match(req)
        if (guardado) return guardado
        const res = await fetch(req)
        if (res.ok) c.put(req, res.clone())
        return res
      }),
    )
  }
})

// ---------- Mensajes de la app ----------
self.addEventListener("message", (e) => {
  const d = e.data ?? {}
  // Precarga en segundo plano de los módulos del panel (los que el usuario puede ver).
  if (d.tipo === "precargar" && Array.isArray(d.rutas)) {
    const rutas = d.rutas.filter((r) => typeof r === "string" && esRutaPanel(new URL(r, self.location.origin).pathname)).slice(0, 20)
    e.waitUntil(rutas.reduce((cadena, r) => cadena.then(() => refrescarCopia(claveDe(r))), Promise.resolve()))
  }
  // Cierre de sesión: se borran todas las copias de páginas (tienen datos del gimnasio).
  if (d.tipo === "borrar-paginas") {
    e.waitUntil(
      caches.delete(CACHE_PAGINAS).then(() => {
        e.ports?.[0]?.postMessage({ ok: true })
      }),
    )
  }
})

// ---------- Notificaciones push (avisos del gimnasio al socio) ----------
self.addEventListener("push", (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    d = { cuerpo: e.data ? e.data.text() : "" }
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "Molinete", {
      body: d.cuerpo || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: d.etiqueta || undefined,
      data: { url: typeof d.url === "string" && d.url.startsWith("/") ? d.url : "/" },
    }),
  )
})

self.addEventListener("notificationclick", (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => v.url === url)
      if (abierta) return abierta.focus()
      return self.clients.openWindow(url)
    }),
  )
})
