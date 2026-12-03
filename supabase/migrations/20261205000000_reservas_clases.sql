-- =====================================================================
-- Reservas de clases con cupo.
-- * clases_horarios: grilla semanal (actividad, día, hora, duración, cupo, instructor). La arma el dueño.
-- * clases_reservas: una fila por socio y clase de un día (horario + fecha).
-- Reglas (en la base, con el horario bloqueado para que dos personas no se queden con el último lugar):
--   se reserva para los próximos 7 días y hasta que empieza la clase; el socio tiene que estar activo y con
--   la cuota al día (con días de gracia; por clase siempre; paquete con clases); hasta 7 reservas futuras;
--   el socio cancela hasta 1 hora antes (recepción, en cualquier momento).
-- =====================================================================

create table public.clases_horarios (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  actividad text not null check (char_length(actividad) between 2 and 60),
  instructor text not null default '' check (char_length(instructor) <= 60),
  dia_semana int not null check (dia_semana between 1 and 7), -- 1 = lunes … 7 = domingo
  hora time not null,
  duracion_min int not null default 60 check (duracion_min between 15 and 240),
  cupo int not null check (cupo between 1 and 200),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.clases_horarios (gym_id, dia_semana, hora);

create table public.clases_reservas (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  horario_id uuid not null references public.clases_horarios (id) on delete cascade,
  fecha date not null,
  socio_id uuid not null references public.socios (id) on delete cascade,
  origen text not null check (origen in ('socio', 'personal')),
  usuario_id uuid references public.perfiles (id),
  created_at timestamptz not null default now(),
  unique (horario_id, fecha, socio_id)
);
create index on public.clases_reservas (horario_id, fecha);
create index on public.clases_reservas (socio_id, fecha);

alter table public.clases_horarios enable row level security;
alter table public.clases_reservas enable row level security;
create policy clases_horarios_select on public.clases_horarios for select using (gym_id = mi_gym());
create policy clases_reservas_select on public.clases_reservas for select using (gym_id = mi_gym());

-- Fecha y hora "de pared" del gimnasio.
create or replace function public._ahora_gym(p_gym uuid)
returns timestamp language sql stable security definer set search_path = public as $$
  select now() at time zone coalesce((select zona_horaria from gyms where id = p_gym), 'America/Argentina/Buenos_Aires')
$$;

-- ---------- Horarios (dueño) ----------
create or replace function public.guardar_horario_clase(p_horario jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_id uuid := nullif(p_horario ->> 'id', '')::uuid;
  v_act text := trim(coalesce(p_horario ->> 'actividad', ''));
  v_inst text := trim(coalesce(p_horario ->> 'instructor', ''));
  v_dia int := (p_horario ->> 'dia_semana')::int;
  v_hora time := (p_horario ->> 'hora')::time;
  v_dur int := coalesce((p_horario ->> 'duracion_min')::int, 60);
  v_cupo int := (p_horario ->> 'cupo')::int;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_act) not between 2 and 60 then raise exception 'CLASE_INVALIDA' using detail = 'La actividad tiene que tener entre 2 y 60 letras.'; end if;
  if v_dia is null or v_dia not between 1 and 7 or v_hora is null then raise exception 'CLASE_INVALIDA' using detail = 'Elegí el día y la hora.'; end if;
  if v_cupo is null or v_cupo not between 1 and 200 then raise exception 'CLASE_INVALIDA' using detail = 'El cupo va de 1 a 200.'; end if;
  if v_dur not between 15 and 240 then raise exception 'CLASE_INVALIDA' using detail = 'La duración va de 15 a 240 minutos.'; end if;
  if v_id is null then
    insert into clases_horarios (gym_id, actividad, instructor, dia_semana, hora, duracion_min, cupo)
    values (yo.gym_id, v_act, left(v_inst, 60), v_dia, v_hora, v_dur, v_cupo) returning id into v_id;
  else
    update clases_horarios set actividad = v_act, instructor = left(v_inst, 60), dia_semana = v_dia, hora = v_hora, duracion_min = v_dur, cupo = v_cupo
    where id = v_id and gym_id = yo.gym_id;
    if not found then raise exception 'CLASE_INEXISTENTE'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.archivar_horario_clase(p_id uuid, p_activo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  update clases_horarios set activo = p_activo where id = p_id and gym_id = yo.gym_id;
  if not found then raise exception 'CLASE_INEXISTENTE'; end if;
end $$;

-- ---------- Reservar y cancelar ----------
create or replace function public._reservar_clase(p_horario uuid, p_fecha date, p_socio uuid, p_origen text, p_usuario uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  h clases_horarios;
  s socios;
  pl planes;
  g gyms;
  ahora timestamp;
  v_ocupados int;
begin
  select * into h from clases_horarios where id = p_horario and activo for update; -- bloquea el horario: el cupo se cuenta de a uno
  if not found then raise exception 'CLASE_INEXISTENTE'; end if;
  select * into s from socios where id = p_socio and gym_id = h.gym_id;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  select * into g from gyms where id = h.gym_id;
  ahora := _ahora_gym(h.gym_id);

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

  select count(*) into v_ocupados from clases_reservas where horario_id = h.id and fecha = p_fecha;
  if v_ocupados >= h.cupo then raise exception 'CLASE_COMPLETA'; end if;

  insert into clases_reservas (gym_id, horario_id, fecha, socio_id, origen, usuario_id)
  values (h.gym_id, h.id, p_fecha, s.id, p_origen, p_usuario);
end $$;
revoke execute on function public._reservar_clase(uuid, date, uuid, text, uuid), public._ahora_gym(uuid) from public, anon, authenticated;

-- Personal (dueño y recepción): anota o saca a un socio.
create or replace function public.reservar_clase(p_horario uuid, p_fecha date, p_socio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  if not exists (select 1 from clases_horarios where id = p_horario and gym_id = yo.gym_id) then raise exception 'CLASE_INEXISTENTE'; end if;
  perform _reservar_clase(p_horario, p_fecha, p_socio, 'personal', yo.id);
end $$;

create or replace function public.cancelar_reserva(p_reserva uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  delete from clases_reservas where id = p_reserva and gym_id = yo.gym_id;
  if not found then raise exception 'RESERVA_INEXISTENTE'; end if;
end $$;

-- ---------- App del socio (token + celular + PIN) ----------
create or replace function public.qr_clases(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_gym uuid;
  v_socio uuid;
  ahora timestamp;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_gym := (v ->> 'gym_id')::uuid;
  v_socio := (v ->> 'socio_id')::uuid;
  ahora := _ahora_gym(v_gym);
  return json_build_object('ok', true, 'clases', coalesce((
    select json_agg(json_build_object(
      'horario_id', h.id, 'fecha', d.fecha, 'hora', to_char(h.hora, 'HH24:MI'), 'duracion', h.duracion_min,
      'actividad', h.actividad, 'instructor', h.instructor, 'cupo', h.cupo,
      'ocupados', (select count(*) from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha),
      'reservada', exists (select 1 from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha and r.socio_id = v_socio),
      'cancelable', d.fecha + h.hora - interval '1 hour' > ahora
    ) order by d.fecha, h.hora)
    from (select gs::date as fecha from generate_series(ahora::date, ahora::date + 7, interval '1 day') gs) d
    join clases_horarios h on h.gym_id = v_gym and h.activo and h.dia_semana = extract(isodow from d.fecha)
    where d.fecha + h.hora > ahora
  ), '[]'::json));
end $$;

create or replace function public.qr_clase_reservar(p_token text, p_dispositivo uuid, p_pin text, p_horario uuid, p_fecha date)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_msg text;
  v_det text;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  if not exists (select 1 from clases_horarios where id = p_horario and gym_id = (v ->> 'gym_id')::uuid) then
    return json_build_object('ok', false, 'error', 'CLASE_INEXISTENTE');
  end if;
  begin
    perform _reservar_clase(p_horario, p_fecha, (v ->> 'socio_id')::uuid, 'socio', null);
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail;
    return json_build_object('ok', false, 'error', v_msg, 'detalle', nullif(v_det, ''));
  end;
  return json_build_object('ok', true);
end $$;

create or replace function public.qr_clase_cancelar(p_token text, p_dispositivo uuid, p_pin text, p_horario uuid, p_fecha date)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  h clases_horarios;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select * into h from clases_horarios where id = p_horario and gym_id = (v ->> 'gym_id')::uuid;
  if not found then return json_build_object('ok', false, 'error', 'CLASE_INEXISTENTE'); end if;
  if p_fecha + h.hora - interval '1 hour' <= _ahora_gym(h.gym_id) then
    return json_build_object('ok', false, 'error', 'CANCELACION_TARDE');
  end if;
  delete from clases_reservas where horario_id = h.id and fecha = p_fecha and socio_id = (v ->> 'socio_id')::uuid;
  if not found then return json_build_object('ok', false, 'error', 'RESERVA_INEXISTENTE'); end if;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.guardar_horario_clase(jsonb), public.archivar_horario_clase(uuid, boolean),
  public.reservar_clase(uuid, date, uuid), public.cancelar_reserva(uuid) from public, anon;
grant execute on function public.guardar_horario_clase(jsonb), public.archivar_horario_clase(uuid, boolean),
  public.reservar_clase(uuid, date, uuid), public.cancelar_reserva(uuid) to authenticated;
revoke execute on function public.qr_clases(text, uuid, text), public.qr_clase_reservar(text, uuid, text, uuid, date),
  public.qr_clase_cancelar(text, uuid, text, uuid, date) from public;
grant execute on function public.qr_clases(text, uuid, text), public.qr_clase_reservar(text, uuid, text, uuid, date),
  public.qr_clase_cancelar(text, uuid, text, uuid, date) to anon, authenticated;
