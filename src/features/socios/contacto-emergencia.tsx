import Link from "next/link"
import { HeartPulse, MessageCircle, PhoneCall } from "@/components/iconos"
import { Button } from "@/components/ui/button"

/** Número para tel: y wa.me. Si ya trae prefijo internacional (+…) se respeta; si no, se asume celular argentino. */
function numeroInternacional(telefono: string) {
  const digitos = telefono.replace(/\D/g, "")
  return telefono.trim().startsWith("+") ? digitos : `549${digitos}`
}

/** Ficha del socio: a quién llamar si le pasa algo. Sin cargar, recuerda pedírselo. */
export function ContactoEmergencia({ socioId, nombre, telefono }: { socioId: string; nombre: string; telefono: string }) {
  if (!telefono) {
    return (
      <section className="flex items-start gap-3 rounded-xl border border-dashed px-4 py-3.5 text-sm">
        <HeartPulse className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-muted-foreground">
          <strong className="font-semibold text-foreground">Sin contacto de emergencia.</strong> Pedíselo y{" "}
          <Link href={`/clientes/${socioId}/editar`} className="font-medium text-foreground underline underline-offset-4">
            cargalo
          </Link>
          .
        </p>
      </section>
    )
  }

  const numero = numeroInternacional(telefono)
  return (
    <section aria-labelledby="emergencia-titulo" className="rounded-xl border border-bad/25 bg-bad-soft p-4">
      <h2 id="emergencia-titulo" className="flex items-center gap-2 text-sm font-semibold text-bad">
        <HeartPulse className="size-4" /> Contacto de emergencia
      </h2>
      <p className="mt-2 font-semibold">{nombre || "Sin nombre"}</p>
      <p className="text-sm text-muted-foreground tabular-nums">{telefono}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button asChild size="sm">
          <a href={`tel:+${numero}`}>
            <PhoneCall /> Llamar
          </a>
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={`https://wa.me/${numero}`} target="_blank" rel="noreferrer">
            <MessageCircle /> WhatsApp
          </a>
        </Button>
      </div>
    </section>
  )
}
