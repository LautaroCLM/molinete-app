-- Editor de roles (etapa 4): el dueño crea, edita y borra roles, y asigna cualquiera a su equipo o al invitar.
-- Las funciones que reciben un rol (cambiar_rol_usuario, crear_invitacion) aceptan la clave de un rol de
-- fábrica ('recepcionista', 'profesor') o el id de cualquier rol del gimnasio, así siguen funcionando las
-- llamadas existentes.

-- ---------- Resolver un rol del gimnasio ----------
create or replace function public._rol_del_gimnasio(p_gym uuid, p_rol text)
returns roles language plpgsql stable security definer set search_path = public as $$
declare
  r roles;
begin
  if p_rol ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into r from roles where id = p_rol::uuid and gym_id = p_gym;
  else
    select * into r from roles where clave = p_rol and gym_id = p_gym;
  end if;
  if not found then raise exception 'ROL_INVALIDO'; end if;
  return r;
end $$;
revoke execute on function public._rol_del_gimnasio(uuid, text) from public, anon, authenticated;

-- ---------- Crear, editar y borrar roles ----------
create or replace function public.guardar_rol(p_id uuid, p_nombre text, p_permisos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_id uuid;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_nombre) < 2 or length(v_nombre) > 40 then raise exception 'ROL_NOMBRE_INVALIDO'; end if;
  if p_permisos is null or not _permisos_validos(p_permisos) then raise exception 'PERMISOS_INVALIDOS'; end if;
  if exists (select 1 from roles where gym_id = yo.gym_id and lower(trim(nombre)) = lower(v_nombre) and id is distinct from p_id) then
    raise exception 'ROL_REPETIDO';
  end if;

  if p_id is null then
    if (select count(*) from roles where gym_id = yo.gym_id) >= 20 then raise exception 'DEMASIADOS_ROLES'; end if;
    insert into roles (gym_id, nombre, permisos) values (yo.gym_id, v_nombre, p_permisos) returning id into v_id;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Roles', 'Creó el rol ' || v_nombre);
  else
    update roles set nombre = v_nombre, permisos = p_permisos where id = p_id and gym_id = yo.gym_id returning id into v_id;
    if v_id is null then raise exception 'ROL_INVALIDO'; end if;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Roles', 'Cambió los permisos de ' || v_nombre);
  end if;
  return v_id;
end $$;
grant execute on function public.guardar_rol(uuid, text, jsonb) to authenticated;

