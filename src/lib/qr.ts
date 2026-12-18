import "server-only"
import { headers } from "next/headers"
import QRCode from "qrcode"
import { ARCOS } from "@/components/layout/logo"

/** URL pública del ingreso con QR. En producción conviene fijar NEXT_PUBLIC_SITE_URL. */
export async function urlIngreso(token: string) {
  const h = await headers()
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`
  return `${base.replace(/\/$/, "")}/q/${token}`
}

/** Gris del símbolo de Molinete en el centro del QR. */
const GRIS_LOGO = "#9aa0a8"

/**
 * QR con el símbolo de Molinete en gris en el centro. Usa corrección de errores alta (H, ~30 %):
 * el símbolo tapa bastante menos, así que el código se sigue leyendo bien.
 */
export async function qrSvg(url: string) {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "H", color: { dark: "#161a22", light: "#ffffff" } })
  const n = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1])
  if (!n) return svg
  // Hueco blanco de módulos enteros (impar, para quedar centrado), ~22 % del ancho.
  let lado = Math.round(n * 0.22)
  if (lado % 2 === 0) lado += 1
  const ini = (n - lado) / 2
  const logo = lado - 1.2
  const centro =
    `<g shape-rendering="geometricPrecision">` +
    `<rect x="${ini}" y="${ini}" width="${lado}" height="${lado}" rx="${lado * 0.22}" fill="#ffffff"/>` +
    `<g transform="translate(${n / 2 - logo / 2} ${n / 2 - logo / 2}) scale(${logo / 256})">` +
    `<path d="${ARCOS}" fill="none" stroke="${GRIS_LOGO}" stroke-width="40" stroke-linecap="round"/>` +
    `<circle cx="128" cy="128" r="22" fill="${GRIS_LOGO}"/>` +
    `</g></g>`
  return svg.replace("</svg>", `${centro}</svg>`)
}
