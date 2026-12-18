"use client"

import { toast } from "sonner"
import { MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Panel } from "@/components/shared/page-header"
import { asignarSedeUsuario, cambiarEstadoUsuario, cambiarRolUsuario } from "@/lib/actions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ROLES } from "@/lib/labels"
import { hace, iniciales } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Rol, Usuario } from "@/types/domain"
import type { Invitacion } from "@/lib/data"

/** Roles que el dueño puede asignar a su equipo. */
const ROLES_EQUIPO = ["recepcionista", "profesor"] as const
import { Invitaciones } from "./invitaciones"

/** El dueño ve a su equipo, lo invita con un código, cambia su rol y lo desactiva o reactiva. */
export function UsuariosConfig({ usuarios, yo, sedes, invitaciones, gym }: { usuarios: Usuario[]; yo: string; sedes: { id: string; nombre: string }[]; invitaciones: Invitacion[]; gym: string }) {
  const variasSedes = sedes.length > 1
  const avisar = (r: { ok: boolean; error?: string }, ok: string) => (r.ok ? toast.success(ok) : toast.error(r.error))

  return (
    <div className="flex flex-col gap-6">
      <Panel
        titulo="Usuarios"
        descripcion="Cada persona entra con su propio email y contraseña. Así queda registrado quién hizo cada cosa. Para sumar a alguien nuevo, invitalo con un código (abajo). El rol de cada persona lo cambiás en la columna Rol."
        contenidoClassName="px-0 pb-0"
      >
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 text-xs">Persona</TableHead>
              <TableHead className="text-xs">Rol</TableHead>
              {variasSedes && <TableHead className="text-xs">Sede</TableHead>}
              <TableHead className="hidden text-xs md:table-cell">Último ingreso</TableHead>
              <TableHead className="pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {usuarios.map((u) => (
              <TableRow key={u.id} className={cn(!u.activo && "text-muted-foreground")}>
                <TableCell className="pl-5">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-8">
                      <AvatarFallback className="text-xs font-semibold">{iniciales(u)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        {u.nombre} {u.apellido}
                        {u.id === yo && <span className="text-xs font-normal text-muted-foreground">(vos)</span>}
                        {!u.activo && <span className="rounded-full bg-off-soft px-2 py-0.5 text-xs font-semibold text-off">Desactivado</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  {/* El dueño (y uno mismo) no cambian de rol; el resto se cambia acá mismo. */}
                  {u.rol === "dueno" || u.rol === "personal" || u.id === yo ? (
                    u.rolNombre
                  ) : (
                    <Select
                      value={u.rol}
                      onValueChange={async (v) => {
                        const nuevo = v as "recepcionista" | "profesor"
                        avisar(await cambiarRolUsuario(u.id, nuevo), `${u.nombre} ahora es ${ROLES[nuevo].label.toLowerCase()}.`)
                      }}
                    >
                      <SelectTrigger className="h-8 w-36" aria-label={`Rol de ${u.nombre}`}>
                        {/* El texto explícito evita que el selector aparezca vacío antes de abrirlo. */}
                        <SelectValue>{u.rolNombre}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES_EQUIPO.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLES[r].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                {variasSedes && (
                  <TableCell>
                    <Select
                      value={u.sedeId ?? "todas"}
                      onValueChange={async (v) => {
                        const r = await asignarSedeUsuario(u.id, v === "todas" ? null : v)
                        if (r.ok) toast.success(v === "todas" ? `${u.nombre} puede trabajar en todas las sedes.` : `${u.nombre} quedó asignado a ${sedes.find((s) => s.id === v)?.nombre}.`)
                        else toast.error(r.error)
                      }}
                    >
                      <SelectTrigger className="h-8 w-40" aria-label={`Sede de ${u.nombre}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todas">Todas las sedes</SelectItem>
                        {sedes.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                )}
                <TableCell className="hidden text-muted-foreground first-letter:uppercase md:table-cell">
                  {u.ultimoAcceso ? hace(u.ultimoAcceso) : "Nunca"}
                </TableCell>
                <TableCell className="pr-5 text-right">
                  {u.id !== yo && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Acciones para ${u.nombre}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {u.activo ? (
                          <DropdownMenuItem variant="destructive" onSelect={async () => avisar(await cambiarEstadoUsuario(u.id, false), `${u.nombre} ya no puede ingresar.`)}>
                            Desactivar
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={async () => avisar(await cambiarEstadoUsuario(u.id, true), `${u.nombre} puede volver a ingresar.`)}>Reactivar</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      <Invitaciones invitaciones={invitaciones} gym={gym} />

      <Panel titulo="Qué puede hacer cada rol">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(ROLES) as Rol[]).filter((r) => r !== "personal").map((r) => (
            <div key={r} className="rounded-lg bg-muted/60 p-4">
              <dt className="font-semibold">{ROLES[r].label}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{ROLES[r].descripcion}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  )
}
