/**
 * Gimnasios a los que este celular ya entró con el QR (app del socio y acceso desde la pantalla de ingreso).
 * Solo el token público del QR, el id y el nombre del gimnasio, nunca datos del socio (el perfil igual pide el PIN).
 * El más reciente va primero.
 */
const CLAVE = "molinete:mis-gimnasios"
/** Formato anterior (un solo gimnasio): se migra al leer. */
const CLAVE_VIEJA = "molinete:mi-perfil"

export interface PerfilGuardado {
  token: string
  gimnasio: string
  /** Falta en los guardados con la versión anterior. */
  gymId?: string
}

const valido = (p: unknown): p is PerfilGuardado =>
  !!p && typeof (p as PerfilGuardado).token === "string" && typeof (p as PerfilGuardado).gimnasio === "string"

export function leerGimnasiosGuardados(): PerfilGuardado[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as unknown
    if (Array.isArray(lista)) return lista.filter(valido)
    const viejo = JSON.parse(localStorage.getItem(CLAVE_VIEJA) ?? "null") as unknown
    return valido(viejo) ? [{ token: viejo.token, gimnasio: viejo.gimnasio }] : []
  } catch {
    return []
  }
}

/** El último gimnasio en el que entró este celular. */
export function leerPerfilGuardado(): PerfilGuardado | null {
  return leerGimnasiosGuardados()[0] ?? null
}

function escribir(lista: PerfilGuardado[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista))
    localStorage.removeItem(CLAVE_VIEJA)
  } catch {
    // Sin almacenamiento (modo privado): no hay acceso directo.
  }
}

/** Lo pone primero; reemplaza al mismo gimnasio (otra sede u otro QR) o al mismo QR. */
export function recordarPerfil(p: PerfilGuardado) {
  const resto = leerGimnasiosGuardados().filter((g) => g.token !== p.token && !(p.gymId && g.gymId === p.gymId))
  escribir([p, ...resto].slice(0, 10))
}

/** Lo olvida solo si apunta a ese QR (el celular puede estar vinculado a otros gimnasios). */
export function olvidarPerfil(token: string) {
  const lista = leerGimnasiosGuardados()
  if (lista.some((g) => g.token === token)) escribir(lista.filter((g) => g.token !== token))
}
