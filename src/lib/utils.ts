export { cn } from "cn"

/**
 * Ruta de este mismo sitio para redirigir después de un login o un enlace de email.
 * Rechaza lo que el navegador interpretaría como otro sitio: "//x", "/\x" o caracteres
 * de control (el parser de URL descarta tabs y saltos, y "/\t/x" terminaría en "//x").
 */
export function rutaInterna(ruta: string | null | undefined, porDefecto = "/") {
  return ruta && /^\/(?![/\\])/.test(ruta) && !/[\u0000-\u001f\u007f]/.test(ruta) ? ruta : porDefecto
}
