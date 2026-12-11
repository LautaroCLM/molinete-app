/**
 * Acceso directo al perfil del socio desde la app general (pantalla de ingreso).
 * Al vincular el celular con el QR se recuerda qué gimnasio es; solo el token público del QR
 * y el nombre del gimnasio, nunca datos del socio (el perfil igual pide el PIN).
 */
const CLAVE = "molinete:mi-perfil"

export interface PerfilGuardado {
  token: string
  gimnasio: string
}

export function leerPerfilGuardado(): PerfilGuardado | null {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as PerfilGuardado | null
    return p && typeof p.token === "string" && typeof p.gimnasio === "string" ? p : null
  } catch {
    return null
  }
}

export function recordarPerfil(p: PerfilGuardado) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p))
  } catch {
    // Sin almacenamiento (modo privado): no hay acceso directo.
  }
}

/** Lo olvida solo si apunta a ese QR (el celular puede estar vinculado a otro gimnasio). */
export function olvidarPerfil(token: string) {
  if (leerPerfilGuardado()?.token === token)
    try {
      localStorage.removeItem(CLAVE)
    } catch {}
}
