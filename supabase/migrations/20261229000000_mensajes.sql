-- Mensajes del gimnasio a sus socios ("cerramos el feriado", "nueva clase de funcional").
-- Los escribe el dueño; quedan en la app del socio (Novedades) y, si se elige, salen por notificación y email.
-- Los destinatarios se fijan al enviar: el socio que se suma después no ve los mensajes anteriores.

create table public.mensajes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 80),
  cuerpo text not null check (char_length(btrim(cuerpo)) between 1 and 1000),
  -- A quiénes: activos, al_dia (o por vencer, o por clase), vencidos (o en gracia), plan.
  publico text not null check (publico in ('activos', 'al_dia', 'vencidos', 'plan')),
  plan_id uuid references public.planes (id) on delete set null,
  por_push boolean not null default false,
  por_email boolean not null default false,
  destinatarios int not null default 0,
  enviados_push int not null default 0,
  enviados_email int not null default 0,
  usuario_id uuid not null references public.perfiles (id),
  fecha timestamptz not null default now()
);
create index on public.mensajes (gym_id, fecha desc);

create table public.mensajes_destinatarios (
  mensaje_id uuid not null references public.mensajes (id) on delete cascade,
  socio_id uuid not null references public.socios (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  -- Email por mandar (lo manda el servidor al enviar; si se corta, la tarea diaria lo completa).
  email_pendiente boolean not null default false,
  email_enviado_en timestamptz,
  primary key (mensaje_id, socio_id)
);
create index on public.mensajes_destinatarios (socio_id);
create index on public.mensajes_destinatarios (gym_id) where email_pendiente;

alter table public.mensajes enable row level security;
alter table public.mensajes_destinatarios enable row level security;
-- Lectura para el personal del gimnasio; escritura solo con enviar_mensaje. Borrar: el dueño.
create policy mensajes_select on public.mensajes for select using (gym_id = (select mi_gym()));
create policy mensajes_delete on public.mensajes for delete using (gym_id = (select mi_gym()) and (select es_dueno()));
create policy mensajes_destinatarios_select on public.mensajes_destinatarios for select using (gym_id = (select mi_gym()));

/**
 * Crea el mensaje y sus destinatarios en un paso. El servidor elige a los socios según el público
 * (el estado de la cuota se calcula en la app); acá se valida que sean del gimnasio y estén activos.
 * Por email: solo quienes tienen email y no se dieron de baja de los avisos, hasta 300 por mensaje.
 * Límite: 5 mensajes por día por gimnasio.
 */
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
     or p_publico not in ('activos', 'al_dia', 'vencidos', 'plan')
     or (p_publico = 'plan') <> (p_plan is not null) then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Revisá el título, el texto y a quiénes va.';
  end if;
  if p_plan is not null and not exists (select 1 from planes where id = p_plan and gym_id = yo.gym_id) then
    raise exception 'MENSAJE_INVALIDO' using detail = 'Ese plan no existe.';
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

-- App del socio: sus mensajes de los últimos 60 días (los más nuevos primero).
create or replace function public.qr_mensajes(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  return json_build_object('ok', true, 'mensajes', coalesce((
    select json_agg(json_build_object('id', m.id, 'titulo', m.titulo, 'cuerpo', m.cuerpo, 'fecha', m.fecha) order by m.fecha desc)
    from (
      select m.* from mensajes m join mensajes_destinatarios d on d.mensaje_id = m.id
      where d.socio_id = (v ->> 'socio_id')::uuid and m.fecha > now() - interval '60 days'
      order by m.fecha desc limit 20
    ) m
  ), '[]'::json));
end $$;
revoke execute on function public.qr_mensajes(text, uuid, text) from public;
grant execute on function public.qr_mensajes(text, uuid, text) to anon, authenticated;

-- Al borrar los datos del socio (Ley 25.326) deja de figurar como destinatario.
create or replace function public._borrar_mensajes_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then
    delete from mensajes_destinatarios where socio_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public._borrar_mensajes_anonimizado() from public, anon, authenticated;
create trigger borrar_mensajes_anonimizado after update of anonimizado_en on public.socios
  for each row execute function public._borrar_mensajes_anonimizado();
