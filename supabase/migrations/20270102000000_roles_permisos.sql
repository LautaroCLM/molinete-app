-- Roles y permisos por gimnasio. Cada rol del equipo tiene, por módulo, "ninguno", "ver" o "editar"
-- (editar incluye ver). El dueño puede todo y no se configura. Cada gimnasio arranca con "Recepción" y
-- "Profesor" con los permisos que tenían fijos hasta ahora, así que nadie nota el cambio.
--
-- Qué controla la base con estos permisos:
--   editar: cada función que modifica datos de un módulo (y la escritura directa de socios y mediciones).
--   ver:    los datos de plata (pagos, links de pago, avisos de cuota con Caja; movimientos y cajas de todo
--           el equipo con Reportes) y los mensajes. El resto de "ver" (socios, clases, rutinas…) lo aplica
--           la app ocultando el módulo: esos datos básicos los usan varios módulos a la vez (por ejemplo,
--           los nombres de los socios en una clase).
-- Siempre del dueño (no configurable): configuración, usuarios y roles, anular movimientos, cajas sin caja,
-- auditoría, productos y costos, importar y borrar socios, aumentos y la grilla de clases.

-- ---------- Módulos y validación ----------
create or replace function public._modulos_permisos()
returns text[] language sql immutable as $$
  select array['socios', 'asistencias', 'caja', 'clases', 'inventario', 'rutinas', 'mensajes', 'reportes']
$$;

create or replace function public._permisos_validos(p jsonb)
returns boolean language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each_text(p) e
        where not (e.key = any (_modulos_permisos()))
           or e.value not in ('ninguno', 'ver', 'editar')
           or (e.key = 'reportes' and e.value = 'editar')
     )
$$;

-- ---------- Roles ----------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 2 and 40),
  -- Los de fábrica: se reconocen por la clave (los propios no tienen).
  clave text check (clave in ('recepcionista', 'profesor')),
  permisos jsonb not null default '{}'::jsonb check (_permisos_validos(permisos)),
  created_at timestamptz not null default now(),
  unique (gym_id, clave)
);
create unique index roles_nombre on public.roles (gym_id, lower(trim(nombre)));

alter table public.roles enable row level security;
-- Todo el equipo lee los roles de su gimnasio (la app necesita saber los permisos de cada uno).
-- Se modifican solo con las funciones del dueño (etapa del editor de roles).
create policy roles_select on public.roles for select using (gym_id = (select mi_gym()));
revoke insert, update, delete on public.roles from anon, authenticated;

create or replace function public._permisos_de_fabrica(p_clave text)
returns jsonb language sql immutable as $$
  select case p_clave
    when 'recepcionista' then '{"socios":"editar","asistencias":"editar","caja":"editar","clases":"editar","inventario":"editar","rutinas":"editar","mensajes":"ninguno","reportes":"ninguno"}'::jsonb
    when 'profesor' then '{"socios":"ver","asistencias":"ninguno","caja":"ninguno","clases":"editar","inventario":"ninguno","rutinas":"editar","mensajes":"ninguno","reportes":"ninguno"}'::jsonb
  end
$$;

create or replace function public._crear_roles_de_fabrica(p_gym uuid)
returns void language sql security definer set search_path = public as $$
  insert into roles (gym_id, nombre, clave, permisos)
  values (p_gym, 'Recepción', 'recepcionista', _permisos_de_fabrica('recepcionista')),
         (p_gym, 'Profesor', 'profesor', _permisos_de_fabrica('profesor'))
  on conflict (gym_id, clave) do nothing
$$;
revoke execute on function public._crear_roles_de_fabrica(uuid) from public, anon, authenticated;

create or replace function public._roles_gimnasio_nuevo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform _crear_roles_de_fabrica(new.id);
  return new;
end $$;
create trigger roles_gimnasio_nuevo after insert on public.gyms
  for each row execute function public._roles_gimnasio_nuevo();

select public._crear_roles_de_fabrica(id) from public.gyms;

