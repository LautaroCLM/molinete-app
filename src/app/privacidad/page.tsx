import type { Metadata } from "next"
import { LogoMarca } from "@/components/layout/logo"

export const metadata: Metadata = { title: "Política de privacidad" }

const CONTACTO = "molinete361@gmail.com"

/**
 * Política de privacidad (Ley 25.326 de Protección de los Datos Personales).
 * Texto general: cada gimnasio es responsable de los datos de sus socios y Molinete los procesa por su cuenta.
 */
export default function PrivacidadPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col gap-8 px-5 py-12 [--logo-hole:var(--background)]">
      <header className="flex items-center gap-3">
        <LogoMarca className="size-10" />
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Política de privacidad</h1>
          <p className="text-sm text-muted-foreground">Última actualización: 2 de diciembre de 2026</p>
        </div>
      </header>

      <Seccion titulo="Quién es responsable de tus datos">
        <p>
          Molinete es un sistema que usan los gimnasios para gestionar socios, cuotas, asistencias y entrenamientos. Si sos socio de un gimnasio, <strong>el gimnasio es el
          responsable de tus datos</strong>: decide qué cargar y para qué. Molinete los guarda y procesa por cuenta del gimnasio, solo para prestarle el servicio.
        </p>
      </Seccion>

      <Seccion titulo="Qué datos guardamos">
        <ul className="list-disc pl-5">
          <li>Datos de identificación y contacto: nombre, apellido, DNI, teléfono y email (los que cargue el gimnasio).</li>
          <li>
            Contacto de emergencia (opcional): nombre, vínculo y teléfono de la persona que nos indiques, para llamarla solo si te pasa algo en el gimnasio. Antes
            de cargarlo, avisale a esa persona. Se borra junto con tus datos.
          </li>
          <li>Datos de la membresía: plan, pagos (fecha, monto y medio) y vencimientos.</li>
          <li>Asistencias: fecha y hora en que registrás tu ingreso.</li>
          <li>Si usás la app del socio: los entrenamientos y rutinas que cargues, y un código que identifica a tu celular. Tu PIN se guarda cifrado.</li>
        </ul>
        <p>No guardamos datos de tarjetas ni de cuentas bancarias, ni datos sensibles (salud, religión, etc.).</p>
      </Seccion>

      <Seccion titulo="Para qué los usamos">
        <p>
          Solo para la gestión del gimnasio: controlar cuotas y accesos, registrar pagos, avisarte cuándo vence tu cuota y mostrarte tu progreso. No vendemos ni cedemos
          tus datos a terceros ni los usamos para publicidad.
        </p>
      </Seccion>

      <Seccion titulo="Dónde se guardan">
        <p>
          En servidores de proveedores de infraestructura en la nube (Supabase y Vercel), con conexiones cifradas y acceso restringido: cada gimnasio solo ve sus propios
          socios y cada empleado solo lo que su rol le permite.
        </p>
      </Seccion>

      <Seccion titulo="Tus derechos">
        <p>Podés pedir en cualquier momento, sin costo:</p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Acceso</strong>: saber qué datos tuyos están guardados (desde la app del socio ves tu perfil).
          </li>
          <li>
            <strong>Rectificación</strong>: corregir datos equivocados.
          </li>
          <li>
            <strong>Supresión</strong>: que se borren tus datos personales. Los pagos y asistencias se conservan sin datos que te identifiquen, para que la contabilidad
            del gimnasio siga siendo correcta.
          </li>
        </ul>
        <p>
          Pedilo en la recepción de tu gimnasio. Si no te responden, podés escribir a <a href={`mailto:${CONTACTO}`} className="underline underline-offset-4">{CONTACTO}</a>.
          El pedido se responde dentro de los 10 días corridos (acceso) o 5 días hábiles (rectificación o supresión), como indica la ley.
        </p>
      </Seccion>

      <Seccion titulo="Información legal">
        <p>
          El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses,
          salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley Nº 25.326.
        </p>
        <p>
          La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley Nº 25.326, tiene la atribución de atender las denuncias y
          reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.
        </p>
      </Seccion>
    </main>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 leading-relaxed">
      <h2 className="font-display text-xl font-semibold">{titulo}</h2>
      <div className="flex flex-col gap-3 text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </section>
  )
}
