import type { Database } from "@/types/database"
import { ROLES } from "@/lib/labels"
import { normalizarPermisos, TODO } from "@/lib/permissions"
import type {
  Caja,
  Descuento,
  CategoriaMovimiento,
  CategoriaProducto,
  UbicacionProducto,
  Gym,
  MedioPago,
  Movimiento,
  MovimientoStock,
  Plan,
  Producto,
  Rol,
  Socio,
  TipoPlan,
  Usuario,
} from "@/types/domain"

type Fila<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"]

/** Convierte filas de la base (snake_case) a los modelos que usan las pantallas. */
export const mapGym = (g: Fila<"gyms">): Gym => ({
  id: g.id,
  nombre: g.nombre,
  direccion: g.direccion,
  localidad: g.localidad,
  telefono: g.telefono,
  email: g.email,
  logoUrl: g.logo_url,
  colorAcento: g.color_acento,
  msgBienvenida: g.msg_bienvenida,
  comunidadActiva: g.comunidad_activa,
  msgPorVencer: g.msg_por_vencer,
  msgVencida: g.msg_vencida,
  config: {
    vencimiento:
      g.venc_tipo === "dia_fijo" ? { tipo: "dia_fijo", dia: g.venc_dia } : { tipo: "dias_desde_pago", dias: g.venc_dias },
    diasGracia: g.dias_gracia,
    diasInactividad: g.dias_inactividad,
    exigirApto: g.exigir_apto,
  },
})

/** Perfil con su rol (`rol_def`: nombre y permisos del rol asignado; null para el dueño). */
// "_da_clases" es una función interna de la base (la ve el generador de tipos como campo calculado).
type PerfilConRol = Omit<Fila<"perfiles">, "_da_clases"> & { rol_def?: { nombre: string; permisos: unknown } | null }

export const mapUsuario = (p: PerfilConRol): Usuario => ({
  id: p.id,
  gym_id: p.gym_id,
  nombre: p.nombre,
  apellido: p.apellido,
  email: p.email,
  rol: p.rol as Rol,
  rolId: p.rol_id,
  rolNombre: p.rol === "dueno" ? ROLES.dueno.label : (p.rol_def?.nombre ?? ROLES[p.rol as Rol]?.label ?? "Sin rol"),
  permisos: p.rol === "dueno" ? TODO : normalizarPermisos(p.rol_def?.permisos),
  activo: p.activo,
  invitacionPendiente: p.invitacion_pendiente,
  ultimoAcceso: p.ultimo_acceso,
  sedeId: p.sede_id,
})

export const mapPlan = (p: Fila<"planes">): Plan => ({
  id: p.id,
  gym_id: p.gym_id,
  nombre: p.nombre,
  tipo: p.tipo as TipoPlan,
  precio: Number(p.precio),
  duracionDias: p.duracion_dias,
  cantidadClases: p.cantidad_clases,
  activo: p.activo,
})

export const mapSocio = (s: Fila<"socios">): Socio => ({
  id: s.id,
  gym_id: s.gym_id,
  nombre: s.nombre,
  apellido: s.apellido,
  dni: s.dni,
  telefono: s.telefono,
  email: s.email,
  fechaAlta: s.fecha_alta,
  observaciones: s.observaciones,
  planId: s.plan_id ?? "",
  vencimiento: s.vencimiento,
  clasesRestantes: s.clases_restantes,
  activo: s.activo,
  ultimaAsistencia: s.ultima_asistencia,
  anonimizado: !!s.anonimizado_en,
  avisosEmail: s.avisos_email,
  congeladoDesde: s.congelado_desde,
  congeladoHasta: s.congelado_hasta,
  descuentoId: s.descuento_id,
  fechaNacimiento: s.fecha_nacimiento,
  altaQr: !!s.alta_qr_en,
  emergenciaNombre: s.emergencia_nombre ?? "",
  emergenciaTelefono: s.emergencia_telefono ?? "",
  aptoVence: s.apto_vence,
})

export const mapDescuento = (d: Fila<"descuentos">): Descuento => ({
  id: d.id,
  nombre: d.nombre,
  tipo: d.tipo as Descuento["tipo"],
  valor: Number(d.valor),
  planes: d.planes,
  desde: d.desde,
  hasta: d.hasta,
  activo: d.activo,
})

export const mapCaja = (c: Fila<"cajas">): Caja => ({
  id: c.id,
  gym_id: c.gym_id,
  usuarioId: c.usuario_id,
  apertura: c.apertura,
  cierre: c.cierre,
  montoInicial: Number(c.monto_inicial),
  montoContado: c.monto_contado === null ? null : Number(c.monto_contado),
  observaciones: c.observaciones,
})

export const mapMovimiento = (m: Fila<"movimientos">): Movimiento => ({
  id: m.id,
  gym_id: m.gym_id,
  cajaId: m.caja_id,
  tipo: m.tipo as Movimiento["tipo"],
  monto: Number(m.monto),
  medio: m.medio as MedioPago,
  categoria: m.categoria as CategoriaMovimiento,
  descripcion: m.descripcion,
  fecha: m.fecha,
  usuarioId: m.usuario_id,
  anulacion:
    m.anulado_at && m.anulado_por ? { fecha: m.anulado_at, usuarioId: m.anulado_por, motivo: m.motivo_anulacion ?? "" } : null,
})

export const mapProducto = (p: Fila<"productos">): Producto => ({
  id: p.id,
  gym_id: p.gym_id,
  nombre: p.nombre,
  categoria: p.categoria as CategoriaProducto,
  costo: Number(p.costo),
  precio: Number(p.precio),
  stock: p.stock,
  stockMinimo: p.stock_minimo,
  activo: p.activo,
  visibleSocios: p.visible_socios,
  ubicacion: p.ubicacion as UbicacionProducto,
})

export const mapMovimientoStock = (m: Fila<"movimientos_stock">): MovimientoStock => ({
  id: m.id,
  gym_id: m.gym_id,
  productoId: m.producto_id,
  tipo: m.tipo as MovimientoStock["tipo"],
  cantidad: m.cantidad,
  fecha: m.fecha,
  usuarioId: m.usuario_id,
  nota: m.nota,
})
