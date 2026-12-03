-- =====================================================================
-- Socios en riesgo de irse.
-- * frecuencia_socios(): asistencias de cada socio en las últimas 8 semanas (todas las sedes:
--   la cuota vale en cualquiera), para detectar a quienes vienen cada vez menos.
-- * Los contactos a socios en riesgo se registran en recordatorios con tipo 'riesgo', así el
--   borrado de datos (Ley 25.326) también los alcanza. Canal 'otro' = en persona o por teléfono.
-- =====================================================================

create or replace function public.frecuencia_socios()
returns table (socio_id uuid, recientes int, previas int, ultimos30 int) language sql stable as $$
  select a.socio_id,
         count(*) filter (where a.fecha >= now() - interval '14 days')::int,
         count(*) filter (where a.fecha < now() - interval '14 days')::int,
         count(*) filter (where a.fecha >= now() - interval '30 days')::int
  from asistencias a
  where a.gym_id = mi_gym() and a.fecha >= now() - interval '56 days'
  group by a.socio_id
$$;
revoke execute on function public.frecuencia_socios() from public, anon;
grant execute on function public.frecuencia_socios() to authenticated, service_role;

alter table public.recordatorios drop constraint recordatorios_tipo_check;
alter table public.recordatorios add constraint recordatorios_tipo_check check (tipo in ('por_vencer', 'vencida', 'riesgo'));
alter table public.recordatorios drop constraint recordatorios_canal_check;
alter table public.recordatorios add constraint recordatorios_canal_check check (canal in ('whatsapp', 'email', 'otro'));

create or replace function public.registrar_contacto_riesgo(p_socio uuid, p_canal text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  if p_canal not in ('whatsapp', 'otro') then raise exception 'TIPO_INVALIDO'; end if;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id and anonimizado_en is null;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  insert into recordatorios (gym_id, socio_id, tipo, canal, usuario_id) values (yo.gym_id, s.id, 'riesgo', p_canal, yo.id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Contactó a un socio en riesgo', s.nombre || ' ' || s.apellido || ' · ' || case p_canal when 'whatsapp' then 'por WhatsApp' else 'en persona o por teléfono' end);
end $$;
revoke execute on function public.registrar_contacto_riesgo(uuid, text) from public, anon;
grant execute on function public.registrar_contacto_riesgo(uuid, text) to authenticated;
