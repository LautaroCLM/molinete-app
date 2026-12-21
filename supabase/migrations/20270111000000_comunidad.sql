-- Comunidad del gimnasio: en la app, cada socio puede ver a otros socios de SU gimnasio que eligieron mostrarse.
-- Dos permisos: el dueño la activa para el gimnasio (gyms.comunidad_activa) y cada socio decide aparecer
-- (socios.comunidad_visible, apagado por defecto). Para ver a los demás hay que mostrarse.
-- Solo viaja lo público: nombre de pila + inicial del apellido, socio desde (mes), racha, visitas y entrenamientos
-- del mes, actividades de clase (sin días ni horarios) y mejores marcas. Nunca DNI, contacto, cuota, pagos,
-- mediciones, apto, fecha de nacimiento ni horarios de asistencia. Los menores de 18 no aparecen nunca.

alter table public.gyms add column if not exists comunidad_activa boolean not null default false;
alter table public.socios add column if not exists comunidad_visible boolean not null default false;

-- Menor de edad según la fecha de nacimiento cargada (sin fecha: lo declara el socio al activarse).
create or replace function public._comunidad_menor(p_nacimiento date)
returns boolean language sql immutable as $$
  select p_nacimiento is not null and p_nacimiento > current_date - interval '18 years'
$$;

-- Quién puede aparecer: activo, sin datos borrados, con el permiso dado y mayor de edad.
-- (Reciben valores sueltos y no la fila: una función sobre la fila de socios se vuelve un "campo" de la tabla.)
create or replace function public._comunidad_aparece(p_socio uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from socios s where s.id = p_socio and s.activo and s.anonimizado_en is null
                 and s.comunidad_visible and not _comunidad_menor(s.fecha_nacimiento))
$$;

-- Semanas seguidas (lunes a domingo) con al menos una visita, como en el perfil del socio.
create or replace function public._comunidad_racha(p_socio uuid, p_tz text)
returns int language plpgsql stable security definer set search_path = public as $$
declare
  v_racha int := 0;
  v_sem date := date_trunc('week', now() at time zone p_tz)::date;
begin
  if not exists (select 1 from asistencias a where a.socio_id = p_socio
                 and (a.fecha at time zone p_tz)::date >= v_sem and (a.fecha at time zone p_tz)::date < v_sem + 7) then
    v_sem := v_sem - 7;
  end if;
  while v_racha < 520 and exists (select 1 from asistencias a where a.socio_id = p_socio
                 and (a.fecha at time zone p_tz)::date >= v_sem and (a.fecha at time zone p_tz)::date < v_sem + 7) loop
    v_racha := v_racha + 1;
    v_sem := v_sem - 7;
  end loop;
  return v_racha;
end $$;

-- Nombre público: "Belén A."
create or replace function public._comunidad_nombre(p_nombre text, p_apellido text)
returns text language sql immutable as $$
  select split_part(btrim(p_nombre), ' ', 1) || coalesce(' ' || nullif(upper(left(btrim(p_apellido), 1)), '') || '.', '')
$$;

revoke execute on function public._comunidad_menor(date), public._comunidad_aparece(uuid),
  public._comunidad_racha(uuid, text), public._comunidad_nombre(text, text) from public, anon, authenticated;

