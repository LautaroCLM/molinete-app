import { MODULOS } from "@/lib/permissions"
/**
 * Validaciones compartidas entre formularios (cliente) y acciones del servidor.
 */
import { esMusculo } from "@/lib/catalogo-ejercicios"
import { z } from "zod"
import { CAMPOS_MEDICION, leerNumero, type CampoMedicion } from "@/lib/domain/mediciones"

export type ResultadoAccion<T = undefined> = { ok: true; data?: T } | { ok: false; error: string }

/**
 * Respuesta de una operación que puede hacerse sin conexión y enviarse después (cola de pendientes).
 * `reintentar`: el problema es pasajero (sesión vencida, servidor caído): se vuelve a intentar sola.
 */
export type ResultadoDiferido<T = undefined> = { ok: true; datos?: T } | { ok: false; reintentar: boolean; error: string }

/**
 * Lo que la computadora agrega a una operación que puede guardarse sin conexión: su clave anti-duplicado,
 * la hora real en que se hizo y la caja abierta en ese momento.
 */
const operacion = {
  clienteId: z.uuid(),
  fecha: z.iso.datetime({ offset: true }),
  cajaId: z.uuid().nullable(),
}

const medio = z.enum(["efectivo", "transferencia", "mercado_pago", "tarjeta"], {
  error: "Elegí el medio de pago.",
})
const monto = z.coerce.number({ error: "Ingresá un monto." }).positive("El monto tiene que ser mayor a cero.")

/** Contacto de emergencia: opcional, pero si se carga, completo (nombre y teléfono). */
const contactoEmergencia = {
  emergenciaNombre: z.string().trim().max(60, "Hasta 60 caracteres.").optional().default(""),
  emergenciaTelefono: z
    .string()
    .transform((v) => v.replace(/[^\d+]/g, ""))
    .refine((v) => !v || (v.replace(/\D/g, "").length >= 8 && v.replace(/\D/g, "").length <= 15), "Revisá el teléfono: con código de área, sin el 0 ni el 15.")
    .optional()
    .default(""),
}
function emergenciaCompleta(d: { emergenciaNombre: string; emergenciaTelefono: string }, ctx: z.RefinementCtx) {
  if (d.emergenciaTelefono && d.emergenciaNombre.length < 2) ctx.addIssue({ code: "custom", path: ["emergenciaNombre"], message: "Escribí a quién llamar (por ejemplo, Laura, madre)." })
  if (d.emergenciaNombre && !d.emergenciaTelefono) ctx.addIssue({ code: "custom", path: ["emergenciaTelefono"], message: "Falta el teléfono de emergencia." })
}

/** Vencimiento del apto físico: vacío = no lo trajo. */
const fechaApto = z
  .string()
  .optional()
  .default("")
  .refine((v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "2000-01-01" && v <= "2099-12-31"), "Revisá la fecha de vencimiento del apto.")

export const socioSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre."),
  apellido: z.string().trim().min(2, "Ingresá el apellido."),
  dni: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().min(7, "El DNI tiene que tener 7 u 8 números.").max(8, "El DNI tiene que tener 7 u 8 números.")),
  telefono: z.string().trim().optional().default(""),
  email: z.union([z.literal(""), z.email("El email no parece válido.")]).default(""),
  fechaAlta: z.string().min(1, "Elegí la fecha de alta."),
  planId: z.string().min(1, "Elegí un plan."),
  observaciones: z.string().optional().default(""),
  descuentoId: z.string().uuid().nullable().optional().default(null),
  fechaNacimiento: z
    .string()
    .optional()
    .default("")
    .refine((v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10)), "Revisá la fecha de nacimiento."),
  aptoVence: fechaApto,
  ...contactoEmergencia,
})
  .superRefine(emergenciaCompleta)
export type SocioInput = z.input<typeof socioSchema>

export const aptoSchema = z.object({ socioId: z.uuid(), vence: fechaApto })

/** Horario semanal de una clase con cupo. */
export const horarioClaseSchema = z.object({
  actividad: z.string().trim().min(2, "Escribí la actividad (por ejemplo, Funcional).").max(60),
  instructor: z.string().trim().max(60).default(""),
  /** Usuario con rol profesor a cargo (vacío: ninguno). */
  profesorId: z.union([z.uuid(), z.literal("")]).default(""),
  diaSemana: z.coerce.number().int().min(1, "Elegí el día.").max(7),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elegí la hora."),
  duracionMin: z.coerce.number().int().min(15, "Entre 15 y 240 minutos.").max(240, "Entre 15 y 240 minutos."),
  cupo: z.coerce.number().int().min(1, "El cupo va de 1 a 200.").max(200, "El cupo va de 1 a 200."),
})

