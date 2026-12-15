-- Alta del socio nuevo desde el QR (autoregistro).
--
-- Quien escanea el QR y no figura como socio puede registrarse: nombre, apellido, DNI, celular, email y PIN,
-- aceptando la política de privacidad (Ley 25.326). Queda SIN PLAN (cuota vencida): recepción le cobra a mano,
-- como a cualquier socio. Nada se activa solo.
--
-- Seguridad:
-- * Solo la llama nuestro servidor (clave secreta), que pasa el origen (hash de la IP), igual que qr_vincular.
-- * Mismas reglas del QR: sede activa, gimnasio no suspendido y código vigente en modo pantalla rotativa.
-- * Si el DNI ya existe no crea ni vincula nada (el socio existente entra con su DNI como siempre).
-- * Freno: 3 altas por origen por día y, de respaldo, 50 por gimnasio por día (10 si no se conoce el origen).
-- * El PIN se guarda con bcrypt, como el resto. Queda en la auditoría ("Se registró desde el QR").

alter table public.socios add column if not exists alta_qr_en timestamptz;
comment on column public.socios.alta_qr_en is
  'Se registró solo desde el QR (y aceptó la política de privacidad) en esta fecha. Null: lo cargó el personal.';

create table if not exists public.qr_altas (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  origen text,
  fecha timestamptz not null default now()
);
create index if not exists qr_altas_gym_fecha_idx on public.qr_altas (gym_id, fecha desc);
create index if not exists qr_altas_origen_fecha_idx on public.qr_altas (origen, fecha desc) where origen is not null;
alter table public.qr_altas enable row level security;
-- Sin políticas: solo la usa la función de abajo.

create or replace function public.qr_registrar_socio(
  p_token text,
  p_nombre text,
  p_apellido text,
  p_dni text,
  p_telefono text,
  p_email text,
  p_pin text,
  p_codigo text default null,
  p_origen text default null
)
returns json language plpgsql security definer set search_path = public as $fn$
declare
  s sedes;
  g gyms;
  v_socio uuid;
  v_disp uuid;
  v_nombre text := left(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), 60);
  v_apellido text := left(regexp_replace(trim(coalesce(p_apellido, '')), '\s+', ' ', 'g'), 60);
  v_dni text := regexp_replace(coalesce(p_dni, ''), '[^0-9]', '', 'g');
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '[^0-9+]', '', 'g');
  v_email text := lower(trim(coalesce(p_email, '')));
  v_origen text := nullif(left(trim(coalesce(p_origen, '')), 64), '');
  v_tope_gym int := case when nullif(trim(coalesce(p_origen, '')), '') is null then 10 else 50 end;
begin
  select * into s from sedes where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  select * into g from gyms where id = s.gym_id;
  if not s.qr_activo or not s.activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  if not _qr_codigo_valido(s, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;

  if char_length(v_nombre) < 2 or char_length(v_apellido) < 2 then return json_build_object('ok', false, 'error', 'DATOS_INVALIDOS'); end if;
  if v_dni !~ '^[0-9]{7,8}$' then return json_build_object('ok', false, 'error', 'DNI'); end if;
  if char_length(regexp_replace(v_tel, '[^0-9]', '', 'g')) not between 8 and 15 then return json_build_object('ok', false, 'error', 'TELEFONO_INVALIDO'); end if;
  if char_length(v_email) > 120 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return json_build_object('ok', false, 'error', 'EMAIL_INVALIDO'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return json_build_object('ok', false, 'error', 'PIN_INVALIDO'); end if;

  if (v_origen is not null and (select count(*) from qr_altas where origen = v_origen and fecha > now() - interval '1 day') >= 3)
     or (select count(*) from qr_altas where gym_id = g.id and fecha > now() - interval '1 day') >= v_tope_gym then
    return json_build_object('ok', false, 'error', 'DEMASIADAS_ALTAS');
  end if;

  -- Quien escribe todo en minúsculas queda con mayúscula inicial ("juan pérez" → "Juan Pérez").
  if v_nombre = lower(v_nombre) then v_nombre := initcap(v_nombre); end if;
  if v_apellido = lower(v_apellido) then v_apellido := initcap(v_apellido); end if;

  begin
    insert into socios (gym_id, nombre, apellido, dni, telefono, email, alta_qr_en)
    values (g.id, v_nombre, v_apellido, v_dni, v_tel, v_email, now())
    returning id into v_socio;
  exception when unique_violation then
    return json_build_object('ok', false, 'error', 'YA_REGISTRADO');
  end;

  insert into qr_altas (gym_id, origen) values (g.id, v_origen);
  delete from qr_altas where fecha < now() - interval '2 days';
  insert into socio_pins (socio_id, gym_id, pin_hash) values (v_socio, g.id, extensions.crypt(p_pin, extensions.gen_salt('bf')));
  insert into socio_dispositivos (gym_id, socio_id) values (g.id, v_socio) returning token into v_disp;
  insert into auditoria (gym_id, usuario_id, accion, detalle) values (g.id, null, 'Se registró desde el QR', v_nombre || ' ' || v_apellido);

  return _qr_registrar(g, s.id, v_socio, v_disp);
end $fn$;

revoke all on function public.qr_registrar_socio(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.qr_registrar_socio(text, text, text, text, text, text, text, text, text) to service_role;
