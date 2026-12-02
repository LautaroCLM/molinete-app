-- =====================================================================
-- Aumento masivo de precios (solo el dueño): un porcentaje sobre los planes y las categorías de
-- productos elegidas, con redondeo, ahora o desde una fecha. Los programados se aplican solos el
-- primer uso del sistema de ese día (panel o app del socio), en la zona horaria del gimnasio.
-- =====================================================================

create table public.aumentos_precios (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  porcentaje numeric(6, 2) not null check (porcentaje between -50 and 200 and porcentaje <> 0),
  redondeo int not null check (redondeo in (1, 10, 50, 100, 500, 1000)),
  planes uuid[] not null default '{}',
  categorias text[] not null default '{}',
  aplicar_desde date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aplicado', 'cancelado')),
  resumen text,
  creado_por uuid references public.perfiles (id),
  created_at timestamptz not null default now(),
  aplicado_en timestamptz,
  check (cardinality(planes) > 0 or cardinality(categorias) > 0)
);
create index on public.aumentos_precios (gym_id, estado, aplicar_desde);
alter table public.aumentos_precios enable row level security;
create policy aumentos_precios_select on public.aumentos_precios for select using (gym_id = mi_gym() and es_dueno());

-- Precio nuevo: porcentaje y redondeo al múltiplo más cercano (nunca menos que el redondeo).
create or replace function public._precio_aumentado(p_precio numeric, p_porcentaje numeric, p_redondeo int)
returns numeric language sql immutable set search_path = public as $$
  select greatest(p_redondeo, round(p_precio * (1 + p_porcentaje / 100) / p_redondeo) * p_redondeo)::numeric(12, 2)
$$;

-- Aplica los aumentos pendientes que ya llegaron a su fecha. Devuelve cuántos aplicó.
create or replace function public._aplicar_aumentos(p_gym uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  hoy date := (now() at time zone coalesce((select zona_horaria from gyms where id = p_gym), 'America/Argentina/Buenos_Aires'))::date;
  a aumentos_precios;
  n int := 0;
  v_planes int;
  v_productos int;
begin
  for a in
    select * from aumentos_precios where gym_id = p_gym and estado = 'pendiente' and aplicar_desde <= hoy
    order by aplicar_desde, created_at for update skip locked
  loop
    update planes set precio = _precio_aumentado(precio, a.porcentaje, a.redondeo)
    where gym_id = p_gym and id = any (a.planes) and precio > 0;
    get diagnostics v_planes = row_count;
    update productos set precio = _precio_aumentado(precio, a.porcentaje, a.redondeo)
    where gym_id = p_gym and activo and categoria = any (a.categorias);
    get diagnostics v_productos = row_count;
    update aumentos_precios set estado = 'aplicado', aplicado_en = now(),
      resumen = v_planes || ' planes y ' || v_productos || ' productos'
    where id = a.id;
    insert into auditoria (gym_id, usuario_id, accion, detalle)
    values (p_gym, a.creado_por, 'Aplicó un aumento de precios',
            case when a.porcentaje > 0 then '+' else '' end || a.porcentaje || '% · ' || v_planes || ' planes y ' || v_productos || ' productos');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public._aplicar_aumentos(uuid) from public, anon, authenticated;

-- El panel lo llama al cargar: pone al día los precios del gimnasio si hay algo programado para hoy.
create or replace function public.aplicar_aumentos_pendientes()
returns int language plpgsql security definer set search_path = public as $$
declare v_gym uuid := mi_gym();
begin
  if v_gym is null then return 0; end if;
  if not exists (select 1 from aumentos_precios where gym_id = v_gym and estado = 'pendiente' and aplicar_desde <= current_date + 1) then return 0; end if;
  return _aplicar_aumentos(v_gym);
end $$;
revoke execute on function public.aplicar_aumentos_pendientes() from public, anon;
grant execute on function public.aplicar_aumentos_pendientes() to authenticated;

create or replace function public.programar_aumento(p_porcentaje numeric, p_redondeo int, p_planes uuid[], p_categorias text[], p_desde date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  hoy date := (now() at time zone coalesce((select zona_horaria from gyms where id = yo.gym_id), 'America/Argentina/Buenos_Aires'))::date;
  v_id uuid;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if p_porcentaje is null or p_porcentaje = 0 or p_porcentaje not between -50 and 200 then
    raise exception 'AUMENTO_INVALIDO' using detail = 'El porcentaje tiene que estar entre -50 % y 200 %.';
  end if;
  if p_desde is null or p_desde < hoy or p_desde > hoy + 365 then
    raise exception 'AUMENTO_INVALIDO' using detail = 'La fecha tiene que ser de hoy en adelante (hasta un año).';
  end if;
  if coalesce(cardinality(p_planes), 0) + coalesce(cardinality(p_categorias), 0) = 0 then
    raise exception 'AUMENTO_INVALIDO' using detail = 'Elegí al menos un plan o una categoría de productos.';
  end if;
  if exists (select 1 from unnest(coalesce(p_planes, '{}')) x where not exists (select 1 from planes where id = x and gym_id = yo.gym_id)) then
    raise exception 'AUMENTO_INVALIDO' using detail = 'Hay un plan que no es de este gimnasio.';
  end if;
  if exists (select 1 from unnest(coalesce(p_categorias, '{}')) c where c not in ('bebidas', 'suplementos', 'snacks', 'merchandising', 'accesorios')) then
    raise exception 'AUMENTO_INVALIDO' using detail = 'Hay una categoría de productos que no existe.';
  end if;

  insert into aumentos_precios (gym_id, porcentaje, redondeo, planes, categorias, aplicar_desde, creado_por)
  values (yo.gym_id, p_porcentaje, p_redondeo, coalesce(p_planes, '{}'), coalesce(p_categorias, '{}'), p_desde, yo.id)
  returning id into v_id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when p_desde = hoy then 'Aumentó los precios' else 'Programó un aumento de precios' end,
          case when p_porcentaje > 0 then '+' else '' end || p_porcentaje || '% desde el ' || to_char(p_desde, 'DD/MM/YYYY'));
  if p_desde = hoy then perform _aplicar_aumentos(yo.gym_id); end if;
  return v_id;
end $$;
revoke execute on function public.programar_aumento(numeric, int, uuid[], text[], date) from public, anon;
grant execute on function public.programar_aumento(numeric, int, uuid[], text[], date) to authenticated;

create or replace function public.cancelar_aumento(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  update aumentos_precios set estado = 'cancelado' where id = p_id and gym_id = yo.gym_id and estado = 'pendiente';
  if not found then raise exception 'AUMENTO_INEXISTENTE'; end if;
  insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Canceló un aumento de precios programado', '');
end $$;
revoke execute on function public.cancelar_aumento(uuid) from public, anon;
grant execute on function public.cancelar_aumento(uuid) to authenticated;

-- La app del socio muestra precios de productos: también los pone al día antes de mostrarlos.
create or replace function public.qr_productos(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  perform _aplicar_aumentos((v ->> 'gym_id')::uuid);
  return json_build_object('ok', true, 'productos', coalesce((
    select json_agg(json_build_object('nombre', p.nombre, 'categoria', p.categoria, 'precio', p.precio, 'ubicacion', p.ubicacion)
                    order by p.categoria, p.nombre)
    from productos p
    where p.gym_id = (v ->> 'gym_id')::uuid and p.activo and p.visible_socios
  ), '[]'::json));
end $$;
