/**
 * Acciones del servidor (mutaciones), divididas por tema en este directorio. Validan con zod, escriben en
 * Supabase con la sesión del usuario y refrescan las pantallas. Las reglas de negocio de dinero y stock
 * (caja abierta, permisos, auditoría) viven en funciones de la base, así que no se pueden saltear
 * llamando a la API directamente. Las pantallas importan desde acá ("@/lib/actions").
 */
export { buscarSocios, indiceSociosOffline, socioParaAccion, guardarSocio, cambiarEstadoSocio, analizarImportacion, confirmarImportacion, borrarDatosSocio, generarCodigoApp, registrarAviso, crearTarea, marcarTarea, borrarTarea, guardarMedicion, borrarMedicion, congelarCuota, terminarCongelamiento, registrarContactoRiesgo, guardarApto, accionMasivaSocios } from "./socios"
export { iniciarSesion, recuperarContrasena, definirContrasena, cerrarSesion } from "./auth"
export { crearInvitacion, cancelarInvitacion, unirseConCodigo } from "./invitaciones"
export { guardarRol, borrarRol } from "./roles"
export { guardarProveedor, registrarCompra, anularCompra } from "./compras"
export { enviarCobro, enviarLlegada, crearLinkPago, desconectarMercadoPago } from "./cobros"
export type { LinkPago } from "./cobros"
export { enviarVenta, guardarProducto, ajustarStock, abrirCaja, cerrarCaja, enviarMovimiento, anularMovimiento } from "./caja"
export { guardarGimnasio, subirLogo, quitarLogo, elegirSede, guardarSede, archivarSede, asignarSedeUsuario, cambiarAvisosEmail, enviarMailPrueba, cambiarAvisosEmailSocio, programarAumento, cancelarAumento, cambiarEstadoUsuario, cambiarRolUsuario, cambiarEstadoQR, cambiarModoQR, pantallaQR, regenerarQR, guardarMensajesWhatsApp, guardarMarca, guardarReglas, guardarPlan, guardarDescuento, cambiarEstadoDescuento, cambiarEstadoPlan, guardarMeta, guardarInicio } from "./config"
export type { PantallaQR } from "./config"
export { guardarHorarioClase, archivarHorarioClase, reservarClase, cancelarReserva, marcarAsistenciaClase, quitarDeEspera } from "./clases"
export { guardarRutina, archivarRutina, duplicarRutina, asignarRutina, quitarRutina, guardarEjercicioBiblioteca, eliminarEjercicioBiblioteca } from "./rutinas"
export { enviarMensaje, borrarMensaje } from "./mensajes"
export type { EnvioMensaje } from "./mensajes"