create or replace function public.borrar_rol(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  r roles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  select * into r from roles where id = p_id and gym_id = yo.gym_id for update;
  if not found then raise exception 'ROL_INVALIDO'; end if;
  if r.clave is not null then raise exception 'ROL_DE_FABRICA'; end if;
  -- Incluye a los desactivados: si se reactivan, necesitan un rol.
  if exists (select 1 from perfiles where rol_id = r.id) then raise exception 'ROL_EN_USO'; end if;
  -- Las invitaciones sin usar con este rol dejan de servir; las usadas quedan en el historial sin el rol.
  delete from invitaciones where rol_id = r.id and usada_en is null;
  update invitaciones set rol_id = null where rol_id = r.id;
  delete from roles where id = r.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Roles', 'Borró el rol ' || r.nombre);
end $$;
grant execute on function public.borrar_rol(uuid) to authenticated;

-- ---------- Cambiar el rol de una persona ----------
create or replace function public.cambiar_rol_usuario(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  pr perfiles;
  r roles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  r := _rol_del_gimnasio(yo.gym_id, p_rol);
  select * into pr from perfiles where id = p_usuario and gym_id = yo.gym_id for update;
  if not found then raise exception 'USUARIO_INEXISTENTE'; end if;
  if pr.id = yo.id or pr.rol = 'dueno' then raise exception 'ROL_INVALIDO'; end if;
  if pr.rol_id = r.id then return; end if;
  update perfiles set rol_id = r.id where id = pr.id;
  -- Deja de ser profesor: sus clases quedan sin profesor asignado (el nombre escrito se conserva).
  if r.clave is distinct from 'profesor' then update clases_horarios set profesor_id = null where profesor_id = pr.id; end if;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Cambio de rol', trim(pr.nombre || ' ' || pr.apellido) || ' · ' || r.nombre);
end $$;

-- ---------- Invitaciones con cualquier rol ----------
alter table public.invitaciones drop constraint invitaciones_rol_check;
alter table public.invitaciones add constraint invitaciones_rol_check check (rol in ('recepcionista', 'profesor', 'personal'));
alter table public.invitaciones add column rol_id uuid references public.roles (id);
update public.invitaciones i set rol_id = r.id from public.roles r where r.gym_id = i.gym_id and r.clave = i.rol;
grant select (rol_id) on public.invitaciones to authenticated;

create or replace function public.crear_invitacion(p_email text, p_rol text)
returns text language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_email text := lower(trim(coalesce(p_email, '')));
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  v_codigo text := '';
  r roles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  r := _rol_del_gimnasio(yo.gym_id, p_rol);
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'EMAIL_INVALIDO'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then raise exception 'EMAIL_EN_USO'; end if;
  if (select count(*) from invitaciones where gym_id = yo.gym_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'DEMASIADAS_INVITACIONES';
  end if;

  for i in 0..7 loop
    v_codigo := v_codigo || substr(alfabeto, get_byte(bytes, i) % 32 + 1, 1);
  end loop;

  update invitaciones set cancelada_en = now()
   where gym_id = yo.gym_id and email = v_email and usada_en is null and cancelada_en is null;
  insert into invitaciones (gym_id, email, rol, rol_id, codigo_hash, creada_por)
  values (yo.gym_id, v_email, coalesce(r.clave, 'personal'), r.id, _hash_codigo_invitacion(v_codigo), yo.id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Invitación', v_email || ' · ' || r.nombre);
  return v_codigo;
end $$;

create or replace function public.validar_invitacion(p_email text, p_codigo text)
returns table (id uuid, gym_id uuid, gym_nombre text, rol text) language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  inv invitaciones;
begin
  select i.* into inv from invitaciones i
   where i.email = v_email and i.usada_en is null and i.cancelada_en is null
     and i.vence_en > now() and i.intentos < 5 and i.codigo_hash = _hash_codigo_invitacion(p_codigo)
   order by i.created_at desc limit 1;
  if not found then
    update invitaciones i set intentos = i.intentos + 1
     where i.email = v_email and i.usada_en is null and i.cancelada_en is null and i.vence_en > now();
    return;
  end if;
  return query select inv.id, inv.gym_id, g.nombre, coalesce(r.nombre, inv.rol)
    from gyms g left join roles r on r.id = inv.rol_id
   where g.id = inv.gym_id and not g.suspendido;
end $$;

create or replace function public.usar_invitacion(p_invitacion uuid, p_usuario uuid, p_nombre text, p_apellido text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv invitaciones;
  v_email text;
  r roles;
begin
  select * into inv from invitaciones
   where id = p_invitacion and usada_en is null and cancelada_en is null and vence_en > now() and intentos < 5
   for update;
  if not found then raise exception 'INVITACION_INVALIDA'; end if;
  select lower(email) into v_email from auth.users where id = p_usuario;
  if v_email is distinct from inv.email then raise exception 'INVITACION_INVALIDA'; end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'INVITACION_INVALIDA' using detail = 'Falta el nombre.'; end if;
  select * into r from roles where id = inv.rol_id and gym_id = inv.gym_id;
  if not found then raise exception 'INVITACION_INVALIDA'; end if;

  insert into perfiles (id, gym_id, nombre, apellido, email, rol_id)
  values (p_usuario, inv.gym_id, left(trim(p_nombre), 60), left(trim(coalesce(p_apellido, '')), 60), inv.email, r.id);
  update invitaciones set usada_en = now(), usuario_id = p_usuario where id = inv.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (inv.gym_id, p_usuario, 'Alta de usuario', trim(p_nombre) || ' ' || trim(coalesce(p_apellido, '')) || ' · '
    || r.nombre || ' · con invitación');
  return inv.gym_id;
end $$;
