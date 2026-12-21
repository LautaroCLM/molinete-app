import type { Permisos } from "@/lib/permissions"
/**
 * Modelos del dominio. Reflejan las tablas que se crearán en Supabase (Etapa 2).
 * Todo registro de negocio lleva `gym_id` (multi-tenant).
 * Fechas como string ISO, igual que llegan desde la base.
 */

export type ID = string

/** "personal": un rol propio del gimnasio (su nombre y permisos están en `rolNombre` y `permisos`). */
export type Rol = "dueno" | "recepcionista" | "profesor" | "personal"

export type ReglaVencimiento =
  | { tipo: "dias_desde_pago"; dias: number }
  | { tipo: "dia_fijo"; dia: number }

export interface GymConfig {
  vencimiento: ReglaVencimiento
  diasGracia: number
  /** Días sin asistencias para considerar que un socio "dejó de venir". */
  diasInactividad: number
  /** El gimnasio pide apto físico: se avisa al registrar la llegada de quien no lo tiene vigente. */
  exigirApto: boolean
}

export interface Gym {
  id: ID
  nombre: string
  direccion: string
  localidad: string
  telefono: string
  email: string
  logoUrl: string | null
  /** Color principal (#rrggbb) de la app del socio; null = el de Molinete. */
  colorAcento: string | null
  /** Frase de bienvenida de la app del socio; null = sin frase. */
  msgBienvenida: string | null
  /** Comunidad del gimnasio en la app del socio (cada socio decide además si aparece). */
  comunidadActiva: boolean
  /** Mensaje de WhatsApp para cuotas por vencer; null = texto por defecto. */
  msgPorVencer: string | null
  /** Mensaje de WhatsApp para cuotas vencidas; null = texto por defecto. */
  msgVencida: string | null
  config: GymConfig
}

export interface Usuario {
  id: ID
  gym_id: ID
  nombre: string
  apellido: string
  email: string
  rol: Rol
  /** Rol asignado (null para el dueño). */
  rolId: string | null
  /** Nombre visible del rol: "Dueño", "Recepción", "Profesor" o el de un rol propio. */
  rolNombre: string
  /** Qué puede hacer en cada módulo (el dueño, todo). */
  permisos: Permisos
  activo: boolean
  invitacionPendiente: boolean
  ultimoAcceso: string | null
  /** Sede asignada (recepción); null = puede trabajar en todas. */
  sedeId?: string | null
}

export type TipoPlan = "mensual" | "por_clase" | "semanal" | "paquete" | "pase_diario"

export interface Plan {
  id: ID
  gym_id: ID
  nombre: string
  tipo: TipoPlan
  precio: number
  /** Para planes con vencimiento (mensual, semanal, pase diario). */
  duracionDias: number | null
  /** Para paquetes de X clases. */
  cantidadClases: number | null
  activo: boolean
}

export interface Socio {
  id: ID
  gym_id: ID
  nombre: string
  apellido: string
  dni: string
  telefono: string
  email: string
  fechaAlta: string
  observaciones: string
  planId: ID
  /** Null para quienes pagan por clase. */
  vencimiento: string | null
  clasesRestantes: number | null
  activo: boolean
  ultimaAsistencia: string | null
  /** Sus datos personales se borraron a pedido (Ley 25.326): la fila queda solo para pagos y asistencias. */
  anonimizado?: boolean
  /** Recibe los avisos automáticos de cuota por email (se puede dar de baja). */
  avisosEmail?: boolean
  /** Congelamiento vigente o programado (fechas YYYY-MM-DD, inclusive). */
  congeladoDesde?: string | null
  congeladoHasta?: string | null
  /** Descuento fijo del socio (estudiante, pareja…): se propone solo al cobrar. */
  descuentoId?: string | null
  /** Opcional (YYYY-MM-DD): para saludarlo en su cumpleaños. */
  fechaNacimiento?: string | null
  /** Se registró solo desde el QR (todavía puede no tener plan). */
  altaQr?: boolean
  /** Contacto de emergencia (opcional): nombre y vínculo, y teléfono. Vacíos si no lo dejó. */
  emergenciaNombre?: string
  emergenciaTelefono?: string
  /** Vencimiento del apto físico (YYYY-MM-DD, vale hasta ese día); null si no lo trajo. */
  aptoVence?: string | null
}

