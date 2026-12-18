import { UsuariosConfig } from "@/features/configuracion/usuarios-config"
import { getInvitaciones, getRoles, getSedes, getSesion, getUsuarios } from "@/lib/data"

export const metadata = { title: "Usuarios y roles" }

export default async function UsuariosPage() {
  const [{ usuario, gym }, usuarios, { sedes }, invitaciones, roles] = await Promise.all([getSesion(), getUsuarios(), getSedes(), getInvitaciones(), getRoles()])
  return <UsuariosConfig usuarios={usuarios} yo={usuario.id} sedes={sedes} invitaciones={invitaciones} gym={gym.nombre} roles={roles} />
}
