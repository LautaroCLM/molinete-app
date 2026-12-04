-- =====================================================================
-- Descuentos y promociones.
-- * descuentos: los define el dueño (porcentaje o monto fijo), para todos los planes o algunos,
--   con vigencia opcional (promos de temporada). Recepción los aplica al cobrar.
-- * socios.descuento_id: descuento fijo del socio (estudiante, pareja…), se propone solo al cobrar.
-- * pagos guarda el descuento aplicado y el precio de lista, para saber cuánto se descontó.
-- =====================================================================

create table public.descuentos (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  tipo text not null check (tipo in ('porcentaje', 'monto')),
  valor numeric(12, 2) not null check (valor > 0 and (tipo <> 'porcentaje' or valor <= 100)),
  planes uuid[],            -- null = todos los planes
  desde date,
  hasta date,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  check (desde is null or hasta is null or desde <= hasta)
);
create index on public.descuentos (gym_id);
alter table public.descuentos enable row level security;
create policy descuentos_select on public.descuentos for select using (gym_id = mi_gym());
create policy descuentos_insert on public.descuentos for insert with check (gym_id = mi_gym() and es_dueno());
create policy descuentos_update on public.descuentos for update using (gym_id = mi_gym() and es_dueno()) with check (gym_id = mi_gym());

alter table public.socios add column descuento_id uuid references public.descuentos (id) on delete set null;

-- El descuento fijo de un socio tiene que ser de su mismo gimnasio.
create or replace function public._descuento_mismo_gym()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.descuento_id is not null and not exists (select 1 from descuentos d where d.id = new.descuento_id and d.gym_id = new.gym_id) then
    raise exception 'DESCUENTO_INEXISTENTE';
  end if;
  return new;
end $$;
revoke execute on function public._descuento_mismo_gym() from public, anon, authenticated;
create trigger descuento_mismo_gym before insert or update of descuento_id on public.socios
  for each row execute function public._descuento_mismo_gym();

alter table public.pagos
  add column descuento_id uuid references public.descuentos (id) on delete set null,
  add column descuento_nombre text,
  add column monto_lista numeric(12, 2);

-- Mismo cobro de siempre, con un descuento opcional (el monto lo sigue mandando recepción).
drop function public.cobrar(uuid, uuid, numeric, text);
create function public.cobrar(p_socio uuid, p_plan uuid, p_monto numeric, p_medio text, p_descuento uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  g gyms;
  s socios;
  pl planes;
  d descuentos;
  v_caja uuid;
  v_mov uuid;
  v_pago uuid;
  v_venc date;
  v_hoy date;
begin
  select * into g from gyms where id = yo.gym_id;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id for update;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  select * into pl from planes where id = p_plan and gym_id = yo.gym_id and activo;
  if not found then raise exception 'PLAN_INEXISTENTE'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'MONTO_INVALIDO'; end if;
  v_caja := _caja_abierta(yo.id);
  if v_caja is null then raise exception 'SIN_CAJA'; end if;

  v_hoy := (now() at time zone g.zona_horaria)::date;
  if p_descuento is not null then
    select * into d from descuentos where id = p_descuento and gym_id = yo.gym_id and activo;
    if not found
       or (d.desde is not null and v_hoy < d.desde) or (d.hasta is not null and v_hoy > d.hasta)
       or (d.planes is not null and not (pl.id = any (d.planes))) then
      raise exception 'DESCUENTO_NO_APLICA';
    end if;
  end if;
  v_venc := calcular_vencimiento(pl.tipo, pl.duracion_dias, g.venc_tipo, g.venc_dias, g.venc_dia, s.vencimiento, v_hoy);

  insert into movimientos (gym_id, caja_id, tipo, monto, medio, categoria, descripcion, usuario_id)
  values (yo.gym_id, v_caja, 'ingreso', p_monto, p_medio,
          case when pl.tipo = 'por_clase' then 'clase' else 'cuota' end,
          pl.nombre || ' · ' || s.nombre || ' ' || s.apellido || coalesce(' · ' || d.nombre, ''), yo.id)
  returning id into v_mov;

  insert into pagos (gym_id, socio_id, plan_id, monto, medio, usuario_id, movimiento_id, vencimiento_hasta,
                     snapshot, plan_anterior, vencimiento_anterior, clases_anterior, activo_anterior,
                     descuento_id, descuento_nombre, monto_lista)
  values (yo.gym_id, s.id, pl.id, p_monto, p_medio, yo.id, v_mov, v_venc,
          true, s.plan_id, s.vencimiento, s.clases_restantes, s.activo,
          d.id, d.nombre, pl.precio)
  returning id into v_pago;

  update socios set
    plan_id = pl.id,
    activo = true,
    vencimiento = case when pl.tipo in ('por_clase', 'paquete') then null else v_venc end,
    clases_restantes = case when pl.tipo = 'paquete' then coalesce(clases_restantes, 0) + pl.cantidad_clases else null end
  where id = s.id;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when pl.tipo = 'por_clase' then 'Cobró clase' else 'Cobró cuota' end,
          s.nombre || ' ' || s.apellido || ' · ' || pl.nombre || ' · $ ' || p_monto::bigint || coalesce(' · ' || d.nombre, ''));

  return json_build_object('pago_id', v_pago, 'vencimiento_hasta', v_venc);
end $$;
revoke execute on function public.cobrar(uuid, uuid, numeric, text, uuid) from public, anon;
grant execute on function public.cobrar(uuid, uuid, numeric, text, uuid) to authenticated, service_role;
