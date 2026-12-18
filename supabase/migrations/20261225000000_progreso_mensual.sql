-- =====================================================================
-- "Ver mi progreso" en la app del socio: sus números de los últimos 12 meses, agrupados por mes
-- (en la zona horaria del gimnasio). Solo datos agregados del propio socio (token + celular + PIN).
--   meses:      visitas, entrenamientos y kilos movidos (peso × reps) de cada mes.
--   ejercicios: el mayor peso de cada mes en sus ejercicios más hechos.
-- =====================================================================

create or replace function public.qr_progreso_mensual(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_socio uuid;
  zona text;
  desde date;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_socio := (v ->> 'socio_id')::uuid;
  zona := coalesce((select g.zona_horaria from socios s join gyms g on g.id = s.gym_id where s.id = v_socio), 'America/Argentina/Buenos_Aires');
  desde := (date_trunc('month', now() at time zone zona) - interval '11 months')::date;

  return json_build_object(
    'ok', true,
    'meses', (
      select json_agg(json_build_object(
        'mes', m.mes,
        'visitas', (select count(*)::int from asistencias a
                    where a.socio_id = v_socio and date_trunc('month', a.fecha at time zone zona)::date = m.mes),
        'entrenamientos', (select count(*)::int from entrenamientos e
                    where e.socio_id = v_socio and date_trunc('month', e.finalizado_en at time zone zona)::date = m.mes),
        'volumen', (select coalesce(round(sum(es.peso * es.repeticiones)), 0)::bigint
                    from entrenamiento_series es join entrenamientos e on e.id = es.entrenamiento_id
                    where es.socio_id = v_socio and es.peso > 0
                      and date_trunc('month', e.finalizado_en at time zone zona)::date = m.mes)
      ) order by m.mes)
      from (select generate_series(desde, desde + interval '11 months', interval '1 month')::date as mes) m
    ),
    'ejercicios', coalesce((
      select json_agg(json_build_object('nombre', t.nombre, 'meses', t.meses) order by t.sesiones desc, t.nombre)
      from (
        select (array_agg(x.ejercicio order by x.mes desc))[1] as nombre,
               sum(x.sesiones) as sesiones,
               json_agg(json_build_object('mes', x.mes, 'peso', x.peso) order by x.mes) as meses
        from (
          select lower(es.ejercicio) as k, min(es.ejercicio) as ejercicio,
                 date_trunc('month', e.finalizado_en at time zone zona)::date as mes,
                 max(es.peso) as peso, count(distinct e.id) as sesiones
          from entrenamiento_series es join entrenamientos e on e.id = es.entrenamiento_id
          where es.socio_id = v_socio and es.peso > 0 and (e.finalizado_en at time zone zona)::date >= desde
          group by lower(es.ejercicio), date_trunc('month', e.finalizado_en at time zone zona)::date
        ) x
        group by x.k
        order by sum(x.sesiones) desc limit 12
      ) t
    ), '[]'::json)
  );
end $$;

revoke execute on function public.qr_progreso_mensual(text, uuid, text) from public;
grant execute on function public.qr_progreso_mensual(text, uuid, text) to anon, authenticated;
