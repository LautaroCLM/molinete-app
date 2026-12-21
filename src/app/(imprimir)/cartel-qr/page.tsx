import Link from "next/link"
import { ArrowLeft } from "@/components/iconos"
import { redirect } from "next/navigation"
import { LogoMarca } from "@/components/layout/logo"
import { COLOR_RE } from "@/lib/color"
import { getConfigQR, getSesion } from "@/lib/data"
import { puede } from "@/lib/permissions"
import { qrSvg, urlIngreso } from "@/lib/qr"
import { BotonImprimir } from "./boton-imprimir"

export const metadata = { title: "Cartel de ingreso" }

/** Cartel A4 para pegar en la entrada del gimnasio. */
export default async function CartelQRPage() {
  const { usuario, gym } = await getSesion()
  if (!puede(usuario, "configuracion.ver")) redirect("/")
  const qr = await getConfigQR()
  if (!qr) redirect("/configuracion/qr")
  const svg = await qrSvg(await urlIngreso(qr.token))

  return (
    <main className="min-h-svh bg-muted/40 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-6 flex max-w-[210mm] items-center justify-between px-4 print:hidden">
        <Link href="/configuracion/qr" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Ingreso con QR
        </Link>
        <BotonImprimir />
      </div>
      <article className="mx-auto flex aspect-[210/297] w-full max-w-[210mm] flex-col items-center bg-white px-[14mm] py-[16mm] text-center text-[#161a22] shadow-sm print:shadow-none">
        {gym.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya achicada al subirla
          <img src={gym.logoUrl} alt="" className="mb-[4mm] size-[28mm] rounded-[5mm] object-cover" />
        )}
        <p className="font-display text-[11mm] leading-tight font-semibold">{gym.nombre}</p>
        {qr.sede && <p className="text-[6mm] leading-tight">Sede {qr.sede}</p>}
        <h1 className="mt-[8mm] font-display text-[19mm] leading-[0.95] font-bold tracking-tight">Registrá tu ingreso</h1>
        <p className="mt-[5mm] max-w-[150mm] text-[6mm] leading-snug">Escaneá el código con la cámara de tu celular cada vez que llegues.</p>
        <div
          className="mt-[10mm] w-[110mm] rounded-[6mm] border-[1.2mm] border-[#161a22] p-[5mm] [&_svg]:h-auto [&_svg]:w-full"
          style={gym.colorAcento && COLOR_RE.test(gym.colorAcento) ? { borderColor: gym.colorAcento } : undefined}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <ol className="mt-[10mm] flex w-full max-w-[160mm] flex-col gap-[3mm] text-left text-[5mm] leading-snug">
          <li>
            <strong>La primera vez</strong> escribí tu DNI. Tu celular queda recordado.
          </li>
          <li>
            <strong>Después</strong> solo escaneás y listo: ves cuántos días te quedan de cuota.
          </li>
          <li>
            <strong>Si pagás por clase</strong>, acordate de abonar en recepción.
          </li>
        </ol>
        <div className="mt-auto flex items-center gap-[2mm] text-[3.5mm] text-[#5c6573] [--logo-hole:#ffffff] [--logo-ring:#15803d]">
          <LogoMarca className="size-[6mm] text-[#161a22]" />
          Molinete
        </div>
      </article>
    </main>
  )
}
