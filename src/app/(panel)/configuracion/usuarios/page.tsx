import { UsuariosConfig } from "@/features/configuracion/usuarios-config"
import { getSedes, getSesion, getUsuarios } from "@/lib/data"

export const metadata = { title: "Usuarios y roles" }

export default async function UsuariosPage() {
  const [{ usuario }, usuarios, { sedes }] = await Promise.all([getSesion(), getUsuarios(), getSedes()])
  return <UsuariosConfig usuarios={usuarios} yo={usuario.id} sedes={sedes} />
}