/** Aumento masivo de precios (planes y categorías de productos), ahora o desde una fecha. */
export const aumentoSchema = z
  .object({
    porcentaje: z.coerce
      .number({ error: "Ingresá el porcentaje." })
      .min(-50, "El porcentaje va de -50 % a 200 %.")
      .max(200, "El porcentaje va de -50 % a 200 %.")
      .refine((n) => n !== 0, "El porcentaje no puede ser 0."),
    redondeo: z.coerce.number().refine((n) => [1, 10, 50, 100, 500, 1000].includes(n), "Elegí el redondeo."),
    planes: z.array(z.string().uuid()),
    categorias: z.array(z.enum(["bebidas", "suplementos", "snacks", "merchandising", "accesorios"])),
    desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha."),
  })
  .refine((d) => d.planes.length + d.categorias.length > 0, { message: "Elegí al menos un plan o una categoría de productos.", path: ["planes"] })

const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()
/** Filas de la importación desde Excel (ya revisadas en la vista previa; la base vuelve a validar). */
export const importacionSchema = z
  .array(
    z.object({
      nombre: z.string().trim().min(1).max(80),
      apellido: z.string().trim().min(1).max(80),
      dni: z.string().regex(/^\d{7,8}$/),
      telefono: z.string().max(40),
      email: z.string().max(120),
      observaciones: z.string().max(500),
      fechaAlta: fechaIso,
      vencimiento: fechaIso,
      fechaNacimiento: fechaIso.optional().default(null),
      emergenciaNombre: z.string().max(60).optional().default(""),
      emergenciaTelefono: z.string().max(20).optional().default(""),
      planId: z.string().uuid().nullable(),
    }),
  )
  .min(1, "No hay socios para importar.")
  .max(2000, "Se pueden importar hasta 2000 socios por vez.")

export const congelarSchema = z.object({
  socioId: z.string().uuid("Elegí un socio."),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí desde cuándo."),
  dias: z.coerce.number({ error: "Ingresá los días." }).int("Los días tienen que ser un número entero.").min(1, "Mínimo 1 día.").max(90, "Se puede congelar hasta 90 días."),
  motivo: z.string().trim().max(200, "El motivo es muy largo (máximo 200 letras).").default(""),
})
export type CongelarInput = z.input<typeof congelarSchema>

const fechaOpcional = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).nullable().optional()

export const descuentoSchema = z
  .object({
    nombre: z.string().trim().min(1, "Ponele un nombre.").max(60, "El nombre es muy largo."),
    tipo: z.enum(["porcentaje", "monto"], { error: "Elegí el tipo de descuento." }),
    valor: z.coerce.number({ error: "Ingresá el valor." }).positive("El valor tiene que ser mayor a cero."),
    planes: z.array(z.string().uuid()).nullable(),
    desde: fechaOpcional,
    hasta: fechaOpcional,
  })
  .refine((d) => d.tipo !== "porcentaje" || d.valor < 100, { message: "El porcentaje tiene que ser menor a 100.", path: ["valor"] })
  .refine((d) => d.planes === null || d.planes.length > 0, { message: "Elegí al menos un plan.", path: ["planes"] })
  .refine((d) => !d.desde || !d.hasta || d.desde <= d.hasta, { message: "La fecha de fin es anterior a la de inicio.", path: ["hasta"] })
export type DescuentoInput = z.input<typeof descuentoSchema>

export const tareaSchema = z.object({
  texto: z.string().trim().min(1, "Escribí la tarea.").max(300, "Es muy larga (máximo 300 letras)."),
  para: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).nullable().optional(),
  asignadaA: z.string().uuid().nullable().optional(),
  socioId: z.string().uuid().nullable().optional(),
})
export type TareaInput = z.input<typeof tareaSchema>

/** Mensaje del gimnasio a sus socios (Mensajes). */
export const mensajeSchema = z
  .object({
    titulo: z.string().trim().min(1, "Escribí un título.").max(80, "El título es muy largo (máximo 80 letras)."),
    cuerpo: z.string().trim().min(1, "Escribí el mensaje.").max(1000, "El mensaje es muy largo (máximo 1000 letras)."),
    publico: z.enum(["activos", "al_dia", "vencidos", "plan", "elegidos"]),
    planId: z.string().uuid().nullable(),
    push: z.boolean(),
    email: z.boolean(),
    /** Solo para "elegidos": los socios que se marcaron en la lista. */
    socios: z.array(z.uuid()).max(2000, "Elegí hasta 2000 socios.").optional(),
  })
  .refine((m) => (m.publico === "plan") === !!m.planId, { message: "Elegí el plan.", path: ["planId"] })
  .refine((m) => m.publico !== "elegidos" || !!m.socios?.length, { message: "Elegí al menos un socio.", path: ["socios"] })

