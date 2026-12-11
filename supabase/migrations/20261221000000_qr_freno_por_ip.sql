-- Freno de intentos del QR por origen (IP), no solo por gimnasio.
--
-- Antes: 20 DNIs fallidos en 10 minutos bloqueaban el primer ingreso de TODOS los socios del gimnasio,
-- así que cualquiera podía trabar el QR probando DNIs. Ahora:
-- * por origen: 10 fallidos en 10 minutos (el origen es un hash de la IP del celular, nunca la IP en claro);
-- * por gimnasio: tope de respaldo de 200 en 10 minutos (por si alguien rota muchas IPs).
-- La IP solo la conoce nuestro servidor, así que qr_vincular deja de estar disponible para anónimos:
-- la llama el servidor con la clave secreta y le pasa el origen.

alter table public.qr_intentos_fallidos add column if not exists origen text;
create index if not exists qr_intentos_fallidos_origen_fecha_idx on public.qr_intentos_fallidos (origen, fecha desc) where origen is not null;

drop function if exists public.qr_vincular(text, text, text);

create function public.qr_vincular(p_token text, p_dni text, p_codigo text default null, p_origen text default null)
returns json language plpgsql security definer set search_path = public as $fn$
declare
  s sedes;
  g gyms;
  v_socio uuid;
  v_disp uuid;
  v_dni text := regexp_replace(coalesce(p_dni, ''), '[^0-9]', '', 'g');
  v_origen text := nullif(left(trim(coalesce(p_origen, '')), 64), '');
  v_tope_gym int := 200;
begin
  if v_origen is null then v_tope_gym := 20; end if;
  select * into s from sedes where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  select * into g from gyms where id = s.gym_id;
  if not s.qr_activo or not s.activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  if not _qr_codigo_valido(s, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;
  if (v_origen is not null and (select count(*) from qr_intentos_fallidos where origen = v_origen and fecha > now() - interval '10 minutes') >= 10)
     or (select count(*) from qr_intentos_fallidos where gym_id = g.id and fecha > now() - interval '10 minutes') >= v_tope_gym then
    return json_build_object('ok', false, 'error', 'DEMASIADOS_INTENTOS');
  end if;
  select id into v_socio from socios where gym_id = g.id and dni = v_dni;
  if v_socio is null then
    insert into qr_intentos_fallidos (gym_id, origen) values (g.id, v_origen);
    delete from qr_intentos_fallidos where fecha < now() - interval '1 day';
    return json_build_object('ok', false, 'error', 'NO_ENCONTRADO');
  end if;
  insert into socio_dispositivos (gym_id, socio_id) values (g.id, v_socio) returning token into v_disp;
  return _qr_registrar(g, s.id, v_socio, v_disp);
end $fn$;

revoke all on function public.qr_vincular(text, text, text, text) from public, anon, authenticated;
grant execute on function public.qr_vincular(text, text, text, text) to service_role;
