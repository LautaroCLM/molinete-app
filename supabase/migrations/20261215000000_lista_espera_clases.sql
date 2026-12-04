-- =====================================================================
-- Lista de espera en clases llenas.
-- * El socio se anota desde la app cuando la clase está completa (mismas reglas que para reservar).
-- * Cuando se libera un lugar (cancela el socio o recepción), entra solo el primero de la lista que
--   cumpla las reglas, siempre que falte más de 1 hora para la clase (así todavía puede cancelar).
-- * La reserva queda con origen 'espera' y aviso_pendiente: el servidor le manda un push y lo apaga.
-- =====================================================================

create table public.clases_espera (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  horario_id uuid not null references public.clases_horarios (id) on delete cascade,
  fecha date not null,
  socio_id uuid not null references public.socios (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (horario_id, fecha, socio_id)
);
create index on public.clases_espera (horario_id, fecha, created_at);
create index on public.clases_espera (socio_id, fecha);
alter table public.clases_espera enable row level security;
create policy clases_espera_select on public.clases_espera for select using (gym_id = mi_gym());

alter table public.clases_reservas drop constraint if exists clases_reservas_origen_check;
alter table public.clases_reservas add constraint clases_reservas_origen_check check (origen in ('socio', 'personal', 'espera'));
alter table public.clases_reservas add column aviso_pendiente boolean not null default false;
create index on public.clases_reservas (gym_id) where aviso_pendiente;

-- ---------- Reglas comunes para reservar o anotarse en la espera (sin mirar el cupo) ----------
create or replace function public._validar_reserva(h clases_horarios, s socios, p_fecha date)
returns void language plpgsql security definer set search_path = public as $$
declare
  pl planes;
  g gyms;
  ahora timestamp := _ahora_gym(h.gym_id);
begin
  select * into g from gyms where id = h.gym_id;
  if p_fecha is null or extract(isodow from p_fecha) <> h.dia_semana then raise exception 'CLASE_INEXISTENTE'; end if;
  if p_fecha > ahora::date + 7 then raise exception 'RESERVA_FUERA_DE_FECHA' using detail = 'Se reserva hasta 7 días antes.'; end if;
  if p_fecha + h.hora <= ahora then raise exception 'RESERVA_FUERA_DE_FECHA' using detail = 'La clase ya empezó.'; end if;
  if exists (select 1 from clases_reservas where horario_id = h.id and fecha = p_fecha and socio_id = s.id) then raise exception 'YA_RESERVADA'; end if;

  if not s.activo then raise exception 'RESERVA_SIN_CUOTA' using detail = 'Tu cuenta no está activa. Pasá por recepción.'; end if;
  select * into pl from planes where id = s.plan_id;
  if not (
    pl.tipo = 'por_clase'
    or (pl.tipo = 'paquete' and coalesce(s.clases_restantes, 0) > 0)
    or (s.vencimiento is not null and s.vencimiento + coalesce(g.dias_gracia, 0) >= ahora::date)
  ) then
    raise exception 'RESERVA_SIN_CUOTA' using detail = 'Tu cuota está vencida. Pasá por recepción para renovarla.';
  end if;
  if (select count(*) from clases_reservas r join clases_horarios hh on hh.id = r.horario_id
      where r.socio_id = s.id and r.fecha + hh.hora > ahora) >= 7 then
    raise exception 'RESERVA_LIMITE' using detail = 'Podés tener hasta 7 clases reservadas.';
  end if;
end $$;

create or replace function public._reservar_clase(p_horario uuid, p_fecha date, p_socio uuid, p_origen text, p_usuario uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  h clases_horarios;
  s socios;
begin
  select * into h from clases_horarios where id = p_horario and activo for update; -- bloquea el horario: el cupo se cuenta de a uno
  if not found then raise exception 'CLASE_INEXISTENTE'; end if;
  select * into s from socios where id = p_socio and gym_id = h.gym_id;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  perform _validar_reserva(h, s, p_fecha);
  if (select count(*) from clases_reservas where horario_id = h.id and fecha = p_fecha) >= h.cupo then raise exception 'CLASE_COMPLETA'; end if;

  insert into clases_reservas (gym_id, horario_id, fecha, socio_id, origen, usuario_id, aviso_pendiente)
  values (h.gym_id, h.id, p_fecha, s.id, p_origen, p_usuario, p_origen = 'espera');
  delete from clases_espera where horario_id = h.id and fecha = p_fecha and socio_id = s.id;
end $$;

-- ---------- Al liberarse un lugar, pasa el primero de la espera que cumpla las reglas ----------
create or replace function public._promover_espera()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  h clases_horarios;
  e clases_espera;
begin
  select * into h from clases_horarios where id = old.horario_id and activo;
  if not found or old.fecha + h.hora - interval '1 hour' <= _ahora_gym(h.gym_id) then return null; end if;
  for e in select * from clases_espera where horario_id = old.horario_id and fecha = old.fecha order by created_at, id loop
    exit when (select count(*) from clases_reservas where horario_id = h.id and fecha = old.fecha) >= h.cupo;
    begin
      perform _reservar_clase(h.id, old.fecha, e.socio_id, 'espera', null);
    exception when raise_exception then
      null; -- no cumple (cuota vencida, límite de reservas…): sigue esperando y pasa el siguiente
    end;
  end loop;
  return null;
end $$;
create trigger promover_espera after delete on public.clases_reservas
  for each row execute function public._promover_espera();

-- ---------- App del socio ----------
create or replace function public.qr_clase_esperar(p_token text, p_dispositivo uuid, p_pin text, p_horario uuid, p_fecha date)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  h clases_horarios;
  s socios;
  v_msg text;
  v_det text;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select * into h from clases_horarios where id = p_horario and gym_id = (v ->> 'gym_id')::uuid and activo for update;
  if not found then return json_build_object('ok', false, 'error', 'CLASE_INEXISTENTE'); end if;
  select * into s from socios where id = (v ->> 'socio_id')::uuid;
  begin
    perform _validar_reserva(h, s, p_fecha);
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail;
    return json_build_object('ok', false, 'error', v_msg, 'detalle', nullif(v_det, ''));
  end;
  if (select count(*) from clases_reservas where horario_id = h.id and fecha = p_fecha) < h.cupo then
    return json_build_object('ok', false, 'error', 'CLASE_CON_LUGAR');
  end if;
  if exists (select 1 from clases_espera where horario_id = h.id and fecha = p_fecha and socio_id = s.id) then
    return json_build_object('ok', false, 'error', 'YA_EN_ESPERA');
  end if;
  if (select count(*) from clases_espera where socio_id = s.id and fecha >= _ahora_gym(h.gym_id)::date) >= 5 then
    return json_build_object('ok', false, 'error', 'ESPERA_LIMITE');
  end if;
  insert into clases_espera (gym_id, horario_id, fecha, socio_id) values (h.gym_id, h.id, p_fecha, s.id);
  return json_build_object('ok', true);
end $$;

create or replace function public.qr_clase_salir_espera(p_token text, p_dispositivo uuid, p_pin text, p_horario uuid, p_fecha date)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  delete from clases_espera where horario_id = p_horario and fecha = p_fecha and socio_id = (v ->> 'socio_id')::uuid;
  if not found then return json_build_object('ok', false, 'error', 'NO_EN_ESPERA'); end if;
  return json_build_object('ok', true);
end $$;

-- Lista de clases: suma si está en espera, en qué lugar, y cuántos esperan.
create or replace function public.qr_clases(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_gym uuid;
  v_socio uuid;
  ahora timestamp;
  v_varias boolean;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_gym := (v ->> 'gym_id')::uuid;
  v_socio := (v ->> 'socio_id')::uuid;
  ahora := _ahora_gym(v_gym);
  v_varias := (select count(*) from sedes where gym_id = v_gym and activo) > 1;
  return json_build_object('ok', true, 'clases', coalesce((
    select json_agg(json_build_object(
      'horario_id', h.id, 'fecha', d.fecha, 'hora', to_char(h.hora, 'HH24:MI'), 'duracion', h.duracion_min,
      'actividad', h.actividad, 'instructor', h.instructor, 'cupo', h.cupo,
      'sede', case when v_varias then sd.nombre else '' end,
      'ocupados', (select count(*) from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha),
      'reservada', exists (select 1 from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha and r.socio_id = v_socio),
      'cancelable', d.fecha + h.hora - interval '1 hour' > ahora,
      'esperando', (select count(*) from clases_espera e where e.horario_id = h.id and e.fecha = d.fecha),
      'posicion_espera', (select p.n from (
          select e.socio_id, row_number() over (order by e.created_at, e.id) as n
          from clases_espera e where e.horario_id = h.id and e.fecha = d.fecha) p
        where p.socio_id = v_socio)
    ) order by d.fecha, h.hora, sd.nombre)
    from (select gs::date as fecha from generate_series(ahora::date, ahora::date + 7, interval '1 day') gs) d
    join clases_horarios h on h.gym_id = v_gym and h.activo and h.dia_semana = extract(isodow from d.fecha)
    join sedes sd on sd.id = h.sede_id and sd.activo
    where d.fecha + h.hora > ahora
  ), '[]'::json));
end $$;

-- ---------- Personal: saca a alguien de la espera ----------
create or replace function public.quitar_de_espera(p_espera uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  delete from clases_espera where id = p_espera and gym_id = yo.gym_id;
  if not found then raise exception 'RESERVA_INEXISTENTE'; end if;
end $$;

revoke execute on function public._validar_reserva(clases_horarios, socios, date), public._promover_espera() from public, anon, authenticated;
revoke execute on function public.quitar_de_espera(uuid) from public, anon;
grant execute on function public.quitar_de_espera(uuid) to authenticated;
revoke execute on function public.qr_clase_esperar(text, uuid, text, uuid, date), public.qr_clase_salir_espera(text, uuid, text, uuid, date) from public;
grant execute on function public.qr_clase_esperar(text, uuid, text, uuid, date), public.qr_clase_salir_espera(text, uuid, text, uuid, date) to anon, authenticated;

-- Quien se da de baja o borra sus datos sale de las listas de espera.
create or replace function public._salir_espera_baja()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (not new.activo and old.activo) or (new.anonimizado_en is not null and old.anonimizado_en is null) then
    delete from clases_espera where socio_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public._salir_espera_baja() from public, anon, authenticated;
create trigger salir_espera_baja after update of activo, anonimizado_en on public.socios
  for each row execute function public._salir_espera_baja();
