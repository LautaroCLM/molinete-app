-- =====================================================================
-- Cobro con link de Mercado Pago.
-- * mp_cuentas: la cuenta de Mercado Pago de cada gimnasio (conectada por OAuth). Tokens cifrados por el
--   servidor; sin políticas: solo la lee el servidor con la clave secreta.
-- * pagos_online: cada link generado (por recepción o por el socio desde su app) y su estado.
-- * acreditar_pago_online: cuando Mercado Pago confirma el pago (el servidor lo consulta a la API de MP),
--   acredita la cuota igual que un cobro en recepción, una sola vez. Solo la llama el servidor.
-- =====================================================================

create table public.mp_cuentas (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  mp_user_id text not null,
  token_cifrado text not null,
  refresh_cifrado text not null,
  expira_en timestamptz not null,
  conectado_por uuid references public.perfiles (id),
  conectado_en timestamptz not null default now()
);
alter table public.mp_cuentas enable row level security;

-- El personal puede saber si su gimnasio tiene Mercado Pago conectado (sin ver los tokens).
create or replace function public.mp_conectado()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('conectado', c.gym_id is not null, 'desde', c.conectado_en)
  from (select 1) x left join mp_cuentas c on c.gym_id = mi_gym()
$$;
revoke execute on function public.mp_conectado() from public, anon;
grant execute on function public.mp_conectado() to authenticated;

