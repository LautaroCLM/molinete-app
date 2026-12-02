-- =====================================================================
-- 1) Suspensión de gimnasios (la decide el administrador de la plataforma).
--    Un gimnasio suspendido: su personal no ve ni escribe nada (RLS y funciones) y el QR queda pausado.
-- 2) QR rotativo: además del cartel fijo, el gimnasio puede mostrar en una pantalla un QR que cambia
--    cada 30 s. En ese modo la asistencia exige un código reciente: una foto vieja del QR no sirve.
-- =====================================================================

-- ---------- 1) Suspensión ----------
alter table public.gyms
  add column suspendido boolean not null default false,
  add column suspendido_motivo text check (suspendido_motivo is null or char_length(suspendido_motivo) <= 200),
  add column suspendido_en timestamptz;
-- (El personal no tiene permiso de escritura en estas columnas: ver migración de columnas.)

create or replace function public.mi_gym()
returns uuid language sql stable security definer set search_path = public as $$
  select p.gym_id from perfiles p join gyms g on g.id = p.gym_id
  where p.id = auth.uid() and p.activo and not g.suspendido
$$;

create or replace function public.mi_rol()
returns text language sql stable security definer set search_path = public as $$
  select p.rol from perfiles p join gyms g on g.id = p.gym_id
  where p.id = auth.uid() and p.activo and not g.suspendido
$$;

create or replace function public.es_dueno()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.rol = 'dueno' from perfiles p join gyms g on g.id = p.gym_id
    where p.id = auth.uid() and p.activo and not g.suspendido
  ), false)
$$;

create or replace function public._yo()
returns perfiles language plpgsql stable security definer set search_path = public as $$
declare v perfiles;
begin
  select * into v from perfiles where id = auth.uid() and activo;
  if not found then raise exception 'SIN_SESION' using hint = 'Tu usuario no está activo en ningún gimnasio.'; end if;
  if exists (select 1 from gyms where id = v.gym_id and suspendido) then raise exception 'GIMNASIO_SUSPENDIDO'; end if;
  return v;
end $$;

-- Para explicarle al personal por qué no puede entrar.
create or replace function public.gimnasio_suspendido()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select g.suspendido from perfiles p join gyms g on g.id = p.gym_id where p.id = auth.uid()), false)
$$;
revoke execute on function public.gimnasio_suspendido() from public, anon;
grant execute on function public.gimnasio_suspendido() to authenticated;

-- ---------- 2) QR rotativo ----------
alter table public.gyms add column qr_modo text not null default 'fijo' check (qr_modo in ('fijo', 'pantalla'));
grant update (qr_modo) on public.gyms to authenticated; -- la política gyms_update ya exige dueño

-- Secreto con el que se firman los códigos; nadie lo lee (sin políticas), solo las funciones.
create table public.gym_qr_secretos (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  secreto bytea not null default extensions.gen_random_bytes(32)
);
alter table public.gym_qr_secretos enable row level security;
insert into public.gym_qr_secretos (gym_id) select id from public.gyms;

