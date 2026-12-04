-- =====================================================================
-- Congelar la cuota: el socio pausa N días (lesión, viaje) y el vencimiento se corre esos días.
-- * Se puede programar desde hoy hasta 30 días adelante; dura de 1 a 90 días; uno por vez.
-- * Si el socio vuelve a entrenar durante el congelamiento, se termina solo y se descuentan
--   los días que no usó (así no se puede congelar y seguir viniendo).
-- * socios.congelado_desde / congelado_hasta: el congelamiento vigente o programado (para leerlo fácil).
-- =====================================================================

alter table public.socios add column congelado_desde date, add column congelado_hasta date;

create table public.congelamientos (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  socio_id uuid not null references public.socios (id) on delete cascade,
  desde date not null,
  hasta date not null,
  dias int not null check (dias between 0 and 90),
  motivo text not null default '' check (length(motivo) <= 200),
  usuario_id uuid references public.perfiles (id),
  creado_en timestamptz not null default now(),
  terminado_en timestamptz
);
create index on public.congelamientos (socio_id, desde desc);
alter table public.congelamientos enable row level security;
create policy congelamientos_select on public.congelamientos for select using (gym_id = mi_gym());
-- Sin políticas de escritura: solo con las funciones de abajo.

create or replace function public._hoy_gym(p_gym uuid)
returns date language sql stable security definer set search_path = public as $$
  select (_ahora_gym(p_gym))::date
$$;
revoke execute on function public._hoy_gym(uuid) from public, anon, authenticated;

create or replace function public.congelar_cuota(p_socio uuid, p_desde date, p_dias int, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
  hoy date;
  v_hasta date;
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id for update;
  if not found or s.anonimizado_en is not null then raise exception 'SOCIO_INEXISTENTE'; end if;
  if not s.activo then raise exception 'SOCIO_INACTIVO'; end if;
  hoy := _hoy_gym(yo.gym_id);
  if p_dias is null or p_dias < 1 or p_dias > 90 then raise exception 'CONGELAR_DIAS'; end if;
  if p_desde is null or p_desde < hoy or p_desde > hoy + 30 then raise exception 'CONGELAR_FECHA'; end if;
  if s.vencimiento is null then raise exception 'CONGELAR_SIN_VENCIMIENTO'; end if;
  if s.vencimiento < p_desde then raise exception 'CONGELAR_VENCIDA'; end if;
  if s.congelado_hasta is not null and s.congelado_hasta >= hoy then raise exception 'YA_CONGELADO'; end if;

  v_hasta := p_desde + p_dias - 1;
  update socios set vencimiento = vencimiento + p_dias, congelado_desde = p_desde, congelado_hasta = v_hasta where id = s.id;
  insert into congelamientos (gym_id, socio_id, desde, hasta, dias, motivo, usuario_id)
  values (yo.gym_id, s.id, p_desde, v_hasta, p_dias, left(trim(coalesce(p_motivo, '')), 200), yo.id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Congeló una cuota', s.nombre || ' ' || s.apellido || ' · ' || p_dias || ' días desde el ' || to_char(p_desde, 'DD/MM'));
end $$;
revoke execute on function public.congelar_cuota(uuid, date, int, text) from public, anon;
grant execute on function public.congelar_cuota(uuid, date, int, text) to authenticated;

-- Termina (o cancela, si todavía no empezó) el congelamiento y devuelve los días que no se usaron.
create or replace function public._terminar_congelamiento(p_socio uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  s socios;
  c congelamientos;
  hoy date;
  v_usados int;
  v_devolver int;
begin
  select * into s from socios where id = p_socio for update;
  if not found or s.congelado_hasta is null then return 0; end if;
  hoy := _hoy_gym(s.gym_id);
  if s.congelado_hasta < hoy then return 0; end if;
  select * into c from congelamientos where socio_id = s.id and terminado_en is null and desde = s.congelado_desde order by creado_en desc limit 1;
  v_usados := greatest(0, hoy - s.congelado_desde);
  v_devolver := s.congelado_hasta - greatest(hoy, s.congelado_desde) + 1;
  update socios set vencimiento = vencimiento - v_devolver, congelado_desde = null, congelado_hasta = null where id = s.id;
  if c.id is not null then
    update congelamientos set dias = v_usados, hasta = greatest(desde, hoy) - case when v_usados = 0 then 0 else 1 end, terminado_en = now() where id = c.id;
  end if;
  return v_devolver;
end $$;
revoke execute on function public._terminar_congelamiento(uuid) from public, anon, authenticated;

create or replace function public.terminar_congelamiento(p_socio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
  hoy date;
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  hoy := _hoy_gym(yo.gym_id);
  if s.congelado_hasta is null or s.congelado_hasta < hoy then raise exception 'NO_CONGELADO'; end if;
  perform _terminar_congelamiento(s.id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when s.congelado_desde > hoy then 'Canceló un congelamiento' else 'Terminó un congelamiento' end, s.nombre || ' ' || s.apellido);
end $$;
revoke execute on function public.terminar_congelamiento(uuid) from public, anon;
grant execute on function public.terminar_congelamiento(uuid) to authenticated;

-- Si entra durante el congelamiento, el congelamiento se termina solo.
create or replace function public._asistencia_termina_congelamiento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from socios s
    where s.id = new.socio_id and s.congelado_desde is not null
      and _hoy_gym(s.gym_id) between s.congelado_desde and s.congelado_hasta
  ) then
    perform _terminar_congelamiento(new.socio_id);
  end if;
  return new;
end $$;
revoke execute on function public._asistencia_termina_congelamiento() from public, anon, authenticated;
create trigger asistencia_termina_congelamiento after insert on public.asistencias
  for each row execute function public._asistencia_termina_congelamiento();

-- El motivo puede ser de salud: se borra junto con los datos del socio (Ley 25.326).
create or replace function public._borrar_congelamientos_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then
    delete from congelamientos where socio_id = new.id;
    new.congelado_desde := null;
    new.congelado_hasta := null;
  end if;
  return new;
end $$;
revoke execute on function public._borrar_congelamientos_anonimizado() from public, anon, authenticated;
create trigger borrar_congelamientos_anonimizado before update of anonimizado_en on public.socios
  for each row execute function public._borrar_congelamientos_anonimizado();

-- El personal no toca estas columnas a mano: solo cambian con las funciones de arriba.
create or replace function public._proteger_congelamiento()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (
     (tg_op = 'INSERT' and (new.congelado_desde is not null or new.congelado_hasta is not null))
     or (tg_op = 'UPDATE' and (new.congelado_desde, new.congelado_hasta) is distinct from (old.congelado_desde, old.congelado_hasta))) then
    raise exception 'CONGELAR_SOLO_POR_FUNCION';
  end if;
  return new;
end $$;
revoke execute on function public._proteger_congelamiento() from public, anon;
create trigger proteger_congelamiento before insert or update on public.socios
  for each row execute function public._proteger_congelamiento();

-- El socio ve en su app si su cuota está congelada (se suma al perfil existente sin reescribirlo).
alter function public._qr_perfil(uuid) rename to _qr_perfil_base;
create or replace function public._qr_perfil(p_socio uuid)
returns json language sql stable security definer set search_path = public as $$
  select (_qr_perfil_base(p_socio)::jsonb || jsonb_build_object(
    'congelado_desde', s.congelado_desde,
    'congelado_hasta', s.congelado_hasta
  ))::json
  from socios s where s.id = p_socio
$$;
revoke execute on function public._qr_perfil(uuid) from public, anon, authenticated;
revoke execute on function public._qr_perfil_base(uuid) from public, anon, authenticated;