/** Acción sobre varios socios elegidos en la lista. */
export const masivoSchema = z
  .object({
    ids: z.array(z.uuid()).min(1, "Elegí al menos un socio.").max(500, "Elegí hasta 500 socios por vez."),
    accion: z.enum(["plan", "baja", "alta"]),
    planId: z.uuid().nullable().default(null),
  })
  .refine((m) => (m.accion === "plan") === !!m.planId, { message: "Elegí el plan.", path: ["planId"] })
export type MensajeInput = z.input<typeof mensajeSchema>

/** Medición corporal: todos los campos opcionales (al menos uno), con los mismos rangos que la base. */
export const medicionSchema = z
  .object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha."),
    notas: z.string().trim().max(300, "Las notas son muy largas (máximo 300 letras).").optional().default(""),
    ...Object.fromEntries(
      CAMPOS_MEDICION.map((c) => [
        c.k,
        z.preprocess(
          leerNumero,
          z
            .number({ error: `Revisá ${c.nombre.toLowerCase()}.` })
            .min(c.min, `${c.nombre}: entre ${c.min} y ${c.max} ${c.unidad}.`)
            .max(c.max, `${c.nombre}: entre ${c.min} y ${c.max} ${c.unidad}.`)
            .nullable(),
        ),
      ]),
    ) as unknown as Record<CampoMedicion, z.ZodType<number | null, unknown>>,
  })
  .refine((d) => CAMPOS_MEDICION.some((c) => (d as Record<string, unknown>)[c.k] != null), { message: "Cargá al menos un dato.", path: ["peso"] })
export type MedicionInput = z.output<typeof medicionSchema>

export const cobroSchema = z.object({
  socioId: z.string().min(1, "Elegí un socio."),
  planId: z.string().min(1, "Elegí qué cobrar."),
  monto,
  medio,
  descuentoId: z.string().uuid().nullable().optional().default(null),
})
export type CobroInput = z.input<typeof cobroSchema>
export const cobroDiferidoSchema = cobroSchema.extend(operacion)

export const ventaSchema = z.object({
  items: z
    .array(z.object({ productoId: z.string(), cantidad: z.number().int().positive() }))
    .min(1, "Agregá al menos un producto."),
  medio,
})

export const ventaDiferidaSchema = ventaSchema.extend(operacion)

export const llegadaDiferidaSchema = z.object({
  socioId: z.uuid(),
  sedeId: z.uuid(),
  clienteId: operacion.clienteId,
  fecha: operacion.fecha,
})

export const aperturaCajaSchema = z.object({
  montoInicial: z.coerce.number({ error: "Ingresá el efectivo inicial." }).min(0, "No puede ser negativo."),
  observaciones: z.string().optional(),
})

export const cierreCajaSchema = z.object({
  cajaId: z.string(),
  montoContado: z.coerce.number({ error: "Ingresá el efectivo contado." }).min(0, "No puede ser negativo."),
  observaciones: z.string().optional(),
})

export const movimientoSchema = z.object({
  tipo: z.enum(["ingreso", "egreso"]),
  categoria: z.string().min(1, "Elegí una categoría."),
  monto,
  medio,
  descripcion: z.string().trim().min(3, "Escribí una descripción corta."),
  sinCaja: z.boolean().optional().default(false),
})

export const movimientoDiferidoSchema = movimientoSchema.extend(operacion)

export const anulacionSchema = z.object({
  movimientoId: z.string(),
  motivo: z.string().trim().min(5, "Contá brevemente por qué se anula."),
})

export const productoSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre."),
  categoria: z.string().min(1, "Elegí una categoría."),
  costo: z.coerce.number().min(0, "No puede ser negativo."),
  precio: z.coerce.number().positive("Ingresá el precio de venta."),
  stock: z.coerce.number().int("Usá números enteros.").min(0, "No puede ser negativo."),
  stockMinimo: z.coerce.number().int("Usá números enteros.").min(0, "No puede ser negativo."),
  visibleSocios: z.boolean(),
  ubicacion: z.enum(["heladera", "mostrador"]),
})

