-- Acciones masivas en Socios: elegir varios socios y cambiarles el plan, darlos de baja o reactivarlos,
-- y mandarles un mensaje solo a ellos (público "elegidos").

alter table public.mensajes drop constraint mensajes_publico_check;
alter table public.mensajes add constraint mensajes_publico_check check (publico in ('activos', 'al_dia', 'vencidos', 'plan', 'elegidos'));

create or replace function public.enviar_mensaje(
  p_titulo text, p_cuerpo text, p_publico text, p_plan uuid, p_push boolean, p_email boolean, p_socios uuid[]
) returns json language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_id uuid;
  v_dest int;
  v_email int;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if char_length(btrim(coalesce(p_titulo, ''))) not between 1 and 80
     or char_length(btrim(coalesce(p_cuerpo, ''))) not between 1 and 1000
     or p_publico not in ('activos', 'al_dia', 'vencidos', 'plan', 'elegidos')
     or (p_publico = 'plan') <> (p_plan is not null) then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Revisá el título, el texto y a quiénes va.';
  end if;
  if p_plan is not null and not exists (select 1 from planes where id = p_plan and gym_id = yo.gym_id) then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Ese plan no existe.';
  end if;
  if p_publico = 'elegidos' and coalesce(cardinality(p_socios), 0) > 2000 then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Elegí hasta 2000 socios.';
  end if;
  if (select count(*) from mensajes where gym_id = yo.gym_id and fecha > now() - interval '1 day') >= 5 then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Ya mandaste 5 mensajes en las últimas 24 horas. Probá más tarde.';
  end if;

  insert into mensajes (gym_id, titulo, cuerpo, publico, plan_id, por_push, por_email, usuario_id)
  values (yo.gym_id, btrim(p_titulo), btrim(p_cuerpo), p_publico, p_plan, coalesce(p_push, false), coalesce(p_email, false), yo.id)
  returning id into v_id;

  with elegidos as (
    select s.id, s.apellido, s.nombre,
           coalesce(p_email, false) and s.avisos_email and s.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' as con_email
    from socios s
    where s.id = any (coalesce(p_socios, '{}')) and s.gym_id = yo.gym_id and s.activo and s.anonimizado_en is null
  )
  insert into mensajes_destinatarios (mensaje_id, socio_id, gym_id, email_pendiente)
  select v_id, e.id, yo.gym_id, e.con_email and row_number() over (partition by e.con_email order by e.apellido, e.nombre) <= 300
  from elegidos e;
  get diagnostics v_dest = row_count;
  if v_dest = 0 then
    raise exception 'MENSAJE_INVALIDO' using detail = 'No hay socios para ese público.';
  end if;
  select count(*) into v_email from mensajes_destinatarios where mensaje_id = v_id and email_pendiente;
  update mensajes set destinatarios = v_dest where id = v_id;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Mandó un mensaje a los socios', btrim(p_titulo) || ' · ' || v_dest || ' socios');
  return json_build_object('id', v_id, 'destinatarios', v_dest, 'emails', v_email);
end $$;
revoke execute on function public.enviar_mensaje(text, text, text, uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.enviar_mensaje(text, text, text, uuid, boolean, boolean, uuid[]) to authenticated;

-- Hasta 500 socios por vez, todos del gimnasio. Cambiar plan no toca el vencimiento (igual que editar al socio).
create or replace function public.socios_masivo(p_socios uuid[], p_accion text, p_plan uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_n int;
  v_plan text;
begin
  perform _exigir_permiso('socios');
  if p_accion not in ('plan', 'baja', 'alta') or coalesce(cardinality(p_socios), 0) not between 1 and 500
     or (p_accion = 'plan') <> (p_plan is not null) then
    raise exception 'MASIVO_INVALIDO';
  end if;
  if p_accion = 'plan' then
    select nombre into v_plan from planes where id = p_plan and gym_id = yo.gym_id and activo;
    if v_plan is null then raise exception 'MASIVO_INVALIDO'; end if;
  end if;

  update socios s set
    plan_id = case when p_accion = 'plan' then p_plan else s.plan_id end,
    activo = case p_accion when 'baja' then false when 'alta' then true else s.activo end
  where s.id = any (p_socios) and s.gym_id = yo.gym_id and s.anonimizado_en is null
    and (p_accion <> 'plan' or s.plan_id is distinct from p_plan)
    and (p_accion <> 'baja' or s.activo) and (p_accion <> 'alta' or not s.activo);
  get diagnostics v_n = row_count;

  if v_n > 0 then
    insert into auditoria (gym_id, usuario_id, accion, detalle)
    values (yo.gym_id, yo.id,
            case p_accion when 'plan' then 'Cambió el plan de varios socios' when 'baja' then 'Dio de baja a varios socios' else 'Reactivó a varios socios' end,
            v_n || ' socios' || coalesce(' · ' || v_plan, ''));
  end if;
  return v_n;
end $$;
revoke execute on function public.socios_masivo(uuid[], text, uuid) from public, anon;
grant execute on function public.socios_masivo(uuid[], text, uuid) to authenticated;
