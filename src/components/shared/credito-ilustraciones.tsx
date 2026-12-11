/** Crédito de las ilustraciones de ejercicios (CC BY-SA 4.0: es obligatorio mostrarlo). */
export function CreditoIlustraciones({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-xs text-muted-foreground"}>
      Ilustraciones:{" "}
      <a href="https://github.com/everkinetic/data" target="_blank" rel="noreferrer" className="underline underline-offset-2">
        Everkinetic
      </a>{" "}
      vía{" "}
      <a href="https://github.com/ABaiMate/open-exercise-muscles" target="_blank" rel="noreferrer" className="underline underline-offset-2">
        open-exercise-muscles
      </a>{" "}
      (
      <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noreferrer" className="underline underline-offset-2">
        CC BY-SA 4.0
      </a>
      ). Fotos: free-exercise-db.
    </p>
  )
}
