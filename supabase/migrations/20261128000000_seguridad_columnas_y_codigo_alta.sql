-- =====================================================================
-- Ajustes de seguridad
-- 1) El costo de los productos solo lo lee el dueño (recepción ya no puede pedirlo por la API).
-- 2) El personal solo puede escribir las columnas de gyms y perfiles que usa la app
--    (no id, qr_token, rol, email, etc.), y el logo solo puede ser el del bucket propio.
-- 3) El primer PIN del socio exige un código de alta que da recepción (6 números, 48 h, 5 intentos):
--    conocer el DNI de alguien ya no alcanza para tomar su perfil.
-- =====================================================================

-- ---------- 1) Costo de productos ----------
revoke select on public.productos from anon, authenticated;
grant select (id, gym_id, nombre, categoria, precio, stock, stock_minimo, activo, created_at, visible_socios, ubicacion)
  on public.productos to authenticated;

create or replace function public.productos_costos()
returns table (id uuid, costo numeric) language sql stable security definer set search_path = public as $$
  select p.id, p.costo from productos p where p.gym_id = mi_gym() and es_dueno()
$$;
revoke execute on function public.productos_costos() from public, anon;
grant execute on function public.productos_costos() to authenticated;

-- ---------- 2) Columnas que el personal puede escribir ----------
revoke update on public.gyms from anon, authenticated;
grant update (nombre, direccion, localidad, telefono, email, logo_url, msg_por_vencer, msg_vencida, color_acento, msg_bienvenida,
              venc_tipo, venc_dias, venc_dia, dias_gracia, dias_inactividad, qr_activo)
  on public.gyms to authenticated;

-- El logo solo puede apuntar al archivo del propio gimnasio en Storage (lo que arma subirLogo).
-- NOT VALID: no frena filas viejas, pero sí toda escritura nueva.
alter table public.gyms add constraint gyms_logo_url_propio check (
  logo_url is null or logo_url ~ ('^https?://[^/?#]+/storage/v1/object/public/logos/' || id::text || '/logo\.webp(\?v=[0-9]+)?$')
) not valid;

revoke update on public.perfiles from anon, authenticated;
grant update (activo) on public.perfiles to authenticated;

-- ---------- 3) Código de alta para el primer PIN ----------
create table public.socio_codigos_alta (
  socio_id uuid primary key references public.socios (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  codigo_hash text not null,
  vence timestamptz not null,
  intentos int not null default 0,
  creado_por uuid references public.perfiles (id),
  created_at timestamptz not null default now()
);
-- Sin políticas: solo se usa desde funciones.
alter table public.socio_codigos_alta enable row level security;

-- El personal genera el código. Si el socio ya tenía PIN, se lo restablece (como socio_restablecer_pin).
create or replace function public.socio_codigo_alta(p_socio uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
  b bytea := extensions.gen_random_bytes(3);
  v_codigo text;
  v_filas int;
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;

  v_codigo := lpad(((get_byte(b, 0) * 65536 + get_byte(b, 1) * 256 + get_byte(b, 2)) % 1000000)::text, 6, '0');

  delete from socio_pins where socio_id = s.id;
  get diagnostics v_filas = row_count;
  if v_filas > 0 then delete from socio_dispositivos where socio_id = s.id; end if;

  insert into socio_codigos_alta (socio_id, gym_id, codigo_hash, vence, creado_por)
  values (s.id, s.gym_id, extensions.crypt(v_codigo, extensions.gen_salt('bf')), now() + interval '48 hours', yo.id)
  on conflict (socio_id) do update
    set codigo_hash = excluded.codigo_hash, vence = excluded.vence, intentos = 0, creado_por = excluded.creado_por, created_at = now();

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when v_filas > 0 then 'Restableció el PIN' else 'Generó el código para la app' end, s.nombre || ' ' || s.apellido);
  return v_codigo;
end $$;
revoke execute on function public.socio_codigo_alta(uuid) from public, anon;
grant execute on function public.socio_codigo_alta(uuid) to authenticated;

-- El PIN se crea solo con un código vigente.
drop function public.qr_pin_crear(text, uuid, text);
create function public.qr_pin_crear(p_token text, p_dispositivo uuid, p_pin text, p_codigo text)
returns json language plpgsql security definer set search_path = public as $$
declare
  r record;
  c socio_codigos_alta;
  v_activo boolean;
  v_filas int;
begin
  select * into r from _qr_socio(p_token, p_dispositivo);
  if r.error is not null then return json_build_object('ok', false, 'error', r.error); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return json_build_object('ok', false, 'error', 'PIN_INVALIDO'); end if;
  if coalesce(p_codigo, '') !~ '^[0-9]{6}$' then return json_build_object('ok', false, 'error', 'CODIGO_INVALIDO'); end if;
  select activo into v_activo from socios where id = r.socio_id;
  if not v_activo then return json_build_object('ok', false, 'error', 'INACTIVO'); end if;
  if exists (select 1 from socio_pins where socio_id = r.socio_id) then return json_build_object('ok', false, 'error', 'YA_TIENE_PIN'); end if;

  select * into c from socio_codigos_alta where socio_id = r.socio_id for update;
  if not found or c.vence < now() then return json_build_object('ok', false, 'error', 'SIN_CODIGO'); end if;
  if c.intentos >= 5 then return json_build_object('ok', false, 'error', 'CODIGO_BLOQUEADO'); end if;
  if extensions.crypt(p_codigo, c.codigo_hash) <> c.codigo_hash then
    update socio_codigos_alta set intentos = intentos + 1 where socio_id = r.socio_id;
    return json_build_object('ok', false, 'error', case when c.intentos + 1 >= 5 then 'CODIGO_BLOQUEADO' else 'CODIGO_INCORRECTO' end);
  end if;

  insert into socio_pins (socio_id, gym_id, pin_hash)
  values (r.socio_id, r.gym_id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (socio_id) do nothing;
  get diagnostics v_filas = row_count;
  if v_filas = 0 then return json_build_object('ok', false, 'error', 'YA_TIENE_PIN'); end if;
  delete from socio_codigos_alta where socio_id = r.socio_id;

  return _qr_perfil(r.socio_id);
end $$;
revoke execute on function public.qr_pin_crear(text, uuid, text, text) from public;
grant execute on function public.qr_pin_crear(text, uuid, text, text) to anon, authenticated;
