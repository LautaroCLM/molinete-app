-- =====================================================================
-- "Mi progreso" en la app del socio: totales de toda su historia para mostrar logros.
-- Solo números agregados del propio socio (token + celular + PIN). La racha actual ya viene en el perfil.
-- =====================================================================

create or replace function public.qr_mi_progreso(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_socio uuid;
  s socios;
  zona text;
  hoy date;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_socio := (v ->> 'socio_id')::uuid;
  select * into s from socios where id = v_socio;
  zona := coalesce((select zona_horaria from gyms where id = s.gym_id), 'America/Argentina/Buenos_Aires');
  hoy := (now() at time zone zona)::date;

  return json_build_object(
    'ok', true,
    'fecha_alta', s.fecha_alta,
    'visitas', (select count(*)::int from asistencias where socio_id = v_socio),
    'visitas_mes', (select count(*)::int from asistencias where socio_id = v_socio
                    and (fecha at time zone zona)::date >= date_trunc('month', hoy)::date),
    -- El mes pasado hasta el mismo día (así se compara parejo a mitad de mes).
    'visitas_mes_anterior', (select count(*)::int from asistencias where socio_id = v_socio
                    and (fecha at time zone zona)::date >= (date_trunc('month', hoy) - interval '1 month')::date
                    and (fecha at time zone zona)::date <= least((hoy - interval '1 month')::date, (date_trunc('month', hoy) - interval '1 day')::date)),
    'primera_visita', (select min(fecha) from asistencias where socio_id = v_socio),
    -- Mejor racha: la isla más larga de semanas (lunes a domingo) seguidas con al menos una visita.
    'mejor_racha_semanas', coalesce((
      select max(n)::int from (
        select count(*) as n from (
          select sem, sem - (row_number() over (order by sem))::int * 7 as grupo
          from (select distinct date_trunc('week', fecha at time zone zona)::date as sem from asistencias where socio_id = v_socio) x
        ) y group by grupo
      ) z
    ), 0),
    'entrenamientos', (select count(*)::int from entrenamientos where socio_id = v_socio),
    'kilos', (select coalesce(round(sum(peso * repeticiones)), 0)::bigint from entrenamiento_series where socio_id = v_socio and peso > 0),
    'records', (select count(*)::int from entrenamiento_series where socio_id = v_socio and es_record),
    'clases', (select count(*)::int from clases_reservas r join clases_horarios h on h.id = r.horario_id
               where r.socio_id = v_socio and r.fecha + h.hora <= (now() at time zone zona))
  );
end $$;

revoke execute on function public.qr_mi_progreso(text, uuid, text) from public;
grant execute on function public.qr_mi_progreso(text, uuid, text) to anon, authenticated;