create table public.pagos_online (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  socio_id uuid not null references public.socios (id) on delete cascade,
  plan_id uuid not null references public.planes (id),
  monto numeric(12, 2) not null check (monto > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado', 'vencido')),
  origen text not null check (origen in ('personal', 'socio')),
  preference_id text,
  link text,
  mp_payment_id text unique,
  creado_por uuid references public.perfiles (id),
  created_at timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '48 hours',
  acreditado_en timestamptz,
  pago_id uuid references public.pagos (id)
);
create index on public.pagos_online (gym_id, created_at desc);
create index on public.pagos_online (socio_id, estado);
alter table public.pagos_online enable row level security;
create policy pagos_online_select on public.pagos_online for select using (gym_id = mi_gym());

-- Datos para armar el link. Reusa un link pendiente y vigente del mismo socio y plan (no duplica).
create or replace function public._pago_online_nuevo(p_gym uuid, p_socio uuid, p_plan uuid, p_origen text, p_usuario uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  s socios;
  pl planes;
  g gyms;
  po pagos_online;
begin
  select * into g from gyms where id = p_gym;
  select * into s from socios where id = p_socio and gym_id = p_gym;
  if not found or s.anonimizado_en is not null then raise exception 'SOCIO_INEXISTENTE'; end if;
  select * into pl from planes where id = p_plan and gym_id = p_gym and activo;
  if not found then raise exception 'PLAN_INEXISTENTE'; end if;
  if pl.precio <= 0 then raise exception 'PAGO_ONLINE_INVALIDO' using detail = 'El plan no tiene precio.'; end if;
  if not exists (select 1 from mp_cuentas where gym_id = p_gym) then
    raise exception 'MP_SIN_CONECTAR' using detail = 'El gimnasio todavía no conectó Mercado Pago.';
  end if;

  update pagos_online set estado = 'vencido' where socio_id = s.id and estado = 'pendiente' and vence_en < now();
  select * into po from pagos_online
  where socio_id = s.id and plan_id = pl.id and estado = 'pendiente' and monto = pl.precio and link is not null and vence_en > now() + interval '1 hour'
  order by created_at desc limit 1;
  if not found then
    insert into pagos_online (gym_id, socio_id, plan_id, monto, origen, creado_por)
    values (p_gym, s.id, pl.id, pl.precio, p_origen, p_usuario) returning * into po;
  end if;
  return json_build_object(
    'id', po.id, 'link', po.link, 'monto', po.monto, 'vence_en', po.vence_en,
    'titulo', pl.nombre || ' · ' || g.nombre, 'socio', s.nombre || ' ' || s.apellido, 'email', nullif(s.email, ''), 'telefono', s.telefono
  );
end $$;

-- Recepción o el dueño generan el link para un socio.
create or replace function public.crear_pago_online(p_socio uuid, p_plan uuid)
returns json language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol not in ('dueno', 'recepcionista') then raise exception 'SIN_PERMISO'; end if;
  return _pago_online_nuevo(yo.gym_id, p_socio, p_plan, 'personal', yo.id);
end $$;

-- El socio paga su plan actual desde la app (token + celular + PIN).
create or replace function public.qr_pago_online(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_plan uuid;
  v_msg text;
  v_det text;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  select plan_id into v_plan from socios where id = (v ->> 'socio_id')::uuid;
  if v_plan is null then return json_build_object('ok', false, 'error', 'SIN_PLAN'); end if;
  begin
    return json_build_object('ok', true, 'pago', _pago_online_nuevo((v ->> 'gym_id')::uuid, (v ->> 'socio_id')::uuid, v_plan, 'socio', null));
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail;
    return json_build_object('ok', false, 'error', v_msg, 'detalle', nullif(v_det, ''));
  end;
end $$;

-- El servidor guarda el link que devolvió Mercado Pago (solo con la clave secreta).
create or replace function public.guardar_link_pago_online(p_id uuid, p_preference text, p_link text)
returns void language sql security definer set search_path = public as $$
  update pagos_online set preference_id = p_preference, link = p_link where id = p_id and estado = 'pendiente'
$$;

-- Acredita un pago aprobado por Mercado Pago (una sola vez). Mismo efecto que cobrar en recepción, sin caja.
create or replace function public.acreditar_pago_online(p_id uuid, p_mp_payment_id text, p_monto numeric)
returns text language plpgsql security definer set search_path = public as $$
declare
  po pagos_online;
  g gyms;
  s socios;
  pl planes;
  v_usuario uuid;
  v_mov uuid;
  v_pago uuid;
  v_venc date;
  v_hoy date;
begin
  select * into po from pagos_online where id = p_id for update;
  if not found then return 'INEXISTENTE'; end if;
  if po.estado = 'aprobado' then return 'YA_ACREDITADO'; end if;
  if p_monto is null or p_monto < po.monto then
    raise exception 'MONTO_DISTINTO' using detail = format('Mercado Pago informó $ %s y el link era por $ %s.', p_monto, po.monto);
  end if;

  select * into g from gyms where id = po.gym_id;
  select * into s from socios where id = po.socio_id for update;
  select * into pl from planes where id = po.plan_id;
  v_usuario := coalesce(po.creado_por, (select id from perfiles where gym_id = po.gym_id and rol = 'dueno' and activo order by created_at limit 1));
  v_hoy := (now() at time zone g.zona_horaria)::date;
  v_venc := calcular_vencimiento(pl.tipo, pl.duracion_dias, g.venc_tipo, g.venc_dias, g.venc_dia, s.vencimiento, v_hoy);

  insert into movimientos (gym_id, caja_id, tipo, monto, medio, categoria, descripcion, usuario_id)
  values (po.gym_id, null, 'ingreso', po.monto, 'mercado_pago', case when pl.tipo = 'por_clase' then 'clase' else 'cuota' end,
          pl.nombre || ' · ' || s.nombre || ' ' || s.apellido || ' (online)', v_usuario)
  returning id into v_mov;

  insert into pagos (gym_id, socio_id, plan_id, monto, medio, usuario_id, movimiento_id, vencimiento_hasta,
                     snapshot, plan_anterior, vencimiento_anterior, clases_anterior, activo_anterior)
  values (po.gym_id, s.id, pl.id, po.monto, 'mercado_pago', v_usuario, v_mov, v_venc,
          true, s.plan_id, s.vencimiento, s.clases_restantes, s.activo)
  returning id into v_pago;

  update socios set
    plan_id = pl.id,
    activo = true,
    vencimiento = case when pl.tipo in ('por_clase', 'paquete') then null else v_venc end,
    clases_restantes = case when pl.tipo = 'paquete' then coalesce(clases_restantes, 0) + pl.cantidad_clases else null end
  where id = s.id;

  update pagos_online set estado = 'aprobado', mp_payment_id = p_mp_payment_id, acreditado_en = now(), pago_id = v_pago where id = po.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (po.gym_id, null, 'Cobró cuota online (Mercado Pago)', s.nombre || ' ' || s.apellido || ' · ' || pl.nombre || ' · $ ' || po.monto::bigint);
  return 'ACREDITADO';
end $$;

create or replace function public.rechazar_pago_online(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update pagos_online set estado = 'rechazado' where id = p_id and estado = 'pendiente'
$$;

revoke execute on function public._pago_online_nuevo(uuid, uuid, uuid, text, uuid), public.guardar_link_pago_online(uuid, text, text),
  public.acreditar_pago_online(uuid, text, numeric), public.rechazar_pago_online(uuid) from public, anon, authenticated;
grant execute on function public.guardar_link_pago_online(uuid, text, text), public.acreditar_pago_online(uuid, text, numeric),
  public.rechazar_pago_online(uuid) to service_role;
revoke execute on function public.crear_pago_online(uuid, uuid) from public, anon;
grant execute on function public.crear_pago_online(uuid, uuid) to authenticated;
revoke execute on function public.qr_pago_online(text, uuid, text) from public;
grant execute on function public.qr_pago_online(text, uuid, text) to anon, authenticated;