create or replace function public._gym_qr_secreto_nuevo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into gym_qr_secretos (gym_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger gym_qr_secreto after insert on public.gyms for each row execute function public._gym_qr_secreto_nuevo();

-- Código de una ventana de 30 s (10 caracteres hex de un HMAC-SHA256).
create or replace function public._qr_codigo(p_gym uuid, p_ventana bigint)
returns text language sql stable security definer set search_path = public as $$
  select substr(encode(extensions.hmac(convert_to(p_ventana::text, 'UTF8'), s.secreto, 'sha256'), 'hex'), 1, 10)
  from gym_qr_secretos s where s.gym_id = p_gym
$$;

-- En modo pantalla, el código tiene que ser de los últimos ~3,5 minutos (tiempo para escribir el DNI la primera vez).
create or replace function public._qr_codigo_valido(p_gym gyms, p_codigo text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v bigint := floor(extract(epoch from now()) / 30);
  i int;
begin
  if p_gym.qr_modo <> 'pantalla' then return true; end if;
  if coalesce(p_codigo, '') !~ '^[0-9a-f]{10}$' then return false; end if;
  for i in 0..6 loop
    if _qr_codigo(p_gym.id, v - i) = p_codigo then return true; end if;
  end loop;
  return false;
end $$;

revoke execute on function public._qr_codigo(uuid, bigint), public._qr_codigo_valido(gyms, text), public._gym_qr_secreto_nuevo()
  from public, anon, authenticated;

-- La pantalla del gimnasio (cualquier usuario del personal) pide el código vigente.
create or replace function public.qr_codigo_pantalla()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  g gyms;
  ahora numeric := extract(epoch from now());
begin
  select * into g from gyms where id = yo.gym_id;
  return json_build_object(
    'token', g.qr_token,
    'codigo', _qr_codigo(g.id, floor(ahora / 30)::bigint),
    'restan', ceil(30 - mod(ahora, 30)),
    'modo', g.qr_modo,
    'activo', g.qr_activo
  );
end $$;
revoke execute on function public.qr_codigo_pantalla() from public, anon;
grant execute on function public.qr_codigo_pantalla() to authenticated;

-- ---------- QR: suspensión y código ----------
create or replace function public._qr_socio(p_token text, p_dispositivo uuid)
returns table (socio_id uuid, gym_id uuid, error text) language sql stable security definer set search_path = public as $$
  select d.socio_id, g.id,
    case when g.id is null then 'QR_INVALIDO'
         when not g.qr_activo or g.suspendido then 'QR_INACTIVO'
         when d.token is null then 'DISPOSITIVO_DESCONOCIDO' end
  from (select 1) x
  left join gyms g on g.qr_token = p_token
  left join socio_dispositivos d on d.token = p_dispositivo and d.gym_id = g.id
$$;

create or replace function public.qr_gimnasio(p_token text)
returns table (id uuid, nombre text, activo boolean, logo_url text, color_acento text, msg_bienvenida text)
language sql stable security definer set search_path = public as $$
  select id, nombre, qr_activo and not suspendido, logo_url, color_acento, msg_bienvenida from gyms where qr_token = p_token
$$;

drop function public.qr_vincular(text, text);
create function public.qr_vincular(p_token text, p_dni text, p_codigo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  g gyms;
  v_socio uuid;
  v_disp uuid;
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
begin
  select * into g from gyms where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  if not g.qr_activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  if not _qr_codigo_valido(g, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;
  if (select count(*) from qr_intentos_fallidos where gym_id = g.id and fecha > now() - interval '10 minutes') >= 20 then
    return json_build_object('ok', false, 'error', 'DEMASIADOS_INTENTOS');
  end if;
  select id into v_socio from socios where gym_id = g.id and dni = v_dni;
  if v_socio is null then
    insert into qr_intentos_fallidos (gym_id) values (g.id);
    delete from qr_intentos_fallidos where fecha < now() - interval '1 day';
    return json_build_object('ok', false, 'error', 'NO_ENCONTRADO');
  end if;
  insert into socio_dispositivos (gym_id, socio_id) values (g.id, v_socio) returning token into v_disp;
  return _qr_registrar(g, v_socio, v_disp);
end $$;

drop function public.qr_ingresar(text, uuid);
create function public.qr_ingresar(p_token text, p_dispositivo uuid, p_codigo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  g gyms;
  d socio_dispositivos;
begin
  select * into g from gyms where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  if not g.qr_activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  select * into d from socio_dispositivos where token = p_dispositivo and gym_id = g.id;
  if not found then return json_build_object('ok', false, 'error', 'DISPOSITIVO_DESCONOCIDO'); end if;
  if not _qr_codigo_valido(g, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;
  update socio_dispositivos set ultimo_uso = now() where token = d.token;
  return _qr_registrar(g, d.socio_id, d.token);
end $$;

revoke execute on function public.qr_vincular(text, text, text), public.qr_ingresar(text, uuid, text) from public;
grant execute on function public.qr_vincular(text, text, text), public.qr_ingresar(text, uuid, text) to anon, authenticated;
