/**
 * Pantallas de inicio de las apps instaladas (PWA). Van en el HTML del servidor para verse al instante,
 * solo en modo app (CSS: display-mode standalone) y una vez por apertura (el script las saltea si ya se
 * mostraron en esta sesión). Se van solas con CSS.
 * - SplashApp (layout raíz): la de Molinete, para la app del personal.
 * - SplashGimnasio (app del socio, `/q/…`): logo y nombre del gimnasio; ahí se oculta la de Molinete.
 *   `/q/inicio` (elegir gimnasio) no muestra ninguna, para que la vea el gimnasio al que entra; si el celular
 *   conoce un solo gimnasio (src/lib/perfil-guardado.ts), el script entra directo a su perfil.
 */
export function SplashApp() {
  return (
    <>
      <script
        // Corre antes de pintar: si en esta apertura ya se vio, no se muestra de nuevo.
        dangerouslySetInnerHTML={{
          __html: `try{var h=document.documentElement;var p=location.pathname;if(p.indexOf("/q/")===0)h.classList.add("splash-socio");if(p==="/q/inicio"){h.classList.add("sin-splash");if(!/[?&]elegir=/.test(location.search)){var l=JSON.parse(localStorage.getItem("molinete:mis-gimnasios")||"null");if(!Array.isArray(l)){var v=JSON.parse(localStorage.getItem("molinete:mi-perfil")||"null");l=v?[v]:[]}if(l.length===1&&typeof l[0].token==="string"){h.style.visibility="hidden";location.replace("/q/"+encodeURIComponent(l[0].token)+"?app=1")}}}else if(sessionStorage.getItem("molinete:splash"))h.classList.add("sin-splash");else sessionStorage.setItem("molinete:splash","1")}catch(e){}`,
        }}
      />
      <div id="splash-molinete" className="splash-app" aria-hidden="true">
        <div className="splash-contenido">
          <svg viewBox="0 0 256 256" className="splash-logo">
            <rect width="256" height="256" rx="57.6" fill="#161a22" />
            <g transform="translate(4.1 2.15) scale(0.968)">
              <path d="M153.34 50.01A82 82 0 0 1 208.21 145.05M182.87 188.94A82 82 0 0 1 73.13 188.94M47.79 145.05A82 82 0 0 1 102.66 50.01" fill="none" stroke="#2fd68f" strokeWidth="48" strokeLinecap="round" />
              <circle cx="128" cy="128" r="28" fill="#2fd68f" />
            </g>
          </svg>
          <p className="splash-titulo">MOLINETE</p>
          <p className="splash-lema">Tu gimnasio, tu rutina, tu progreso</p>
        </div>
      </div>
    </>
  )
}

/**
 * La del socio sigue a la pantalla de carga de Android (que muestra el ícono `?solo=1` centrado sobre el
 * fondo oscuro): el logo arranca del mismo tamaño y lugar, se achica y se corre a la izquierda mientras el
 * nombre sale de atrás; al final la pantalla sube con el borde curvo y una franja del color del gimnasio.
 * Todo en CSS (globals.css, "splash-gym"); con movimiento reducido no se muestra.
 */
export function SplashGimnasio({ nombre, iconoUrl, frase, color }: { nombre: string; iconoUrl: string | null; frase: string | null; color: string | null }) {
  return (
    <div id="splash-gimnasio" className="splash-app splash-gym" aria-hidden="true" style={color ? ({ "--splash-acento": color } as React.CSSProperties) : undefined}>
      <div className="splash-gym-franja" />
      <div className="splash-gym-panel">
        <div className="splash-gym-marca">
          {iconoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={iconoUrl} alt="" className="splash-gym-logo" fetchPriority="high" />
          ) : (
            <svg viewBox="-52 -52 360 360" className="splash-gym-logo">
              <rect width="256" height="256" rx="57.6" fill="#161a22" />
              <g transform="translate(4.1 2.15) scale(0.968)">
                <path d="M153.34 50.01A82 82 0 0 1 208.21 145.05M182.87 188.94A82 82 0 0 1 73.13 188.94M47.79 145.05A82 82 0 0 1 102.66 50.01" fill="none" stroke="#2fd68f" strokeWidth="48" strokeLinecap="round" />
                <circle cx="128" cy="128" r="28" fill="#2fd68f" />
              </g>
            </svg>
          )}
          <div className="splash-gym-texto">
            <div>
              <p className="splash-gym-nombre">{nombre}</p>
              <p className="splash-gym-lema">{frase ?? "Tu rutina y tu progreso"}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
