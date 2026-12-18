-- =====================================================================
-- Contacto de emergencia del socio: a quién llama el gimnasio si al socio le pasa algo.
-- * Opcional. Lo carga el socio al registrarse por el QR o el personal en el alta/edición.
-- * Es el dato de un tercero: se borra al anonimizar (Ley 25.326) y no se puede volver a cargar.
-- =====================================================================

alter table public.socios
  add column emergencia_nombre text not null default ''
    check (char_length(emergencia_nombre) <= 60),
  add column emergencia_telefono text not null default ''
    check (char_length(emergencia_telefono) <= 20);

comment on column public.socios.emergencia_nombre is 'Contacto de emergencia: nombre y vínculo ("Laura, madre"). Vacío: no lo dejó.';
comment on column public.socios.emergencia_telefono is 'Contacto de emergencia: teléfono (solo dígitos y +). Vacío: no lo dejó.';

-- Al anonimizar se borra; después no se puede volver a cargar (igual que la fecha de nacimiento).
create or replace function public._emergencia_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null then
    if old.anonimizado_en is null then
      new.emergencia_nombre := '';
      new.emergencia_telefono := '';
    elsif new.emergencia_nombre <> '' or new.emergencia_telefono <> '' then
      raise exception 'SOCIO_ANONIMIZADO';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public._emergencia_anonimizado() from public, anon, authenticated;
create trigger emergencia_anonimizado before update on public.socios
  for each row execute function public._emergencia_anonimizado();

-- Registro por QR: suma el contacto de emergencia (opcional). Misma función que 20261223000000, con dos parámetros más.
drop function if exists public.qr_registrar_socio(text, text, text, text, text, text, text, text, text);

create or replace function public.qr_registrar_socio(
  p_token text,
  p_nombre text,
  p_apellido text,
  p_dni text,
  p_telefono text,
  p_email text,
  p_pin text,
  p_codigo text default null,
  p_origen text default null,
  p_emergencia_nombre text default null,
  p_emergencia_telefono text default null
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
  v_em_nombre text := left(regexp_replace(trim(coalesce(p_emergencia_nombre, '')), '\s+', ' ', 'g'), 60);
  v_em_tel text := regexp_replace(coalesce(p_emergencia_telefono, ''), '[^0-9+]', '', 'g');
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
  -- Contacto de emergencia: opcional, pero si viene, completo (nombre y teléfono válido).
  if v_em_tel <> '' or v_em_nombre <> '' then
    if char_length(v_em_nombre) < 2 or char_length(regexp_replace(v_em_tel, '[^0-9]', '', 'g')) not between 8 and 15 then
      return json_build_object('ok', false, 'error', 'EMERGENCIA_INVALIDA');
    end if;
  end if;

  if (v_origen is not null and (select count(*) from qr_altas where origen = v_origen and fecha > now() - interval '1 day') >= 3)
     or (select count(*) from qr_altas where gym_id = g.id and fecha > now() - interval '1 day') >= v_tope_gym then
    return json_build_object('ok', false, 'error', 'DEMASIADAS_ALTAS');
  end if;

  -- Quien escribe todo en minúsculas queda con mayúscula inicial ("juan pérez" → "Juan Pérez").
  if v_nombre = lower(v_nombre) then v_nombre := initcap(v_nombre); end if;
  if v_apellido = lower(v_apellido) then v_apellido := initcap(v_apellido); end if;

  begin
    insert into socios (gym_id, nombre, apellido, dni, telefono, email, alta_qr_en, emergencia_nombre, emergencia_telefono)
    values (g.id, v_nombre, v_apellido, v_dni, v_tel, v_email, now(), v_em_nombre, v_em_tel)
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

revoke all on function public.qr_registrar_socio(text, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.qr_registrar_socio(text, text, text, text, text, text, text, text, text, text, text) to service_role;