-- ---------- Rol de cada persona ----------
-- perfiles.rol queda como "dueno", la clave de un rol de fábrica o "personal" (rol propio); el rol en sí es rol_id.
alter table public.perfiles drop constraint perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('dueno', 'recepcionista', 'profesor', 'personal'));
alter table public.perfiles add column rol_id uuid references public.roles (id) on delete restrict;
update public.perfiles p set rol_id = r.id from public.roles r where r.gym_id = p.gym_id and r.clave = p.rol;
alter table public.perfiles add constraint perfiles_rol_id_check check ((rol = 'dueno') = (rol_id is null));

-- Mantiene rol y rol_id de acuerdo: quien asigna un rol_id define el rol; quien todavía asigna el rol por
-- nombre (altas del administrador, invitaciones, cambio de rol) recibe el rol_id del rol de fábrica.
create or replace function public._sincronizar_rol()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_clave text;
begin
  if new.rol = 'dueno' then
    new.rol_id := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.rol_id is not distinct from old.rol_id and new.rol is not distinct from old.rol then
    return new;
  end if;
  if new.rol_id is not null and (tg_op = 'INSERT' or new.rol_id is distinct from old.rol_id) then
    select coalesce(clave, 'personal') into v_clave from roles where id = new.rol_id and gym_id = new.gym_id;
    if not found then raise exception 'ROL_INVALIDO'; end if;
    new.rol := v_clave;
    return new;
  end if;
  select id into new.rol_id from roles where gym_id = new.gym_id and clave = new.rol;
  if new.rol_id is null then raise exception 'ROL_INVALIDO'; end if;
  return new;
end $$;
create trigger sincronizar_rol before insert or update of rol, rol_id on public.perfiles
  for each row execute function public._sincronizar_rol();

-- ---------- Permisos ----------
/** Permiso de quien está conectado en un módulo: 'editar', 'ver' o 'ninguno' (null sin sesión de usuario). */
create or replace function public.mi_permiso(p_modulo text)
returns text language sql stable security definer set search_path = public as $$
  select case when p.rol = 'dueno' then 'editar' else coalesce(r.permisos ->> p_modulo, 'ninguno') end
    from perfiles p
    join gyms g on g.id = p.gym_id
    left join roles r on r.id = p.rol_id
   where p.id = auth.uid() and p.activo and not g.suspendido
$$;
grant execute on function public.mi_permiso(text) to authenticated;