/** Descuento o promoción que define el dueño y recepción aplica al cobrar. */
export interface Descuento {
  id: ID
  nombre: string
  tipo: "porcentaje" | "monto"
  valor: number
  /** Planes a los que aplica; null = todos. */
  planes: ID[] | null
  /** Vigencia opcional (YYYY-MM-DD, inclusive). */
  desde: string | null
  hasta: string | null
  activo: boolean
}

export type EstadoCuota = "al_dia" | "por_vencer" | "en_gracia" | "vencido" | "por_clase" | "inactivo"

export type MedioPago = "efectivo" | "transferencia" | "mercado_pago" | "tarjeta"

export type CategoriaMovimiento =
  | "cuota"
  | "clase"
  | "venta_producto"
  | "otros_ingresos"
  | "gastos_varios"
  | "sueldos"
  | "servicios"
  | "alquiler"
  | "compra_mercaderia"
  | "mantenimiento"

export interface Pago {
  id: ID
  gym_id: ID
  socioId: ID
  planId: ID
  monto: number
  medio: MedioPago
  fecha: string
  usuarioId: ID
  movimientoId: ID
  /** Vencimiento resultante del pago (solo planes con vencimiento). */
  vencimientoHasta: string | null
}

export interface Asistencia {
  id: ID
  gym_id: ID
  socioId: ID
  fecha: string
  origen: "recepcion" | "qr"
  usuarioId: ID | null
}

export interface Movimiento {
  id: ID
  gym_id: ID
  /** Null para movimientos de administración (alquiler, sueldos, servicios) que carga el dueño fuera de una caja de turno. */
  cajaId: ID | null
  tipo: "ingreso" | "egreso"
  monto: number
  medio: MedioPago
  categoria: CategoriaMovimiento
  descripcion: string
  fecha: string
  usuarioId: ID
  anulacion: { fecha: string; usuarioId: ID; motivo: string } | null
}

export interface Caja {
  id: ID
  gym_id: ID
  usuarioId: ID
  apertura: string
  cierre: string | null
  montoInicial: number
  /** Efectivo contado al cerrar. */
  montoContado: number | null
  observaciones: string
}

export type CategoriaProducto = "bebidas" | "suplementos" | "snacks" | "merchandising" | "accesorios"
export type UbicacionProducto = "heladera" | "mostrador"

export interface Producto {
  id: ID
  gym_id: ID
  nombre: string
  categoria: CategoriaProducto
  costo: number
  precio: number
  stock: number
  stockMinimo: number
  activo: boolean
  visibleSocios: boolean
  ubicacion: UbicacionProducto
}

export interface MovimientoStock {
  id: ID
  gym_id: ID
  productoId: ID
  tipo: "entrada" | "venta" | "ajuste" | "anulacion"
  /** Positivo suma stock, negativo resta. */
  cantidad: number
  fecha: string
  usuarioId: ID
  nota: string
}

export interface RegistroAuditoria {
  id: ID
  gym_id: ID
  usuarioId: ID
  accion: string
  detalle: string
  fecha: string
}

export interface Sesion {
  usuario: Usuario
  gym: Gym
}

// ---------- Rutinas ----------
export interface EjercicioRutina {
  nombre: string
  series: string
  repeticiones: string
  descanso: string
  nota: string
  /** Enlace a un video de técnica (YouTube o Vimeo); vacío si no tiene. */
  video: string
}

export interface DiaRutina {
  nombre: string
  ejercicios: EjercicioRutina[]
}

export interface Rutina {
  id: ID
  nombre: string
  descripcion: string
  activo: boolean
  /** La ven todos los socios del gimnasio sin asignarla. */
  paraTodos: boolean
  dias: DiaRutina[]
}