export const ajusteStockSchema = z.object({
  productoId: z.string(),
  tipo: z.enum(["entrada", "ajuste"]),
  cantidad: z.coerce.number().int("Usá números enteros.").refine((n) => n !== 0, "La cantidad no puede ser cero."),
  nota: z.string().trim().min(3, "Contá el motivo."),
})

export const inicioSchema = z
  .object({ orden: z.array(z.string().regex(/^[a-z_]{1,30}$/)).max(40), ocultas: z.array(z.string().regex(/^[a-z_]{1,30}$/)).max(40) })
  .nullable()

/** Vacío = sin meta. */
const metaOpcional = (max: number, msg: string) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number({ error: msg }).int("Usá números enteros.").positive(msg).max(max, "Es demasiado.").nullable())

export const metaSchema = z
  .object({
    ingresos: metaOpcional(999_999_999_999, "Poné un monto mayor a cero o dejalo vacío."),
    altas: metaOpcional(100_000, "Poné una cantidad mayor a cero o dejala vacía."),
  })

export const proveedorSchema = z.object({
  id: z.string().uuid().nullable(),
  nombre: z.string().trim().min(2, "Ingresá el nombre.").max(80, "Hasta 80 letras."),
  telefono: z.string().trim().max(30, "Demasiado largo."),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("El email no es válido.")]),
  cuit: z.string().trim().max(20, "Demasiado largo."),
  notas: z.string().trim().max(300, "Hasta 300 letras."),
  activo: z.boolean(),
})

export const compraSchema = z.object({
  proveedorId: z.string().uuid().nullable(),
  items: z
    .array(
      z.object({
        productoId: z.string().uuid("Elegí el producto."),
        cantidad: z.coerce.number({ error: "Ingresá la cantidad." }).int("Usá números enteros.").min(1, "Mínimo 1.").max(100000, "Demasiado."),
        costo: z.coerce.number({ error: "Ingresá el costo." }).min(0, "No puede ser negativo.").max(99999999, "Demasiado."),
      }),
    )
    .min(1, "Agregá al menos un producto.")
    .max(60, "Hasta 60 productos por compra.")
    .refine((xs) => new Set(xs.map((x) => x.productoId)).size === xs.length, "Hay un producto repetido."),
  pago: z.enum(["caja", "sin_caja", "ninguno"]),
  medio,
  nota: z.string().trim().max(200, "Hasta 200 letras."),
})

export const anularCompraSchema = z.object({
  compraId: z.string().uuid(),
  motivo: z.string().trim().min(5, "Contá brevemente por qué se anula.").max(200, "Hasta 200 letras."),
})

export const mensajesWhatsAppSchema = z.object({
  msgPorVencer: z.string().trim().max(500, "El mensaje es muy largo (hasta 500 letras).").default(""),
  msgVencida: z.string().trim().max(500, "El mensaje es muy largo (hasta 500 letras).").default(""),
})

export const marcaSchema = z.object({
  colorAcento: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Elegí un color válido.").or(z.literal("")).default(""),
  msgBienvenida: z.string().trim().max(140, "La frase es muy larga (hasta 140 letras).").default(""),
})

export const planSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre del plan."),
  tipo: z.enum(["mensual", "por_clase", "semanal", "paquete", "pase_diario"]),
  precio: z.coerce.number().positive("Ingresá el precio."),
  duracionDias: z.coerce.number().int().positive().nullable().optional(),
  cantidadClases: z.coerce.number().int().positive().nullable().optional(),
})

export const gimnasioSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre del gimnasio."),
  direccion: z.string().trim().default(""),
  localidad: z.string().trim().default(""),
  telefono: z.string().trim().default(""),
  email: z.union([z.literal(""), z.email("El email no parece válido.")]).default(""),
})

export const reglasSchema = z
  .object({
    vencTipo: z.enum(["dias_desde_pago", "dia_fijo"]),
    vencDias: z.coerce.number().int().min(1, "Mínimo 1 día.").max(365, "Máximo 365 días."),
    vencDia: z.coerce.number().int().min(1).max(28, "Elegí un día entre 1 y 28."),
    diasGracia: z.coerce.number().int().min(0, "No puede ser negativo.").max(60, "Máximo 60 días."),
    diasInactividad: z.coerce.number().int().min(1, "Mínimo 1 día.").max(365, "Máximo 365 días."),
    exigirApto: z.boolean().default(false),
  })

const password = z.string().min(8, "La contraseña tiene que tener al menos 8 caracteres.")

export const loginSchema = z.object({
  email: z.email("Ingresá un email válido."),
  password: z.string().min(1, "Ingresá tu contraseña."),
})

