/**
 * Verifica las reglas de seguridad (RLS y funciones) contra Supabase local.
 *
 *   npm run verificar
 *
 * Requiere haber corrido `npm run seed`. Crea un segundo gimnasio de prueba
 * para comprobar que los datos de un gimnasio no se ven desde otro.
 */
import { config } from "dotenv"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "../src/types/database"

config({ path: ".env.local" })
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const PUBLICA = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const SECRETA = process.env.SUPABASE_SECRET_KEY!
if (!/127\.0\.0\.1|localhost/.test(URL)) throw new Error("Solo contra Supabase local.")

type SB = SupabaseClient<Database>
let fallas = 0
function chequeo(nombre: string, ok: boolean, detalle = "") {
  if (!ok) fallas++
  console.log(`${ok ? "  OK  " : "  FALLA"} ${nombre}${detalle ? ` (${detalle})` : ""}`)
}

async function entrar(email: string, password = "Molinete2026"): Promise<SB> {
  const sb = createClient<Database>(URL, PUBLICA, { auth: { persistSession: false } })
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`${email}: ${error.message}`)
  return sb
}

async function main() {
  const admin = createClient<Database>(URL, SECRETA, { auth: { persistSession: false } })
  const dueno = await entrar("martin@fuerzasur.com.ar")
  const sofia = await entrar("sofia@fuerzasur.com.ar")
  const sofiaId = (await sofia.auth.getUser()).data.user!.id

  console.log("\nRecepción")
  const movs = await sofia.from("movimientos").select("usuario_id")
  chequeo("solo ve sus propios movimientos", !!movs.data?.length && movs.data.every((m) => m.usuario_id === sofiaId))
  const aud = await sofia.from("auditoria").select("id")
  chequeo("no ve la auditoría", (aud.data ?? []).length === 0)
  const tot = await sofia.rpc("resumen_movimientos", { p_desde: new Date(0).toISOString() })
  const totDueno = await dueno.rpc("resumen_movimientos", { p_desde: new Date(0).toISOString() })
  const suma = (r: typeof tot) => (r.data ?? []).reduce((s, f) => s + Number(f.total), 0)
  chequeo("los totales generales no incluyen movimientos ajenos", suma(tot) < suma(totDueno))
  const socio = (await sofia.from("socios").select("id, vencimiento").limit(1).single()).data!
  const upd = await sofia.from("socios").update({ vencimiento: "2099-01-01" }).eq("id", socio.id)
  chequeo("no puede cambiar un vencimiento a mano", !!upd.error, upd.error?.message)
  const prod = (await sofia.from("productos").select("id, stock").limit(1).single()).data!
  const stk = await sofia.from("productos").update({ stock: 999 }).eq("id", prod.id).select()
  chequeo("no puede editar productos ni stock", !!stk.error || (stk.data ?? []).length === 0)
  chequeo("recepción no puede leer el costo de los productos", !!(await sofia.from("productos").select("costo").limit(1)).error)
  chequeo("ni pidiendo todas las columnas", !!(await sofia.from("productos").select("*").limit(1)).error)
  chequeo("la función de costos no le devuelve nada a recepción", ((await sofia.rpc("productos_costos")).data ?? []).length === 0)
  const costosDueno = (await dueno.rpc("productos_costos")).data ?? []
  chequeo("el dueño sí ve los costos", costosDueno.length > 0 && costosDueno.every((c) => Number(c.costo) >= 0))
  const gymId = "00000000-0000-4000-8000-000000000001"
  chequeo("el dueño no puede cambiar el token del QR a mano", !!(await dueno.from("gyms").update({ qr_token: "facil" }).eq("id", gymId)).error)
  chequeo("ni poner un logo de otro sitio", !!(await dueno.from("gyms").update({ logo_url: "https://evil.example/x.png" }).eq("id", gymId)).error)
  chequeo("ni un logo de la carpeta de otro gimnasio", !!(await dueno.from("gyms").update({ logo_url: "https://x.supabase.co/storage/v1/object/public/logos/00000000-0000-4000-8000-000000000999/logo.webp" }).eq("id", gymId)).error)
  chequeo("ni cambiar el rol de un empleado", !!(await dueno.from("perfiles").update({ rol: "dueno" }).eq("id", sofiaId)).error)
  chequeo("ni el email de un perfil", !!(await dueno.from("perfiles").update({ email: "x@x.com" }).eq("id", sofiaId)).error)
  const plan = await sofia.from("planes").insert({ gym_id: "00000000-0000-4000-8000-000000000001", nombre: "Trucho", tipo: "mensual", precio: 1 })
  chequeo("no puede crear planes", !!plan.error)
  const mov = movs.data ? (await sofia.from("movimientos").select("id").limit(1).single()).data : null
  const anu = await sofia.rpc("anular_movimiento", { p_movimiento: mov!.id, p_motivo: "prueba" })
  chequeo("no puede anular movimientos", !!anu.error && anu.error.message.includes("SIN_PERMISO"))
  const del = await sofia.from("movimientos").delete().eq("id", mov!.id).select()
  chequeo("no puede borrar movimientos", (del.data ?? []).length === 0)
  const lucas = await entrar("lucas@fuerzasur.com.ar")
  const lucasCaja = (await lucas.from("cajas").select("id").is("cierre", null).single()).data!
  const cierre = await sofia.rpc("cerrar_caja", { p_caja: lucasCaja.id, p_monto_contado: 0 })
  chequeo("no puede cerrar la caja de otro", !!cierre.error)

  console.log("\nDueño")
  const audD = await dueno.from("auditoria").select("id")
  chequeo("ve la auditoría", (audD.data ?? []).length > 0)
  const movsD = await dueno.from("movimientos").select("usuario_id")
  chequeo("ve movimientos de todos", new Set(movsD.data?.map((m) => m.usuario_id)).size > 1)
  const sinCaja = await dueno.rpc("cobrar", { p_socio: socio.id, p_plan: (await dueno.from("planes").select("id").eq("activo", true).limit(1).single()).data!.id, p_monto: 1000, p_medio: "efectivo" })
  chequeo("no puede cobrar sin caja abierta", !!sinCaja.error && sinCaja.error.message.includes("SIN_CAJA"))

  console.log("\nOtro gimnasio")
  const email = `prueba.${Date.now()}@ejemplo.com`
  await admin.auth.admin.createUser({ email, password: "OtroGym2026", email_confirm: true })
  const otro = await entrar(email, "OtroGym2026")
  const nuevo = await admin.rpc("crear_gimnasio_admin", { p_email: email, p_nombre_gym: "Gym de prueba", p_nombre: "Ana", p_apellido: "Prueba" })
  chequeo("el administrador da de alta un gimnasio con su dueño", !nuevo.error, nuevo.error?.message)
  const ajenos = await otro.from("socios").select("id")
  chequeo("no ve socios de Fuerza Sur", (ajenos.data ?? []).length === 0)
  const ajenosMov = await otro.from("movimientos").select("id")
  chequeo("no ve movimientos de Fuerza Sur", (ajenosMov.data ?? []).length === 0)
  const asis = await otro.rpc("registrar_asistencia", { p_socio: socio.id })
  chequeo("no puede registrar asistencias en otro gimnasio", !!asis.error)
  const intruso = await otro.from("socios").update({ nombre: "Hackeado" }).eq("id", socio.id).select()
  chequeo("no puede editar socios de otro gimnasio", (intruso.data ?? []).length === 0)
  const porApp = await otro.rpc("crear_gimnasio_admin", { p_email: email, p_nombre_gym: "Por la app", p_nombre: "Ana" })
  chequeo("un usuario no puede crear gimnasios desde la app", !!porApp.error)
  const porAnon = await createClient<Database>(URL, PUBLICA, { auth: { persistSession: false } }).rpc("crear_gimnasio_admin", { p_email: email, p_nombre_gym: "Anon", p_nombre: "Ana" })
  chequeo("sin sesión tampoco", !!porAnon.error)
  const dos = await admin.rpc("crear_gimnasio_admin", { p_email: email, p_nombre_gym: "Segundo", p_nombre: "Ana" })
  chequeo("un usuario no puede tener dos gimnasios", !!dos.error && dos.error.message.includes("YA_TIENE_GIMNASIO"))
  const sinUsuario = await admin.rpc("crear_gimnasio_admin", { p_email: "no.existe@ejemplo.com", p_nombre_gym: "X", p_nombre: "Ana" })
  chequeo("no crea un gimnasio sin el usuario creado antes", !!sinUsuario.error && sinUsuario.error.message.includes("USUARIO_INEXISTENTE"))
  const anon = createClient<Database>(URL, PUBLICA, { auth: { persistSession: false } })
  const anonS = await anon.from("socios").select("id")
  const cobroAnon = await anon.rpc("cobrar", { p_socio: "00000000-0000-4000-8000-000000000000", p_plan: "00000000-0000-4000-8000-000000000000", p_monto: 1, p_medio: "efectivo" })
  chequeo("sin sesión ni siquiera se puede llamar a las funciones de dinero", !!cobroAnon.error && /permission denied/i.test(cobroAnon.error.message), cobroAnon.error?.message)
  chequeo("sin sesión no se ve nada", (anonS.data ?? []).length === 0)

  console.log("\nPanel de administración")
  const adminSb = await entrar("admin@molinete.test")
  chequeo("el administrador es reconocido como tal", (await adminSb.rpc("es_superadmin")).data === true)
  chequeo("el dueño de un gimnasio no es administrador", (await dueno.rpc("es_superadmin")).data === false)
  chequeo("recepción no es administrador", (await sofia.rpc("es_superadmin")).data === false)
  chequeo("sin sesión no es administrador", !(await anon.rpc("es_superadmin")).data)
  chequeo("nadie lee la lista de administradores desde la API", ((await dueno.from("plataforma_admins").select("user_id")).data ?? []).length === 0)
  const intento = await dueno.from("plataforma_admins").insert({ user_id: (await dueno.auth.getUser()).data.user!.id })
  chequeo("un usuario no puede nombrarse administrador", !!intento.error)
  const empl = await dueno.rpc("agregar_empleado_admin", { p_gym: "00000000-0000-4000-8000-000000000001", p_email: "x@ejemplo.com", p_nombre: "X" })
  chequeo("el dueño no puede crear empleados por la API", !!empl.error)
  const empA = await adminSb.rpc("agregar_empleado_admin", { p_gym: "00000000-0000-4000-8000-000000000001", p_email: "x@ejemplo.com", p_nombre: "X" })
  chequeo("ni el administrador con su sesión: solo con la clave secreta", !!empA.error)
  const gymsAdmin = await adminSb.from("gyms").select("id")
  chequeo("con su sesión el administrador no ve datos de gimnasios (el panel usa la clave del servidor)", (gymsAdmin.data ?? []).length === 0)

  console.log("\nIngreso con QR (público, sin sesión)")
  const gymDemo = { id: "00000000-0000-4000-8000-000000000001" }
  /** QR de la sede principal del gimnasio (cada sede tiene el suyo). */
  const tokenSede = async (cliente: SB, gymId?: string) => {
    let q = cliente.from("sedes").select("id, qr_token").order("created_at").limit(1)
    if (gymId) q = q.eq("gym_id", gymId)
    return (await q.single()).data!
  }
  const sedeDemo = await tokenSede(admin, gymDemo.id)
  const tokenQR = sedeDemo.qr_token
  const malo = await anon.rpc("qr_gimnasio", { p_token: "no-existe" })
  chequeo("un QR inválido no muestra ningún gimnasio", (malo.data ?? []).length === 0)
  chequeo("un anónimo no puede vincular sin pasar por el servidor", !!(await anon.rpc("qr_vincular", { p_token: tokenQR, p_dni: "40112908" })).error)
  const desconocido = await admin.rpc("qr_vincular", { p_token: tokenQR, p_dni: "11111111" })
  chequeo("un DNI inexistente no revela nada", (desconocido.data as { error?: string })?.error === "NO_ENCONTRADO")
  const juan = (await admin.from("socios").select("id").eq("dni", "40112908").single()).data!
  /** Código de alta que da recepción para que el socio elija su PIN (si ya tenía PIN, se lo restablece). */
  const codigoAlta = async (socioId: string) => (await sofia.rpc("socio_codigo_alta", { p_socio: socioId })).data as string
  await admin.from("asistencias").delete().eq("socio_id", juan.id).gte("fecha", new Date(Date.now() - 4 * 3600e3).toISOString())
  const antes = (await admin.from("asistencias").select("id", { count: "exact", head: true }).eq("socio_id", juan.id)).count ?? 0
  const vinc = (await admin.rpc("qr_vincular", { p_token: tokenQR, p_dni: "40.112.908" })).data as Record<string, unknown>
  const permitidas = ["ok", "dispositivo", "nombre", "plan_tipo", "vencimiento", "clases_restantes", "dias_gracia", "ya_registrado", "hora"]
  chequeo("con DNI válido registra el ingreso", vinc?.ok === true && vinc.ya_registrado === false)
  chequeo("solo devuelve nombre de pila y datos de la cuota", Object.keys(vinc ?? {}).every((k) => permitidas.includes(k)) && !String(vinc?.nombre).includes(" "))
  const otraVez = (await anon.rpc("qr_ingresar", { p_token: tokenQR, p_dispositivo: vinc.dispositivo as string })).data as Record<string, unknown>
  const despues = (await admin.from("asistencias").select("id", { count: "exact", head: true }).eq("socio_id", juan.id)).count ?? 0
  chequeo("el celular vinculado entra sin DNI", otraVez?.ok === true)
  chequeo("no cuenta dos veces dentro de las 3 horas", otraVez?.ya_registrado === true && despues === antes + 1, `${antes} → ${despues}`)
  const dispAnon = await anon.from("socio_dispositivos").select("token")
  chequeo("nadie puede listar los celulares vinculados", (dispAnon.data ?? []).length === 0)
  const interno = await anon.rpc("_qr_registrar" as never, {} as never)
  chequeo("la función interna no se puede llamar", !!interno.error)
  const gymOtro = await tokenSede(otro)
  if (gymOtro) {
    const cruzado = (await anon.rpc("qr_ingresar", { p_token: gymOtro.qr_token, p_dispositivo: vinc.dispositivo as string })).data as { error?: string }
    chequeo("un celular de un gimnasio no sirve en otro", cruzado?.error === "DISPOSITIVO_DESCONOCIDO")
  }
  await admin.from("qr_intentos_fallidos").delete().eq("gym_id", gymDemo.id)
  const vincularDesde = async (origen: string | undefined, dni: string) =>
    ((await admin.rpc("qr_vincular", { p_token: tokenQR, p_dni: dni, p_origen: origen })).data as { ok?: boolean; error?: string })
  for (let i = 0; i < 10; i++) await vincularDesde("ip-atacante", String(20000000 + i))
  chequeo("frena a quien prueba muchos DNIs desde la misma IP", (await vincularDesde("ip-atacante", "40112908"))?.error === "DEMASIADOS_INTENTOS")
  chequeo("los demás socios del gimnasio siguen entrando", (await vincularDesde("ip-socio", "40112908"))?.ok === true)
  for (let i = 10; i < 20; i++) await vincularDesde(undefined, String(20000000 + i))
  chequeo("sin IP conocida, frena por gimnasio como antes", (await vincularDesde(undefined, "40112908"))?.error === "DEMASIADOS_INTENTOS")
  await admin.from("qr_intentos_fallidos").delete().eq("gym_id", gymDemo.id)
  // Autoregistro del socio nuevo desde el QR
  const dnisPrueba = ["91000001", "91000002", "91000003", "91000004"]
  const limpiarAltas = async () => {
    const ids = ((await admin.from("socios").select("id").eq("gym_id", gymDemo.id).in("dni", dnisPrueba)).data ?? []).map((x) => x.id)
    if (ids.length) {
      await admin.from("asistencias").delete().in("socio_id", ids)
      await admin.from("auditoria").delete().eq("gym_id", gymDemo.id).eq("accion", "Se registró desde el QR")
      await admin.from("socios").delete().in("id", ids)
    }
    await admin.from("qr_altas").delete().eq("gym_id", gymDemo.id)
  }
  await limpiarAltas()
  const alta = async (dni: string, extra: Record<string, unknown> = {}) =>
    (
      await admin.rpc("qr_registrar_socio", {
        p_token: tokenQR, p_nombre: "prueba", p_apellido: "alta qr", p_dni: dni, p_telefono: "1123456789", p_email: "prueba@ejemplo.com", p_pin: "4821", p_origen: "ip-alta", ...extra,
      })
    ).data as { ok?: boolean; error?: string; dispositivo?: string }
  chequeo("un anónimo no puede registrarse sin pasar por el servidor", !!(await anon.rpc("qr_registrar_socio", { p_token: tokenQR, p_nombre: "a", p_apellido: "b", p_dni: "91000001", p_telefono: "1123456789", p_email: "a@b.co", p_pin: "1234" })).error)
  chequeo("con un DNI que ya es socio no crea ni vincula nada", (await alta("40112908"))?.error === "YA_REGISTRADO")
  chequeo("rechaza un email inválido", (await alta("91000001", { p_email: "no-es-email" }))?.error === "EMAIL_INVALIDO")
  const altaNueva = await alta("91000001")
  const filaNueva = (await admin.from("socios").select("id, nombre, plan_id, vencimiento, alta_qr_en").eq("gym_id", gymDemo.id).eq("dni", "91000001").single()).data
  chequeo("el socio nuevo se registra, entra y queda sin plan", altaNueva?.ok === true && !!filaNueva && filaNueva.plan_id === null && filaNueva.vencimiento === null && !!filaNueva.alta_qr_en)
  chequeo("queda con su PIN y su celular vinculado", !!filaNueva && !!(await admin.from("socio_pins").select("socio_id").eq("socio_id", filaNueva.id).maybeSingle()).data && ((await anon.rpc("qr_perfil", { p_token: tokenQR, p_dispositivo: altaNueva.dispositivo!, p_pin: "4821" })).data as { ok?: boolean })?.ok === true)
  await alta("91000002")
  await alta("91000003")
  chequeo("frena muchos registros desde la misma IP", (await alta("91000004"))?.error === "DEMASIADAS_ALTAS")
  await limpiarAltas()
  await admin.from("sedes").update({ qr_activo: false }).eq("gym_id", gymDemo.id)
  const pausado = (await anon.rpc("qr_ingresar", { p_token: tokenQR, p_dispositivo: vinc.dispositivo as string })).data as { error?: string }
  chequeo("con el QR pausado no registra", pausado?.error === "QR_INACTIVO")
  await admin.from("sedes").update({ qr_activo: true }).eq("gym_id", gymDemo.id)
  await anon.rpc("qr_desvincular", { p_dispositivo: vinc.dispositivo as string })
  const regen = await sofia.rpc("qr_regenerar")
  chequeo("recepción no puede regenerar el QR", !!regen.error)
  const nuevoQR = await dueno.rpc("qr_regenerar")
  const conViejo = (await anon.rpc("qr_gimnasio", { p_token: tokenQR })).data ?? []
  chequeo("el dueño genera un QR nuevo y el viejo deja de funcionar", !nuevoQR.error && conViejo.length === 0, nuevoQR.error?.message)

  console.log("\nPIN del socio (perfil desde el QR)")
  // Arranca limpio aunque una prueba manual haya dejado PIN, celulares o códigos de Juan.
  await admin.from("socio_pins").delete().eq("socio_id", juan.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)
  await admin.from("socio_codigos_alta").delete().eq("socio_id", juan.id)
  const tokenNuevo = nuevoQR.data as string
  const vinc2 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const arg = { p_token: tokenNuevo, p_dispositivo: vinc2.dispositivo }
  type Resp = Record<string, unknown> & { ok?: boolean; error?: string }
  const llamar = async (fn: string, extra: Record<string, unknown> = {}) => (await anon.rpc(fn as never, { ...arg, ...extra } as never)).data as unknown as Resp
  chequeo("al principio no tiene PIN", (await llamar("qr_perfil_estado")).tiene_pin === false)
  chequeo("sin PIN elegido no se puede entrar al perfil", (await llamar("qr_perfil", { p_pin: "1234" })).error === "SIN_PIN")
  chequeo("rechaza un PIN que no son 4 números", (await llamar("qr_pin_crear", { p_pin: "12a4", p_codigo: "000000" })).error === "PIN_INVALIDO")
  chequeo("sin código de recepción no se puede elegir el PIN (el DNI no alcanza)", (await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: "123456" })).error === "SIN_CODIGO")
  chequeo("sin sesión no se genera un código", !!(await anon.rpc("socio_codigo_alta", { p_socio: juan.id })).error)
  chequeo("el dueño de otro gimnasio no genera códigos para este socio", !!(await otro.rpc("socio_codigo_alta", { p_socio: juan.id })).error)
  const cod1 = await codigoAlta(juan.id)
  chequeo("recepción genera un código de 6 números", /^\d{6}$/.test(cod1 ?? ""))
  const codGuardado = (await admin.from("socio_codigos_alta").select("codigo_hash").eq("socio_id", juan.id).single()).data!.codigo_hash
  chequeo("el código se guarda cifrado", codGuardado !== cod1 && codGuardado.startsWith("$2"))
  const otroCod = cod1 === "111111" ? "222222" : "111111"
  chequeo("un código incorrecto no sirve", (await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: otroCod })).error === "CODIGO_INCORRECTO")
  for (let i = 0; i < 3; i++) await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: otroCod })
  chequeo("al quinto intento el código queda inutilizado", (await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: otroCod })).error === "CODIGO_BLOQUEADO")
  chequeo("y ni el correcto sirve después", (await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: cod1 })).error === "CODIGO_BLOQUEADO")
  const cod2 = await codigoAlta(juan.id)
  await admin.from("socio_codigos_alta").update({ vence: new Date(Date.now() - 60e3).toISOString() }).eq("socio_id", juan.id)
  chequeo("un código vencido no sirve", (await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: cod2 })).error === "SIN_CODIGO")
  const crea = await llamar("qr_pin_crear", { p_pin: "4821", p_codigo: await codigoAlta(juan.id) })
  chequeo("el socio elige su PIN y ve su perfil", crea.ok === true && typeof crea.nombre === "string")
  const perfilJson = JSON.stringify(crea)
  chequeo("el perfil no trae montos ni precios", !/monto|precio/i.test(perfilJson))
  const datosJuan = (await admin.from("socios").select("dni, telefono, email").eq("id", juan.id).single()).data!
  chequeo(
    "con su PIN ve sus propios DNI, teléfono y email completos",
    crea.dni === datosJuan.dni && (crea.telefono ?? null) === (datosJuan.telefono?.trim() || null) && (crea.email ?? null) === (datosJuan.email?.trim() || null),
  )
  chequeo("el código se usa una sola vez", ((await admin.from("socio_codigos_alta").select("socio_id").eq("socio_id", juan.id)).data ?? []).length === 0)
  chequeo("no se puede pisar un PIN ya elegido", (await llamar("qr_pin_crear", { p_pin: "9999", p_codigo: "000000" })).error === "YA_TIENE_PIN")
  const hash = (await admin.from("socio_pins").select("pin_hash").eq("socio_id", juan.id).single()).data!.pin_hash
  chequeo("el PIN se guarda cifrado", hash !== "4821" && hash.startsWith("$2"))
  const pinsAnon = await anon.from("socio_pins").select("pin_hash")
  chequeo("nadie puede leer la tabla de PIN", (pinsAnon.data ?? []).length === 0)
  chequeo("con el PIN correcto entra al perfil", (await llamar("qr_perfil", { p_pin: "4821" })).ok === true)
  const mal1 = await llamar("qr_perfil", { p_pin: "0000" })
  chequeo("un PIN incorrecto avisa cuántos intentos quedan", mal1.error === "PIN_INCORRECTO" && mal1.restantes === 4)
  for (let i = 0; i < 3; i++) await llamar("qr_perfil", { p_pin: "0000" })
  const quinto = await llamar("qr_perfil", { p_pin: "0000" })
  chequeo("al quinto intento fallido se bloquea", quinto.error === "BLOQUEADO")
  chequeo("bloqueado no entra ni con el PIN correcto", (await llamar("qr_perfil", { p_pin: "4821" })).error === "BLOQUEADO")
  if (gymOtro) {
    const cruce = (await anon.rpc("qr_perfil" as never, { p_token: gymOtro.qr_token, p_dispositivo: vinc2.dispositivo, p_pin: "4821" } as never)).data as unknown as Resp
    chequeo("un celular de otro gimnasio no abre el perfil", cruce?.error === "DISPOSITIVO_DESCONOCIDO")
  }
  chequeo("sin sesión no se puede restablecer un PIN", !!(await anon.rpc("socio_restablecer_pin", { p_socio: juan.id })).error)
  chequeo("el dueño de otro gimnasio no puede restablecerlo", !!(await otro.rpc("socio_restablecer_pin", { p_socio: juan.id })).error)
  chequeo("recepción ve si el socio tiene PIN", (await sofia.rpc("socio_tiene_pin", { p_socio: juan.id })).data === true)
  const reinicio = await sofia.rpc("socio_restablecer_pin", { p_socio: juan.id })
  chequeo("recepción restablece el PIN", !reinicio.error, reinicio.error?.message)
  chequeo("al restablecer, el celular del socio queda desvinculado", (await llamar("qr_perfil_estado")).error === "DISPOSITIVO_DESCONOCIDO")
  const quedan = await admin.from("socio_pins").select("socio_id").eq("socio_id", juan.id)
  chequeo("el PIN viejo se borró", (quedan.data ?? []).length === 0)

  console.log("\nRutinas")
  const dia = (n: string) => ({ nombre: n, ejercicios: [{ nombre: "Sentadilla", series: "4", repeticiones: "8-10", descanso: "90 s", nota: "" }] })
  const nueva = await sofia.rpc("guardar_rutina", { p_rutina: { nombre: "Rutina de prueba", descripcion: "", dias: [dia("Día A"), dia("Día B"), dia("Día C")] } })
  const rutinaId = nueva.data as string
  chequeo("recepción puede armar una rutina", !nueva.error && !!rutinaId, nueva.error?.message)
  const sinDias = await sofia.rpc("guardar_rutina", { p_rutina: { nombre: "Vacía", dias: [] } })
  chequeo("una rutina sin días se rechaza", !!sinDias.error && sinDias.error.message.includes("RUTINA_INVALIDA"))
  chequeo("el dueño del mismo gimnasio la ve", ((await dueno.from("rutinas").select("id").eq("id", rutinaId)).data ?? []).length === 1)
  chequeo("el dueño de otro gimnasio no la ve", ((await otro.from("rutinas").select("id").eq("id", rutinaId)).data ?? []).length === 0)
  const ajena = await otro.rpc("guardar_rutina", { p_rutina: { id: rutinaId, nombre: "Pisada", dias: [dia("X")] } })
  chequeo("el dueño de otro gimnasio no puede editarla", !!ajena.error)
  const ajenaAsig = await otro.rpc("asignar_rutina", { p_socio: juan.id, p_rutina: rutinaId })
  chequeo("ni asignarla a socios que no son suyos", !!ajenaAsig.error)
  chequeo("sin sesión no se pueden usar las funciones", !!(await anon.rpc("guardar_rutina", { p_rutina: { nombre: "x", dias: [dia("A")] } })).error)
  chequeo("sin sesión no se leen las tablas", ((await anon.from("rutina_ejercicios").select("id")).data ?? []).length === 0)
  const directa = await sofia.from("rutinas").insert({ gym_id: gymDemo.id, nombre: "Directa" })
  chequeo("no se puede escribir directo en la tabla", !!directa.error)
  const asig = await sofia.rpc("asignar_rutina", { p_socio: juan.id, p_rutina: rutinaId })
  chequeo("recepción asigna la rutina a un socio", !asig.error, asig.error?.message)

  // Perfil del socio: qué día le toca hoy por rotación de asistencias
  const vinc3 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const arg3 = { p_token: tokenNuevo, p_dispositivo: vinc3.dispositivo }
  const perfil3 = ((await anon.rpc("qr_pin_crear" as never, { ...arg3, p_pin: "4821", p_codigo: await codigoAlta(juan.id) } as never)).data as unknown) as { ok?: boolean; rutinas?: { id: string; hoy: number; dias: { nombre: string; ejercicios: unknown[] }[] }[] }
  chequeo("el perfil trae la rutina asignada con sus días", perfil3?.ok === true && perfil3.rutinas?.[0]?.id === rutinaId && perfil3.rutinas[0].dias.length === 3 && perfil3.rutinas[0].dias[0].ejercicios.length === 1)
  await admin.from("socio_rutinas").update({ asignada_en: new Date(Date.now() - 400 * 86400e3).toISOString() }).eq("socio_id", juan.id).eq("rutina_id", rutinaId)
  const fechas = ((await admin.from("asistencias").select("fecha").eq("socio_id", juan.id)).data ?? []).map((a) => a.fecha)
  const aDia = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso))
  const hoyAR = aDia(new Date().toISOString())
  const antesHoy = new Set(fechas.map(aDia).filter((d) => d < hoyAR)).size
  const perfil4 = ((await anon.rpc("qr_perfil" as never, { ...arg3, p_pin: "4821" } as never)).data as unknown) as { rutinas?: { hoy: number }[] }
  chequeo("«hoy te toca» rota por los días distintos en que vino", perfil4.rutinas?.[0]?.hoy === antesHoy % 3, `esperado ${antesHoy % 3}, recibido ${perfil4.rutinas?.[0]?.hoy}`)

  await sofia.rpc("archivar_rutina", { p_rutina: rutinaId, p_activo: false })
  const perfil5 = ((await anon.rpc("qr_perfil" as never, { ...arg3, p_pin: "4821" } as never)).data as unknown) as { rutinas?: unknown[] }
  chequeo("una rutina archivada deja de verse en el perfil", (perfil5.rutinas ?? []).length === 0)
  await sofia.rpc("archivar_rutina", { p_rutina: rutinaId, p_activo: true })
  const quitada = await sofia.rpc("quitar_rutina", { p_socio: juan.id, p_rutina: rutinaId })
  const perfil6 = ((await anon.rpc("qr_perfil" as never, { ...arg3, p_pin: "4821" } as never)).data as unknown) as { rutinas?: unknown[] }
  chequeo("al quitarla desaparece del perfil", !quitada.error && (perfil6.rutinas ?? []).length === 0)
  const copia = await sofia.rpc("duplicar_rutina", { p_rutina: rutinaId })
  const ejCopia = await admin.from("rutina_ejercicios").select("id, dia_id").in("dia_id", ((await admin.from("rutina_dias").select("id").eq("rutina_id", copia.data as string)).data ?? []).map((d) => d.id))
  chequeo("duplicar copia los días y ejercicios", !copia.error && (ejCopia.data ?? []).length === 3)

  // Limpieza de lo creado en este bloque
  await admin.from("rutinas").delete().eq("gym_id", gymDemo.id).in("id", [rutinaId, copia.data as string])
  await admin.from("socio_pins").delete().eq("socio_id", juan.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nEntrenamientos del socio")
  const vinc5 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const base5 = { p_token: tokenNuevo, p_dispositivo: vinc5.dispositivo }
  type R5 = Record<string, unknown> & { ok?: boolean; error?: string; records?: string[]; id?: string; repetido?: boolean; restantes?: number; series?: number }
  const llamar5 = async (fn: string, extra: Record<string, unknown> = {}) => (await anon.rpc(fn as never, { ...base5, ...extra } as never)).data as unknown as R5
  await llamar5("qr_pin_crear", { p_pin: "4821", p_codigo: await codigoAlta(juan.id) })
  const sesion = (cliente: string, press: [number, number][], sentadilla: [number, number][]) => ({
    cliente_id: cliente, rutina_nombre: "Rutina de prueba", dia_nombre: "Día A",
    ejercicios: [
      { nombre: "Press de banca", series: press.map(([peso, reps]) => ({ peso, reps })) },
      { nombre: "Sentadilla", series: sentadilla.map(([peso, reps]) => ({ peso, reps })) },
    ],
  })
  const uuid = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`

  chequeo("sin entrenamientos el historial viene vacío", Object.keys(((await llamar5("qr_entrenamiento_datos", { p_pin: "4821" })).ejercicios as object) ?? {}).length === 0)
  chequeo("con un PIN incorrecto no se puede guardar", (await llamar5("qr_entrenamiento_guardar", { p_pin: "0000", p_datos: sesion(uuid(1), [[60, 8]], [[80, 5]]) })).error === "PIN_INCORRECTO")
  chequeo("rechaza una sesión sin ejercicios", (await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: { cliente_id: uuid(1), ejercicios: [] } })).error === "DATOS_INVALIDOS")
  chequeo("rechaza pesos o repeticiones imposibles", (await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(1), [[-5, 8]], [[80, 5]]) })).error === "DATOS_INVALIDOS")
  chequeo("rechaza una serie vacía", (await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: { cliente_id: uuid(1), ejercicios: [{ nombre: "X", series: [{}] }] } })).error === "DATOS_INVALIDOS")

  const s1 = await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(1), [[60, 8], [60, 8], [55, 10]], [[80, 5]]) })
  chequeo("guarda el primer entrenamiento", s1.ok === true && s1.series === 4, JSON.stringify(s1))
  chequeo("la primera vez no cuenta como récord", (s1.records ?? []).length === 0)
  const s1b = await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(1), [[60, 8], [60, 8], [55, 10]], [[80, 5]]) })
  const cuenta = Number(((await admin.from("entrenamientos").select("id", { count: "exact", head: true }).eq("socio_id", juan.id)).count) ?? 0)
  chequeo("reenviar el mismo entrenamiento no lo duplica", s1b.repetido === true && s1b.id === s1.id && cuenta === 1, `${cuenta} sesiones`)

  const hist = (await llamar5("qr_entrenamiento_datos", { p_pin: "4821" })).ejercicios as Record<string, { series: { peso: number; reps: number }[]; mejor_e1rm: number }>
  chequeo("el historial devuelve la última vez y la mejor marca", hist["press de banca"]?.series.length === 3 && Math.abs(hist["press de banca"].mejor_e1rm - 76) < 0.01, JSON.stringify(hist["press de banca"]))

  const s2 = await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(2), [[62.5, 8]], [[80, 4]]) })
  chequeo("superar la marca anterior da récord (solo en ese ejercicio)", JSON.stringify(s2.records) === JSON.stringify(["Press de banca"]), JSON.stringify(s2.records))
  const s3 = await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(3), [[50, 8]], [[70, 5]]) })
  chequeo("una sesión más liviana no marca récord", s3.ok === true && (s3.records ?? []).length === 0)
  const marcados = Number(((await admin.from("entrenamiento_series").select("id", { count: "exact", head: true }).eq("socio_id", juan.id).eq("es_record", true)).count) ?? 0)
  chequeo("solo la mejor serie del ejercicio queda marcada", marcados === 1, `${marcados} marcadas`)

  const perfil7 = ((await llamar5("qr_perfil", { p_pin: "4821" })) as unknown) as { entrenamientos?: unknown[]; entrenamientos_30?: number }
  chequeo("el perfil muestra los últimos entrenamientos", (perfil7.entrenamientos ?? []).length === 3 && perfil7.entrenamientos_30 === 3)

  const musc = (await llamar5("qr_series_por_ejercicio", { p_pin: "4821", p_dias: 30 })) as unknown as { ok?: boolean; ejercicios?: { nombre: string; series: number }[] }
  chequeo("«Músculos» devuelve las series por ejercicio de sus entrenamientos", musc.ok === true && (musc.ejercicios ?? []).reduce((t, e) => t + e.series, 0) === 8 && (musc.ejercicios ?? []).find((e) => e.nombre === "Press de banca")?.series === 5, JSON.stringify(musc.ejercicios))
  chequeo("con un PIN incorrecto no se puede ver", ((await llamar5("qr_series_por_ejercicio", { p_pin: "0000", p_dias: 30 })).error ?? "") === "PIN_INCORRECTO")
  const periodoMin = (await llamar5("qr_series_por_ejercicio", { p_pin: "4821", p_dias: 0 })) as unknown as { dias?: number }
  chequeo("el período se acota a un rango razonable", periodoMin.dias === 1)
  chequeo("sin sesión de socio no se puede llamar", !!(await anon.rpc("qr_series_por_ejercicio" as never, { p_token: "x", p_dispositivo: uuid(5), p_pin: "4821", p_dias: 30 } as never)).data && ((await anon.rpc("qr_series_por_ejercicio" as never, { p_token: "x", p_dispositivo: uuid(5), p_pin: "4821", p_dias: 30 } as never)).data as unknown as { ok?: boolean }).ok !== true)

  if (gymOtro) {
    const cruce5 = (await anon.rpc("qr_entrenamiento_guardar" as never, { p_token: gymOtro.qr_token, p_dispositivo: vinc5.dispositivo, p_pin: "4821", p_datos: sesion(uuid(9), [[60, 8]], [[80, 5]]) } as never)).data as unknown as R5
    chequeo("un celular de otro gimnasio no puede guardar", cruce5?.error === "DISPOSITIVO_DESCONOCIDO")
  }
  chequeo("sin sesión no se leen los entrenamientos", ((await anon.from("entrenamiento_series").select("id")).data ?? []).length === 0 && ((await anon.from("entrenamientos").select("id")).data ?? []).length === 0)
  for (let i = 0; i < 5; i++) await llamar5("qr_entrenamiento_guardar", { p_pin: "9999", p_datos: sesion(uuid(20 + i), [[60, 8]], [[80, 5]]) })
  chequeo("guardar con PIN incorrecto repetido bloquea (mismo freno que el perfil)", (await llamar5("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: sesion(uuid(30), [[60, 8]], [[80, 5]]) })).error === "BLOQUEADO")

  await admin.from("entrenamientos").delete().eq("socio_id", juan.id)
  await admin.from("socio_pins").delete().eq("socio_id", juan.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nProgreso de entrenamientos")
  const vinc6 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const base6 = { p_token: tokenNuevo, p_dispositivo: vinc6.dispositivo }
  type R6 = Record<string, unknown> & { ok?: boolean; error?: string; racha_semanas?: number; ejercicios?: { nombre: string; puntos: { fecha: string; peso: number; e1rm: number }[] }[] }
  const llamar6 = async (fn: string, extra: Record<string, unknown> = {}) => (await anon.rpc(fn as never, { ...base6, ...extra } as never)).data as unknown as R6
  await llamar6("qr_pin_crear", { p_pin: "4821", p_codigo: await codigoAlta(juan.id) })
  const ses6 = (cliente: string, peso: number) => ({
    cliente_id: cliente, rutina_nombre: "Rutina de prueba", dia_nombre: "Día A",
    ejercicios: [{ nombre: "Press de banca", series: [{ peso, reps: 8 }] }, { nombre: "Remo", series: [{ peso: 40, reps: 10 }] }],
  })
  const id6 = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`
  for (const [n, peso] of [[1, 60], [2, 62.5], [3, 50]] as [number, number][]) await llamar6("qr_entrenamiento_guardar", { p_pin: "4821", p_datos: ses6(id6(n), peso) })

  chequeo("el progreso exige el PIN", (await llamar6("qr_progreso", { p_pin: "0000" })).error === "PIN_INCORRECTO")
  const prog = await llamar6("qr_progreso", { p_pin: "4821" })
  const press = prog.ejercicios?.find((e) => e.nombre === "Press de banca")
  chequeo("el progreso trae un punto por sesión, en orden", prog.ok === true && press?.puntos.length === 3, JSON.stringify(press?.puntos.map((q) => q.e1rm)))
  chequeo("cada punto trae el mejor peso y el 1RM estimado", !!press && Math.abs(press.puntos[1].e1rm - 79.17) < 0.01 && press.puntos[1].peso === 62.5)
  chequeo("incluye todos los ejercicios entrenados", (prog.ejercicios ?? []).length === 2)
  const otroDisp = (await anon.rpc("qr_progreso" as never, { p_token: gymOtro?.qr_token ?? "x", p_dispositivo: vinc6.dispositivo, p_pin: "4821" } as never)).data as unknown as R6
  chequeo("un celular de otro gimnasio no ve el progreso", !!gymOtro && otroDisp?.error === "DISPOSITIVO_DESCONOCIDO")

  // Racha semanal: se contrasta con un cálculo independiente en JS
  const aDiaAR = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso))
  const lunesDe = (dia: string) => { const d = new Date(dia + "T00:00:00Z"); const dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow); return d.getTime() }
  const semanasConAsistencia = new Set(((await admin.from("asistencias").select("fecha").eq("socio_id", juan.id)).data ?? []).map((a) => lunesDe(aDiaAR(a.fecha))))
  let semana = lunesDe(aDiaAR(new Date().toISOString()))
  if (!semanasConAsistencia.has(semana)) semana -= 7 * 86400e3
  let esperada = 0
  while (semanasConAsistencia.has(semana)) { esperada++; semana -= 7 * 86400e3 }
  const perfil8 = await llamar6("qr_perfil", { p_pin: "4821" })
  chequeo("la racha semanal del perfil coincide con el cálculo independiente", perfil8.racha_semanas === esperada, `esperada ${esperada}, recibida ${perfil8.racha_semanas}`)

  // El personal lee los entrenamientos de su gimnasio (ficha del socio), pero no los escribe
  chequeo("recepción lee los entrenamientos de su gimnasio", ((await sofia.from("entrenamientos").select("id").eq("socio_id", juan.id)).data ?? []).length === 3)
  chequeo("el dueño lee las series de sus socios", ((await dueno.from("entrenamiento_series").select("id").eq("socio_id", juan.id)).data ?? []).length === 6)
  chequeo("el dueño de otro gimnasio no ve nada", ((await otro.from("entrenamientos").select("id")).data ?? []).length === 0 && ((await otro.from("entrenamiento_series").select("id")).data ?? []).length === 0)
  chequeo("el personal no puede crear entrenamientos a mano", !!(await sofia.from("entrenamientos").insert({ gym_id: gymDemo.id, socio_id: juan.id, cliente_id: id6(99) })).error)
  const mod = await sofia.from("entrenamiento_series").update({ peso: 999 }).eq("socio_id", juan.id).select()
  chequeo("ni modificar las series", !!mod.error || (mod.data ?? []).length === 0)
  const bor = await dueno.from("entrenamientos").delete().eq("socio_id", juan.id).select()
  chequeo("ni borrarlas", !!bor.error || (bor.data ?? []).length === 0)

  await admin.from("entrenamientos").delete().eq("socio_id", juan.id)
  await admin.from("socio_pins").delete().eq("socio_id", juan.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nAvisos de cuota por WhatsApp")
  const aviso = await sofia.rpc("registrar_aviso", { p_socio: juan.id, p_tipo: "vencida" })
  chequeo("recepción registra un aviso", !aviso.error, aviso.error?.message)
  chequeo("el aviso queda en la auditoría", ((await admin.from("auditoria").select("id").eq("gym_id", gymDemo.id).eq("accion", "Avisó por WhatsApp")).data ?? []).length >= 1)
  chequeo("un tipo de aviso inválido se rechaza", !!(await sofia.rpc("registrar_aviso", { p_socio: juan.id, p_tipo: "otro" })).error)
  chequeo("el dueño de otro gimnasio no puede avisar a socios ajenos", !!(await otro.rpc("registrar_aviso", { p_socio: juan.id, p_tipo: "vencida" })).error)
  chequeo("sin sesión no se registran avisos", !!(await anon.rpc("registrar_aviso", { p_socio: juan.id, p_tipo: "vencida" })).error)
  chequeo("el personal lee los avisos de su gimnasio", ((await sofia.from("recordatorios").select("id").eq("socio_id", juan.id)).data ?? []).length === 1)
  chequeo("otro gimnasio y sin sesión no los ven", ((await otro.from("recordatorios").select("id")).data ?? []).length === 0 && ((await anon.from("recordatorios").select("id")).data ?? []).length === 0)
  chequeo("no se pueden escribir avisos a mano", !!(await sofia.from("recordatorios").insert({ gym_id: gymDemo.id, socio_id: juan.id, tipo: "vencida" })).error)
  const mensajeRecep = await sofia.from("gyms").update({ msg_vencida: "Hackeado" }).eq("id", gymDemo.id).select()
  chequeo("recepción no puede cambiar los mensajes del gimnasio", !!mensajeRecep.error || (mensajeRecep.data ?? []).length === 0)
  const mensajeDueno = await dueno.from("gyms").update({ msg_por_vencer: "Hola {nombre}, tu cuota {cuando}." }).eq("id", gymDemo.id).select("msg_por_vencer")
  chequeo("el dueño guarda sus mensajes", !mensajeDueno.error && mensajeDueno.data?.[0]?.msg_por_vencer === "Hola {nombre}, tu cuota {cuando}.")
  await admin.from("gyms").update({ msg_por_vencer: null, msg_vencida: null }).eq("id", gymDemo.id)
  await admin.from("recordatorios").delete().eq("gym_id", gymDemo.id)

  console.log("\nSocios en riesgo")
  const frec = await sofia.rpc("frecuencia_socios")
  chequeo("recepción ve la frecuencia de su gimnasio", !frec.error && (frec.data ?? []).length > 0, frec.error?.message)
  const frecOtro = await otro.rpc("frecuencia_socios")
  chequeo("otro gimnasio no ve la frecuencia de socios ajenos", !frecOtro.error && !(frecOtro.data ?? []).some((f) => f.socio_id === juan.id))
  chequeo("sin sesión no se ve la frecuencia", !!(await anon.rpc("frecuencia_socios")).error)
  const contacto = await sofia.rpc("registrar_contacto_riesgo", { p_socio: juan.id, p_canal: "otro" })
  chequeo("recepción registra un contacto", !contacto.error, contacto.error?.message)
  const filaContacto = (await admin.from("recordatorios").select("tipo, canal").eq("socio_id", juan.id)).data ?? []
  chequeo("queda como contacto por riesgo", filaContacto.length === 1 && filaContacto[0].tipo === "riesgo" && filaContacto[0].canal === "otro")
  chequeo("un canal inválido se rechaza", !!(await sofia.rpc("registrar_contacto_riesgo", { p_socio: juan.id, p_canal: "email" })).error)
  chequeo("otro gimnasio no registra contactos de socios ajenos", !!(await otro.rpc("registrar_contacto_riesgo", { p_socio: juan.id, p_canal: "otro" })).error)
  chequeo("sin sesión no se registran contactos", !!(await anon.rpc("registrar_contacto_riesgo", { p_socio: juan.id, p_canal: "otro" })).error)
  await admin.from("recordatorios").delete().eq("gym_id", gymDemo.id)

  console.log("\nCongelar la cuota")
  {
    const orig = (await admin.from("socios").select("vencimiento, ultima_asistencia, activo").eq("id", juan.id).single()).data!
    const diaAR = (mas = 0) => new Date(Date.now() + mas * 86400e3).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })
    const venceBase = diaAR(10)
    await admin.from("socios").update({ vencimiento: venceBase, activo: true }).eq("id", juan.id)
    const vence = async () => (await admin.from("socios").select("vencimiento, congelado_desde, congelado_hasta").eq("id", juan.id).single()).data!
    const cong = await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(0), p_dias: 5, p_motivo: "Viaje" })
    const v1 = await vence()
    chequeo("recepción congela la cuota 5 días", !cong.error && v1.vencimiento === diaAR(15) && v1.congelado_desde === diaAR(0) && v1.congelado_hasta === diaAR(4), cong.error?.message)
    chequeo("no se puede congelar dos veces a la vez", !!(await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(0), p_dias: 3, p_motivo: "" })).error)
    chequeo("el personal ve el congelamiento", ((await sofia.from("congelamientos").select("id").eq("socio_id", juan.id)).data ?? []).length === 1)
    chequeo("otro gimnasio no lo ve", ((await otro.from("congelamientos").select("id")).data ?? []).length === 0)
    const aMano = await dueno.from("socios").update({ congelado_hasta: diaAR(60) }).eq("id", juan.id).select("id")
    chequeo("ni el dueño cambia el congelamiento a mano", !!aMano.error)
    const sede = (await admin.from("sedes").select("id").eq("gym_id", gymDemo.id).limit(1).single()).data!
    const asis = (await admin.from("asistencias").insert({ gym_id: gymDemo.id, socio_id: juan.id, sede_id: sede.id, origen: "recepcion" }).select("id").single()).data!
    const v2 = await vence()
    chequeo("si viene durante el congelamiento, se termina solo y devuelve los días", v2.vencimiento === venceBase && v2.congelado_hasta === null)
    await admin.from("asistencias").delete().eq("id", asis.id)
    const prog = await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(3), p_dias: 7, p_motivo: "" })
    chequeo("se puede programar para más adelante", !prog.error && (await vence()).vencimiento === diaAR(17), prog.error?.message)
    const canc = await sofia.rpc("terminar_congelamiento", { p_socio: juan.id })
    chequeo("cancelarlo antes de que empiece devuelve todo", !canc.error && (await vence()).vencimiento === venceBase, canc.error?.message)
    chequeo("no se congela más de 90 días", !!(await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(0), p_dias: 91, p_motivo: "" })).error)
    chequeo("no se congela desde una fecha pasada", !!(await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(-1), p_dias: 5, p_motivo: "" })).error)
    chequeo("no se congela una cuota vencida", !!(await sofia.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(12), p_dias: 5, p_motivo: "" })).error)
    chequeo("otro gimnasio no congela socios ajenos", !!(await otro.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(0), p_dias: 5, p_motivo: "" })).error)
    chequeo("sin sesión no se congela", !!(await anon.rpc("congelar_cuota", { p_socio: juan.id, p_desde: diaAR(0), p_dias: 5, p_motivo: "" })).error)
    chequeo("sin sesión no se termina un congelamiento", !!(await anon.rpc("terminar_congelamiento", { p_socio: juan.id })).error)
    await admin.from("congelamientos").delete().eq("socio_id", juan.id)
    await admin.from("socios").update({ vencimiento: orig.vencimiento, ultima_asistencia: orig.ultima_asistencia, activo: orig.activo, congelado_desde: null, congelado_hasta: null }).eq("id", juan.id)
  }

  console.log("\nTareas del equipo")
  {
    const sofiaId = (await sofia.auth.getUser()).data.user!.id
    const duenoUid = (await dueno.auth.getUser()).data.user!.id
    const otroUid = (await otro.auth.getUser()).data.user!.id
    const t1 = await sofia.from("tareas").insert({ gym_id: gymDemo.id, texto: "Llamar a Juan", socio_id: juan.id, asignada_a: duenoUid }).select("id, creada_por").single()
    chequeo("recepción anota una tarea", !t1.error && t1.data?.creada_por === sofiaId, t1.error?.message)
    chequeo("no se anota a nombre de otro", !!(await sofia.from("tareas").insert({ gym_id: gymDemo.id, texto: "Trucha", creada_por: duenoUid })).error)
    chequeo("no se asigna a alguien de otro gimnasio", !!(await sofia.from("tareas").insert({ gym_id: gymDemo.id, texto: "X", asignada_a: otroUid })).error)
    const socioAjeno = (await otro.from("socios").select("id").limit(1).maybeSingle()).data
    if (socioAjeno) chequeo("no se ata a un socio de otro gimnasio", !!(await sofia.from("tareas").insert({ gym_id: gymDemo.id, texto: "X", socio_id: socioAjeno.id })).error)
    chequeo("otro gimnasio no la ve", ((await otro.from("tareas").select("id").eq("id", t1.data!.id)).data ?? []).length === 0)
    chequeo("sin sesión no se ve", ((await anon.from("tareas").select("id")).data ?? []).length === 0)
    const hecha = await dueno.from("tareas").update({ hecha_en: "2000-01-01T00:00:00Z", creada_por: duenoUid }).eq("id", t1.data!.id).select("hecha_en, hecha_por, creada_por").single()
    chequeo("el dueño la marca hecha y queda quién y cuándo (sin poder cambiar quién la anotó)", !hecha.error && hecha.data?.hecha_por === duenoUid && hecha.data?.creada_por === sofiaId && !!hecha.data?.hecha_en && !hecha.data.hecha_en.startsWith("2000"), hecha.error?.message)
    const t2 = (await dueno.from("tareas").insert({ gym_id: gymDemo.id, texto: "Del dueño" }).select("id").single()).data!
    const borraAjena = await sofia.from("tareas").delete().eq("id", t2.id).select("id")
    chequeo("recepción no borra tareas de otro", (borraAjena.data ?? []).length === 0)
    const borraDueno = await dueno.from("tareas").delete().eq("id", t1.data!.id).select("id")
    chequeo("el dueño borra cualquiera", (borraDueno.data ?? []).length === 1)
    await admin.from("tareas").delete().eq("gym_id", gymDemo.id)
  }

  console.log("\nMensajes a socios")
  {
    const activo = (await dueno.from("socios").select("id").eq("activo", true).is("anonimizado_en", null).limit(1).single()).data!
    const socioAjeno = (await otro.from("socios").select("id").limit(1).maybeSingle()).data
    const args = (socios: string[], extra: Record<string, unknown> = {}) => ({
      p_titulo: "Prueba",
      p_cuerpo: "Texto de prueba",
      p_publico: "activos",
      p_plan: null as unknown as string,
      p_push: false,
      p_email: true,
      p_socios: socios,
      ...extra,
    })
    chequeo("recepción no manda mensajes", !!(await sofia.rpc("enviar_mensaje", args([activo.id]))).error)
    chequeo("sin sesión no se mandan", !!(await anon.rpc("enviar_mensaje", args([activo.id]))).error)
    chequeo("un público inconsistente se rechaza", !!(await dueno.rpc("enviar_mensaje", args([activo.id], { p_publico: "plan" }))).error)
    const m = await dueno.rpc("enviar_mensaje", args(socioAjeno ? [activo.id, socioAjeno.id] : [activo.id]))
    const res = m.data as { id: string; destinatarios: number } | null
    chequeo("el dueño lo manda y los socios de otro gimnasio quedan afuera", !m.error && res?.destinatarios === 1, m.error?.message)
    if (res) {
      chequeo("no se escriben mensajes sin la función", !!(await dueno.from("mensajes").insert({ gym_id: gymDemo.id, titulo: "X", cuerpo: "X", publico: "activos", usuario_id: (await dueno.auth.getUser()).data.user!.id })).error)
      chequeo("ni se cambian sus contadores", ((await dueno.from("mensajes").update({ enviados_email: 999 }).eq("id", res.id).select("id")).data ?? []).length === 0)
      chequeo("ni se agregan destinatarios a mano", !!(await dueno.from("mensajes_destinatarios").insert({ mensaje_id: res.id, socio_id: activo.id, gym_id: gymDemo.id })).error)
      chequeo("otro gimnasio no lo ve", ((await otro.from("mensajes").select("id").eq("id", res.id)).data ?? []).length === 0)
      chequeo("sin sesión no se ve el mensaje ni sus destinatarios", ((await anon.from("mensajes").select("id")).data ?? []).length === 0 && ((await anon.from("mensajes_destinatarios").select("socio_id")).data ?? []).length === 0)
      const qr = await anon.rpc("qr_mensajes", { p_token: "token-falso", p_dispositivo: crypto.randomUUID(), p_pin: "0000" })
      chequeo("la app del socio no los lee sin un celular vinculado", (qr.data as { ok?: boolean } | null)?.ok !== true)
      chequeo("recepción no lo borra", ((await sofia.from("mensajes").delete().eq("id", res.id).select("id")).data ?? []).length === 0)
      chequeo("el dueño lo borra", ((await dueno.from("mensajes").delete().eq("id", res.id).select("id")).data ?? []).length === 1)
    }
  }

  console.log("\nVideos de técnica y biblioteca de ejercicios")
  const conVideo = (video: string) => ({ nombre: "Rutina con video", descripcion: "", dias: [{ nombre: "Día A", ejercicios: [{ nombre: "Sentadilla", series: "4", repeticiones: "8", descanso: "90 s", nota: "", video }] }] })
  const malos = ["http://www.youtube.com/watch?v=abc123", "https://evil.com/watch?v=abc", "javascript:alert(1)", "https://youtube.com.evil.com/watch?v=1", "https://www.youtube.com/watch?v=a b", "https://www.instagram.com/p/abc/"]
  let rechazados = 0
  for (const v of malos) if ((await sofia.rpc("guardar_rutina", { p_rutina: conVideo(v) })).error) rechazados++
  chequeo("solo se aceptan videos https de YouTube o Vimeo", rechazados === malos.length, `${rechazados} de ${malos.length} rechazados`)
  const buenos = ["https://www.youtube.com/watch?v=abc123", "https://youtu.be/abc123", "https://www.youtube.com/shorts/abc123", "https://vimeo.com/123456", ""]
  let aceptados = 0
  const idsVid: string[] = []
  for (const v of buenos) { const r = await sofia.rpc("guardar_rutina", { p_rutina: conVideo(v) }); if (!r.error) { aceptados++; idsVid.push(r.data as string) } }
  chequeo("acepta YouTube, Vimeo y también sin video", aceptados === buenos.length, `${aceptados} de ${buenos.length}`)
  const conV = await admin.from("rutina_ejercicios").select("video_url").in("dia_id", ((await admin.from("rutina_dias").select("id").eq("rutina_id", idsVid[0])).data ?? []).map((d) => d.id))
  chequeo("el video queda guardado en el ejercicio", conV.data?.[0]?.video_url === "https://www.youtube.com/watch?v=abc123")
  const dup = await sofia.rpc("duplicar_rutina", { p_rutina: idsVid[0] })
  const vDup = await admin.from("rutina_ejercicios").select("video_url").in("dia_id", ((await admin.from("rutina_dias").select("id").eq("rutina_id", dup.data as string)).data ?? []).map((d) => d.id))
  chequeo("duplicar la rutina copia el video", !dup.error && vDup.data?.[0]?.video_url === "https://www.youtube.com/watch?v=abc123")
  const mano = await admin.from("rutina_ejercicios").update({ video_url: "https://evil.com/x" }).eq("video_url", "https://www.youtube.com/watch?v=abc123")
  chequeo("ni siquiera con acceso directo se guarda un video de otro sitio (restricción en la tabla)", !!mano.error)

  // El perfil del socio trae el video del ejercicio
  await sofia.rpc("asignar_rutina", { p_socio: juan.id, p_rutina: idsVid[0] })
  const vinc9 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const base9 = { p_token: tokenNuevo, p_dispositivo: vinc9.dispositivo }
  await anon.rpc("qr_pin_crear" as never, { ...base9, p_pin: "4821", p_codigo: await codigoAlta(juan.id) } as never)
  const perfil9 = ((await anon.rpc("qr_perfil" as never, { ...base9, p_pin: "4821" } as never)).data as unknown) as { rutinas?: { dias: { ejercicios: { video: string }[] }[] }[] }
  chequeo("el perfil del socio incluye el video de cada ejercicio", perfil9.rutinas?.[0]?.dias[0]?.ejercicios[0]?.video === "https://www.youtube.com/watch?v=abc123")

  console.log("\nCumpleaños")
  {
    const hoyGym = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date())
    const nac = `${Number(hoyGym.slice(0, 4)) - 30}${hoyGym.slice(4)}`
    const otroDia = `1990-${hoyGym.slice(5, 7) === "06" ? "07" : "06"}-15`
    const perfilCumple = async () => ((await anon.rpc("qr_perfil" as never, { ...base9, p_pin: "4821" } as never)).data as unknown as { cumple_hoy?: boolean })?.cumple_hoy
    const carga = await sofia.from("socios").update({ fecha_nacimiento: nac }).eq("id", juan.id).select("fecha_nacimiento").single()
    chequeo("recepción carga la fecha de nacimiento", !carga.error && carga.data?.fecha_nacimiento === nac, carga.error?.message)
    chequeo("la app del socio sabe que hoy es su cumpleaños", (await perfilCumple()) === true)
    await sofia.from("socios").update({ fecha_nacimiento: otroDia }).eq("id", juan.id)
    chequeo("y otro día no", (await perfilCumple()) === false)
    chequeo("no se acepta una fecha futura", !!(await sofia.from("socios").update({ fecha_nacimiento: "2999-01-01" }).eq("id", juan.id)).error)
    chequeo("ni una anterior a 1900", !!(await sofia.from("socios").update({ fecha_nacimiento: "1850-01-01" }).eq("id", juan.id)).error)
    chequeo("otro gimnasio no la ve", ((await otro.from("socios").select("fecha_nacimiento").eq("id", juan.id)).data ?? []).length === 0)
    await admin.from("socios").update({ fecha_nacimiento: null }).eq("id", juan.id)
  }

  console.log("\nMi progreso (app del socio)")
  {
    type RP = { ok?: boolean; error?: string; visitas?: number; mejor_racha_semanas?: number; entrenamientos?: number }
    const prog = (await anon.rpc("qr_mi_progreso", { ...base9, p_pin: "4821" })).data as unknown as RP
    const visitasReales = (await admin.from("asistencias").select("id", { count: "exact", head: true }).eq("socio_id", juan.id)).count ?? -1
    chequeo("el socio ve sus totales con su PIN", prog?.ok === true && prog.visitas === visitasReales, JSON.stringify(prog))
    const racha = ((await anon.rpc("qr_perfil" as never, { ...base9, p_pin: "4821" } as never)).data as unknown as { racha_semanas?: number })?.racha_semanas ?? 0
    chequeo("la mejor racha nunca es menor que la actual", (prog?.mejor_racha_semanas ?? -1) >= racha)
    chequeo("con otro PIN no", ((await anon.rpc("qr_mi_progreso", { ...base9, p_pin: "0000" })).data as unknown as RP)?.ok !== true)
    chequeo("sin celular vinculado no", ((await anon.rpc("qr_mi_progreso", { ...base9, p_dispositivo: crypto.randomUUID(), p_pin: "4821" })).data as unknown as RP)?.ok !== true)
  }

  console.log("\nMediciones corporales")
  {
    await admin.from("mediciones").delete().eq("socio_id", juan.id)
    const duenoId = (await dueno.auth.getUser()).data.user!.id
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date())
    const base = { gym_id: gymDemo.id, socio_id: juan.id, fecha: hoy }
    const m1 = await sofia.from("mediciones").insert({ ...base, peso: 80.5, grasa: 18, cargada_por: sofiaId }).select("id").single()
    chequeo("recepción carga una medición", !m1.error, m1.error?.message)
    chequeo("no puede cargarla a nombre de otro", !!(await sofia.from("mediciones").insert({ ...base, peso: 80, cargada_por: duenoId })).error)
    chequeo("ni como si la hubiera cargado el socio", !!(await sofia.from("mediciones").insert({ ...base, peso: 80, cargada_por: sofiaId, origen: "socio" })).error)
    chequeo("rechaza valores fuera de rango", !!(await sofia.from("mediciones").insert({ ...base, peso: 900, cargada_por: sofiaId })).error)
    chequeo("ni una medición vacía", !!(await sofia.from("mediciones").insert({ ...base, cargada_por: sofiaId })).error)
    chequeo("otro gimnasio no la ve", ((await otro.from("mediciones").select("id").eq("socio_id", juan.id)).data ?? []).length === 0)
    chequeo("ni puede cargarle mediciones a un socio ajeno", !!(await otro.from("mediciones").insert({ ...base, peso: 70, cargada_por: (await otro.auth.getUser()).data.user!.id })).error)
    chequeo("sin sesión no se lee nada", ((await anon.from("mediciones").select("id")).data ?? []).length === 0)
    const m2 = (await dueno.from("mediciones").insert({ ...base, cintura: 85, cargada_por: duenoId }).select("id").single()).data!
    const borraAjena = await sofia.from("mediciones").delete().eq("id", m2.id).select()
    chequeo("recepción no borra la medición que cargó otro", (borraAjena.data ?? []).length === 0)
    chequeo("el dueño sí puede borrar cualquiera", ((await dueno.from("mediciones").delete().eq("id", m1.data!.id).select()).data ?? []).length === 1)

    type RM = { ok?: boolean; error?: string; id?: string; mediciones?: { id: string; origen: string; peso: number | null }[] }
    const pin = { ...base9, p_pin: "4821" }
    const g = (await anon.rpc("qr_medicion_guardar", { ...pin, p_datos: { peso: 79.2, notas: "en ayunas" } })).data as unknown as RM
    chequeo("el socio carga su medición desde la app", g?.ok === true && !!g.id, JSON.stringify(g))
    const lista = (await anon.rpc("qr_mediciones", pin)).data as unknown as RM
    chequeo("y ve las suyas y las del gimnasio", lista?.ok === true && lista.mediciones?.some((m) => m.id === g.id && m.origen === "socio") === true && lista.mediciones?.some((m) => m.id === m2.id) === true)
    chequeo("con otro PIN no", ((await anon.rpc("qr_mediciones", { ...base9, p_pin: "0000" })).data as unknown as RM)?.ok !== true && ((await anon.rpc("qr_medicion_guardar", { ...base9, p_pin: "0000", p_datos: { peso: 70 } })).data as unknown as RM)?.ok !== true)
    chequeo("valores fuera de rango no se guardan", ((await anon.rpc("qr_medicion_guardar", { ...pin, p_datos: { peso: 5 } })).data as unknown as RM)?.error === "MEDICION_INVALIDA")
    chequeo("ni texto en lugar de números", ((await anon.rpc("qr_medicion_guardar", { ...pin, p_datos: { peso: "mucho" } })).data as unknown as RM)?.error === "MEDICION_INVALIDA")
    chequeo("el socio no borra la que cargó el gimnasio", ((await anon.rpc("qr_medicion_borrar", { ...pin, p_id: m2.id })).data as unknown as RM)?.error === "MEDICION_INEXISTENTE")
    chequeo("pero sí la suya", ((await anon.rpc("qr_medicion_borrar", { ...pin, p_id: g.id! })).data as unknown as RM)?.ok === true)
    for (let i = 0; i < 10; i++) await anon.rpc("qr_medicion_guardar", { ...pin, p_datos: { peso: 79 } })
    chequeo("tope de 10 por día desde la app", ((await anon.rpc("qr_medicion_guardar", { ...pin, p_datos: { peso: 79 } })).data as unknown as RM)?.error === "MEDICION_LIMITE")
    chequeo("no se escribe directo en la tabla sin sesión", !!(await anon.from("mediciones").insert({ ...base, peso: 70 })).error)
    await admin.from("mediciones").delete().eq("socio_id", juan.id)
  }

  console.log("\nNotificaciones push")
  {
    const sub = (n: string, extra = {}) => ({ ...base9, p_pin: "4821", p_endpoint: `https://fcm.googleapis.com/fcm/send/prueba-${n}`, p_p256dh: "B" + "A".repeat(86), p_auth: "x".repeat(22), ...extra })
    const ok = await anon.rpc("qr_push_suscribir", sub("1"))
    chequeo("el socio activa los avisos con su PIN", (ok.data as { ok?: boolean } | null)?.ok === true, ok.error?.message ?? JSON.stringify(ok.data))
    const fila = (await admin.from("push_suscripciones").select("socio_id, dispositivo").eq("endpoint", sub("1").p_endpoint).maybeSingle()).data
    chequeo("queda atada a su celular", fila?.socio_id === juan.id && fila?.dispositivo === base9.p_dispositivo)
    const malPin = await anon.rpc("qr_push_suscribir", sub("2", { p_pin: "0000" }))
    chequeo("con otro PIN no", (malPin.data as { ok?: boolean } | null)?.ok !== true && ((await admin.from("push_suscripciones").select("id").eq("endpoint", sub("2").p_endpoint)).data ?? []).length === 0)
    const http = await anon.rpc("qr_push_suscribir", sub("3", { p_endpoint: "http://evil.com/x" }))
    chequeo("rechaza un destino que no sea https", (http.data as { error?: string } | null)?.error === "SUSCRIPCION_INVALIDA")
    chequeo("nadie lee las suscripciones (ni el personal, ni otro gimnasio, ni sin sesión)", ((await sofia.from("push_suscripciones").select("id")).data ?? []).length === 0 && ((await otro.from("push_suscripciones").select("id")).data ?? []).length === 0 && ((await anon.from("push_suscripciones").select("id")).data ?? []).length === 0)
    chequeo("no se escribe directo en la tabla", !!(await anon.from("push_suscripciones").insert({ gym_id: gymDemo.id, socio_id: juan.id, dispositivo: base9.p_dispositivo, endpoint: "https://x.com/1", p256dh: "B" + "A".repeat(86), auth: "x".repeat(22), qr_token: "x" })).error)
    // Otro celular del mismo socio: al desvincularlo se va su suscripción
    const vinc2 = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
    await anon.rpc("qr_push_suscribir", { ...sub("4"), p_dispositivo: vinc2.dispositivo })
    await admin.from("socio_dispositivos").delete().eq("token", vinc2.dispositivo)
    chequeo("si se desvincula el celular, deja de recibir avisos", ((await admin.from("push_suscripciones").select("id").eq("endpoint", sub("4").p_endpoint)).data ?? []).length === 0)
    const baja = await anon.rpc("qr_push_desuscribir", { ...base9, p_pin: "4821", p_endpoint: sub("1").p_endpoint })
    chequeo("el socio los desactiva", (baja.data as { ok?: boolean } | null)?.ok === true && ((await admin.from("push_suscripciones").select("id").eq("endpoint", sub("1").p_endpoint)).data ?? []).length === 0)
    await admin.from("push_suscripciones").delete().eq("socio_id", juan.id)
  }

  console.log("\nBiblioteca de ejercicios")

  // Biblioteca
  const e1 = await sofia.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Hip thrust", p_grupo: "Glúteos", p_video: "https://youtu.be/abc" })
  chequeo("recepción agrega un ejercicio a la biblioteca", !e1.error && !!e1.data, e1.error?.message)
  const e2 = await dueno.rpc("guardar_ejercicio_biblioteca", { p_nombre: "HIP THRUST", p_grupo: "Piernas", p_video: "" })
  chequeo("el mismo nombre (sin importar mayúsculas) se actualiza, no se duplica", !e2.error && e2.data === e1.data && ((await admin.from("biblioteca_ejercicios").select("id").eq("gym_id", gymDemo.id)).data ?? []).length === 1)
  chequeo("rechaza un video de otro sitio", !!(await sofia.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Remo", p_grupo: "", p_video: "https://evil.com/x" })).error)
  chequeo("rechaza un nombre vacío", !!(await sofia.rpc("guardar_ejercicio_biblioteca", { p_nombre: " ", p_grupo: "", p_video: "" })).error)
  chequeo("el personal lee la biblioteca de su gimnasio", ((await sofia.from("biblioteca_ejercicios").select("id")).data ?? []).length === 1)
  chequeo("otro gimnasio y sin sesión no la ven", ((await otro.from("biblioteca_ejercicios").select("id")).data ?? []).length === 0 && ((await anon.from("biblioteca_ejercicios").select("id")).data ?? []).length === 0)
  chequeo("no se escribe directo en la tabla", !!(await sofia.from("biblioteca_ejercicios").insert({ gym_id: gymDemo.id, nombre: "Directo" })).error)
  chequeo("sin sesión no se usan las funciones", !!(await anon.rpc("guardar_ejercicio_biblioteca", { p_nombre: "X", p_grupo: "", p_video: "" })).error)
  await otro.rpc("eliminar_ejercicio_biblioteca", { p_id: e1.data as string })
  chequeo("el dueño de otro gimnasio no puede borrar ejercicios ajenos", ((await admin.from("biblioteca_ejercicios").select("id")).data ?? []).length === 1)
  await sofia.rpc("eliminar_ejercicio_biblioteca", { p_id: e1.data as string })
  chequeo("recepción borra un ejercicio de la biblioteca", ((await admin.from("biblioteca_ejercicios").select("id")).data ?? []).length === 0)

  await admin.from("rutinas").delete().eq("gym_id", gymDemo.id).like("nombre", "Rutina con video")
  await admin.from("rutinas").delete().eq("gym_id", gymDemo.id).like("nombre", "Copia de Rutina con video")
  await admin.from("socio_pins").delete().eq("socio_id", juan.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nRutinas propias del socio y récords")
  const ana = (await admin.from("socios").select("id, dni").eq("gym_id", gymDemo.id).eq("activo", true).neq("dni", "40112908").limit(1).single()).data!
  // Puede haber quedado con PIN o celulares de una prueba manual: se arranca de cero.
  await admin.from("socio_pins").delete().eq("socio_id", ana.id)
  await admin.from("socio_dispositivos").delete().eq("socio_id", ana.id)
  const vJ = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: "40112908" })).data as { dispositivo: string }
  const vA = (await admin.rpc("qr_vincular", { p_token: tokenNuevo, p_dni: ana.dni })).data as { dispositivo: string }
  const bJ = { p_token: tokenNuevo, p_dispositivo: vJ.dispositivo }
  const bA = { p_token: tokenNuevo, p_dispositivo: vA.dispositivo }
  type R7 = Record<string, unknown> & { ok?: boolean; error?: string; detalle?: string; id?: string; rutinas?: { id: string; nombre: string; propia: boolean; hoy: number; dias: unknown[] }[]; ejercicios?: Record<string, unknown>[] }
  const rpc7 = async (base: object, fn: string, extra: Record<string, unknown> = {}) => (await anon.rpc(fn as never, { ...base, ...extra } as never)).data as unknown as R7
  await rpc7(bJ, "qr_pin_crear", { p_pin: "4821", p_codigo: await codigoAlta(juan.id) })
  await rpc7(bA, "qr_pin_crear", { p_pin: "1357", p_codigo: await codigoAlta(ana.id) })
  const mia = (nombre: string) => ({ nombre, descripcion: "", dias: [{ nombre: "Día 1", ejercicios: [{ nombre: "Sentadilla", series: "4", repeticiones: "8", descanso: "90 s", nota: "", video: "" }] }] })

  chequeo("el socio crea su propia rutina", (await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: mia("Mi rutina de piernas") })).ok === true)
  const propia = (await admin.from("rutinas").select("id").eq("socio_id", juan.id)).data!
  chequeo("queda guardada como suya, no del gimnasio", propia.length === 1)
  const idProp = propia[0].id as string
  chequeo("con un PIN incorrecto no se guarda", (await rpc7(bJ, "qr_rutina_guardar", { p_pin: "0000", p_rutina: mia("X") })).error === "PIN_INCORRECTO")
  const sinDiasProp = await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: { nombre: "Vacía", dias: [] } })
  chequeo("rechaza una rutina sin días, con el motivo", sinDiasProp.error === "RUTINA_INVALIDA" && /días/.test(sinDiasProp.detalle ?? ""))
  const malVideo = mia("Con video malo"); malVideo.dias[0].ejercicios[0].video = "https://evil.com/x"
  chequeo("rechaza un video que no es de YouTube o Vimeo", (await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: malVideo })).error === "RUTINA_INVALIDA")

  const perfilJ = (await rpc7(bJ, "qr_perfil", { p_pin: "4821" }))
  chequeo("su perfil la muestra marcada como propia, con «hoy» y días", perfilJ.rutinas?.[0]?.propia === true && perfilJ.rutinas[0].dias.length === 1 && typeof perfilJ.rutinas[0].hoy === "number")
  chequeo("otro socio no la ve en su perfil", ((await rpc7(bA, "qr_perfil", { p_pin: "1357" })).rutinas ?? []).every((r) => r.id !== idProp))

  // Privacidad frente al personal
  chequeo("recepción no ve las rutinas propias de los socios", ((await sofia.from("rutinas").select("id").eq("id", idProp)).data ?? []).length === 0)
  chequeo("el dueño tampoco, ni sus días ni ejercicios", ((await dueno.from("rutinas").select("id").eq("id", idProp)).data ?? []).length === 0
    && ((await dueno.from("rutina_dias").select("id").eq("rutina_id", idProp)).data ?? []).length === 0
    && ((await dueno.from("rutina_ejercicios").select("id").eq("gym_id", gymDemo.id).eq("nombre", "Sentadilla")).data ?? []).length === 0)
  chequeo("el personal no puede editarla", !!(await sofia.rpc("guardar_rutina", { p_rutina: { id: idProp, nombre: "Pisada", dias: [{ nombre: "X", ejercicios: [] }] } })).error)
  chequeo("ni asignarla, archivarla o duplicarla",
    !!(await sofia.rpc("asignar_rutina", { p_socio: ana.id, p_rutina: idProp })).error &&
    !!(await sofia.rpc("archivar_rutina", { p_rutina: idProp, p_activo: false })).error &&
    !!(await sofia.rpc("duplicar_rutina", { p_rutina: idProp })).error)
  chequeo("la rutina sigue intacta después de esos intentos", ((await admin.from("rutinas").select("nombre, activo").eq("id", idProp).single()).data)?.nombre === "Mi rutina de piernas")

  // Entre socios
  const robada = await rpc7(bA, "qr_rutina_guardar", { p_pin: "1357", p_rutina: { id: idProp, ...mia("Robada") } })
  chequeo("otro socio no puede editar la rutina de Juan", robada.error === "RUTINA_INEXISTENTE", JSON.stringify(robada) + " ana=" + ana.id)
  chequeo("ni borrarla", (await rpc7(bA, "qr_rutina_eliminar", { p_pin: "1357", p_id: idProp })).error === "RUTINA_INEXISTENTE")
  const edit = await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: { id: idProp, ...mia("Mi rutina de piernas v2") } })
  chequeo("el dueño de la rutina la edita", edit.ok === true && ((await admin.from("rutinas").select("nombre").eq("id", idProp).single()).data)?.nombre === "Mi rutina de piernas v2")

  // Límite de 10
  let creadas = 1
  for (let i = 0; i < 12; i++) { const r = await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: mia(`Extra ${i}`) }); if (r.ok) creadas++ }
  chequeo("el límite es de 10 rutinas propias", creadas === 10 && (await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: mia("Una más") })).error === "LIMITE_RUTINAS", `${creadas} creadas`)
  chequeo("la lista del gimnasio no se ensucia con las propias", ((await dueno.from("rutinas").select("id").eq("gym_id", gymDemo.id)).data ?? []).every((r) => r.id !== idProp))
  chequeo("el socio borra una rutina propia", (await rpc7(bJ, "qr_rutina_eliminar", { p_pin: "4821", p_id: idProp })).ok === true && ((await admin.from("rutinas").select("id").eq("id", idProp)).data ?? []).length === 0)

  // Biblioteca vista por el socio
  const bib = await sofia.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Hip thrust", p_grupo: "Glúteos", p_video: "https://youtu.be/abc" })
  const bibJ = await rpc7(bJ, "qr_biblioteca", { p_pin: "4821" })
  chequeo("el socio ve la biblioteca de su gimnasio para armar su rutina", bibJ.ok === true && (bibJ.ejercicios ?? []).some((e) => e.nombre === "Hip thrust" && e.video === "https://youtu.be/abc"))
  chequeo("con PIN incorrecto no la ve", (await rpc7(bJ, "qr_biblioteca", { p_pin: "0000" })).error === "PIN_INCORRECTO")
  await admin.from("biblioteca_ejercicios").delete().eq("id", bib.data as string)

  // Productos visibles para el socio (solo consulta)
  const pv = await admin.from("productos").insert([
    { gym_id: gymDemo.id, nombre: "Test visible", categoria: "bebidas", costo: 100, precio: 250, stock: 7, activo: true, visible_socios: true, ubicacion: "heladera" },
    { gym_id: gymDemo.id, nombre: "Test oculto", categoria: "snacks", costo: 100, precio: 300, stock: 3, activo: true, visible_socios: false, ubicacion: "mostrador" },
    { gym_id: gymDemo.id, nombre: "Test inactivo", categoria: "snacks", costo: 100, precio: 300, stock: 3, activo: false, visible_socios: true, ubicacion: "mostrador" },
  ]).select("id")
  const prodJ = (await rpc7(bJ, "qr_productos", { p_pin: "4821" })) as unknown as { ok?: boolean; error?: string; productos?: Record<string, unknown>[] }
  const lista = prodJ.productos ?? []
  chequeo("el socio ve solo los productos marcados como visibles y activos", prodJ.ok === true && lista.some((p) => p.nombre === "Test visible") && !lista.some((p) => p.nombre === "Test oculto" || p.nombre === "Test inactivo"))
  chequeo("ve nombre, categoría, precio y ubicación", lista.some((p) => p.nombre === "Test visible" && Number(p.precio) === 250 && p.ubicacion === "heladera" && p.categoria === "bebidas"))
  chequeo("nunca recibe costo ni stock", lista.every((p) => !("costo" in p) && !("stock" in p)))
  chequeo("los productos exigen el PIN", (await rpc7(bJ, "qr_productos", { p_pin: "0000" })).error === "PIN_INCORRECTO")
  chequeo("sin sesión de socio (token inválido) no devuelve nada", (await rpc7({ p_token: "x", p_dispositivo: vJ.dispositivo }, "qr_productos", { p_pin: "4821" })).ok !== true)
  chequeo("la base rechaza una ubicación inválida", (await admin.from("productos").update({ ubicacion: "patio" }).eq("id", pv.data?.[0]?.id ?? "")).error !== null)
  await admin.from("productos").delete().in("id", (pv.data ?? []).map((x) => x.id))

  // Récords
  const id7 = (n: number) => `00000000-0000-4000-8000-0000000003${String(n).padStart(2, "0")}`
  const ses7 = (cliente: string, peso: number, reps: number, rutina?: string) => ({ cliente_id: cliente, rutina_id: rutina, rutina_nombre: "X", dia_nombre: "D", ejercicios: [{ nombre: "Press de banca", series: [{ peso, reps }] }] })
  for (const [n, peso, reps] of [[1, 60, 8], [2, 70, 5], [3, 62.5, 8]] as [number, number, number][]) await rpc7(bJ, "qr_entrenamiento_guardar", { p_pin: "4821", p_datos: ses7(id7(n), peso, reps) })
  const rec = await rpc7(bJ, "qr_records", { p_pin: "4821" })
  const pressRec = (rec.ejercicios ?? []).find((e) => e.nombre === "Press de banca") as Record<string, number> | undefined
  chequeo("«Mis récords» trae la mejor fuerza estimada con su peso y repeticiones", !!pressRec && Math.abs(Number(pressRec.e1rm) - 81.67) < 0.01 && Number(pressRec.peso_e1rm) === 70 && Number(pressRec.reps_e1rm) === 5, JSON.stringify(pressRec))
  chequeo("y el mayor peso, las sesiones y cuántos récords batió", !!pressRec && Number(pressRec.mejor_peso) === 70 && Number(pressRec.sesiones) === 3 && Number(pressRec.records) === 1)
  chequeo("los récords exigen el PIN", (await rpc7(bJ, "qr_records", { p_pin: "0000" })).error === "PIN_INCORRECTO")
  chequeo("otro socio no ve los récords de Juan", ((await rpc7(bA, "qr_records", { p_pin: "1357" })).ejercicios ?? []).length === 0)

  // Un entrenamiento no puede colgarse de la rutina propia de otro socio
  const rAna = (await rpc7(bA, "qr_rutina_guardar", { p_pin: "1357", p_rutina: mia("De Ana") })).id as string
  await rpc7(bJ, "qr_entrenamiento_guardar", { p_pin: "4821", p_datos: ses7(id7(9), 50, 8, rAna) })
  chequeo("un entrenamiento no se asocia a la rutina propia de otro socio", ((await admin.from("entrenamientos").select("rutina_id").eq("cliente_id", id7(9)).single()).data)?.rutina_id === null)

  // El historial (que lee el personal) no revela el nombre de una rutina propia
  const rSecreta = (await rpc7(bJ, "qr_rutina_guardar", { p_pin: "4821", p_rutina: mia("Mi rutina secreta") })).id as string
  await rpc7(bJ, "qr_entrenamiento_guardar", { p_pin: "4821", p_datos: { cliente_id: id7(20), rutina_id: rSecreta, rutina_nombre: "Mi rutina secreta", dia_nombre: "Día secreto", ejercicios: [{ nombre: "Press de banca", series: [{ peso: 40, reps: 8 }] }] } })
  const visto = (await sofia.from("entrenamientos").select("rutina_nombre, dia_nombre, rutina_id").eq("cliente_id", id7(20)).single()).data
  chequeo("el historial de una rutina propia queda anónimo para el personal", visto?.rutina_nombre === "Rutina propia" && visto?.dia_nombre === "" && visto?.rutina_id === rSecreta, JSON.stringify(visto))

  await admin.from("rutinas").delete().in("socio_id", [juan.id, ana.id])
  await admin.from("entrenamientos").delete().in("socio_id", [juan.id, ana.id])
  await admin.from("socio_pins").delete().in("socio_id", [juan.id, ana.id])
  await admin.from("socio_dispositivos").delete().in("socio_id", [juan.id, ana.id])

  console.log("\nAnular cobros y ventas")
  const planMensual = (await admin.from("planes").select("id, precio").eq("gym_id", gymDemo.id).eq("tipo", "mensual").eq("activo", true).limit(1).single()).data!
  const sociosTodos = (await admin.from("socios").select("id").eq("gym_id", gymDemo.id).eq("activo", true).not("vencimiento", "is", null).limit(1).single()).data!
  const foto = async () => (await admin.from("socios").select("plan_id, vencimiento, clases_restantes, activo").eq("id", sociosTodos.id).single()).data!
  const socioAntes = await foto()
  const c1 = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: planMensual.id, p_monto: planMensual.precio, p_medio: "efectivo" })
  const c2 = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: planMensual.id, p_monto: planMensual.precio, p_medio: "efectivo" })
  chequeo("recepción puede cobrar dos veces (prueba)", !c1.error && !c2.error, c1.error?.message ?? c2.error?.message)
  const movDe = async (pagoId: string) => (await admin.from("pagos").select("movimiento_id").eq("id", pagoId).single()).data!.movimiento_id
  const pago1 = (c1.data as { pago_id: string }).pago_id
  const pago2 = (c2.data as { pago_id: string }).pago_id
  const mov1 = await movDe(pago1)
  const mov2 = await movDe(pago2)
  const orden = await dueno.rpc("anular_movimiento", { p_movimiento: mov1, p_motivo: "prueba" })
  chequeo("no deja anular un cobro si hay uno posterior", !!orden.error && orden.error.message.includes("ANULAR_ANTES_EL_ULTIMO_COBRO"), orden.error?.message)
  const a2 = await dueno.rpc("anular_movimiento", { p_movimiento: mov2, p_motivo: "prueba" })
  const a1 = await dueno.rpc("anular_movimiento", { p_movimiento: mov1, p_motivo: "prueba" })
  chequeo("anulando en orden se aceptan los dos", !a2.error && !a1.error, a2.error?.message ?? a1.error?.message)
  const socioDespues = await foto()
  chequeo("el socio vuelve a su plan, vencimiento y estado anteriores", JSON.stringify(socioDespues) === JSON.stringify(socioAntes), JSON.stringify({ socioAntes, socioDespues }))
  const anuladoDosVeces = await dueno.rpc("anular_movimiento", { p_movimiento: mov1, p_motivo: "otra vez" })
  chequeo("no se puede anular dos veces", !!anuladoDosVeces.error && anuladoDosVeces.error.message.includes("YA_ANULADO"))

  console.log("\nDescuentos y promociones")
  {
    const otroPlan = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("activo", true).neq("id", planMensual.id).limit(1).single()).data!
    const nuevo = await dueno.from("descuentos").insert({ gym_id: gymDemo.id, nombre: "Prueba 20", tipo: "porcentaje", valor: 20, planes: [planMensual.id] }).select("id").single()
    chequeo("el dueño crea un descuento", !nuevo.error, nuevo.error?.message)
    const desc = nuevo.data!.id
    chequeo("recepción no crea descuentos", !!(await sofia.from("descuentos").insert({ gym_id: gymDemo.id, nombre: "Trucho", tipo: "porcentaje", valor: 90 })).error)
    const editRecep = await sofia.from("descuentos").update({ valor: 99 }).eq("id", desc).select("id")
    chequeo("recepción no edita descuentos", !!editRecep.error || (editRecep.data ?? []).length === 0)
    chequeo("recepción ve los descuentos", ((await sofia.from("descuentos").select("id").eq("id", desc)).data ?? []).length === 1)
    chequeo("otro gimnasio no los ve", ((await otro.from("descuentos").select("id").eq("id", desc)).data ?? []).length === 0)
    chequeo("un porcentaje mayor a 100 se rechaza", !!(await dueno.from("descuentos").insert({ gym_id: gymDemo.id, nombre: "X", tipo: "porcentaje", valor: 150 })).error)

    const monto = Math.round(planMensual.precio * 0.8)
    const cd = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: planMensual.id, p_monto: monto, p_medio: "efectivo", p_descuento: desc })
    const pagoD = cd.data ? (await admin.from("pagos").select("descuento_id, descuento_nombre, monto, monto_lista, movimiento_id").eq("id", (cd.data as { pago_id: string }).pago_id).single()).data : null
    chequeo("se cobra con descuento y queda registrado", !cd.error && pagoD?.descuento_nombre === "Prueba 20" && Number(pagoD?.monto_lista) === Number(planMensual.precio), cd.error?.message)
    if (pagoD) await dueno.rpc("anular_movimiento", { p_movimiento: pagoD.movimiento_id, p_motivo: "prueba" })
    const noAplica = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: otroPlan.id, p_monto: 100, p_medio: "efectivo", p_descuento: desc })
    chequeo("no se usa en un plan que no incluye", !!noAplica.error && noAplica.error.message.includes("DESCUENTO_NO_APLICA"))
    await admin.from("descuentos").update({ hasta: "2020-01-31" }).eq("id", desc)
    const vencido = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: planMensual.id, p_monto: 100, p_medio: "efectivo", p_descuento: desc })
    chequeo("una promo vencida no se puede usar", !!vencido.error && vencido.error.message.includes("DESCUENTO_NO_APLICA"))
    const ajeno = await otro.from("descuentos").insert({ gym_id: (await admin.from("perfiles").select("gym_id").eq("id", (await otro.auth.getUser()).data.user!.id).single()).data!.gym_id, nombre: "Ajeno", tipo: "monto", valor: 500 }).select("id").single()
    if (ajeno.data) {
      const conAjeno = await sofia.rpc("cobrar", { p_socio: sociosTodos.id, p_plan: planMensual.id, p_monto: 100, p_medio: "efectivo", p_descuento: ajeno.data.id })
      chequeo("no se usa un descuento de otro gimnasio", !!conAjeno.error)
      const asignarAjeno = await sofia.from("socios").update({ descuento_id: ajeno.data.id }).eq("id", sociosTodos.id).select("id")
      chequeo("no se asigna a un socio un descuento de otro gimnasio", !!asignarAjeno.error)
      await admin.from("descuentos").delete().eq("id", ajeno.data.id)
    }
    const asignar = await sofia.from("socios").update({ descuento_id: desc }).eq("id", sociosTodos.id).select("id")
    chequeo("recepción asigna un descuento fijo al socio", !asignar.error && (asignar.data ?? []).length === 1, asignar.error?.message)
    await admin.from("socios").update({ descuento_id: null }).eq("id", sociosTodos.id)
    await admin.from("descuentos").delete().eq("id", desc)
  }

  const stockDe = async (productoId: string) => (await admin.from("stock_sedes").select("stock").eq("producto_id", productoId).eq("sede_id", sedeDemo.id).single()).data!.stock
  const conStock = (await admin.from("stock_sedes").select("producto_id, stock").eq("sede_id", sedeDemo.id).gte("stock", 5).limit(1).single()).data!
  const prodV = { id: conStock.producto_id, stock: conStock.stock }
  const venta = await sofia.rpc("vender", { p_items: [{ productoId: prodV.id, cantidad: 3 }], p_medio: "efectivo" })
  const stockVenta = await stockDe(prodV.id)
  chequeo("la venta descuenta el stock", !venta.error && stockVenta === prodV.stock - 3, venta.error?.message)
  const anuV = await dueno.rpc("anular_movimiento", { p_movimiento: venta.data as string, p_motivo: "prueba" })
  const stockFin = await stockDe(prodV.id)
  chequeo("anular la venta devuelve el stock", !anuV.error && stockFin === prodV.stock, anuV.error?.message)
  const lineaAnul = await admin.from("movimientos_stock").select("cantidad").eq("movimiento_id", venta.data as string).eq("tipo", "anulacion")
  chequeo("queda un movimiento de stock de anulación", (lineaAnul.data ?? []).length === 1 && lineaAnul.data![0].cantidad === 3)

  console.log("\nLogo del gimnasio (Storage)")
  const png = new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" })
  const ruta = `${gymDemo.id}/logo.webp`
  const sube = await dueno.storage.from("logos").upload(ruta, png, { upsert: true, contentType: "image/png" })
  chequeo("el dueño sube el logo de su gimnasio", !sube.error, sube.error?.message)
  const subeRecep = await sofia.storage.from("logos").upload(ruta, png, { upsert: true, contentType: "image/png" })
  chequeo("recepción no puede cambiar el logo", !!subeRecep.error)
  const subeOtro = await otro.storage.from("logos").upload(ruta, png, { upsert: true, contentType: "image/png" })
  chequeo("el dueño de otro gimnasio no puede tocar este logo", !!subeOtro.error)
  const subeAnon = await createClient<Database>(URL, PUBLICA, { auth: { persistSession: false } }).storage.from("logos").upload(ruta, png, { upsert: true, contentType: "image/png" })
  chequeo("sin sesión no se puede subir", !!subeAnon.error)
  const texto = await dueno.storage.from("logos").upload(`${gymDemo.id}/otro.txt`, new Blob(["hola"], { type: "text/plain" }), { contentType: "text/plain" })
  chequeo("rechaza archivos que no son imagen", !!texto.error)
  await admin.storage.from("logos").remove([ruta])

  // --- Marca del gimnasio en la app del socio ---
  const marcaOk = await dueno.from("gyms").update({ color_acento: "#7c3aed", msg_bienvenida: "¡Dale que hoy se entrena!" }).eq("id", gymDemo.id)
  chequeo("el dueño personaliza color y bienvenida", !marcaOk.error, marcaOk.error?.message)
  const marcaPublica = ((await anon.rpc("qr_gimnasio", { p_token: tokenNuevo })).data ?? [])[0]
  chequeo("el QR público trae color, bienvenida y logo del gimnasio", marcaPublica?.color_acento === "#7c3aed" && marcaPublica?.msg_bienvenida === "¡Dale que hoy se entrena!" && "logo_url" in (marcaPublica ?? {}))
  chequeo("rechaza un color que no es #rrggbb", !!(await dueno.from("gyms").update({ color_acento: "rojo" }).eq("id", gymDemo.id)).error)
  chequeo("rechaza una bienvenida de más de 140 letras", !!(await dueno.from("gyms").update({ msg_bienvenida: "x".repeat(141) }).eq("id", gymDemo.id)).error)
  const marcaRecep = await sofia.from("gyms").update({ color_acento: "#000000" }).eq("id", gymDemo.id).select("id")
  chequeo("recepción no puede cambiar la marca", (marcaRecep.data ?? []).length === 0)
  const marcaOtro = await otro.from("gyms").update({ color_acento: "#000000" }).eq("id", gymDemo.id).select("id")
  chequeo("el dueño de otro gimnasio no puede cambiarla", (marcaOtro.data ?? []).length === 0)
  await admin.from("gyms").update({ color_acento: null, msg_bienvenida: null }).eq("id", gymDemo.id)

  // --- Rutinas del gimnasio visibles para todos ---
  type PerfilRut = { rutinas?: { id: string; nombre: string; del_gimnasio: boolean; propia: boolean }[] }
  const perfilDe = async () => ((await admin.rpc("_qr_perfil" as never, { p_socio: juan.id } as never)).data as unknown as PerfilRut).rutinas ?? []
  const todos = await dueno.rpc("guardar_rutina", { p_rutina: { nombre: "Rutina abierta E2E", para_todos: true, dias: [dia("A"), dia("B")] } })
  chequeo("el personal crea una rutina para todos los socios", !todos.error && !!todos.data, todos.error?.message)
  const idTodos = todos.data as string
  const visibles = (await perfilDe()).filter((r) => r.id === idTodos)
  chequeo("el socio la ve en su perfil sin que se la asignen, marcada del gimnasio", visibles.length === 1 && visibles[0].del_gimnasio && !visibles[0].propia)
  await dueno.rpc("asignar_rutina", { p_socio: juan.id, p_rutina: idTodos })
  const unaVez = (await perfilDe()).filter((r) => r.id === idTodos)
  chequeo("si además se la asignan aparece una sola vez (como asignada)", unaVez.length === 1 && !unaVez[0].del_gimnasio)
  await admin.from("socio_rutinas").delete().eq("rutina_id", idTodos)
  const sinMarca = await dueno.rpc("guardar_rutina", { p_rutina: { id: idTodos, nombre: "Rutina abierta E2E", para_todos: false, dias: [dia("A")] } })
  chequeo("se puede sacar la marca", !sinMarca.error && (await perfilDe()).every((r) => r.id !== idTodos))
  await dueno.rpc("guardar_rutina", { p_rutina: { id: idTodos, nombre: "Rutina abierta E2E", para_todos: true, dias: [dia("A")] } })
  await dueno.rpc("archivar_rutina", { p_rutina: idTodos, p_activo: false })
  chequeo("archivada deja de verse", (await perfilDe()).every((r) => r.id !== idTodos))
  const propiaAbierta = await admin.from("rutinas").insert({ gym_id: gymDemo.id, socio_id: juan.id, nombre: "Propia abierta", para_todos: true })
  chequeo("una rutina propia de un socio no puede ser para todos", !!propiaAbierta.error)
  const ajenaTodos = await otro.rpc("guardar_rutina", { p_rutina: { id: idTodos, nombre: "Pisada", para_todos: false, dias: [dia("X")] } })
  chequeo("el dueño de otro gimnasio no puede cambiarla", !!ajenaTodos.error)
  await admin.from("rutinas").delete().eq("id", idTodos)

  // --- Músculo de los ejercicios propios del gimnasio ---
  type PerfilMusc = { biblioteca_musculos?: { nombre: string; musculo: string }[] }
  const musculosPerfil = async () => ((await admin.rpc("_qr_perfil" as never, { p_socio: juan.id } as never)).data as unknown as PerfilMusc).biblioteca_musculos ?? []
  const conMusculo = await dueno.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Propio E2E", p_grupo: "Glúteos", p_video: "", p_musculo: "gluteos" })
  chequeo("el dueño guarda un ejercicio propio con su músculo", !conMusculo.error && !!conMusculo.data, conMusculo.error?.message)
  chequeo("el músculo queda guardado", (await admin.from("biblioteca_ejercicios").select("musculo").eq("id", conMusculo.data as string).single()).data?.musculo === "gluteos")
  chequeo("el perfil del socio trae el músculo de los ejercicios del gimnasio", (await musculosPerfil()).some((m) => m.nombre === "Ejercicio Propio E2E" && m.musculo === "gluteos"))
  const sinMusc = await dueno.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Sin Musculo E2E", p_grupo: "", p_video: "" })
  chequeo("un ejercicio sin músculo se guarda y no figura en el perfil", !sinMusc.error && (await musculosPerfil()).every((m) => m.nombre !== "Ejercicio Sin Musculo E2E"))
  chequeo("rechaza un músculo que no existe", !!(await dueno.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Malo E2E", p_grupo: "", p_video: "", p_musculo: "cola" })).error)
  chequeo("la base también lo rechaza si se escribe directo", !!(await admin.from("biblioteca_ejercicios").update({ musculo: "cola" }).eq("id", conMusculo.data as string)).error)
  const recepMusc = await sofia.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Recepcion E2E", p_grupo: "", p_video: "", p_musculo: "hombros" })
  chequeo("recepción también puede asignar el músculo", !recepMusc.error, recepMusc.error?.message)
  chequeo("el dueño de otro gimnasio no ve esos ejercicios", ((await otro.from("biblioteca_ejercicios").select("id").ilike("nombre", "%E2E")).data ?? []).length === 0)
  const ajeno = await otro.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Propio E2E", p_grupo: "", p_video: "", p_musculo: "pecho" })
  chequeo("y lo que guarda no pisa el de este gimnasio", !ajeno.error && (await admin.from("biblioteca_ejercicios").select("musculo").eq("id", conMusculo.data as string).single()).data?.musculo === "gluteos")
  chequeo("sin sesión no se puede guardar un ejercicio", !!(await anon.rpc("guardar_ejercicio_biblioteca", { p_nombre: "Ejercicio Anon E2E", p_grupo: "", p_video: "", p_musculo: "pecho" })).error)
  await admin.from("biblioteca_ejercicios").delete().ilike("nombre", "%E2E")

  console.log("\nQR rotativo (pantalla del gimnasio)")
  const tokenQRr = (await tokenSede(admin, gymDemo.id)).qr_token
  type RQ = { ok?: boolean; error?: string; dispositivo?: string }
  const vincQR = async (codigo?: string) => (await admin.rpc("qr_vincular", { p_token: tokenQRr, p_dni: "40112908", ...(codigo ? { p_codigo: codigo } : {}) })).data as unknown as RQ
  const ingQR = async (disp: string, codigo?: string) => (await anon.rpc("qr_ingresar", { p_token: tokenQRr, p_dispositivo: disp, ...(codigo ? { p_codigo: codigo } : {}) })).data as unknown as RQ
  chequeo("recepción no puede cambiar el modo del QR", (((await sofia.from("sedes").update({ qr_modo: "pantalla" }).eq("gym_id", gymDemo.id).select("id")).data) ?? []).length === 0)
  const aPantalla = await dueno.from("sedes").update({ qr_modo: "pantalla" }).eq("gym_id", gymDemo.id).select("qr_modo")
  chequeo("el dueño pasa el QR a modo pantalla", !aPantalla.error && aPantalla.data?.[0]?.qr_modo === "pantalla", aPantalla.error?.message)
  try {
    chequeo("sin sesión no se puede pedir el código de la pantalla", !!(await anon.rpc("qr_codigo_pantalla")).error)
    const pant = (await sofia.rpc("qr_codigo_pantalla")).data as unknown as { codigo?: string; token?: string; restan?: number }
    chequeo("recepción ve el QR vigente con su código", /^[0-9a-f]{10}$/.test(pant?.codigo ?? "") && pant?.token === tokenQRr && Number(pant?.restan) > 0 && Number(pant?.restan) <= 30)
    chequeo("el secreto de los códigos no se puede leer", ((await dueno.from("gym_qr_secretos" as never).select("*")).data ?? []).length === 0)
    chequeo("en modo pantalla, el cartel fijo (sin código) no registra", (await vincQR()).error === "QR_VENCIDO")
    chequeo("un código inventado tampoco", (await vincQR("0123456789")).error === "QR_VENCIDO")
    const conCodigo = await vincQR(pant.codigo)
    chequeo("con el código de la pantalla registra el ingreso", conCodigo.ok === true && !!conCodigo.dispositivo)
    if (conCodigo.dispositivo) {
      chequeo("un celular ya vinculado también necesita el código", (await ingQR(conCodigo.dispositivo)).error === "QR_VENCIDO")
      chequeo("y con el código entra", (await ingQR(conCodigo.dispositivo, pant.codigo)).ok === true)
    }
  } finally {
    await admin.from("sedes").update({ qr_modo: "fijo" }).eq("gym_id", gymDemo.id)
  }
  const dispFijo = (await vincQR()).dispositivo
  chequeo("vuelto al cartel fijo, se registra sin código", !!dispFijo)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nSuspensión de gimnasios")
  chequeo("el dueño no puede suspender ni reactivar su gimnasio", !!(await dueno.from("gyms").update({ suspendido: false }).eq("id", gymDemo.id)).error)
  await admin.from("gyms").update({ suspendido: true }).eq("id", gymDemo.id)
  try {
    chequeo("suspendido, el personal no ve socios", ((await dueno.from("socios").select("id").limit(1)).data ?? []).length === 0)
    chequeo("ni ve su gimnasio", ((await sofia.from("gyms").select("id")).data ?? []).length === 0)
    const ventaSusp = await sofia.rpc("vender", { p_items: [{ productoId: prodV.id, cantidad: 1 }], p_medio: "efectivo" })
    chequeo("ni puede vender (lo frena la base)", !!ventaSusp.error && ventaSusp.error.message.includes("GIMNASIO_SUSPENDIDO"), ventaSusp.error?.message)
    chequeo("la app sabe que está suspendido para avisarle", (await dueno.rpc("gimnasio_suspendido")).data === true)
    chequeo("el QR de los socios queda pausado", ((await anon.rpc("qr_gimnasio", { p_token: tokenQRr })).data ?? [])[0]?.activo === false && (await vincQR()).error === "QR_INACTIVO")
  } finally {
    await admin.from("gyms").update({ suspendido: false }).eq("id", gymDemo.id)
  }
  chequeo("reactivado, todo vuelve a funcionar", ((await dueno.from("socios").select("id").limit(1)).data ?? []).length === 1 && (await dueno.rpc("gimnasio_suspendido")).data === false)
  await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)

  console.log("\nBorrar datos de un socio (Ley 25.326)")
  const dniBorrable = "39999911"
  await admin.from("socios").delete().eq("gym_id", gymDemo.id).eq("dni", dniBorrable)
  const borrable = (await admin.from("socios").insert({ gym_id: gymDemo.id, nombre: "Borrable", apellido: "Deprueba", dni: dniBorrable, telefono: "1155550000", email: "borrable@x.com", observaciones: "nota privada", fecha_nacimiento: "1990-05-05" }).select("id").single()).data!
  const vincB = (await admin.rpc("qr_vincular", { p_token: tokenQRr, p_dni: dniBorrable })).data as unknown as RQ
  await admin.from("push_suscripciones").insert({ gym_id: gymDemo.id, socio_id: borrable.id, dispositivo: vincB.dispositivo!, endpoint: "https://fcm.googleapis.com/fcm/send/borrable", p256dh: "B" + "A".repeat(86), auth: "x".repeat(22), qr_token: tokenQRr })
  await admin.from("auditoria").insert({ gym_id: gymDemo.id, usuario_id: (await dueno.auth.getUser()).data.user!.id, accion: "Prueba", detalle: "Borrable Deprueba · Mensual · $ 1" })
  await admin.from("mediciones").insert({ gym_id: gymDemo.id, socio_id: borrable.id, fecha: "2026-01-01", peso: 70 })
  chequeo("recepción no puede borrar los datos de un socio", !!(await sofia.rpc("socio_anonimizar", { p_socio: borrable.id, p_confirmacion: "BORRAR" })).error)
  chequeo("el dueño de otro gimnasio tampoco", !!(await otro.rpc("socio_anonimizar", { p_socio: borrable.id, p_confirmacion: "BORRAR" })).error)
  const sinConfirmar = await dueno.rpc("socio_anonimizar", { p_socio: borrable.id, p_confirmacion: "si" })
  chequeo("sin escribir BORRAR no se borra", !!sinConfirmar.error && sinConfirmar.error.message.includes("CONFIRMACION_INVALIDA"))
  const borrado = await dueno.rpc("socio_anonimizar", { p_socio: borrable.id, p_confirmacion: "BORRAR" })
  chequeo("el dueño borra los datos personales", !borrado.error, borrado.error?.message)
  const fila = (await admin.from("socios").select("nombre, apellido, dni, telefono, email, observaciones, activo, anonimizado_en, fecha_nacimiento").eq("id", borrable.id).single()).data!
  chequeo(
    "nombre, DNI, teléfono, email y notas quedan anonimizados",
    fila.nombre === "Socio" && fila.apellido === "eliminado" && fila.dni.startsWith("0") && fila.dni !== dniBorrable && !fila.telefono && !fila.email && !fila.observaciones && !fila.activo && !!fila.anonimizado_en,
  )
  chequeo("su fecha de nacimiento se borra y no se puede volver a cargar", !fila.fecha_nacimiento && !!(await admin.from("socios").update({ fecha_nacimiento: "1990-05-05" }).eq("id", borrable.id)).error)
  chequeo("sus mediciones corporales se borran", ((await admin.from("mediciones").select("id").eq("socio_id", borrable.id)).data ?? []).length === 0)
  chequeo("deja de recibir notificaciones push", ((await admin.from("push_suscripciones").select("id").eq("socio_id", borrable.id)).data ?? []).length === 0)
  chequeo("su celular queda desvinculado", ((await admin.from("socio_dispositivos").select("token").eq("socio_id", borrable.id)).data ?? []).length === 0 && !!vincB.dispositivo)
  chequeo("su nombre desaparece del historial", ((await admin.from("auditoria").select("id").eq("gym_id", gymDemo.id).like("detalle", "%Borrable Deprueba%")).data ?? []).length === 0)
  chequeo("las asistencias se conservan (sin datos personales)", ((await admin.from("asistencias").select("id").eq("socio_id", borrable.id)).data ?? []).length > 0)
  chequeo("no se puede reactivar ni volver a cargarle datos", !!(await dueno.from("socios").update({ activo: true }).eq("id", borrable.id)).error)
  chequeo("ni borrarlo dos veces", !!(await dueno.rpc("socio_anonimizar", { p_socio: borrable.id, p_confirmacion: "BORRAR" })).error)
  const vuelve = await admin.from("socios").insert({ gym_id: gymDemo.id, nombre: "Vuelve", apellido: "Deprueba", dni: dniBorrable }).select("id").single()
  chequeo("si vuelve, se lo puede dar de alta con el mismo DNI", !vuelve.error, vuelve.error?.message)
  await admin.from("socios").delete().in("id", [borrable.id, vuelve.data?.id ?? borrable.id])
  await admin.from("auditoria").delete().eq("gym_id", gymDemo.id).eq("accion", "Prueba")

  console.log("\nImportar socios desde Excel")
  const dnisImp = ["38111001", "38111002"]
  await admin.from("socios").delete().eq("gym_id", gymDemo.id).in("dni", dnisImp)
  const planImp = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).limit(1).single()).data!
  const filaImp = (dni: string, extra: Record<string, unknown> = {}) => ({ nombre: "Importado", apellido: "Deprueba", dni, telefono: "", email: "", observaciones: "", fecha_alta: null, vencimiento: "2026-12-31", plan_id: planImp.id, ...extra })
  chequeo("recepción no puede importar socios", !!(await sofia.rpc("importar_socios", { p_filas: [filaImp(dnisImp[0])] })).error)
  const conError = await dueno.rpc("importar_socios", { p_filas: [filaImp(dnisImp[0]), filaImp("12")] })
  chequeo("una fila inválida frena todo, con el número de fila", !!conError.error && /Fila 2/.test(conError.error.details ?? ""), conError.error?.details ?? undefined)
  chequeo("y no queda nada guardado a medias", ((await admin.from("socios").select("id").eq("gym_id", gymDemo.id).in("dni", dnisImp)).data ?? []).length === 0)
  const planAjeno = (await otro.from("planes").select("id").limit(1).maybeSingle()).data
  const nacMal = await dueno.rpc("importar_socios", { p_filas: [filaImp(dnisImp[0], { fecha_nacimiento: "2999-01-01" })] })
  chequeo("rechaza una fecha de nacimiento futura, con el número de fila", !!nacMal.error && /Fila 1/.test(nacMal.error.details ?? ""), nacMal.error?.details ?? undefined)
  if (planAjeno) chequeo("no acepta un plan de otro gimnasio", !!(await dueno.rpc("importar_socios", { p_filas: [filaImp(dnisImp[0], { plan_id: planAjeno.id })] })).error)
  const imp = await dueno.rpc("importar_socios", { p_filas: [filaImp(dnisImp[0], { fecha_nacimiento: "1990-05-20" }), filaImp(dnisImp[1]), filaImp("40112908")] })
  const resImp = imp.data as unknown as { creados?: number; existentes?: number }
  chequeo("el dueño importa y los DNI ya cargados se saltean", !imp.error && resImp?.creados === 2 && resImp?.existentes === 1, imp.error?.message ?? JSON.stringify(resImp))
  const juanSigue = (await admin.from("socios").select("nombre").eq("gym_id", gymDemo.id).eq("dni", "40112908").single()).data
  chequeo("al saltear no se pisan los datos del socio existente", juanSigue?.nombre === "Juan")
  const imp1 = (await admin.from("socios").select("vencimiento, plan_id, fecha_nacimiento").eq("gym_id", gymDemo.id).eq("dni", dnisImp[0]).single()).data
  chequeo("se guarda el plan y el vencimiento del archivo", imp1?.vencimiento === "2026-12-31" && imp1?.plan_id === planImp.id)
  chequeo("y la fecha de nacimiento", imp1?.fecha_nacimiento === "1990-05-20")
  chequeo("el otro gimnasio no ve los socios importados", ((await otro.from("socios").select("id").in("dni", dnisImp)).data ?? []).length === 0)
  await admin.from("socios").delete().eq("gym_id", gymDemo.id).in("dni", dnisImp)

  console.log("\nAumento masivo de precios")
  const hoyAumento = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date())
  const enDias = (d: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(Date.now() + d * 86400e3))
  const planesAum = (await admin.from("planes").select("id, precio").eq("gym_id", gymDemo.id).gt("precio", 0).limit(2)).data ?? []
  const prodsAum = (await admin.from("productos").select("id, precio, categoria").eq("gym_id", gymDemo.id).eq("activo", true)).data ?? []
  const precioPlan = async (id: string) => Number((await admin.from("planes").select("precio").eq("id", id).single()).data!.precio)
  const aum = (extra: Record<string, unknown> = {}) => ({ p_porcentaje: 10, p_redondeo: 100, p_planes: [planesAum[0].id], p_categorias: [], p_desde: hoyAumento, ...extra })
  try {
    {
      chequeo("recepción no puede aumentar precios", !!(await sofia.rpc("programar_aumento", aum())).error)
      const cero = await dueno.rpc("programar_aumento", aum({ p_porcentaje: 0 }))
      chequeo("rechaza un aumento de 0 %, con el motivo", !!cero.error && cero.error.message.includes("AUMENTO_INVALIDO"))
      chequeo("rechaza una fecha pasada", !!(await dueno.rpc("programar_aumento", aum({ p_desde: enDias(-2) }))).error)
      const planOtro = (await otro.from("planes").select("id").limit(1).maybeSingle()).data
      if (planOtro) chequeo("rechaza un plan de otro gimnasio", !!(await dueno.rpc("programar_aumento", aum({ p_planes: [planOtro.id] }))).error)
      const antes = await precioPlan(planesAum[0].id)
      const otroPlanAntes = planesAum[1] ? await precioPlan(planesAum[1].id) : null
      const bebidasAntes = prodsAum.filter((p) => p.categoria === "bebidas")
      const snacksAntes = prodsAum.filter((p) => p.categoria === "snacks")
      const ahora = await dueno.rpc("programar_aumento", aum({ p_categorias: ["bebidas"] }))
      chequeo("el dueño aumenta ahora: se aplica en el momento", !ahora.error, ahora.error?.message)
      chequeo("el plan elegido sube 10 % redondeado a $ 100", (await precioPlan(planesAum[0].id)) === Math.max(100, Math.round((antes * 1.1) / 100) * 100))
      if (otroPlanAntes !== null) chequeo("los planes no elegidos no cambian", (await precioPlan(planesAum[1].id)) === otroPlanAntes)
      const bebidasDespues = (await admin.from("productos").select("id, precio").in("id", bebidasAntes.map((p) => p.id))).data ?? []
      chequeo("los productos de la categoría elegida suben", bebidasDespues.length > 0 && bebidasDespues.every((p) => Number(p.precio) === Math.max(100, Math.round((Number(bebidasAntes.find((b) => b.id === p.id)!.precio) * 1.1) / 100) * 100)))
      const snacksDespues = (await admin.from("productos").select("id, precio").in("id", snacksAntes.map((p) => p.id))).data ?? []
      chequeo("las demás categorías no cambian", snacksDespues.every((p) => Number(p.precio) === Number(snacksAntes.find((b) => b.id === p.id)!.precio)))
      const despues = await precioPlan(planesAum[0].id)
      const prog = await dueno.rpc("programar_aumento", aum({ p_desde: enDias(3) }))
      chequeo("un aumento a futuro queda programado sin tocar precios", !prog.error && (await precioPlan(planesAum[0].id)) === despues)
      chequeo("recepción no ve los aumentos", ((await sofia.from("aumentos_precios").select("id")).data ?? []).length === 0)
      chequeo("el dueño los ve", ((await dueno.from("aumentos_precios").select("id").eq("estado", "pendiente")).data ?? []).length >= 1)
      chequeo("se puede cancelar mientras está pendiente", !(await dueno.rpc("cancelar_aumento", { p_id: prog.data as string })).error)
      chequeo("y no dos veces", !!(await dueno.rpc("cancelar_aumento", { p_id: prog.data as string })).error)
      await admin.from("aumentos_precios").insert({ gym_id: gymDemo.id, porcentaje: 10, redondeo: 1, planes: [planesAum[0].id], categorias: [], aplicar_desde: enDias(-1) })
      const aplicados = await sofia.rpc("aplicar_aumentos_pendientes")
      chequeo("el día indicado se aplica solo, aunque entre recepción", aplicados.data === 1 && (await precioPlan(planesAum[0].id)) === Math.round(despues * 1.1))
      chequeo("y no se aplica dos veces", (await sofia.rpc("aplicar_aumentos_pendientes")).data === 0)
    }
  } finally {
    for (const p of planesAum) await admin.from("planes").update({ precio: p.precio }).eq("id", p.id)
    for (const p of prodsAum) await admin.from("productos").update({ precio: p.precio }).eq("id", p.id)
    await admin.from("aumentos_precios").delete().eq("gym_id", gymDemo.id)
  }

  console.log("\nReservas de clases con cupo")
  const manana = new Date(new Date(enDias(1) + "T12:00:00").getTime())
  const fechaManana = enDias(1)
  const diaManana = ((manana.getDay() + 6) % 7) + 1
  const anaFila = (await admin.from("socios").select("id, plan_id, vencimiento, activo").eq("id", ana.id).single()).data!
  const horarioDatos = { actividad: "Funcional E2E", instructor: "Profe", dia_semana: diaManana, hora: "10:00", duracion_min: 60, cupo: 1 }
  chequeo("recepción no puede crear horarios", !!(await sofia.rpc("guardar_horario_clase", { p_horario: horarioDatos })).error)
  const cupoMal = await dueno.rpc("guardar_horario_clase", { p_horario: { ...horarioDatos, cupo: 0 } })
  chequeo("rechaza un cupo de 0, con el motivo", !!cupoMal.error && /cupo/i.test(cupoMal.error.details ?? ""))
  const hor = await dueno.rpc("guardar_horario_clase", { p_horario: horarioDatos })
  chequeo("el dueño crea un horario semanal", !hor.error && !!hor.data, hor.error?.message)
  const horId = hor.data as string
  try {
    await admin.from("socio_pins").delete().eq("socio_id", juan.id)
    await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)
    // Ana con un plan por clase: así lo único que la frena es el cupo (su cuota real puede estar vencida).
    const planPorClase = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("tipo", "por_clase").limit(1).single()).data!
    await admin.from("socios").update({ plan_id: planPorClase.id, activo: true }).eq("id", ana.id)
    const res1 = await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: juan.id })
    chequeo("recepción anota a un socio", !res1.error, res1.error?.message)
    const dos = await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: juan.id })
    chequeo("no se anota dos veces", !!dos.error && dos.error.message.includes("YA_RESERVADA"))
    const llena = await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: ana.id })
    chequeo("con el cupo lleno no entra nadie más", !!llena.error && llena.error.message.includes("CLASE_COMPLETA"))
    chequeo("no se reserva un día que no tiene esa clase", !!(await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: enDias(2), p_socio: ana.id })).error)
    chequeo("ni a más de 7 días", !!(await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: enDias(8), p_socio: ana.id })).error)
    chequeo("el dueño de otro gimnasio no anota en esta clase", !!(await otro.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: juan.id })).error)
    chequeo("el otro gimnasio no ve la grilla ni las reservas", ((await otro.from("clases_horarios").select("id").eq("id", horId)).data ?? []).length === 0 && ((await otro.from("clases_reservas").select("id").eq("horario_id", horId)).data ?? []).length === 0)
    const reservaJuan = (await sofia.from("clases_reservas").select("id").eq("horario_id", horId).eq("socio_id", juan.id).single()).data!
    chequeo("recepción saca a un socio de la clase", !(await sofia.rpc("cancelar_reserva", { p_reserva: reservaJuan.id })).error)

    // Desde la app del socio
    const vjC = (await admin.rpc("qr_vincular", { p_token: tokenQRr, p_dni: "40112908" })).data as unknown as RQ
    const baseC = { p_token: tokenQRr, p_dispositivo: vjC.dispositivo!, p_pin: "4821" }
    await anon.rpc("qr_pin_crear", { ...baseC, p_codigo: await codigoAlta(juan.id) })
    type RC = { ok?: boolean; error?: string; clases?: { horario_id: string; fecha: string; ocupados: number; reservada: boolean; cupo: number }[] }
    const verClases = async () => ((await anon.rpc("qr_clases", baseC)).data as unknown as RC).clases?.find((c) => c.horario_id === horId && c.fecha === fechaManana)
    chequeo("el socio ve la clase de mañana con su cupo", (await verClases())?.cupo === 1 && (await verClases())?.reservada === false)
    chequeo("los socios necesitan el PIN para ver las clases", ((await anon.rpc("qr_clases", { ...baseC, p_pin: "0000" })).data as unknown as RC).error === "PIN_INCORRECTO")
    const resApp = (await anon.rpc("qr_clase_reservar", { ...baseC, p_horario: horId, p_fecha: fechaManana })).data as unknown as RC
    chequeo("el socio reserva desde la app", resApp.ok === true && (await verClases())?.reservada === true, JSON.stringify(resApp))
    const llenaApp = await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: ana.id })
    chequeo("y ese lugar ya no lo puede tomar otro", !!llenaApp.error && llenaApp.error.message.includes("CLASE_COMPLETA"))
    const cancApp = (await anon.rpc("qr_clase_cancelar", { ...baseC, p_horario: horId, p_fecha: fechaManana })).data as unknown as RC
    chequeo("el socio cancela con tiempo", cancApp.ok === true && (await verClases())?.ocupados === 0)

    // Lista de espera
    type RE = { ok?: boolean; error?: string; clases?: { horario_id: string; fecha: string; esperando: number; posicion_espera: number | null; reservada: boolean }[] }
    const esperar = async (si = true) => (await anon.rpc(si ? "qr_clase_esperar" : "qr_clase_salir_espera", { ...baseC, p_horario: horId, p_fecha: fechaManana })).data as unknown as RE
    const verEspera = async () => ((await anon.rpc("qr_clases", baseC)).data as unknown as RE).clases?.find((c) => c.horario_id === horId && c.fecha === fechaManana)
    chequeo("con lugar libre no se anota en la espera (reserva directo)", (await esperar()).error === "CLASE_CON_LUGAR")
    await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: ana.id })
    const e1 = await esperar()
    const v1 = await verEspera()
    chequeo("con la clase llena, el socio se anota en la espera", e1.ok === true && v1?.posicion_espera === 1 && v1?.esperando === 1, JSON.stringify(e1))
    chequeo("no se anota dos veces", (await esperar()).error === "YA_EN_ESPERA")
    chequeo("con otro PIN no", ((await anon.rpc("qr_clase_esperar", { ...baseC, p_pin: "0000", p_horario: horId, p_fecha: fechaManana })).data as unknown as RE).ok !== true)
    chequeo("recepción ve la lista de espera", ((await sofia.from("clases_espera").select("id").eq("horario_id", horId)).data ?? []).length === 1)
    chequeo("otro gimnasio y sin sesión no la ven", ((await otro.from("clases_espera").select("id").eq("horario_id", horId)).data ?? []).length === 0 && ((await anon.from("clases_espera").select("id")).data ?? []).length === 0)
    chequeo("no se escribe directo en la lista", !!(await anon.from("clases_espera").insert({ gym_id: gymDemo.id, horario_id: horId, fecha: fechaManana, socio_id: juan.id })).error)
    const reservaAna = (await sofia.from("clases_reservas").select("id").eq("horario_id", horId).eq("socio_id", ana.id).single()).data!
    await sofia.rpc("cancelar_reserva", { p_reserva: reservaAna.id })
    const promovida = (await admin.from("clases_reservas").select("origen, aviso_pendiente").eq("horario_id", horId).eq("socio_id", juan.id).maybeSingle()).data
    chequeo("al liberarse el lugar, el primero de la espera entra solo (y queda el aviso pendiente)", promovida?.origen === "espera" && promovida.aviso_pendiente === true && (await verEspera())?.reservada === true)
    chequeo("y sale de la lista de espera", ((await admin.from("clases_espera").select("id").eq("horario_id", horId)).data ?? []).length === 0)
    // Ahora Juan ocupa el lugar y Ana espera; si Juan cancela pero Ana no cumple las reglas, no entra.
    await admin.from("clases_espera").insert({ gym_id: gymDemo.id, horario_id: horId, fecha: fechaManana, socio_id: ana.id })
    const planMensualE = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("tipo", "mensual").limit(1).single()).data!
    await admin.from("socios").update({ plan_id: planMensualE.id, vencimiento: "2020-01-01" }).eq("id", ana.id)
    await anon.rpc("qr_clase_cancelar", { ...baseC, p_horario: horId, p_fecha: fechaManana })
    chequeo("si el primero de la espera tiene la cuota vencida, no entra (sigue esperando)", ((await admin.from("clases_reservas").select("id").eq("horario_id", horId)).data ?? []).length === 0 && ((await admin.from("clases_espera").select("id").eq("socio_id", ana.id)).data ?? []).length === 1)
    await admin.from("socios").update({ plan_id: planPorClase.id }).eq("id", ana.id)
    const espAna = (await admin.from("clases_espera").select("id").eq("socio_id", ana.id).single()).data!
    chequeo("el dueño de otro gimnasio no saca a nadie de la espera", !!(await otro.rpc("quitar_de_espera", { p_espera: espAna.id })).error)
    chequeo("recepción saca a alguien de la espera", !(await sofia.rpc("quitar_de_espera", { p_espera: espAna.id })).error && ((await admin.from("clases_espera").select("id").eq("socio_id", ana.id)).data ?? []).length === 0)
    // Juan se anota y sale; y si se da de baja, sale solo.
    await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: ana.id })
    await esperar()
    chequeo("el socio sale de la espera", (await esperar(false)).ok === true && (await verEspera())?.posicion_espera === null)
    await esperar()
    // Con más cupo, el que esperaba entra solo.
    const masCupo = await dueno.rpc("guardar_horario_clase", { p_horario: { ...horarioDatos, id: horId, cupo: 2 } })
    const porCupo = (await admin.from("clases_reservas").select("id, origen, aviso_pendiente").eq("horario_id", horId).eq("socio_id", juan.id).maybeSingle()).data
    chequeo("al subir el cupo, entra el primero de la lista de espera", !masCupo.error && porCupo?.origen === "espera" && porCupo.aviso_pendiente === true, masCupo.error?.message)
    await admin.from("clases_horarios").update({ cupo: 1 }).eq("id", horId)
    await admin.from("clases_reservas").delete().eq("id", porCupo?.id ?? "00000000-0000-0000-0000-000000000000")
    await esperar()
    await admin.from("socios").update({ activo: false }).eq("id", juan.id)
    chequeo("quien se da de baja sale de las listas de espera", ((await admin.from("clases_espera").select("id").eq("socio_id", juan.id)).data ?? []).length === 0)
    await admin.from("socios").update({ activo: true }).eq("id", juan.id)
    await admin.from("clases_reservas").delete().eq("horario_id", horId)

    // Cuota vencida
    const planMensual = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("tipo", "mensual").limit(1).single()).data!
    await admin.from("socios").update({ plan_id: planMensual.id, vencimiento: "2020-01-01", activo: true }).eq("id", ana.id)
    const sinCuota = await sofia.rpc("reservar_clase", { p_horario: horId, p_fecha: fechaManana, p_socio: ana.id })
    chequeo("con la cuota vencida no se puede reservar, con el motivo", !!sinCuota.error && sinCuota.error.message.includes("RESERVA_SIN_CUOTA") && /vencida/.test(sinCuota.error.details ?? ""))
    chequeo("recepción no puede archivar horarios", !!(await sofia.rpc("archivar_horario_clase", { p_id: horId, p_activo: false })).error)
    chequeo("archivado, la clase deja de verse en la app", !(await dueno.rpc("archivar_horario_clase", { p_id: horId, p_activo: false })).error && !(await verClases()))
  } finally {
    await admin.from("socios").update({ plan_id: anaFila.plan_id, vencimiento: anaFila.vencimiento, activo: anaFila.activo }).eq("id", ana.id)
    await admin.from("clases_horarios").delete().eq("id", horId)
    await admin.from("socio_pins").delete().eq("socio_id", juan.id)
    await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)
  }

  console.log("\nAsistencia a clases")
  {
    const dow = (f: string) => ((new Date(f + "T12:00:00").getDay() + 6) % 7) + 1
    const ahoraAr = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date())
    const [hh, mm] = ahoraAr.split(":").map(Number)
    const enUnaHora = hh < 22 ? `${String(hh + 1).padStart(2, "0")}:${String(mm).padStart(2, "0")}` : null
    const juanAntes = (await admin.from("socios").select("ultima_asistencia").eq("id", juan.id).single()).data!
    const horario = async (fecha: string, hora: string) =>
      (await admin.from("clases_horarios").insert({ gym_id: gymDemo.id, sede_id: sedeDemo.id, actividad: "Asistencia E2E", dia_semana: dow(fecha), hora, duracion_min: 60, cupo: 5 }).select("id").single()).data!.id
    const reserva = async (horarioId: string, fecha: string) =>
      (await admin.from("clases_reservas").insert({ gym_id: gymDemo.id, horario_id: horarioId, fecha, socio_id: juan.id, origen: "personal" }).select("id").single()).data!.id
    const horarios: string[] = []
    let asistenciaId: string | null = null
    try {
      const hAyer = await horario(enDias(-1), "08:00")
      const hManana = await horario(enDias(1), "08:00")
      horarios.push(hAyer, hManana)
      const rAyer = await reserva(hAyer, enDias(-1))
      const rManana = await reserva(hManana, enDias(1))
      const marca = await sofia.rpc("marcar_asistencia_clase", { p_reservas: [rAyer], p_estado: "ausente" })
      const fila = (await admin.from("clases_reservas").select("asistencia, asistencia_por").eq("id", rAyer).single()).data
      chequeo("recepción marca que faltó a una clase que ya pasó", !marca.error && fila?.asistencia === "ausente" && fila.asistencia_por === sofiaId, marca.error?.message)
      chequeo("no se marca una clase que todavía no empezó", !!(await sofia.rpc("marcar_asistencia_clase", { p_reservas: [rManana], p_estado: "presente" })).error)
      chequeo("un estado inválido se rechaza", !!(await sofia.rpc("marcar_asistencia_clase", { p_reservas: [rAyer], p_estado: "tarde" })).error)
      chequeo("otro gimnasio no marca reservas ajenas", !!(await otro.rpc("marcar_asistencia_clase", { p_reservas: [rAyer], p_estado: "presente" })).error)
      chequeo("sin sesión no se marca", !!(await anon.rpc("marcar_asistencia_clase", { p_reservas: [rAyer], p_estado: "presente" })).error)
      const directo = await sofia.from("clases_reservas").update({ asistencia: "presente" }).eq("id", rAyer).select("id")
      chequeo("no se cambia la asistencia sin la función", !!directo.error || (directo.data ?? []).length === 0)
      const desmarca = await sofia.rpc("marcar_asistencia_clase", { p_reservas: [rAyer], p_estado: null as unknown as string })
      chequeo("se puede desmarcar", !desmarca.error && (await admin.from("clases_reservas").select("asistencia").eq("id", rAyer).single()).data?.asistencia === null, desmarca.error?.message)
      if (enUnaHora) {
        const hHoy = await horario(enDias(0), enUnaHora)
        horarios.push(hHoy)
        const rHoy = await reserva(hHoy, enDias(0))
        asistenciaId = (await admin.from("asistencias").insert({ gym_id: gymDemo.id, socio_id: juan.id, sede_id: sedeDemo.id, origen: "recepcion" }).select("id").single()).data!.id
        const auto = (await admin.from("clases_reservas").select("asistencia, asistencia_por").eq("id", rHoy).single()).data
        chequeo("la llegada al gimnasio marca sola que vino a la clase", auto?.asistencia === "presente" && auto.asistencia_por === null)
      }
    } finally {
      if (asistenciaId) await admin.from("asistencias").delete().eq("id", asistenciaId)
      if (horarios.length) {
        await admin.from("clases_reservas").delete().in("horario_id", horarios)
        await admin.from("clases_horarios").delete().in("id", horarios)
      }
      await admin.from("socios").update({ ultima_asistencia: juanAntes.ultima_asistencia }).eq("id", juan.id)
    }
  }

  console.log("\nAvisos de cuota por email")
  chequeo("recepción no puede activar los avisos por email", ((await sofia.from("gyms").update({ avisos_email: true }).eq("id", gymDemo.id).select("id")).data ?? []).length === 0)
  const actAvisos = await dueno.from("gyms").update({ avisos_email: true }).eq("id", gymDemo.id).select("avisos_email")
  chequeo("el dueño sí", !actAvisos.error && actAvisos.data?.[0]?.avisos_email === true, actAvisos.error?.message)
  await admin.from("gyms").update({ avisos_email: false }).eq("id", gymDemo.id)
  chequeo("sin sesión nadie da de baja a un socio", ((await anon.from("socios").update({ avisos_email: false }).eq("id", juan.id).select("id")).data ?? []).length === 0)
  chequeo("el registro de avisos solo acepta email o WhatsApp", !!(await admin.from("recordatorios").insert({ gym_id: gymDemo.id, socio_id: juan.id, tipo: "vencida", canal: "paloma" })).error)
  console.log("\nMulti-sede")
  chequeo("recepción no puede crear sedes", !!(await sofia.rpc("guardar_sede", { p_sede: { nombre: "Sede trucha" } })).error)
  const nuevaSede = await dueno.rpc("guardar_sede", { p_sede: { nombre: "Sede E2E", direccion: "Calle 123" } })
  chequeo("el dueño crea una sede", !nuevaSede.error && !!nuevaSede.data, nuevaSede.error?.message)
  const sede2 = nuevaSede.data as string
  const duenoId = (await dueno.auth.getUser()).data.user!.id
  try {
    chequeo("la sede nueva arranca con stock en cero", ((await admin.from("stock_sedes").select("stock").eq("sede_id", sede2)).data ?? []).every((x) => x.stock === 0))
    chequeo("recepción no puede editar sedes", ((await sofia.from("sedes").update({ nombre: "Hackeada" }).eq("id", sede2).select("id")).data ?? []).length === 0)
    chequeo("el otro gimnasio no ve la sede", ((await otro.from("sedes").select("id").eq("id", sede2)).data ?? []).length === 0)

    // "Todas": solo para mirar
    await dueno.rpc("elegir_sede", { p_sede: null as unknown as string })
    chequeo("con dos sedes y “Todas”, el dueño no tiene sede para registrar", (await dueno.rpc("mi_sede")).data === null)
    const sinSede = await dueno.rpc("registrar_asistencia", { p_socio: juan.id })
    chequeo("y no puede registrar una llegada sin elegir sede", !!sinSede.error && sinSede.error.message.includes("ELEGI_SEDE"))

    // Stock separado por sede
    await dueno.rpc("elegir_sede", { p_sede: sede2 })
    chequeo("el dueño elige la sede nueva", (await dueno.rpc("mi_sede")).data === sede2)
    const prodS = (await admin.from("stock_sedes").select("producto_id, stock").eq("sede_id", sedeDemo.id).gte("stock", 1).limit(1).single()).data!
    const ent = await dueno.rpc("ajustar_stock", { p_producto: prodS.producto_id, p_tipo: "entrada", p_cantidad: 5, p_nota: "Prueba E2E" })
    const stockEn = async (sede: string) => (await admin.from("stock_sedes").select("stock").eq("producto_id", prodS.producto_id).eq("sede_id", sede).single()).data!.stock
    chequeo("la mercadería entra solo a la sede elegida", !ent.error && (await stockEn(sede2)) === 5 && (await stockEn(sedeDemo.id)) === prodS.stock, ent.error?.message)
    const cajaVieja = (await admin.from("cajas").select("id").eq("usuario_id", duenoId).is("cierre", null).maybeSingle()).data
    if (cajaVieja) await admin.from("cajas").update({ cierre: new Date().toISOString(), monto_contado: 0 }).eq("id", cajaVieja.id)
    const caja2 = await dueno.rpc("abrir_caja", { p_monto_inicial: 0, p_observaciones: "E2E" })
    chequeo("la caja se abre en la sede elegida", !caja2.error && (await admin.from("cajas").select("sede_id").eq("id", caja2.data as string).single()).data?.sede_id === sede2, caja2.error?.message)
    const venta2 = await dueno.rpc("vender", { p_items: [{ productoId: prodS.producto_id, cantidad: 2 }], p_medio: "efectivo" })
    chequeo("la venta descuenta el stock de esa sede y no el de la otra", !venta2.error && (await stockEn(sede2)) === 3 && (await stockEn(sedeDemo.id)) === prodS.stock, venta2.error?.message)
    chequeo("el movimiento de caja queda en esa sede", (await admin.from("movimientos").select("sede_id").eq("id", venta2.data as string).single()).data?.sede_id === sede2)
    const sinStock = await dueno.rpc("vender", { p_items: [{ productoId: prodS.producto_id, cantidad: 4 }], p_medio: "efectivo" })
    chequeo("no se vende más de lo que hay en la sede", !!sinStock.error && sinStock.error.message.includes("SIN_STOCK"))
    const anu2 = await dueno.rpc("anular_movimiento", { p_movimiento: venta2.data as string, p_motivo: "Prueba E2E" })
    chequeo("anular la venta devuelve el stock a esa sede", !anu2.error && (await stockEn(sede2)) === 5, anu2.error?.message)

    // QR por sede
    const s2 = (await admin.from("sedes").select("qr_token").eq("id", sede2).single()).data!
    chequeo("cada sede tiene su propio QR", s2.qr_token !== sedeDemo.qr_token)
    await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)
    // Sin ingresos recientes (si no, el QR no lo vuelve a contar dentro de las 3 horas).
    await admin.from("asistencias").delete().eq("socio_id", juan.id).gte("fecha", new Date(Date.now() - 4 * 3600e3).toISOString())
    const vincS2 = (await admin.rpc("qr_vincular", { p_token: s2.qr_token, p_dni: "40112908" })).data as unknown as RQ
    const asisS2 = (await admin.from("asistencias").select("sede_id").eq("socio_id", juan.id).order("fecha", { ascending: false }).limit(1).single()).data
    chequeo("el ingreso por el QR de una sede queda en esa sede", vincS2.ok === true && asisS2?.sede_id === sede2)
    const otraSede = (await anon.rpc("qr_ingresar", { p_token: (await tokenSede(admin, gymDemo.id)).qr_token, p_dispositivo: vincS2.dispositivo ?? "00000000-0000-4000-8000-000000000000" })).data as unknown as RQ
    chequeo("el mismo celular sirve en la otra sede del gimnasio", otraSede?.ok === true, JSON.stringify(otraSede))

    // Recepción asignada a una sede
    const asig = await dueno.from("perfiles").update({ sede_id: sede2 }).eq("id", sofiaId).select("sede_id")
    chequeo("el dueño asigna a recepción a una sede", !asig.error && asig.data?.[0]?.sede_id === sede2, asig.error?.message)
    chequeo("recepción trabaja en su sede", (await sofia.rpc("mi_sede")).data === sede2)
    chequeo("y no puede cambiarse de sede", !!(await sofia.rpc("elegir_sede", { p_sede: sedeDemo.id })).error)
    chequeo("recepción no puede asignarse una sede", !!(await sofia.from("perfiles").update({ sede_id: null }).eq("id", sofiaId).select("id")).error || ((await sofia.from("perfiles").update({ sede_id: null }).eq("id", sofiaId).select("id")).data ?? []).length === 0)

    // Archivar
    chequeo("no se puede archivar la única sede activa del otro gimnasio", !!(await otro.rpc("archivar_sede", { p_id: (await tokenSede(otro)).id, p_activo: false })).error)
    chequeo("archivar una sede pausa su QR", !(await dueno.rpc("archivar_sede", { p_id: sede2, p_activo: false })).error && ((await anon.rpc("qr_gimnasio", { p_token: s2.qr_token })).data ?? [])[0]?.activo === false)
  } finally {
    await admin.from("perfiles").update({ sede_id: null, sede_actual: null }).in("id", [sofiaId, duenoId])
    await admin.from("cajas").update({ cierre: new Date().toISOString(), monto_contado: 0 }).eq("sede_id", sede2).is("cierre", null)
    const cajasS2 = ((await admin.from("cajas").select("id").eq("sede_id", sede2)).data ?? []).map((c) => c.id)
    await admin.from("movimientos_stock").delete().eq("sede_id", sede2)
    if (cajasS2.length) await admin.from("movimientos").delete().in("caja_id", cajasS2)
    await admin.from("cajas").delete().eq("sede_id", sede2)
    await admin.from("asistencias").delete().eq("sede_id", sede2)
    await admin.from("sedes").delete().eq("id", sede2)
    await admin.from("socio_dispositivos").delete().eq("socio_id", juan.id)
  }

  console.log("\nCobro con link de Mercado Pago")
  const juanAntes = (await admin.from("socios").select("plan_id, vencimiento, clases_restantes, activo").eq("id", juan.id).single()).data!
  const planMP = (await admin.from("planes").select("id, precio").eq("gym_id", gymDemo.id).eq("tipo", "mensual").eq("activo", true).limit(1).single()).data!
  await admin.from("mp_cuentas").delete().eq("gym_id", gymDemo.id)
  const sinMP = await sofia.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })
  chequeo("sin Mercado Pago conectado no se generan links", !!sinMP.error && sinMP.error.message.includes("MP_SIN_CONECTAR"))
  await admin.from("mp_cuentas").insert({ gym_id: gymDemo.id, mp_user_id: "e2e", token_cifrado: "x", refresh_cifrado: "x", expira_en: new Date(Date.now() + 90 * 86400e3).toISOString() })
  const idsPago: string[] = []
  try {
    chequeo("nadie lee las cuentas de Mercado Pago sin la clave secreta", ((await dueno.from("mp_cuentas").select("*")).data ?? []).length === 0 && ((await anon.from("mp_cuentas").select("*")).data ?? []).length === 0)
    chequeo("el personal ve que está conectado (sin los tokens)", ((await sofia.rpc("mp_conectado")).data as { conectado?: boolean } | null)?.conectado === true)
    const link1 = await sofia.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })
    const p1 = link1.data as unknown as { id: string; monto: number } | null
    if (p1) idsPago.push(p1.id)
    chequeo("recepción genera el pago por el precio del plan", !link1.error && Number(p1?.monto) === Number(planMP.precio), link1.error?.message)
    await admin.rpc("guardar_link_pago_online", { p_id: p1!.id, p_preference: "pref-e2e", p_link: "https://www.mercadopago.com.ar/checkout/e2e" })
    const link2 = (await sofia.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })).data as unknown as { id: string; link: string }
    chequeo("si ya hay un link vigente, lo reusa (no duplica)", link2?.id === p1!.id && link2.link.includes("e2e"))
    chequeo("el dueño de otro gimnasio no genera links para este socio", !!(await otro.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })).error)
    chequeo("solo el servidor puede guardar links y acreditar", !!(await dueno.rpc("acreditar_pago_online", { p_id: p1!.id, p_mp_payment_id: "1", p_monto: 999999 })).error && !!(await dueno.rpc("guardar_link_pago_online", { p_id: p1!.id, p_preference: "x", p_link: "https://evil.example" })).error)
    const corto = await admin.rpc("acreditar_pago_online", { p_id: p1!.id, p_mp_payment_id: "111", p_monto: Number(planMP.precio) - 1 })
    chequeo("no acredita si Mercado Pago informa un monto menor", !!corto.error && corto.error.message.includes("MONTO_DISTINTO"))
    const ok = await admin.rpc("acreditar_pago_online", { p_id: p1!.id, p_mp_payment_id: "111", p_monto: Number(planMP.precio) })
    const juanDespues = (await admin.from("socios").select("plan_id, vencimiento, activo").eq("id", juan.id).single()).data!
    chequeo("el pago aprobado acredita la cuota: plan y vencimiento", ok.data === "ACREDITADO" && juanDespues.plan_id === planMP.id && !!juanDespues.vencimiento && juanDespues.activo, ok.error?.message ?? String(ok.data))
    const pagoOnline = (await admin.from("pagos_online").select("estado, pago_id").eq("id", p1!.id).single()).data!
    const movMP = (await admin.from("pagos").select("medio, movimiento:movimientos(caja_id, medio, monto)").eq("id", pagoOnline.pago_id!).single()).data
    chequeo("queda como ingreso de Mercado Pago, sin caja", pagoOnline.estado === "aprobado" && movMP?.medio === "mercado_pago" && (movMP?.movimiento as { caja_id: string | null } | null)?.caja_id === null)
    chequeo("un aviso repetido no acredita dos veces", (await admin.rpc("acreditar_pago_online", { p_id: p1!.id, p_mp_payment_id: "111", p_monto: Number(planMP.precio) })).data === "YA_ACREDITADO" && ((await admin.from("movimientos").select("id").eq("gym_id", gymDemo.id).like("descripcion", "%(online)")).data ?? []).length === 1)
    const movId = ((await admin.from("pagos").select("movimiento_id").eq("id", pagoOnline.pago_id!).single()).data!).movimiento_id
    const anuMP = await dueno.rpc("anular_movimiento", { p_movimiento: movId, p_motivo: "Prueba E2E" })
    chequeo("el dueño puede anular un cobro online y la cuota vuelve atrás", !anuMP.error && (await admin.from("socios").select("vencimiento").eq("id", juan.id).single()).data?.vencimiento === juanAntes.vencimiento, anuMP.error?.message)
    chequeo("el otro gimnasio no ve los pagos online", ((await otro.from("pagos_online").select("id")).data ?? []).length === 0)
    // Con el descuento fijo del socio, el link sale con descuento y el pago lo guarda.
    const descMP = (await admin.from("descuentos").insert({ gym_id: gymDemo.id, nombre: "Estudiante E2E", tipo: "porcentaje", valor: 20 }).select("id").single()).data!
    await admin.from("socios").update({ descuento_id: descMP.id }).eq("id", juan.id)
    const conDesc = await sofia.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })
    const pd = conDesc.data as unknown as { id: string; monto: number; monto_lista: number; descuento: string | null } | null
    if (pd) idsPago.push(pd.id)
    const esperado = Math.round(Number(planMP.precio) * 0.8)
    chequeo("el link usa el descuento fijo del socio", !conDesc.error && Number(pd?.monto) === esperado && Number(pd?.monto_lista) === Number(planMP.precio) && pd?.descuento === "Estudiante E2E", conDesc.error?.message ?? JSON.stringify(pd))
    const accDesc = await admin.rpc("acreditar_pago_online", { p_id: pd!.id, p_mp_payment_id: "222", p_monto: esperado })
    const pagoDesc = (await admin.from("pagos").select("monto, monto_lista, descuento_nombre").eq("id", ((await admin.from("pagos_online").select("pago_id").eq("id", pd!.id).single()).data!).pago_id!).single()).data
    chequeo("al acreditarse, el pago guarda el descuento y el precio de lista", accDesc.data === "ACREDITADO" && Number(pagoDesc?.monto) === esperado && Number(pagoDesc?.monto_lista) === Number(planMP.precio) && pagoDesc?.descuento_nombre === "Estudiante E2E", accDesc.error?.message)
    await admin.from("descuentos").update({ activo: false }).eq("id", descMP.id)
    const sinDescVig = (await sofia.rpc("crear_pago_online", { p_socio: juan.id, p_plan: planMP.id })).data as unknown as { id: string; monto: number } | null
    if (sinDescVig) idsPago.push(sinDescVig.id)
    chequeo("si el descuento ya no está activo, el link va a precio de lista", Number(sinDescVig?.monto) === Number(planMP.precio))
    const web = await fetch(`${process.env.SITIO_VERIFICAR ?? "http://localhost:3000"}/api/mercadopago/webhook?g=no-es-un-gym`, { method: "POST", body: "{}" }).then((r) => r.status).catch(() => 0)
    chequeo("el aviso de Mercado Pago ignora pedidos inválidos sin romperse", web === 200 || web === 0, `HTTP ${web}`)
  } finally {
    const pagosE2E = ((await admin.from("pagos_online").select("pago_id").in("id", idsPago)).data ?? []).map((p) => p.pago_id).filter((x): x is string => !!x)
    const movsE2E = ((await admin.from("pagos").select("movimiento_id").in("id", pagosE2E)).data ?? []).map((p) => p.movimiento_id)
    await admin.from("pagos_online").delete().eq("gym_id", gymDemo.id)
    if (pagosE2E.length) await admin.from("pagos").delete().in("id", pagosE2E)
    if (movsE2E.length) await admin.from("movimientos").delete().in("id", movsE2E)
    await admin.from("socios").update({ ...juanAntes, descuento_id: null }).eq("id", juan.id)
    await admin.from("descuentos").delete().eq("gym_id", gymDemo.id).eq("nombre", "Estudiante E2E")
    await admin.from("mp_cuentas").delete().eq("gym_id", gymDemo.id)
  }

  console.log("\nLlegadas registradas sin conexión")
  {
    const juanAntes = (await admin.from("socios").select("ultima_asistencia, clases_restantes").eq("id", juan.id).single()).data!
    const clave = crypto.randomUUID()
    const hace2h = new Date(Date.now() - 2 * 3600_000).toISOString()
    const diferida = (p: { fecha?: string; clienteId?: string; sede?: string; socio?: string }) => ({
      p_socio: p.socio ?? juan.id,
      p_fecha: p.fecha ?? hace2h,
      p_cliente_id: p.clienteId ?? clave,
      p_sede: p.sede ?? sedeDemo.id,
    })
    const claves = [clave]
    try {
      const primera = await sofia.rpc("registrar_asistencia_diferida", diferida({}))
      const fila = (await admin.from("asistencias").select("fecha, sede_id, usuario_id").eq("cliente_id", clave).single()).data
      chequeo(
        "recepción envía una llegada guardada con su hora real y su sede",
        !primera.error && !!fila && Math.abs(Date.parse(fila.fecha) - Date.parse(hace2h)) < 1000 && fila.sede_id === sedeDemo.id && fila.usuario_id === sofiaId,
        primera.error?.message,
      )
      const repetida = await sofia.rpc("registrar_asistencia_diferida", diferida({}))
      const cuantas = ((await admin.from("asistencias").select("id").eq("cliente_id", clave)).data ?? []).length
      chequeo("reenviarla no la duplica", !repetida.error && (repetida.data as { repetida?: boolean })?.repetida === true && cuantas === 1, repetida.error?.message)
      const vieja = await sofia.rpc("registrar_asistencia_diferida", diferida({ clienteId: crypto.randomUUID(), fecha: new Date(Date.now() - 40 * 86400_000).toISOString() }))
      chequeo("rechaza una llegada de hace más de 30 días", !!vieja.error && vieja.error.message.includes("FECHA_INVALIDA"))
      const futura = crypto.randomUUID()
      claves.push(futura)
      const adelantada = await sofia.rpc("registrar_asistencia_diferida", diferida({ clienteId: futura, fecha: new Date(Date.now() + 3 * 86400_000).toISOString() }))
      const filaFutura = (await admin.from("asistencias").select("fecha").eq("cliente_id", futura).single()).data
      chequeo("con el reloj adelantado se anota con la hora actual", !adelantada.error && !!filaFutura && Date.parse(filaFutura.fecha) <= Date.now() + 1000, adelantada.error?.message)
      const ajena = await otro.rpc("registrar_asistencia_diferida", diferida({}))
      chequeo("otro gimnasio no puede registrar llegadas acá (ni reusando la misma clave)", !!ajena.error && !ajena.data, ajena.error?.message)
      const ajenaSuSede = (await admin.from("sedes").select("id").eq("gym_id", nuevo.data!).limit(1).single()).data!
      const ajenaSocio = await otro.rpc("registrar_asistencia_diferida", diferida({ sede: ajenaSuSede.id }))
      chequeo("ni con una sede suya: el socio no es de su gimnasio", !!ajenaSocio.error && ajenaSocio.error.message.includes("SOCIO_INEXISTENTE"), ajenaSocio.error?.message)
      const enOtraSede = await dueno.rpc("registrar_asistencia_diferida", diferida({ clienteId: crypto.randomUUID(), sede: ajenaSuSede.id }))
      chequeo("no se puede anotar una llegada en la sede de otro gimnasio", !!enOtraSede.error && enOtraSede.error.message.includes("SEDE_INVALIDA"), enOtraSede.error?.message)
      const anonDif = await anon.rpc("registrar_asistencia_diferida", diferida({ clienteId: crypto.randomUUID() }))
      chequeo("sin sesión no se puede llamar", !!anonDif.error && /permission denied/i.test(anonDif.error.message), anonDif.error?.message)
    } finally {
      await admin.from("asistencias").delete().in("cliente_id", claves)
      await admin.from("socios").update(juanAntes).eq("id", juan.id)
    }
  }

  console.log("\nCobros, ventas y movimientos hechos sin conexión")
  {
    const cajaSofia = (await admin.from("cajas").select("id, sede_id").eq("usuario_id", sofiaId).is("cierre", null).single()).data!
    const cerradaSofia = (await admin.from("cajas").select("id").eq("usuario_id", sofiaId).not("cierre", "is", null).limit(1).single()).data!
    const belen = (await admin.from("socios").select("id, plan_id, vencimiento, activo, clases_restantes").eq("dni", "44431737").single()).data!
    const plan = (await admin.from("planes").select("id, tipo, duracion_dias, precio").eq("id", belen.plan_id!).single()).data!
    const g = (await admin.from("gyms").select("venc_tipo, venc_dias, venc_dia, zona_horaria").eq("id", gymId).single()).data!
    const prodV = (await admin.from("stock_sedes").select("producto_id, stock").eq("sede_id", cajaSofia.sede_id).gte("stock", 2).limit(1).single()).data!
    const hace3h = new Date(Date.now() - 3 * 3600_000)
    const claves: string[] = []
    const clave = () => {
      const c = crypto.randomUUID()
      claves.push(c)
      return c
    }
    const movsDe = async (c: string) => (await admin.from("movimientos").select("id, fecha, caja_id").eq("cliente_id", c)).data ?? []
    try {
      // Cobro con la hora real: el vencimiento se calcula desde ese día, en la caja de ese momento.
      const kCobro = clave()
      const cobro = { p_socio: belen.id, p_plan: plan.id, p_monto: plan.precio, p_medio: "efectivo", p_fecha: hace3h.toISOString(), p_caja: cajaSofia.id, p_cliente_id: kCobro }
      const c1 = await sofia.rpc("cobrar", cobro)
      const diaPago = new Intl.DateTimeFormat("en-CA", { timeZone: g.zona_horaria }).format(hace3h)
      const esperado = (await admin.rpc("calcular_vencimiento", { p_tipo: plan.tipo, p_duracion: plan.duracion_dias!, p_venc_tipo: g.venc_tipo, p_venc_dias: g.venc_dias!, p_venc_dia: g.venc_dia!, p_actual: belen.vencimiento!, p_hoy: diaPago })).data
      const m1 = await movsDe(kCobro)
      const pago1 = (await admin.from("pagos").select("fecha").eq("movimiento_id", m1[0]?.id ?? "").single()).data
      chequeo(
        "un cobro hecho sin conexión queda con su hora real, en su caja y con el vencimiento desde ese día",
        !c1.error && m1.length === 1 && m1[0].caja_id === cajaSofia.id && Math.abs(Date.parse(m1[0].fecha) - hace3h.getTime()) < 1000 &&
          !!pago1 && Math.abs(Date.parse(pago1.fecha) - hace3h.getTime()) < 1000 && (c1.data as { vencimiento_hasta: string }).vencimiento_hasta === esperado,
        c1.error?.message ?? JSON.stringify(c1.data),
      )
      const vencTras1 = (await admin.from("socios").select("vencimiento").eq("id", belen.id).single()).data!.vencimiento
      const c2 = await sofia.rpc("cobrar", cobro)
      const pagos = ((await admin.from("pagos").select("id").in("movimiento_id", (await movsDe(kCobro)).map((m) => m.id))).data ?? []).length
      const vencTras2 = (await admin.from("socios").select("vencimiento").eq("id", belen.id).single()).data!.vencimiento
      chequeo(
        "reenviar el mismo cobro no cobra dos veces ni extiende la cuota",
        !c2.error && (c2.data as { repetido: boolean }).repetido && (await movsDe(kCobro)).length === 1 && pagos === 1 && vencTras2 === vencTras1,
        c2.error?.message,
      )
      const ajena = await sofia.rpc("cobrar", { ...cobro, p_caja: lucasCaja.id, p_cliente_id: clave() })
      chequeo("no se puede cobrar en la caja de otro usuario", !!ajena.error && ajena.error.message.includes("SIN_CAJA"), ajena.error?.message)
      const cerrada = await sofia.rpc("cobrar", { ...cobro, p_caja: cerradaSofia.id, p_cliente_id: clave() })
      chequeo("ni en una caja que ya se cerró", !!cerrada.error && cerrada.error.message.includes("CAJA_CERRADA"), cerrada.error?.message)
      const vieja = await sofia.rpc("cobrar", { ...cobro, p_fecha: new Date(Date.now() - 40 * 86400_000).toISOString(), p_cliente_id: clave() })
      chequeo("ni con fecha de hace más de 30 días", !!vieja.error && vieja.error.message.includes("FECHA_INVALIDA"), vieja.error?.message)

      // Venta: el stock baja una sola vez aunque se reenvíe.
      const stockDe = async () => (await admin.from("stock_sedes").select("stock").eq("producto_id", prodV.producto_id).eq("sede_id", cajaSofia.sede_id).single()).data!.stock
      const kVenta = clave()
      const venta = { p_items: [{ productoId: prodV.producto_id, cantidad: 2 }], p_medio: "efectivo", p_fecha: hace3h.toISOString(), p_caja: cajaSofia.id, p_cliente_id: kVenta }
      const v1 = await sofia.rpc("vender", venta)
      const v2 = await sofia.rpc("vender", venta)
      chequeo(
        "una venta reenviada se registra y descuenta stock una sola vez",
        !v1.error && !v2.error && v1.data === v2.data && (await movsDe(kVenta)).length === 1 && (await stockDe()) === prodV.stock - 2,
        v1.error?.message ?? v2.error?.message,
      )

      // Movimiento a mano.
      const kMov = clave()
      const mov = { p_tipo: "egreso", p_categoria: "gastos_varios", p_monto: 1234, p_medio: "efectivo", p_descripcion: "Prueba sin conexión E2E", p_fecha: hace3h.toISOString(), p_caja: cajaSofia.id, p_cliente_id: kMov }
      const mv1 = await sofia.rpc("registrar_movimiento", mov)
      const mv2 = await sofia.rpc("registrar_movimiento", mov)
      chequeo("un gasto reenviado se registra una sola vez", !mv1.error && !mv2.error && (await movsDe(kMov)).length === 1, mv1.error?.message ?? mv2.error?.message)

      const anonCobro = await anon.rpc("cobrar", { ...cobro, p_cliente_id: clave() })
      chequeo("sin sesión no se puede cobrar", !!anonCobro.error && /permission denied/i.test(anonCobro.error.message), anonCobro.error?.message)
      const otroCobro = await otro.rpc("cobrar", { ...cobro, p_cliente_id: kCobro })
      chequeo("otro gimnasio no ve ni reusa el cobro con la misma clave", !!otroCobro.error && !otroCobro.data, otroCobro.error?.message)
    } finally {
      const movs = (await admin.from("movimientos").select("id").in("cliente_id", claves)).data ?? []
      const ids = movs.map((m) => m.id)
      if (ids.length) {
        await admin.from("pagos").delete().in("movimiento_id", ids)
        await admin.from("movimientos_stock").delete().in("movimiento_id", ids)
        await admin.from("movimientos").delete().in("id", ids)
      }
      await admin.from("stock_sedes").update({ stock: prodV.stock }).eq("producto_id", prodV.producto_id).eq("sede_id", cajaSofia.sede_id)
      await admin.from("socios").update({ plan_id: belen.plan_id, vencimiento: belen.vencimiento, activo: belen.activo, clases_restantes: belen.clases_restantes }).eq("id", belen.id)
    }
  }

  console.log("\nRol profesor")
  {
    const emailProf = `profe.${Date.now()}@ejemplo.com`
    const creado = await admin.auth.admin.createUser({ email: emailProf, password: "Profe2026!", email_confirm: true })
    const profId = creado.data.user!.id
    const horarios: string[] = []
    const ejercicios: string[] = []
    try {
      await admin.from("perfiles").insert({ id: profId, gym_id: gymDemo.id, nombre: "Profe", apellido: "Prueba", email: emailProf, rol: "profesor" })
      const prof = await entrar(emailProf, "Profe2026!")
      chequeo("es reconocido como profesor", (await prof.rpc("mi_rol")).data === "profesor")
      chequeo("ve los socios", ((await prof.from("socios").select("id").limit(5)).data ?? []).length > 0)
      chequeo("no ve pagos", ((await prof.from("pagos").select("id").limit(5)).data ?? []).length === 0 && ((await dueno.from("pagos").select("id").limit(1)).data ?? []).length > 0)
      chequeo("no ve links de pago ni avisos de cuota", ((await prof.from("pagos_online").select("id").limit(5)).data ?? []).length === 0 && ((await prof.from("recordatorios").select("id").limit(5)).data ?? []).length === 0)
      chequeo("no ve movimientos ni cajas", ((await prof.from("movimientos").select("id").limit(5)).data ?? []).length === 0 && ((await prof.from("cajas").select("id").limit(5)).data ?? []).length === 0)
      const planP = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("activo", true).limit(1).single()).data!
      const prodP = (await admin.from("productos").select("id").eq("gym_id", gymDemo.id).eq("activo", true).limit(1).single()).data!
      const sinPermiso = (r: { error: { message: string } | null }) => !!r.error && r.error.message.includes("SIN_PERMISO")
      chequeo("no abre caja", sinPermiso(await prof.rpc("abrir_caja", { p_monto_inicial: 0 })))
      chequeo("no cobra", sinPermiso(await prof.rpc("cobrar", { p_socio: juan.id, p_plan: planP.id, p_monto: 1000, p_medio: "efectivo" })))
      chequeo("no vende", sinPermiso(await prof.rpc("vender", { p_items: [{ producto_id: prodP.id, cantidad: 1 }], p_medio: "efectivo" })))
      chequeo("no ajusta stock", sinPermiso(await prof.rpc("ajustar_stock", { p_producto: prodP.id, p_tipo: "entrada", p_cantidad: 1, p_nota: "x" })))
      chequeo("no registra llegadas", sinPermiso(await prof.rpc("registrar_asistencia", { p_socio: juan.id })))
      chequeo("ni llegadas sin conexión", sinPermiso(await prof.rpc("registrar_asistencia_diferida", { p_socio: juan.id, p_fecha: new Date().toISOString(), p_cliente_id: crypto.randomUUID(), p_sede: sedeDemo.id })))
      const edita = await prof.from("socios").update({ observaciones: "profe" }).eq("id", juan.id).select("id")
      chequeo("no edita socios", !!edita.error || (edita.data ?? []).length === 0)
      chequeo("no da de alta socios", !!(await prof.from("socios").insert({ gym_id: gymDemo.id, nombre: "X", apellido: "Y", dni: "99999998" }).select("id")).error)
      chequeo("no congela cuotas", !!(await prof.rpc("congelar_cuota", { p_socio: juan.id, p_dias: 7, p_desde: enDias(0), p_motivo: "prueba" })).error)
      chequeo("no arma la grilla de clases", !!(await prof.rpc("guardar_horario_clase", { p_horario: { actividad: "X", dia_semana: 1, hora: "10:00", cupo: 5 } })).error)

      const ej = await prof.rpc("guardar_ejercicio_biblioteca", { p_nombre: `Ejercicio profe ${Date.now()}`, p_grupo: "piernas", p_video: "" })
      if (ej.data) ejercicios.push(ej.data as string)
      chequeo("arma rutinas (biblioteca de ejercicios)", !ej.error, ej.error?.message)

      const dow = (f: string) => ((new Date(f + "T12:00:00").getDay() + 6) % 7) + 1
      const hor = await dueno.rpc("guardar_horario_clase", { p_horario: { actividad: "Clase del profe E2E", dia_semana: dow(enDias(-1)), hora: "08:00", cupo: 5, profesor_id: profId } })
      chequeo("el dueño le asigna una clase", !hor.error, hor.error?.message)
      if (hor.data) horarios.push(hor.data as string)
      const conNombre = (await admin.from("clases_horarios").select("instructor, profesor_id").eq("id", hor.data as string).single()).data
      chequeo("sin instructor escrito, la clase toma el nombre del profesor", conNombre?.instructor === "Profe Prueba" && conNombre.profesor_id === profId)
      const deRecepcion = await dueno.rpc("guardar_horario_clase", { p_horario: { actividad: "Clase de recepción E2E", dia_semana: 1, hora: "10:00", cupo: 5, profesor_id: sofiaId } })
      if (deRecepcion.data) horarios.push(deRecepcion.data as string)
      chequeo("recepción también puede estar a cargo (su rol edita Clases)", !deRecepcion.error, deRecepcion.error?.message)
      const res = (await admin.from("clases_reservas").insert({ gym_id: gymDemo.id, horario_id: hor.data as string, fecha: enDias(-1), socio_id: juan.id, origen: "personal" }).select("id").single()).data!
      const marca = await prof.rpc("marcar_asistencia_clase", { p_reservas: [res.id], p_estado: "presente" })
      chequeo("marca quién vino a la clase", !marca.error, marca.error?.message)

      chequeo("recepción no cambia roles", !!(await sofia.rpc("cambiar_rol_usuario", { p_usuario: profId, p_rol: "recepcionista" })).error)
      chequeo("el profesor no cambia roles", !!(await prof.rpc("cambiar_rol_usuario", { p_usuario: sofiaId, p_rol: "profesor" })).error)
      chequeo("nadie pasa a dueño", !!(await dueno.rpc("cambiar_rol_usuario", { p_usuario: profId, p_rol: "dueno" })).error)
      const duenoId = (await dueno.auth.getUser()).data.user!.id
      chequeo("el dueño no se cambia el rol a sí mismo", !!(await dueno.rpc("cambiar_rol_usuario", { p_usuario: duenoId, p_rol: "profesor" })).error)
      const pasa = await dueno.rpc("cambiar_rol_usuario", { p_usuario: profId, p_rol: "recepcionista" })
      const ahora = (await admin.from("perfiles").select("rol").eq("id", profId).single()).data
      const clase = (await admin.from("clases_horarios").select("profesor_id").eq("id", hor.data as string).single()).data
      chequeo("el dueño lo pasa a recepción y sigue a cargo de su clase", !pasa.error && ahora?.rol === "recepcionista" && clase?.profesor_id === profId, pasa.error?.message)
      chequeo("nadie cambia el rol escribiendo la tabla", ((await dueno.from("perfiles").update({ rol: "dueno" } as never).eq("id", profId).select("id")).data ?? []).length === 0 && (await admin.from("perfiles").select("rol").eq("id", profId).single()).data?.rol === "recepcionista")
    } finally {
      if (horarios.length) {
        await admin.from("clases_reservas").delete().in("horario_id", horarios)
        await admin.from("clases_horarios").delete().in("id", horarios)
      }
      if (ejercicios.length) await admin.from("biblioteca_ejercicios").delete().in("id", ejercicios)
      await admin.from("auditoria").delete().eq("usuario_id", profId)
      const borrado = await admin.auth.admin.deleteUser(profId)
      if (borrado.error) await admin.from("perfiles").update({ activo: false }).eq("id", profId)
    }
  }

  console.log("\nInvitaciones con código")
  {
    const emailInv = `invitado.${Date.now()}@ejemplo.com`
    const usuariosCreados: string[] = []
    try {
      chequeo("recepción no invita", !!(await sofia.rpc("crear_invitacion", { p_email: emailInv, p_rol: "recepcionista" })).error)
      chequeo("sin sesión no se invita", !!(await anon.rpc("crear_invitacion", { p_email: emailInv, p_rol: "recepcionista" })).error)
      chequeo("no se invita como dueño", !!(await dueno.rpc("crear_invitacion", { p_email: emailInv, p_rol: "dueno" })).error)
      chequeo("no se invita a un email que ya tiene cuenta", ((await dueno.rpc("crear_invitacion", { p_email: "sofia@fuerzasur.com.ar", p_rol: "profesor" })).error?.message ?? "").includes("EMAIL_EN_USO"))
      const viejo = await dueno.rpc("crear_invitacion", { p_email: emailInv.toUpperCase(), p_rol: "recepcionista" })
      const inv = await dueno.rpc("crear_invitacion", { p_email: emailInv, p_rol: "profesor" })
      const codigo = inv.data as string
      chequeo("el dueño invita y recibe un código de 8 caracteres", !inv.error && /^[A-HJ-NP-Z2-9]{8}$/.test(codigo ?? ""), inv.error?.message)
      const abiertas = (await dueno.from("invitaciones").select("email, rol").is("usada_en", null).is("cancelada_en", null).eq("email", emailInv)).data ?? []
      chequeo("invitar de nuevo reemplaza la anterior (una abierta, en minúsculas)", abiertas.length === 1 && abiertas[0].rol === "profesor")
      chequeo("el código viejo ya no sirve", ((await admin.rpc("validar_invitacion", { p_email: emailInv, p_codigo: viejo.data as string })).data ?? []).length === 0)
      chequeo("recepción no ve las invitaciones", ((await sofia.from("invitaciones").select("id")).data ?? []).length === 0)
      chequeo("nadie lee el código guardado", !!(await dueno.from("invitaciones").select("codigo_hash" as never).limit(1)).error)
      chequeo("la validación no se puede llamar desde la app", !!(await anon.rpc("validar_invitacion", { p_email: emailInv, p_codigo: codigo })).error && !!(await dueno.rpc("validar_invitacion", { p_email: emailInv, p_codigo: codigo })).error)
      chequeo("ni el alta", !!(await anon.rpc("usar_invitacion", { p_invitacion: crypto.randomUUID(), p_usuario: crypto.randomUUID(), p_nombre: "X", p_apellido: "" })).error)
      chequeo("con otro email el código no vale", ((await admin.rpc("validar_invitacion", { p_email: "otro@ejemplo.com", p_codigo: codigo })).data ?? []).length === 0)
      const val = await admin.rpc("validar_invitacion", { p_email: emailInv.toUpperCase(), p_codigo: `${codigo.slice(0, 4).toLowerCase()}-${codigo.slice(4)}` })
      const fila = val.data?.[0]
      chequeo("email y código correctos (sin importar mayúsculas ni guion)", !!fila && fila.rol === "Profesor" && fila.gym_id === gymDemo.id, val.error?.message)

      // Alta como la hace /unirse: crear el usuario y sumarlo al gimnasio.
      const u = await admin.auth.admin.createUser({ email: emailInv, password: "Invitado2026!", email_confirm: true })
      usuariosCreados.push(u.data.user!.id)
      const uso = await admin.rpc("usar_invitacion", { p_invitacion: fila!.id, p_usuario: u.data.user!.id, p_nombre: "Invitado", p_apellido: "Prueba" })
      const perfil = (await admin.from("perfiles").select("gym_id, rol, email").eq("id", u.data.user!.id).single()).data
      chequeo("se une al gimnasio con el rol de la invitación", !uso.error && perfil?.gym_id === gymDemo.id && perfil.rol === "profesor", uso.error?.message)
      const nuevoSb = await entrar(emailInv, "Invitado2026!")
      chequeo("entra con su contraseña y queda como profesor", (await nuevoSb.rpc("mi_rol")).data === "profesor")
      chequeo("el código no se puede usar dos veces", ((await admin.rpc("validar_invitacion", { p_email: emailInv, p_codigo: codigo })).data ?? []).length === 0 && !!(await admin.rpc("usar_invitacion", { p_invitacion: fila!.id, p_usuario: u.data.user!.id, p_nombre: "X", p_apellido: "" })).error)

      // Fuerza bruta: 5 códigos equivocados anulan la invitación, aunque después llegue el correcto.
      const email2 = `invitado2.${Date.now()}@ejemplo.com`
      const cod2 = (await dueno.rpc("crear_invitacion", { p_email: email2, p_rol: "recepcionista" })).data as string
      for (let i = 0; i < 5; i++) await admin.rpc("validar_invitacion", { p_email: email2, p_codigo: "AAAAAAAA" })
      chequeo("5 códigos equivocados bloquean la invitación", ((await admin.rpc("validar_invitacion", { p_email: email2, p_codigo: cod2 })).data ?? []).length === 0)
      // Una invitación con el email de otro usuario no lo suma: el alta exige que coincidan.
      const email3 = `invitado3.${Date.now()}@ejemplo.com`
      const cod3 = (await dueno.rpc("crear_invitacion", { p_email: email3, p_rol: "recepcionista" })).data as string
      const fila3 = (await admin.rpc("validar_invitacion", { p_email: email3, p_codigo: cod3 })).data![0]
      chequeo("la invitación no sirve para el usuario de otro email", !!(await admin.rpc("usar_invitacion", { p_invitacion: fila3.id, p_usuario: sofiaId, p_nombre: "X", p_apellido: "" })).error)
      const canc = await dueno.rpc("cancelar_invitacion", { p_id: fila3.id })
      chequeo("el dueño cancela una invitación y el código deja de servir", !canc.error && ((await admin.rpc("validar_invitacion", { p_email: email3, p_codigo: cod3 })).data ?? []).length === 0, canc.error?.message)
      await admin.from("invitaciones").update({ vence_en: new Date(Date.now() - 1000).toISOString() }).eq("email", email2)
      const email4 = `invitado4.${Date.now()}@ejemplo.com`
      const cod4 = (await dueno.rpc("crear_invitacion", { p_email: email4, p_rol: "recepcionista" })).data as string
      await admin.from("invitaciones").update({ vence_en: new Date(Date.now() - 1000).toISOString() }).eq("email", email4)
      chequeo("una invitación vencida no sirve", ((await admin.rpc("validar_invitacion", { p_email: email4, p_codigo: cod4 })).data ?? []).length === 0)
    } finally {
      for (const id of usuariosCreados) {
        await admin.from("auditoria").delete().eq("usuario_id", id)
        await admin.auth.admin.deleteUser(id)
      }
      await admin.from("invitaciones").delete().like("email", "invitado%@ejemplo.com")
      await admin.from("auditoria").delete().eq("accion", "Invitación").like("detalle", "invitado%@ejemplo.com%")
    }
  }

  console.log("\nPermisos por rol")
  {
    const sinPermiso = (r: { error: { message: string } | null }) => !!r.error && r.error.message.includes("SIN_PERMISO")
    const rolesDemo = (await admin.from("roles").select("id, clave, permisos").eq("gym_id", gymDemo.id)).data ?? []
    chequeo("el gimnasio tiene Recepción y Profesor de fábrica", rolesDemo.some((r) => r.clave === "recepcionista") && rolesDemo.some((r) => r.clave === "profesor"))
    const sinRol = (await admin.from("perfiles").select("id").neq("rol", "dueno").is("rol_id", null)).data ?? []
    chequeo("todo el equipo tiene un rol asignado", sinRol.length === 0)
    chequeo("el dueño puede todo", (await dueno.rpc("mi_permiso", { p_modulo: "caja" })).data === "editar")
    chequeo("recepción mantiene sus permisos de siempre", (await sofia.rpc("mi_permiso", { p_modulo: "caja" })).data === "editar" && (await sofia.rpc("mi_permiso", { p_modulo: "mensajes" })).data === "ninguno")
    chequeo("el equipo no modifica los roles", ((await sofia.from("roles").update({ permisos: {} }).eq("gym_id", gymDemo.id).select("id")).data ?? []).length === 0 && !!(await sofia.from("roles").insert({ gym_id: gymDemo.id, nombre: "Atajo" }).select("id")).error)
    chequeo("ni el dueño escribiendo la tabla", ((await dueno.from("roles").update({ permisos: {} }).eq("gym_id", gymDemo.id).select("id")).data ?? []).length === 0)
    chequeo("no se guardan permisos inválidos", !!(await admin.from("roles").insert({ gym_id: gymDemo.id, nombre: "Malo E2E", permisos: { caja: "todo" } }).select("id")).error && !!(await admin.from("roles").insert({ gym_id: gymDemo.id, nombre: "Malo E2E", permisos: { reportes: "editar" } }).select("id")).error)

    const rolPropio = (await admin.from("roles").insert({ gym_id: gymDemo.id, nombre: `Encargado E2E ${Date.now()}`, permisos: { socios: "ver", caja: "editar", rutinas: "ver", reportes: "ver" } }).select("id").single()).data!
    const email = `encargado.${Date.now()}@ejemplo.com`
    const creado = await admin.auth.admin.createUser({ email, password: "Encargado2026!", email_confirm: true })
    const encId = creado.data.user!.id
    const ejercicios: string[] = []
    try {
      const alta = await admin.from("perfiles").insert({ id: encId, gym_id: gymDemo.id, nombre: "Enca", apellido: "Prueba", email, rol_id: rolPropio.id } as never)
      const perfil = (await admin.from("perfiles").select("rol, rol_id").eq("id", encId).single()).data
      chequeo("una persona con rol propio queda como personal", !alta.error && perfil?.rol === "personal" && perfil.rol_id === rolPropio.id, alta.error?.message)
      chequeo("no se asigna un rol que no existe", !!(await admin.from("perfiles").update({ rol_id: crypto.randomUUID() } as never).eq("id", encId)).error)
      const enc = await entrar(email, "Encargado2026!")
      chequeo("su permiso sale de su rol", (await enc.rpc("mi_permiso", { p_modulo: "rutinas" })).data === "ver" && (await enc.rpc("mi_permiso", { p_modulo: "clases" })).data === "ninguno")

      // Editar Caja
      const caja = await enc.rpc("abrir_caja", { p_monto_inicial: 0 })
      chequeo("con Caja en editar abre caja", !caja.error, caja.error?.message)
      if (caja.data) {
        const cierre = await enc.rpc("cerrar_caja", { p_caja: caja.data as string, p_monto_contado: 0 })
        chequeo("y la cierra", !cierre.error, cierre.error?.message)
      }
      // Ver sin editar
      chequeo("con Rutinas en ver no las modifica", sinPermiso(await enc.rpc("guardar_ejercicio_biblioteca", { p_nombre: `Ej E2E ${Date.now()}`, p_grupo: "piernas", p_video: "" })))
      chequeo("con Socios en ver los lee", ((await enc.from("socios").select("id").limit(1)).data ?? []).length === 1)
      const edita = await enc.from("socios").update({ observaciones: "enc" }).eq("id", juan.id).select("id")
      chequeo("pero no los edita", !!edita.error || (edita.data ?? []).length === 0)
      chequeo("ni los da de alta", !!(await enc.from("socios").insert({ gym_id: gymDemo.id, nombre: "X", apellido: "Y", dni: "99999997" }).select("id")).error)
      chequeo("ni congela cuotas", sinPermiso(await enc.rpc("congelar_cuota", { p_socio: juan.id, p_dias: 7, p_desde: enDias(0), p_motivo: "prueba" })))
      // Sin permiso
      chequeo("sin Clases no anota socios", sinPermiso(await enc.rpc("reservar_clase", { p_horario: crypto.randomUUID(), p_fecha: enDias(1), p_socio: juan.id })))
      chequeo("sin Asistencias no registra llegadas", sinPermiso(await enc.rpc("registrar_asistencia", { p_socio: juan.id })))
      chequeo("sin Inventario no ajusta stock", sinPermiso(await enc.rpc("ajustar_stock", { p_producto: crypto.randomUUID(), p_tipo: "entrada", p_cantidad: 1, p_nota: "x" })))
      chequeo("sin Mensajes no manda mensajes", sinPermiso(await enc.rpc("enviar_mensaje", { p_titulo: "X", p_cuerpo: "Y", p_publico: "todos", p_plan: null as never, p_push: false, p_email: false, p_socios: [] })))
      // Lecturas de plata
      chequeo("con Caja ve los pagos", ((await enc.from("pagos").select("id").limit(1)).data ?? []).length === 1)
      const ajenos = ((await enc.from("movimientos").select("usuario_id").neq("usuario_id", encId).limit(1)).data ?? []).length
      chequeo("con Reportes en ver ve los movimientos de todo el equipo", ajenos === 1)
      // Lo que no se configura
      chequeo("ni con permisos anula movimientos", !!(await enc.rpc("anular_movimiento", { p_movimiento: crypto.randomUUID(), p_motivo: "x" } as never)).error)
      chequeo("ni ve la auditoría", ((await enc.from("auditoria").select("id").limit(1)).data ?? []).length === 0)
      chequeo("ni cambia roles", !!(await enc.rpc("cambiar_rol_usuario", { p_usuario: sofiaId, p_rol: "profesor" })).error)

      // Cambiar el rol aplica al instante
      await admin.from("roles").update({ permisos: { rutinas: "editar", reportes: "ninguno" } }).eq("id", rolPropio.id)
      const ej = await enc.rpc("guardar_ejercicio_biblioteca", { p_nombre: `Ej E2E ${Date.now()}`, p_grupo: "piernas", p_video: "" })
      if (ej.data) ejercicios.push(ej.data as string)
      chequeo("al darle Editar en Rutinas, ya puede", !ej.error, ej.error?.message)
      chequeo("al sacarle Caja, deja de ver pagos y movimientos ajenos", ((await enc.from("pagos").select("id").limit(1)).data ?? []).length === 0 && ((await enc.from("movimientos").select("id").neq("usuario_id", encId).limit(1)).data ?? []).length === 0)
      chequeo("un rol en uso no se borra", !!(await admin.from("roles").delete().eq("id", rolPropio.id)).error)

      // Sin ningún permiso, ninguna función que modifica datos responde (cada una exige el permiso de su módulo).
      await admin.from("roles").update({ permisos: {} }).eq("id", rolPropio.id)
      const u = crypto.randomUUID()
      const ahora = new Date().toISOString()
      const llamadas: [string, Record<string, unknown>][] = [
        ["abrir_caja", { p_monto_inicial: 0 }],
        ["cerrar_caja", { p_caja: u, p_monto_contado: 0 }],
        ["cobrar", { p_socio: juan.id, p_plan: u, p_monto: 1, p_medio: "efectivo" }],
        ["vender", { p_items: [{ producto_id: u, cantidad: 1 }], p_medio: "efectivo" }],
        ["registrar_movimiento", { p_tipo: "egreso", p_categoria: "otros", p_monto: 1, p_medio: "efectivo", p_descripcion: "x" }],
        ["crear_pago_online", { p_socio: juan.id, p_plan: u }],
        ["ajustar_stock", { p_producto: u, p_tipo: "entrada", p_cantidad: 1, p_nota: "x" }],
        ["registrar_asistencia", { p_socio: juan.id }],
        ["registrar_asistencia_diferida", { p_socio: juan.id, p_fecha: ahora, p_cliente_id: u, p_sede: sedeDemo.id }],
        ["reservar_clase", { p_horario: u, p_fecha: enDias(1), p_socio: juan.id }],
        ["cancelar_reserva", { p_reserva: u }],
        ["quitar_de_espera", { p_espera: u }],
        ["marcar_asistencia_clase", { p_reservas: [u], p_estado: "presente" }],
        ["guardar_rutina", { p_rutina: { nombre: "X" } }],
        ["archivar_rutina", { p_rutina: u, p_activo: false }],
        ["duplicar_rutina", { p_rutina: u }],
        ["asignar_rutina", { p_socio: juan.id, p_rutina: u }],
        ["quitar_rutina", { p_socio: juan.id, p_rutina: u }],
        ["guardar_ejercicio_biblioteca", { p_nombre: "X", p_grupo: "piernas", p_video: "" }],
        ["eliminar_ejercicio_biblioteca", { p_id: u }],
        ["congelar_cuota", { p_socio: juan.id, p_desde: enDias(0), p_dias: 7, p_motivo: "x" }],
        ["terminar_congelamiento", { p_socio: juan.id }],
        ["registrar_aviso", { p_socio: juan.id, p_tipo: "vencimiento" }],
        ["registrar_contacto_riesgo", { p_socio: juan.id, p_canal: "whatsapp" }],
        ["socio_codigo_alta", { p_socio: juan.id }],
        ["socio_restablecer_pin", { p_socio: juan.id }],
        ["enviar_mensaje", { p_titulo: "X", p_cuerpo: "Y", p_publico: "todos", p_plan: null, p_push: false, p_email: false, p_socios: [] }],
      ]
      const abiertas: string[] = []
      for (const [fn, args] of llamadas) {
        const r = await enc.rpc(fn as never, args as never)
        if (!sinPermiso(r)) abiertas.push(`${fn} (${r.error?.message ?? "sin error"})`)
      }
      chequeo(`sin permisos, ninguna de las ${llamadas.length} funciones que modifican datos responde`, abiertas.length === 0, abiertas.join(", "))
    } finally {
      if (ejercicios.length) await admin.from("biblioteca_ejercicios").delete().in("id", ejercicios)
      await admin.from("auditoria").delete().eq("usuario_id", encId)
      await admin.from("movimientos").delete().eq("usuario_id", encId)
      await admin.from("cajas").delete().eq("usuario_id", encId)
      const borrado = await admin.auth.admin.deleteUser(encId)
      if (borrado.error) await admin.from("perfiles").update({ activo: false }).eq("id", encId)
      await admin.from("roles").delete().eq("id", rolPropio.id)
    }
  }

  console.log("\nEditor de roles")
  {
    const sinPermiso = (r: { error: { message: string } | null }) => !!r.error && r.error.message.includes("SIN_PERMISO")
    const codigoDe = (r: { error: { message: string } | null }, c: string) => !!r.error && r.error.message.includes(c)
    const nombre = `Encargado editor ${Date.now()}`
    const permisos = { socios: "editar", caja: "ver", clases: "ver" }
    const roles: string[] = []
    const usuarios: string[] = []
    const horariosRol: string[] = []
    try {
      chequeo("recepción no crea roles", sinPermiso(await sofia.rpc("guardar_rol", { p_id: null as never, p_nombre: "Atajo", p_permisos: permisos })))
      const creado = await dueno.rpc("guardar_rol", { p_id: null as never, p_nombre: nombre, p_permisos: permisos })
      if (creado.data) roles.push(creado.data as string)
      chequeo("el dueño crea un rol", !creado.error, creado.error?.message)
      const rolId = creado.data as string
      chequeo("no se repite el nombre (sin importar mayúsculas)", codigoDe(await dueno.rpc("guardar_rol", { p_id: null as never, p_nombre: nombre.toUpperCase(), p_permisos: {} }), "ROL_REPETIDO"))
      chequeo("ni con un nombre vacío", codigoDe(await dueno.rpc("guardar_rol", { p_id: null as never, p_nombre: " ", p_permisos: {} }), "ROL_NOMBRE_INVALIDO"))
      chequeo("ni con permisos inventados", codigoDe(await dueno.rpc("guardar_rol", { p_id: null as never, p_nombre: `${nombre} 2`, p_permisos: { configuracion: "editar" } }), "PERMISOS_INVALIDOS"))
      const edita = await dueno.rpc("guardar_rol", { p_id: rolId, p_nombre: nombre, p_permisos: { ...permisos, rutinas: "ver" } })
      const guardado = (await admin.from("roles").select("permisos").eq("id", rolId).single()).data
      chequeo("el dueño le cambia los permisos", !edita.error && (guardado?.permisos as Record<string, string>)?.rutinas === "ver", edita.error?.message)
      chequeo("recepción no los cambia", sinPermiso(await sofia.rpc("guardar_rol", { p_id: rolId, p_nombre: nombre, p_permisos: { reportes: "ver" } })))

      // Asignar el rol propio a una persona
      const email = `editor.${Date.now()}@ejemplo.com`
      const creadoU = await admin.auth.admin.createUser({ email, password: "Editor2026!", email_confirm: true })
      const uid = creadoU.data.user!.id
      usuarios.push(uid)
      await admin.from("perfiles").insert({ id: uid, gym_id: gymDemo.id, nombre: "Edi", apellido: "Tor", email, rol: "recepcionista" })
      const asigna = await dueno.rpc("cambiar_rol_usuario", { p_usuario: uid, p_rol: rolId })
      const perfil = (await admin.from("perfiles").select("rol, rol_id").eq("id", uid).single()).data
      chequeo("el dueño le asigna el rol propio", !asigna.error && perfil?.rol_id === rolId && perfil.rol === "personal", asigna.error?.message)
      chequeo("no se asigna un rol de otro gimnasio o inventado", codigoDe(await dueno.rpc("cambiar_rol_usuario", { p_usuario: uid, p_rol: crypto.randomUUID() }), "ROL_INVALIDO"))
      chequeo("un rol con personas no se borra", codigoDe(await dueno.rpc("borrar_rol", { p_id: rolId }), "ROL_EN_USO"))
      const fabrica = (await admin.from("roles").select("id").eq("gym_id", gymDemo.id).eq("clave", "recepcionista").single()).data!
      chequeo("los de fábrica no se borran", codigoDe(await dueno.rpc("borrar_rol", { p_id: fabrica.id }), "ROL_DE_FABRICA"))
      const vuelve = await dueno.rpc("cambiar_rol_usuario", { p_usuario: uid, p_rol: fabrica.id })
      chequeo("se lo pasa a Recepción por id", !vuelve.error && (await admin.from("perfiles").select("rol").eq("id", uid).single()).data?.rol === "recepcionista", vuelve.error?.message)

      // Profesor a cargo: cualquiera cuyo rol edite Clases
      await dueno.rpc("cambiar_rol_usuario", { p_usuario: uid, p_rol: rolId })
      const clase = { actividad: "Clase del encargado E2E", dia_semana: 2, hora: "09:00", cupo: 5, profesor_id: uid }
      chequeo("con Clases en ver no queda a cargo de una clase", codigoDe(await dueno.rpc("guardar_horario_clase", { p_horario: clase }), "CLASE_INVALIDA"))
      await dueno.rpc("guardar_rol", { p_id: rolId, p_nombre: nombre, p_permisos: { ...permisos, clases: "editar" } })
      const aCargo = await dueno.rpc("guardar_horario_clase", { p_horario: clase })
      if (aCargo.data) horariosRol.push(aCargo.data as string)
      chequeo("con Clases en editar, un rol propio queda a cargo", !aCargo.error, aCargo.error?.message)
      await dueno.rpc("guardar_rol", { p_id: rolId, p_nombre: nombre, p_permisos: permisos })
      const despues = (await admin.from("clases_horarios").select("profesor_id").eq("id", aCargo.data as string).single()).data
      chequeo("si el rol deja de editar Clases, la clase queda sin profesor", despues?.profesor_id === null)
      await dueno.rpc("cambiar_rol_usuario", { p_usuario: uid, p_rol: fabrica.id })

      // Invitar con el rol propio
      const emailInv = `invitado.rol.${Date.now()}@ejemplo.com`
      const cod = await dueno.rpc("crear_invitacion", { p_email: emailInv, p_rol: rolId })
      chequeo("se invita con un rol propio", !cod.error, cod.error?.message)
      const val = await admin.rpc("validar_invitacion", { p_email: emailInv, p_codigo: cod.data as string })
      const fila = (val.data ?? [])[0]
      chequeo("la invitación muestra el nombre del rol", fila?.rol === nombre, val.error?.message)
      const nuevo = await admin.auth.admin.createUser({ email: emailInv, password: "Invitado2026!", email_confirm: true })
      usuarios.push(nuevo.data.user!.id)
      const uso = await admin.rpc("usar_invitacion", { p_invitacion: fila!.id, p_usuario: nuevo.data.user!.id, p_nombre: "Invi", p_apellido: "Tado" })
      const p2 = (await admin.from("perfiles").select("rol_id").eq("id", nuevo.data.user!.id).single()).data
      chequeo("quien se une queda con ese rol", !uso.error && p2?.rol_id === rolId, uso.error?.message)

      // Borrar: primero sin personas
      await admin.from("perfiles").update({ rol_id: fabrica.id } as never).eq("id", nuevo.data.user!.id)
      const emailPend = `pendiente.rol.${Date.now()}@ejemplo.com`
      await dueno.rpc("crear_invitacion", { p_email: emailPend, p_rol: rolId })
      chequeo("recepción no borra roles", sinPermiso(await sofia.rpc("borrar_rol", { p_id: rolId })))
      const borra = await dueno.rpc("borrar_rol", { p_id: rolId })
      chequeo("sin personas, el dueño lo borra", !borra.error, borra.error?.message)
      if (!borra.error) roles.splice(roles.indexOf(rolId), 1)
      chequeo("y sus invitaciones pendientes dejan de servir", ((await admin.from("invitaciones").select("id").eq("email", emailPend).is("usada_en", null)).data ?? []).length === 0)
    } finally {
      if (horariosRol.length) await admin.from("clases_horarios").delete().in("id", horariosRol)
      for (const u of usuarios) {
        await admin.from("auditoria").delete().eq("usuario_id", u)
        await admin.from("invitaciones").delete().eq("usuario_id", u)
        const b = await admin.auth.admin.deleteUser(u)
        if (b.error) await admin.from("perfiles").update({ activo: false }).eq("id", u)
      }
      await admin.from("invitaciones").delete().like("email", "%.rol.%@ejemplo.com")
      for (const r of roles) {
        await admin.from("perfiles").update({ rol: "recepcionista" }).eq("rol_id", r)
        await admin.from("invitaciones").delete().eq("rol_id", r)
        await admin.from("roles").delete().eq("id", r)
      }
      await admin.from("auditoria").delete().eq("accion", "Roles").like("detalle", "%Encargado editor%")
      await admin.from("auditoria").delete().eq("accion", "Cambio de rol").like("detalle", "Edi Tor%")
      await admin.from("auditoria").delete().eq("accion", "Invitación").like("detalle", "%.rol.%")
    }
  }

  console.log("\nCompras a proveedores")
  {
    const sinPermiso = (r: { error: { message: string } | null }) => !!r.error && r.error.message.includes("SIN_PERMISO")
    const codigoDe = (r: { error: { message: string } | null }, c: string) => !!r.error && r.error.message.includes(c)
    const proveedores: string[] = []
    const compras: string[] = []
    const prod = (await admin.from("productos").select("id, nombre, costo").eq("gym_id", gymDemo.id).eq("activo", true).order("nombre").limit(1).single()).data!
    const costoOriginal = Number(prod.costo)
    const inicio = new Date().toISOString()
    const stockDe = async (sede: string) => (await admin.from("stock_sedes").select("stock").eq("producto_id", prod.id).eq("sede_id", sede).maybeSingle()).data?.stock ?? 0
    try {
      const nombre = `Distribuidora E2E ${Date.now()}`
      chequeo("recepción no carga proveedores", sinPermiso(await sofia.rpc("guardar_proveedor", { p_id: null as never, p_datos: { nombre: "Atajo" } })))
      const pv = await dueno.rpc("guardar_proveedor", { p_id: null as never, p_datos: { nombre, telefono: "11 5555-0000", email: "ventas@ejemplo.com" } })
      if (pv.data) proveedores.push(pv.data as string)
      chequeo("el dueño carga un proveedor", !pv.error, pv.error?.message)
      chequeo("no se repite el nombre", codigoDe(await dueno.rpc("guardar_proveedor", { p_id: null as never, p_datos: { nombre: nombre.toLowerCase() } }), "PROVEEDOR_REPETIDO"))
      chequeo("ni con un email inválido", codigoDe(await dueno.rpc("guardar_proveedor", { p_id: null as never, p_datos: { nombre: `${nombre} 2`, email: "no-es-mail" } }), "PROVEEDOR_INVALIDO"))
      chequeo("recepción no ve los proveedores", ((await sofia.from("proveedores").select("id")).data ?? []).length === 0)
      chequeo("otro gimnasio tampoco", ((await otro.from("proveedores").select("id").eq("id", pv.data as string)).data ?? []).length === 0)

      const item = (cantidad: number, costo: number) => ({ producto_id: prod.id, cantidad, costo })
      chequeo("recepción no registra compras", sinPermiso(await sofia.rpc("registrar_compra", { p_compra: { items: [item(1, 100)], pago: "ninguno" } })))
      chequeo("no acepta un producto repetido", codigoDe(await dueno.rpc("registrar_compra", { p_compra: { items: [item(1, 100), item(2, 100)], pago: "ninguno" } }), "COMPRA_INVALIDA"))
      chequeo("ni cantidades en cero", codigoDe(await dueno.rpc("registrar_compra", { p_compra: { items: [item(0, 100)], pago: "ninguno" } }), "COMPRA_INVALIDA"))
      chequeo("ni productos de otro gimnasio", codigoDe(await dueno.rpc("registrar_compra", { p_compra: { items: [{ producto_id: crypto.randomUUID(), cantidad: 1, costo: 1 }], pago: "ninguno" } }), "PRODUCTO_INEXISTENTE"))
      const tieneCaja = ((await admin.from("cajas").select("id").eq("usuario_id", (await dueno.auth.getUser()).data.user!.id).is("cierre", null)).data ?? []).length > 0
      if (!tieneCaja) chequeo("pagarla con la caja pide una caja abierta", codigoDe(await dueno.rpc("registrar_compra", { p_compra: { items: [item(1, 100)], pago: "caja" } }), "SIN_CAJA"))

      const costoNuevo = costoOriginal + 123
      const compra = await dueno.rpc("registrar_compra", { p_compra: { proveedor_id: pv.data, items: [item(6, costoNuevo)], pago: "sin_caja", medio: "transferencia", nota: "Factura E2E" } })
      if (compra.data) compras.push(compra.data as string)
      chequeo("el dueño registra una compra", !compra.error, compra.error?.message)
      const fila = (await admin.from("compras").select("sede_id, total, movimiento_id").eq("id", compra.data as string).single()).data!
      const stockTras = await stockDe(fila.sede_id)
      const mov = (await admin.from("movimientos").select("tipo, categoria, monto, caja_id").eq("id", fila.movimiento_id!).single()).data
      const costoTras = Number((await admin.from("productos").select("costo").eq("id", prod.id).single()).data!.costo)
      chequeo("registra el egreso por fuera de la caja", mov?.tipo === "egreso" && mov.categoria === "compra_mercaderia" && Number(mov.monto) === 6 * costoNuevo && mov.caja_id === null)
      chequeo("actualiza el costo del producto", costoTras === costoNuevo)
      const entrada = (await admin.from("movimientos_stock").select("tipo, cantidad").eq("compra_id", compra.data as string).single()).data
      chequeo("deja la entrada de stock", entrada?.tipo === "entrada" && entrada.cantidad === 6)
      chequeo("recepción no ve las compras", ((await sofia.from("compras").select("id")).data ?? []).length === 0 && ((await sofia.from("compras_items").select("id")).data ?? []).length === 0)

      chequeo("recepción no anula compras", sinPermiso(await sofia.rpc("anular_compra", { p_compra: compra.data as string, p_motivo: "Prueba" })))
      // Si ya se vendió lo que entró, no se puede anular.
      await admin.from("stock_sedes").update({ stock: 2 }).eq("producto_id", prod.id).eq("sede_id", fila.sede_id)
      chequeo("no se anula si ya no queda ese stock", codigoDe(await dueno.rpc("anular_compra", { p_compra: compra.data as string, p_motivo: "Prueba E2E" }), "COMPRA_SIN_STOCK"))
      await admin.from("stock_sedes").update({ stock: stockTras }).eq("producto_id", prod.id).eq("sede_id", fila.sede_id)
      const anula = await dueno.rpc("anular_compra", { p_compra: compra.data as string, p_motivo: "Prueba E2E" })
      const movAnulado = (await admin.from("movimientos").select("anulado_at").eq("id", fila.movimiento_id!).single()).data
      const costoFinal = Number((await admin.from("productos").select("costo").eq("id", prod.id).single()).data!.costo)
      chequeo("al anularla vuelven el stock, el costo y el egreso", !anula.error && (await stockDe(fila.sede_id)) === stockTras - 6 && costoFinal === costoOriginal && !!movAnulado?.anulado_at, anula.error?.message)
      chequeo("no se anula dos veces", codigoDe(await dueno.rpc("anular_compra", { p_compra: compra.data as string, p_motivo: "Prueba E2E" }), "YA_ANULADO"))
    } finally {
      if (compras.length) {
        const movs = ((await admin.from("compras").select("movimiento_id").in("id", compras)).data ?? []).map((c) => c.movimiento_id).filter((x): x is string => !!x)
        await admin.from("movimientos_stock").delete().in("compra_id", compras)
        await admin.from("compras").delete().in("id", compras)
        if (movs.length) await admin.from("movimientos").delete().in("id", movs)
      }
      await admin.from("productos").update({ costo: costoOriginal }).eq("id", prod.id)
      if (proveedores.length) await admin.from("proveedores").delete().in("id", proveedores)
      await admin.from("auditoria").delete().in("accion", ["Proveedores", "Registró compra", "Anuló compra"]).or("detalle.like.%E2E%,detalle.like.%Distribuidora E2E%")
      // El costo cambiado y restaurado deja registros automáticos del producto.
      await admin.from("auditoria").delete().eq("accion", "Editó un producto").eq("detalle", prod.nombre).gte("fecha", inicio)
    }
  }

  console.log("\nMeta del mes")
  {
    const previa = (await admin.from("metas_gimnasio").select("ingresos, altas").eq("gym_id", gymDemo.id).maybeSingle()).data
    try {
      const sinPermiso = await sofia.rpc("guardar_meta", { p_ingresos: 1000, p_altas: 1 })
      chequeo("recepción no cambia la meta", !!sinPermiso.error && sinPermiso.error.message.includes("SIN_PERMISO"))
      const guarda = await dueno.rpc("guardar_meta", { p_ingresos: 2500000, p_altas: 15 })
      const leida = (await dueno.from("metas_gimnasio").select("ingresos, altas").single()).data
      chequeo("el dueño la guarda y la lee", !guarda.error && Number(leida?.ingresos) === 2500000 && leida?.altas === 15, guarda.error?.message)
      chequeo("recepción no la ve (son montos)", ((await sofia.from("metas_gimnasio").select("gym_id")).data ?? []).length === 0)
      chequeo("otro gimnasio tampoco", ((await otro.from("metas_gimnasio").select("gym_id").eq("gym_id", gymDemo.id)).data ?? []).length === 0)
      const invalida = await dueno.rpc("guardar_meta", { p_ingresos: 0, p_altas: null as never })
      chequeo("no acepta una meta en cero", !!invalida.error && invalida.error.message.includes("META_INVALIDA"))
    } finally {
      if (previa) await admin.from("metas_gimnasio").update(previa).eq("gym_id", gymDemo.id)
      else await admin.from("metas_gimnasio").delete().eq("gym_id", gymDemo.id)
      await admin.from("auditoria").delete().eq("gym_id", gymDemo.id).eq("accion", "Cambió la meta del mes").like("detalle", "Ingresos $ 2500000%")
    }
  }

  console.log("\nApto físico")
  {
    const s = (await admin.from("socios").select("id, apto_vence").eq("gym_id", gymDemo.id).is("anonimizado_en", null).limit(1).single()).data!
    const gymPrev = (await admin.from("gyms").select("exigir_apto").eq("id", gymDemo.id).single()).data!
    try {
      const carga = await sofia.from("socios").update({ apto_vence: "2027-12-31" }).eq("id", s.id).select("apto_vence")
      chequeo("recepción carga el apto de un socio", !carga.error && carga.data?.[0]?.apto_vence === "2027-12-31", carga.error?.message)
      const ajeno = await otro.from("socios").update({ apto_vence: "2030-01-01" }).eq("id", s.id).select("id")
      chequeo("otro gimnasio no lo toca", (ajeno.data ?? []).length === 0)
      const regla = await sofia.from("gyms").update({ exigir_apto: true }).eq("id", gymDemo.id).select("id")
      chequeo("recepción no cambia si se pide apto", !!regla.error || (regla.data ?? []).length === 0)
      const reglaDueno = await dueno.from("gyms").update({ exigir_apto: true }).eq("id", gymDemo.id).select("exigir_apto")
      chequeo("el dueño elige pedir apto", !reglaDueno.error && reglaDueno.data?.[0]?.exigir_apto === true, reglaDueno.error?.message)
    } finally {
      await admin.from("socios").update({ apto_vence: s.apto_vence }).eq("id", s.id)
      await admin.from("gyms").update(gymPrev).eq("id", gymDemo.id)
    }
  }

  console.log("\nAcciones masivas en Socios")
  {
    const filas = (await admin.from("socios").select("id, plan_id, activo").eq("gym_id", gymDemo.id).eq("activo", true).is("anonimizado_en", null).not("plan_id", "is", null).limit(2)).data!
    const ids = filas.map((f) => f.id)
    const otroPlan = (await admin.from("planes").select("id").eq("gym_id", gymDemo.id).eq("activo", true).neq("id", filas[0].plan_id!).limit(1).single()).data!
    const planAjeno = (await admin.from("planes").select("id").neq("gym_id", gymDemo.id).limit(1).single()).data
    const inicio = new Date().toISOString()
    try {
      const baja = await sofia.rpc("socios_masivo", { p_socios: ids, p_accion: "baja", p_plan: null as never })
      const tras = (await admin.from("socios").select("activo").in("id", ids)).data ?? []
      chequeo("recepción da de baja a varios", !baja.error && baja.data === 2 && tras.every((t) => !t.activo), baja.error?.message)
      const alta = await sofia.rpc("socios_masivo", { p_socios: ids, p_accion: "alta", p_plan: null as never })
      chequeo("y los reactiva", !alta.error && alta.data === 2, alta.error?.message)
      const plan = await sofia.rpc("socios_masivo", { p_socios: ids, p_accion: "plan", p_plan: otroPlan.id })
      chequeo("cambia el plan de varios", !plan.error && (plan.data ?? 0) >= 1, plan.error?.message)
      if (planAjeno) {
        const ajeno = await sofia.rpc("socios_masivo", { p_socios: ids, p_accion: "plan", p_plan: planAjeno.id })
        chequeo("no acepta un plan de otro gimnasio", !!ajeno.error && ajeno.error.message.includes("MASIVO_INVALIDO"))
      }
      const deOtro = await otro.rpc("socios_masivo", { p_socios: ids, p_accion: "baja", p_plan: null as never })
      chequeo("otro gimnasio no toca estos socios", !deOtro.error && deOtro.data === 0, deOtro.error?.message)
      const msg = await dueno.rpc("enviar_mensaje", { p_titulo: "Prueba masiva", p_cuerpo: "Hola", p_publico: "elegidos", p_plan: null as never, p_push: false, p_email: false, p_socios: ids })
      const dest = msg.data ? ((await admin.from("mensajes_destinatarios").select("socio_id").eq("mensaje_id", (msg.data as { id: string }).id)).data ?? []) : []
      chequeo("mensaje solo a los socios elegidos", !msg.error && dest.length === 2, msg.error?.message)
    } finally {
      for (const f of filas) await admin.from("socios").update({ plan_id: f.plan_id, activo: f.activo }).eq("id", f.id)
      await admin.from("mensajes").delete().eq("gym_id", gymDemo.id).eq("titulo", "Prueba masiva")
      await admin.from("auditoria").delete().eq("gym_id", gymDemo.id).gte("fecha", inicio).in("accion", ["Dio de baja a varios socios", "Reactivó a varios socios", "Cambió el plan de varios socios", "Mandó un mensaje a los socios"])
    }
  }

  console.log("\nInicio a medida")
  {
    const duenoId = (await dueno.auth.getUser()).data.user!.id
    const previas = (await admin.from("perfiles").select("id, inicio").in("id", [duenoId, sofiaId])).data ?? []
    try {
      const guarda = await sofia.rpc("guardar_inicio", { p_orden: ["tareas", "avisos"], p_ocultas: ["vencidas"] })
      const filas = (await admin.from("perfiles").select("id, inicio").in("id", [duenoId, sofiaId])).data ?? []
      const deSofia = filas.find((f) => f.id === sofiaId)?.inicio as { orden?: string[] } | null
      const delDueno = filas.find((f) => f.id === duenoId)?.inicio
      const antesDueno = previas.find((f) => f.id === duenoId)?.inicio
      chequeo("cada uno guarda solo su inicio", !guarda.error && deSofia?.orden?.[0] === "tareas" && JSON.stringify(delDueno) === JSON.stringify(antesDueno), guarda.error?.message)
      const rara = await sofia.rpc("guardar_inicio", { p_orden: ["<script>"], p_ocultas: [] })
      chequeo("no acepta bloques con nombres raros", !!rara.error && rara.error.message.includes("PREFERENCIAS_INVALIDAS"))
    } finally {
      for (const f of previas) await admin.from("perfiles").update({ inicio: f.inicio }).eq("id", f.id)
    }
  }

  console.log("\nMonitoreo de errores")
  const errAnon = await anon.rpc("registrar_error", { p_origen: "navegador", p_mensaje: "Error de prueba E2E", p_ruta: "/prueba" })
  chequeo("cualquiera puede reportar un error (socios sin sesión incluidos)", !errAnon.error, errAnon.error?.message)
  chequeo("rechaza un origen inventado sin guardar nada", !(await anon.rpc("registrar_error", { p_origen: "hacker", p_mensaje: "x" })).error)
  chequeo("nadie lee los errores sin la clave secreta", ((await anon.from("errores_app" as never).select("*")).data ?? []).length === 0 && ((await dueno.from("errores_app" as never).select("*")).data ?? []).length === 0)
  const guardados = (await admin.from("errores_app").select("origen, mensaje, ruta").eq("mensaje", "Error de prueba E2E")).data ?? []
  chequeo("el error queda guardado para el administrador", guardados.length === 1 && guardados[0].origen === "navegador" && guardados[0].ruta === "/prueba")
  chequeo("el origen inventado no se guardó", ((await admin.from("errores_app").select("id").eq("origen", "hacker" as never)).data ?? []).length === 0)
  await admin.from("errores_app").delete().eq("mensaje", "Error de prueba E2E")

  // Limpieza del gimnasio de prueba
  if (nuevo.data) await admin.from("gyms").delete().eq("id", nuevo.data)
  const u = (await otro.auth.getUser()).data.user
  if (u) await admin.auth.admin.deleteUser(u.id)

  console.log(fallas ? `\n${fallas} chequeos fallaron.` : "\nTodos los chequeos pasaron.")
  process.exit(fallas ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