-- Estado de la comunidad para el socio y, si se muestra, hasta 12 recomendados de su gimnasio.
-- Primero quienes van a la misma actividad de clase; después los más constantes del último mes.
create or replace function public.qr_comunidad(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  yo socios;
  g gyms;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select * into yo from socios where id = (v ->> 'socio_id')::uuid;
  select * into g from gyms where id = yo.gym_id;
  if not g.comunidad_activa then return json_build_object('ok', true, 'activa', false); end if;

  return json_build_object(
    'ok', true,
    'activa', true,
    'visible', _comunidad_aparece(yo.id),
    'menor', _comunidad_menor(yo.fecha_nacimiento),
    'edad_conocida', yo.fecha_nacimiento is not null,
    'perfiles', case when not _comunidad_aparece(yo.id) then '[]'::json else coalesce((
      with mis_clases as (
        select distinct h.actividad from clases_reservas r join clases_horarios h on h.id = r.horario_id
        where r.socio_id = yo.id and r.fecha > current_date - 60
      ),
      candidatos as (
        select s.id, _comunidad_nombre(s.nombre, s.apellido) as nombre, s.fecha_alta,
          (select h.actividad from clases_reservas r join clases_horarios h on h.id = r.horario_id
             where r.socio_id = s.id and r.fecha > current_date - 60 and h.actividad in (select actividad from mis_clases)
             group by h.actividad order by count(*) desc limit 1) as clase_comun,
          (select count(*)::int from asistencias a where a.socio_id = s.id and a.fecha > now() - interval '30 days') as visitas_30
        from socios s
        where s.gym_id = yo.gym_id and s.id <> yo.id and _comunidad_aparece(s.id)
      ),
      elegidos as (
        select * from candidatos order by (clase_comun is not null) desc, visitas_30 desc, id limit 12
      )
      select json_agg(json_build_object(
        'id', e.id,
        'nombre', e.nombre,
        'clase_comun', e.clase_comun,
        'racha_semanas', _comunidad_racha(e.id, g.zona_horaria),
        'visitas_30', e.visitas_30,
        'socio_desde', date_trunc('month', e.fecha_alta)::date
      ) order by (e.clase_comun is not null) desc, e.visitas_30 desc, e.id)
      from elegidos e
    ), '[]'::json) end
  );
end $$;

-- Perfil público de otro socio del mismo gimnasio (solo si los dos se muestran).
create or replace function public.qr_comunidad_perfil(p_token text, p_dispositivo uuid, p_pin text, p_socio uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  yo socios;
  s socios;
  g gyms;
  v_mes date;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select * into yo from socios where id = (v ->> 'socio_id')::uuid;
  select * into g from gyms where id = yo.gym_id;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id;
  -- Mismo error para "no existe", "otro gimnasio" y "no se muestra": no se puede averiguar quién está.
  if not g.comunidad_activa or not _comunidad_aparece(yo.id) or s.id is null or not _comunidad_aparece(s.id) then
    return json_build_object('ok', false, 'error', 'NO_DISPONIBLE');
  end if;
  v_mes := date_trunc('month', now() at time zone g.zona_horaria)::date;

  return json_build_object(
    'ok', true,
    'id', s.id,
    'nombre', _comunidad_nombre(s.nombre, s.apellido),
    'socio_desde', date_trunc('month', s.fecha_alta)::date,
    'racha_semanas', _comunidad_racha(s.id, g.zona_horaria),
    'visitas_mes', (select count(*)::int from asistencias a where a.socio_id = s.id and (a.fecha at time zone g.zona_horaria)::date >= v_mes),
    'entrenamientos_mes', (select count(*)::int from entrenamientos e where e.socio_id = s.id and e.finalizado_en is not null
                           and (e.finalizado_en at time zone g.zona_horaria)::date >= v_mes),
    'clases', coalesce((
      select json_agg(actividad order by veces desc, actividad) from (
        select h.actividad, count(*) as veces from clases_reservas r join clases_horarios h on h.id = r.horario_id
        where r.socio_id = s.id and r.fecha > current_date - 60 group by h.actividad order by veces desc limit 4
      ) c
    ), '[]'::json),
    'marcas', coalesce((
      -- Los 3 ejercicios que más hace, con su mejor peso.
      select json_agg(json_build_object('ejercicio', m.ejercicio, 'peso', m.peso, 'reps', m.repeticiones) order by m.sesiones desc, m.ejercicio)
      from (
        select b.ejercicio, b.peso, b.repeticiones, v2.sesiones
        from (
          select distinct on (lower(es.ejercicio)) lower(es.ejercicio) as k, es.ejercicio, es.peso, es.repeticiones
          from entrenamiento_series es where es.socio_id = s.id and es.peso > 0
          order by lower(es.ejercicio), es.peso desc, es.repeticiones desc
        ) b
        join (
          select lower(es.ejercicio) as k, count(distinct es.entrenamiento_id) as sesiones
          from entrenamiento_series es where es.socio_id = s.id and es.peso > 0 group by 1
        ) v2 using (k)
        order by v2.sesiones desc, b.ejercicio limit 3
      ) m
    ), '[]'::json)
  );
end $$;

-- El socio elige aparecer o no. Sin fecha de nacimiento cargada, al activarse declara ser mayor de edad.
create or replace function public.qr_comunidad_visible(p_token text, p_dispositivo uuid, p_pin text, p_visible boolean, p_mayor boolean)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  yo socios;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select * into yo from socios where id = (v ->> 'socio_id')::uuid;
  if coalesce(p_visible, false) then
    if not (select comunidad_activa from gyms where id = yo.gym_id) then return json_build_object('ok', false, 'error', 'NO_DISPONIBLE'); end if;
    if _comunidad_menor(yo.fecha_nacimiento) then return json_build_object('ok', false, 'error', 'MENOR'); end if;
    if yo.fecha_nacimiento is null and not coalesce(p_mayor, false) then return json_build_object('ok', false, 'error', 'CONFIRMAR_MAYOR'); end if;
  end if;
  update socios set comunidad_visible = coalesce(p_visible, false) where id = yo.id;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.qr_comunidad(text, uuid, text), public.qr_comunidad_perfil(text, uuid, text, uuid),
  public.qr_comunidad_visible(text, uuid, text, boolean, boolean) from public;
grant execute on function public.qr_comunidad(text, uuid, text), public.qr_comunidad_perfil(text, uuid, text, uuid),
  public.qr_comunidad_visible(text, uuid, text, boolean, boolean) to anon, authenticated;
