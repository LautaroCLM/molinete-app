/**
 * Capa de acceso a datos (Supabase), dividida por tema en este directorio.
 *
 * Las pantallas SOLO importan desde acá ("@/lib/data"). Todas las consultas usan la sesión del
 * usuario, así que la base (RLS) filtra por gimnasio y por rol: un gimnasio nunca
 * ve datos de otro, y recepción no ve totales ni movimientos ajenos.
 */
export { getSesion, exigirPermiso, getUsuarios, getInvitaciones, getRoles } from "./base"
export type { Invitacion, RolGimnasio } from "./base"
export { getGimnasiosPublicos, getMpConectado, getMercadoPago, getSedes, getSedesConfig, getAvisosEmail, ponerPreciosAlDia, getAumentos, getDescuentos, getUsoDescuentos, getPlanes, getConfigQR, getPrimerosPasos } from "./config"
export type { GimnasioPublico, PagoOnline, SedesSesion, AumentoPrecios, PasoId } from "./config"
export { getHorariosClases, getClasesDelDia } from "./clases"
export type { HorarioClase, ClaseDelDia } from "./clases"
export { getSocios, buscarSociosIndice, getSocioIndice, getMediciones, getTareas, getSocio, socioTienePin, getUltimosAvisos, DIAS_SIN_INSISTIR, getCumpleanos, getSociosEnRiesgo, getIndiceOffline } from "./socios"
export type { SocioConEstado, FiltroSocios, SocioIndice, Tarea, CategoriaEvento, EventoSocio, MotivoRiesgo, SocioRiesgo, SocioOffline, IndiceOffline } from "./socios"
export { getRutinas, getRutina, getRutinasDeSocio, getEntrenamientosSocio, getBiblioteca } from "./rutinas"
export type { RutinaResumen, DatosEntrenamientos, EjercicioBiblioteca } from "./rutinas"
export { getAsistencias, contarAsistencias } from "./asistencias"
export type { AsistenciaDetalle } from "./asistencias"
export { getCajaAbierta, getCajasAbiertas, getCajasCerradas, getMovimientos, getTotales, getProductos, getMovimientosStock, getAuditoria } from "./caja"
export type { ResumenCaja, MovimientoDetalle, Totales } from "./caja"
export { getProveedores, getCompras, getReposicion } from "./compras"
export type { Proveedor, Compra, CompraItem, Reposicion } from "./compras"
export { getDashboard, getFinanzas, getMeta, getPreferenciasInicio, getReportes } from "./reportes"
export type { Gym } from "@/types/domain"
export type { EstadoSocio } from "@/lib/domain/cuota"
export { getMensajes } from "./mensajes"
export type { MensajeEnviado, SocioAlcance } from "./mensajes"
