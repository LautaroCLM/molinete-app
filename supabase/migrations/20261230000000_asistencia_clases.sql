-- Asistencia a las clases reservadas: quién vino y quién faltó.
-- "Vino" se marca solo cuando el socio registra su llegada al gimnasio cerca del horario de la clase;
-- recepción puede marcar a mano (vino / faltó) desde que empieza la clase y hasta 30 días después.

alter table public.clases_reservas
  add column asistencia text check (asistencia in ('presente', 'ausente')),
  -- Quién la marcó; null con asistencia = marcada sola por la llegada.
  add column asistencia_por uuid references public.perfiles (id),
  add column asistencia_en timestamptz;

create index on public.clases_reservas (socio_id, fecha desc) where asistencia is not null;

/**
 * Marca (o desmarca, con p_estado null) la asistencia de varias reservas del gimnasio.
 * Solo clases que ya empezaron y de los últimos 30 días.
 */
create or replace function public.marcar_asistencia_clase(p_reservas uuid[], p_estado text)
returns int language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  ahora timestamp := _ahora_gym(yo.gym_id);
  n int;
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  if p_estado is not null and p_estado not in ('presente', 'ausente') then raise exception 'ASISTENCIA_INVALIDA'; end if;
  if coalesce(array_length(p_reservas, 1), 0) = 0 or array_length(p_reservas, 1) > 200 then raise exception 'ASISTENCIA_INVALIDA'; end if;
  if exists (
    select 1 from clases_reservas r join clases_horarios h on h.id = r.horario_id
    where r.id = any (p_reservas) and r.gym_id = yo.gym_id
      and (r.fecha + h.hora > ahora or r.fecha < ahora::date - 30)
  ) then
    raise exception 'ASISTENCIA_FUERA_DE_FECHA';
  end if;

  update clases_reservas r
     set asistencia = p_estado,
         asistencia_por = case when p_estado is null then null else yo.id end,
         asistencia_en = case when p_estado is null then null else now() end
   where r.id = any (p_reservas) and r.gym_id = yo.gym_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'RESERVA_INEXISTENTE'; end if;
  return n;
end $$;
revoke execute on function public.marcar_asistencia_clase(uuid[], text) from public, anon;
grant execute on function public.marcar_asistencia_clase(uuid[], text) to authenticated;

-- Al registrar la llegada (recepción, QR o una llegada sin conexión que se envía después), las reservas
-- de ese día cuya clase empieza dentro de las 3 horas siguientes o está en curso quedan como "vino".
create or replace function public._asistencia_clase_por_llegada()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  llegada timestamp;
begin
  select new.fecha at time zone g.zona_horaria into llegada from gyms g where g.id = new.gym_id;
  update clases_reservas r
     set asistencia = 'presente', asistencia_por = null, asistencia_en = now()
    from clases_horarios h
   where r.horario_id = h.id
     and r.socio_id = new.socio_id
     and r.gym_id = new.gym_id
     and r.fecha = llegada::date
     and r.asistencia is distinct from 'presente'
     and (new.sede_id is null or h.sede_id = new.sede_id)
     and llegada between r.fecha + h.hora - interval '3 hours' and r.fecha + h.hora + make_interval(mins => h.duracion_min);
  return new;
end $$;
revoke execute on function public._asistencia_clase_por_llegada() from public, anon, authenticated;
create trigger asistencia_clase_por_llegada after insert on public.asistencias
  for each row execute function public._asistencia_clase_por_llegada();

-- Las clases de los últimos 30 días: "vino" para quienes ya habían registrado su llegada.
update clases_reservas r
   set asistencia = 'presente', asistencia_en = now()
  from clases_horarios h, gyms g
 where r.horario_id = h.id and g.id = r.gym_id
   and r.fecha >= current_date - 30
   and exists (
     select 1 from asistencias a
      where a.socio_id = r.socio_id and a.gym_id = r.gym_id
        and (a.sede_id is null or a.sede_id = h.sede_id)
        and (a.fecha at time zone g.zona_horaria) between r.fecha + h.hora - interval '3 hours' and r.fecha + h.hora + make_interval(mins => h.duracion_min)
   );
