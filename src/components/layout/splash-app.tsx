/**
 * Pantalla de inicio de la app instalada (PWA): logo, "MOLINETE" y el lema.
 * Va en el HTML del servidor para verse al instante, solo en modo app (CSS: display-mode standalone)
 * y una vez por apertura (el script la saltea si ya se mostró en esta sesión). Se va sola con CSS.
 */
export function SplashApp() {
  return (
    <>
      <script
        // Corre antes de pintar: si en esta apertura ya se vio, no se muestra de nuevo.
        dangerouslySetInnerHTML={{
          __html: `try{if(sessionStorage.getItem("molinete:splash"))document.documentElement.classList.add("sin-splash");else sessionStorage.setItem("molinete:splash","1")}catch(e){}`,
        }}
      />
      <div id="splash-app" aria-hidden="true">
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
