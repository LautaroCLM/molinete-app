import { cn } from "@/lib/utils"

/** Trazo del símbolo (también lo usa el QR, en `src/lib/qr.ts`). */
export const ARCOS = "M148.32 46.5A84 84 0 0 1 210.16 145.46M188.42 186.35A84 84 0 0 1 71.79 190.42M47.25 151.15A84 84 0 0 1 102.04 48.11"

/** Símbolo de Molinete: disco de pesas en tres arcos que giran. Color: `--logo-color` (por defecto el primario); en fondos oscuros usar #2fd68f. */
export function LogoMarca({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden className={cn("size-9 shrink-0 text-[var(--logo-color,var(--primary))]", className)}>
      <path d={ARCOS} fill="none" stroke="currentColor" strokeWidth="40" strokeLinecap="round" />
      <circle cx="128" cy="128" r="22" fill="currentColor" />
    </svg>
  )
}

/** Disco de pesas dibujado: solo para marcas de agua y marcadores de posición. */
export function LogoDisco({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <circle cx="16" cy="16" r="14" fill="currentColor" />
      <circle cx="16" cy="16" r="9.5" fill="none" stroke="var(--logo-ring, var(--primary))" strokeWidth="2.5" />
      <circle cx="16" cy="16" r="3.2" fill="var(--logo-hole, #161a22)" />
    </svg>
  )
}

export function Logo({ className, conTexto = true }: { className?: string; conTexto?: boolean }) {
  if (!conTexto) return <LogoMarca className={className} />
  return (
    <svg viewBox="0 0 1710 256" role="img" aria-label="Molinete" className={cn("h-7 w-auto shrink-0", className)}>
      <g className="text-[var(--logo-color,var(--primary))]">
        <path d={ARCOS} fill="none" stroke="currentColor" strokeWidth="40" strokeLinecap="round" />
        <circle cx="128" cy="128" r="22" fill="currentColor" />
      </g>
      <g transform="translate(312 -55) scale(1.5)" fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round">
        <path transform="translate(12 0)" d="M12 100V188M12 138A38 38 0 0 1 88 138V188M88 138A38 38 0 0 1 164 138V188" />
        <path transform="translate(208 0)" d="M12 144A44 44 0 1 0 100 144A44 44 0 1 0 12 144Z" />
        <path transform="translate(352 0)" d="M12 56V188" />
        <path transform="translate(408 0)" d="M12 100V188" />
        <path transform="translate(464 0)" d="M12 100V188M12 138A38 38 0 0 1 88 138V188" />
        <path transform="translate(584 0)" d="M12 144H100A44 44 0 1 0 89.7 172.3" />
        <path transform="translate(736 0)" d="M12 60V160Q12 188 40 188H52M-8 100H40" />
        <path transform="translate(820 0)" d="M12 144H100A44 44 0 1 0 89.7 172.3" />
        <circle cx="420" cy="62" r="14" fill="currentColor" stroke="none" />
      </g>
    </svg>
  )
}