create or replace function public.puede_ver(p_modulo text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(mi_permiso(p_modulo) in ('ver', 'editar'), false)
$$;
grant execute on function public.puede_ver(text) to authenticated;

create or replace function public.puede_editar(p_modulo text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(mi_permiso(p_modulo) = 'editar', false)
$$;
grant execute on function public.puede_editar(text) to authenticated;

create or replace function public._exigir_permiso(p_modulo text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not puede_editar(p_modulo) then raise exception 'SIN_PERMISO'; end if;
end $$;
revoke execute on function public._exigir_permiso(text) from public, anon;
grant execute on function public._exigir_permiso(text) to authenticated;

-- ---------- Lectura y escritura directa (RLS) ----------
alter policy pagos_select on public.pagos using (gym_id = (select mi_gym()) and (select puede_ver('caja')));
alter policy pagos_online_select on public.pagos_online using (gym_id = (select mi_gym()) and (select puede_ver('caja')));
alter policy recordatorios_select on public.recordatorios using (gym_id = (select mi_gym()) and (select puede_ver('caja')));
alter policy movimientos_select on public.movimientos
  using (gym_id = (select mi_gym()) and ((select es_dueno()) or usuario_id = (select auth.uid()) or (select puede_ver('reportes'))));
alter policy cajas_select on public.cajas
  using (gym_id = (select mi_gym()) and ((select es_dueno()) or usuario_id = (select auth.uid()) or (select puede_ver('reportes'))));
alter policy mensajes_select on public.mensajes using (gym_id = (select mi_gym()) and (select puede_ver('mensajes')));
alter policy mensajes_destinatarios_select on public.mensajes_destinatarios using (gym_id = (select mi_gym()) and (select puede_ver('mensajes')));
alter policy mensajes_delete on public.mensajes using (gym_id = (select mi_gym()) and (select puede_editar('mensajes')));
alter policy socios_insert on public.socios with check (gym_id = (select mi_gym()) and (select puede_editar('socios')));
alter policy socios_update on public.socios
  using (gym_id = (select mi_gym()) and (select puede_editar('socios')))
  with check (gym_id = (select mi_gym()));
alter policy mediciones_insert on public.mediciones
  with check (gym_id = (select mi_gym()) and origen = 'personal' and cargada_por = (select auth.uid()) and (select puede_editar('rutinas')));
alter policy mediciones_delete on public.mediciones
  using (gym_id = (select mi_gym()) and (select puede_editar('rutinas')) and (cargada_por = (select auth.uid()) or (select es_dueno())));

-- ---------- Funciones: el control fijo por rol pasa a ser por permiso ----------
-- Se reescriben sobre su definición actual, reemplazando exactamente la línea de control (y se exige que
-- aparezca una sola vez). Si una migración futura recrea alguna, tiene que conservar su `_exigir_permiso`:
-- `npm run verificar` lo controla en "Permisos por rol".
do $$
declare
  c record;
  def text;
  nuevo text;
begin
  for c in
    select * from (values
      -- mostrador (antes cortaba solo al profesor)
      ('cobrar', 'perform _no_profesor();', 'caja'),
      ('vender', 'perform _no_profesor();', 'caja'),
      ('abrir_caja', 'perform _no_profesor();', 'caja'),
      ('ajustar_stock', 'perform _no_profesor();', 'inventario'),
      ('registrar_asistencia', 'perform _no_profesor();', 'asistencias'),
      ('registrar_asistencia_diferida', 'perform _no_profesor();', 'asistencias'),
      -- clases y rutinas
      ('reservar_clase', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'clases'),
      ('cancelar_reserva', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'clases'),
      ('quitar_de_espera', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'clases'),
      ('marcar_asistencia_clase', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'clases'),
      ('guardar_rutina', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('archivar_rutina', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('duplicar_rutina', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('asignar_rutina', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('quitar_rutina', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('guardar_ejercicio_biblioteca', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      ('eliminar_ejercicio_biblioteca', 'if yo.rol not in (''dueno'', ''recepcionista'', ''profesor'') then raise exception ''SIN_PERMISO''; end if;', 'rutinas'),
      -- socios
      ('congelar_cuota', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      ('terminar_congelamiento', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      ('registrar_aviso', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      ('registrar_contacto_riesgo', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      ('socio_codigo_alta', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      ('socio_restablecer_pin', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'socios'),
      -- caja y mensajes
      ('crear_pago_online', 'if yo.rol not in (''dueno'', ''recepcionista'') then raise exception ''SIN_PERMISO''; end if;', 'caja'),
      ('enviar_mensaje', 'if yo.rol <> ''dueno'' then raise exception ''SIN_PERMISO''; end if;', 'mensajes')
    ) as t(fn, viejo, modulo)
  loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.fn;
    if def is null then raise exception 'No existe %', c.fn; end if;
    if (length(def) - length(replace(def, c.viejo, ''))) / length(c.viejo) <> 1 then raise exception 'Revisar a mano %', c.fn; end if;
    execute replace(def, c.viejo, format('perform _exigir_permiso(%L);', c.modulo));
  end loop;

  -- Movimientos de caja y cierre: antes alcanzaba con tener la caja abierta; ahora además el permiso de Caja.
  for c in select * from (values ('registrar_movimiento'), ('cerrar_caja')) as t(fn) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.fn;
    nuevo := regexp_replace(def, '\ybegin\y', E'begin\n  perform _exigir_permiso(''caja'');');
    if nuevo = def then raise exception 'Revisar a mano %', c.fn; end if;
    execute nuevo;
  end loop;
end $$;

drop function public._no_profesor();
drop function public.es_profesor();