export const contrasenaSchema = z.object({ password })

// ---------- Administración de la plataforma ----------
const credenciales = {
  nombre: z.string().trim().min(2, "Ingresá el nombre."),
  apellido: z.string().trim().default(""),
  email: z.email("Ingresá un email válido."),
  password,
}
/** Unirse a un gimnasio con el código de invitación que pasó el dueño. */
export const unirseSchema = z.object({
  email: z.email("Ingresá el email con el que te invitaron."),
  codigo: z.string().trim().transform((c) => c.toUpperCase().replace(/[^A-Z0-9]/g, "")).pipe(z.string().length(8, "El código tiene 8 letras y números.")),
  nombre: z.string().trim().min(2, "Ingresá tu nombre.").max(60),
  apellido: z.string().trim().max(60).default(""),
  password,
})

/** El rol: id de un rol del gimnasio (o la clave de uno de fábrica); la base verifica que exista. */
const rolElegido = z.string().trim().min(1, "Elegí un rol.").max(40)

export const invitacionSchema = z.object({
  email: z.email("Ingresá un email válido."),
  rol: rolElegido,
})

export const rolSchema = z.object({
  id: z.uuid().nullable(),
  nombre: z.string().trim().min(2, "Poné un nombre de al menos 2 letras.").max(40, "Máximo 40 caracteres."),
  permisos: z.record(z.enum(MODULOS), z.enum(["ninguno", "ver", "editar"])),
})

export const usuarioAdminSchema = z.object({ ...credenciales, rol: z.enum(["dueno", "recepcionista", "profesor"]).default("recepcionista") })

export const altaGimnasioSchema = z.object({
  gimnasio: z.object({
    nombre: z.string().trim().min(2, "Ingresá el nombre del gimnasio."),
    direccion: z.string().trim().default(""),
    localidad: z.string().trim().default(""),
    telefono: z.string().trim().default(""),
    email: z.union([z.literal(""), z.email("El email del gimnasio no parece válido.")]).default(""),
  }),
  dueno: z.object(credenciales),
  empleados: z.array(z.object(credenciales)).max(20, "Máximo 20 empleados por alta."),
})

const texto = (max: number, mensaje: string) => z.string().trim().max(max, mensaje).default("")

export const ejercicioRutinaSchema = z.object({
  nombre: z.string().trim().min(1, "Cada ejercicio necesita un nombre.").max(80, "El nombre del ejercicio es muy largo."),
  series: texto(40, "Las series son muy largas."),
  repeticiones: texto(40, "Las repeticiones son muy largas."),
  descanso: texto(40, "El descanso es muy largo."),
  nota: texto(300, "La nota es muy larga (hasta 300 letras)."),
  video: z
    .string()
    .trim()
    .max(300, "El enlace del video es muy largo.")
    .refine((v) => v === "" || /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|player\.vimeo\.com)\//i.test(v), "El video tiene que ser un enlace https de YouTube o Vimeo.")
    .default(""),
})

export const ejercicioBibliotecaSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre del ejercicio.").max(80, "El nombre es muy largo (hasta 80 letras)."),
  grupo: z.string().trim().max(40, "El grupo es muy largo.").default(""),
  /** Músculo principal (id del catálogo): hace que el ejercicio cuente en la figura del cuerpo del socio. Vacío = sin asignar. */
  musculo: z.string().trim().refine((v) => v === "" || esMusculo(v), "Elegí un músculo de la lista.").default(""),
  video: z
    .string()
    .trim()
    .max(300, "El enlace del video es muy largo.")
    .refine((v) => v === "" || /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|player\.vimeo\.com)\//i.test(v), "El video tiene que ser un enlace https de YouTube o Vimeo.")
    .default(""),
})

export const rutinaSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre de la rutina.").max(80, "El nombre es muy largo (hasta 80 letras)."),
  descripcion: texto(300, "La descripción es muy larga (hasta 300 letras)."),
  /** Solo del personal: visible para todos los socios del gimnasio (la rutina propia del socio lo ignora). */
  para_todos: z.boolean().default(false),
  dias: z
    .array(
      z.object({
        nombre: z.string().trim().min(1, "Cada día necesita un nombre.").max(60, "El nombre del día es muy largo."),
        ejercicios: z.array(ejercicioRutinaSchema).max(40, "Cada día admite hasta 40 ejercicios."),
      }),
    )
    .min(1, "La rutina necesita al menos un día.")
    .max(14, "La rutina admite hasta 14 días."),
})
