-- Invitaciones con código: el dueño invita a alguien (email + rol) y le pasa un código; esa persona crea su
-- usuario en /unirse con su email, el código y su contraseña. Sin intervención del administrador.
-- El código se guarda hasheado, vale 7 días, una sola vez y solo para ese email; 5 intentos fallidos lo anulan.

create table public.invitaciones (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  rol text not null check (rol in ('recepcionista', 'profesor')),
  codigo_hash text not null,
  creada_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '7 days',
  intentos int not null default 0,
  usada_en timestamptz,
  usuario_id uuid references public.perfiles (id) on delete set null,
  cancelada_en timestamptz
);
-- Una sola invitación abierta por email y gimnasio (invitar de nuevo reemplaza la anterior).
create unique index invitaciones_abierta on public.invitaciones (gym_id, email) where usada_en is null and cancelada_en is null;
create index on public.invitaciones (email) where usada_en is null and cancelada_en is null;

alter table public.invitaciones enable row level security;
-- Solo el dueño las ve (sin el hash: la app no lo pide y no sirve para nada sin el código).
create policy invitaciones_select on public.invitaciones for select
  using (gym_id = (select mi_gym()) and (select es_dueno()));
revoke all on public.invitaciones from anon, authenticated;
grant select (id, gym_id, email, rol, creada_por, created_at, vence_en, intentos, usada_en, usuario_id, cancelada_en)
  on public.invitaciones to authenticated;

create or replace function public._hash_codigo_invitacion(p_codigo text)
returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;
revoke execute on function public._hash_codigo_invitacion(text) from public, anon, authenticated;

/** El dueño invita: devuelve el código (8 letras y números, sin 0/O ni 1/I) para pasárselo a la persona. */
create or replace function public.crear_invitacion(p_email text, p_rol text)
returns text language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_email text := lower(trim(coalesce(p_email, '')));
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  v_codigo text := '';
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if p_rol not in ('recepcionista', 'profesor') then raise exception 'ROL_INVALIDO'; end if;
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
  insert into invitaciones (gym_id, email, rol, codigo_hash, creada_por)
  values (yo.gym_id, v_email, p_rol, _hash_codigo_invitacion(v_codigo), yo.id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Invitación', v_email || ' · ' || case p_rol when 'profesor' then 'Profesor' else 'Recepción' end);
  return v_codigo;
end $$;
revoke execute on function public.crear_invitacion(text, text) from public, anon;
grant execute on function public.crear_invitacion(text, text) to authenticated;

create or replace function public.cancelar_invitacion(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  update invitaciones set cancelada_en = now()
   where id = p_id and gym_id = yo.gym_id and usada_en is null and cancelada_en is null;
  if not found then raise exception 'INVITACION_INVALIDA'; end if;
end $$;
revoke execute on function public.cancelar_invitacion(uuid) from public, anon;
grant execute on function public.cancelar_invitacion(uuid) to authenticated;

/**
 * Paso 1 de /unirse (solo el servidor, con la clave secreta): comprueba email + código y devuelve la invitación.
 * Un código equivocado suma un intento a las invitaciones abiertas de ese email; con 5 dejan de valer.
 * Sin coincidencia devuelve vacío (no un error: el intento sumado tiene que quedar guardado) y la app muestra
 * siempre el mismo mensaje, para no revelar si el email tiene una invitación.
 */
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
  return query select inv.id, inv.gym_id, g.nombre, inv.rol from gyms g where g.id = inv.gym_id and not g.suspendido;
end $$;
revoke execute on function public.validar_invitacion(text, text) from public, anon, authenticated;
grant execute on function public.validar_invitacion(text, text) to service_role;

/** Paso 2 (solo el servidor): con el usuario ya creado, lo suma al gimnasio y cierra la invitación. */
create or replace function public.usar_invitacion(p_invitacion uuid, p_usuario uuid, p_nombre text, p_apellido text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv invitaciones;
  v_email text;
begin
  select * into inv from invitaciones
   where id = p_invitacion and usada_en is null and cancelada_en is null and vence_en > now() and intentos < 5
   for update;
  if not found then raise exception 'INVITACION_INVALIDA'; end if;
  select lower(email) into v_email from auth.users where id = p_usuario;
  if v_email is distinct from inv.email then raise exception 'INVITACION_INVALIDA'; end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'INVITACION_INVALIDA' using detail = 'Falta el nombre.'; end if;

  insert into perfiles (id, gym_id, nombre, apellido, email, rol)
  values (p_usuario, inv.gym_id, left(trim(p_nombre), 60), left(trim(coalesce(p_apellido, '')), 60), inv.email, inv.rol);
  update invitaciones set usada_en = now(), usuario_id = p_usuario where id = inv.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (inv.gym_id, p_usuario, 'Alta de usuario', trim(p_nombre) || ' ' || trim(coalesce(p_apellido, '')) || ' · '
    || case inv.rol when 'profesor' then 'Profesor' else 'Recepción' end || ' · con invitación');
  return inv.gym_id;
end $$;
revoke execute on function public.usar_invitacion(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.usar_invitacion(uuid, uuid, text, text) to service_role;
