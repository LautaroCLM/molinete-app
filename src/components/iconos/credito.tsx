import { cn } from "cn"

/** Crédito que pide la licencia CC BY 4.0 de los íconos Solar (480 Design). Va en Preferencias y en el menú del socio. */
export function CreditoIconos({ className }: { className?: string }) {
  const enlace = "underline underline-offset-2 hover:text-foreground"
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Íconos:{" "}
      <a href="https://github.com/480-Design/Solar-Icon-Set" target="_blank" rel="noreferrer" className={enlace}>
        Solar
      </a>
      , de 480 Design (
      <a href="https://creativecommons.org/licenses/by/4.0/deed.es" target="_blank" rel="noreferrer" className={enlace}>
        CC BY 4.0
      </a>
      )
    </p>
  )
}
