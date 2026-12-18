-- =====================================================================
-- Sin conexión (etapa 3): cobros, ventas y movimientos de caja hechos sin internet.
-- La computadora los guarda y los envía al volver la conexión. Las tres funciones de dinero
-- (cobrar, vender, registrar_movimiento) suman tres parámetros opcionales; sin ellos funcionan igual que antes:
--   * p_cliente_id: id único generado en la computadora. Si el envío se repite, no se cobra dos veces:
--     devuelve lo que ya se había registrado.
--   * p_fecha: hora real de la operación. Los cobros calculan el vencimiento y validan el descuento con
--     esa fecha. No puede ser de hace más de 30 días; si viene del futuro (reloj adelantado) se toma la actual.
--   * p_caja: la caja que estaba abierta al hacerla. Tiene que ser del usuario y seguir abierta.
-- =====================================================================

alter table public.movimientos add column cliente_id uuid;
create unique index movimientos_cliente_id on public.movimientos (gym_id, cliente_id) where cliente_id is not null;
comment on column public.movimientos.cliente_id is 'Id de la operación generado en la computadora (cobros, ventas y movimientos hechos sin conexión). Evita duplicados al reenviar.';

-- Hora de una operación enviada después: null = ahora.
create or replace function public._fecha_operacion(p_fecha timestamptz)
returns timestamptz language plpgsql stable set search_path = public as $$
begin
  if p_fecha is null then return now(); end if;
  if p_fecha < now() - interval '30 days' then raise exception 'FECHA_INVALIDA'; end if;
  return least(p_fecha, now());
end $$;

-- Caja de una operación: la indicada (del usuario y abierta) o, sin indicar, la que tiene abierta ahora.
create or replace function public._caja_operacion(p_usuario uuid, p_caja uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare c cajas;
begin
  if p_caja is null then
    p_caja := _caja_abierta(p_usuario);
    if p_caja is null then raise exception 'SIN_CAJA'; end if;
    return p_caja;
  end if;
  select * into c from cajas where id = p_caja and usuario_id = p_usuario;
  if not found then raise exception 'SIN_CAJA'; end if;
  if c.cierre is not null then raise exception 'CAJA_CERRADA'; end if;
  return c.id;
end $$;

revoke execute on function public._fecha_operacion(timestamptz) from public, anon, authenticated;
revoke execute on function public._caja_operacion(uuid, uuid) from public, anon, authenticated;

-- ---------- Cobrar ----------
drop function public.cobrar(uuid, uuid, numeric, text, uuid);
create function public.cobrar(
  p_socio uuid, p_plan uuid, p_monto numeric, p_medio text, p_descuento uuid default null,
  p_fecha timestamptz default null, p_caja uuid default null, p_cliente_id uuid default null
)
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
  v_fecha timestamptz;
begin
  -- Ya enviado antes: se devuelve lo registrado.
  if p_cliente_id is not null then
    select m.id into v_mov from movimientos m where m.gym_id = yo.gym_id and m.cliente_id = p_cliente_id;
    if found then
      select id, vencimiento_hasta into v_pago, v_venc from pagos where movimiento_id = v_mov;
      return json_build_object('pago_id', v_pago, 'vencimiento_hasta', v_venc, 'repetido', true);
    end if;
  end if;

  v_fecha := _fecha_operacion(p_fecha);
  select * into g from gyms where id = yo.gym_id;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id for update;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  select * into pl from planes where id = p_plan and gym_id = yo.gym_id and activo;
  if not found then raise exception 'PLAN_INEXISTENTE'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'MONTO_INVALIDO'; end if;
  v_caja := _caja_operacion(yo.id, p_caja);

  v_hoy := (v_fecha at time zone g.zona_horaria)::date;
  if p_descuento is not null then
    select * into d from descuentos where id = p_descuento and gym_id = yo.gym_id and activo;
    if not found
       or (d.desde is not null and v_hoy < d.desde) or (d.hasta is not null and v_hoy > d.hasta)
       or (d.planes is not null and not (pl.id = any (d.planes))) then
      raise exception 'DESCUENTO_NO_APLICA';
    end if;
  end if;
  v_venc := calcular_vencimiento(pl.tipo, pl.duracion_dias, g.venc_tipo, g.venc_dias, g.venc_dia, s.vencimiento, v_hoy);

  begin
    insert into movimientos (gym_id, caja_id, tipo, monto, medio, categoria, descripcion, usuario_id, fecha, cliente_id)
    values (yo.gym_id, v_caja, 'ingreso', p_monto, p_medio,
            case when pl.tipo = 'por_clase' then 'clase' else 'cuota' end,
            pl.nombre || ' · ' || s.nombre || ' ' || s.apellido || coalesce(' · ' || d.nombre, ''), yo.id, v_fecha, p_cliente_id)
    returning id into v_mov;
  exception when unique_violation then
    raise exception 'OPERACION_EN_CURSO';
  end;

  insert into pagos (gym_id, socio_id, plan_id, monto, medio, usuario_id, movimiento_id, vencimiento_hasta,
                     snapshot, plan_anterior, vencimiento_anterior, clases_anterior, activo_anterior,
                     descuento_id, descuento_nombre, monto_lista, fecha)
  values (yo.gym_id, s.id, pl.id, p_monto, p_medio, yo.id, v_mov, v_venc,
          true, s.plan_id, s.vencimiento, s.clases_restantes, s.activo,
          d.id, d.nombre, pl.precio, v_fecha)
  returning id into v_pago;

  update socios set
    plan_id = pl.id,
    activo = true,
    vencimiento = case when pl.tipo in ('por_clase', 'paquete') then null else v_venc end,
    clases_restantes = case when pl.tipo = 'paquete' then coalesce(clases_restantes, 0) + pl.cantidad_clases else null end
  where id = s.id;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when pl.tipo = 'por_clase' then 'Cobró clase' else 'Cobró cuota' end,
          s.nombre || ' ' || s.apellido || ' · ' || pl.nombre || ' · $ ' || p_monto::bigint || coalesce(' · ' || d.nombre, '')
          || case when v_fecha < now() - interval '2 minutes' then ' · sin conexión, a las ' || to_char(v_fecha at time zone g.zona_horaria, 'DD/MM HH24:MI') else '' end);

  return json_build_object('pago_id', v_pago, 'vencimiento_hasta', v_venc, 'repetido', false);
end $$;

-- ---------- Vender ----------
drop function public.vender(jsonb, text);
create function public.vender(
  p_items jsonb, p_medio text,
  p_fecha timestamptz default null, p_caja uuid default null, p_cliente_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_caja uuid;
  v_sede uuid;
  v_mov uuid;
  v_fecha timestamptz;
  v_total numeric := 0;
  v_desc text := '';
  it jsonb;
  pr productos;
  v_cant int;
  v_stock int;
begin
  if p_cliente_id is not null then
    select id into v_mov from movimientos where gym_id = yo.gym_id and cliente_id = p_cliente_id;
    if found then return v_mov; end if;
  end if;

  v_fecha := _fecha_operacion(p_fecha);
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'SIN_ITEMS'; end if;
  v_caja := _caja_operacion(yo.id, p_caja);
  select sede_id into v_sede from cajas where id = v_caja; -- se vende del stock de la sede de la caja

  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::int;
    if v_cant is null or v_cant <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
    select * into pr from productos where id = (it ->> 'productoId')::uuid and gym_id = yo.gym_id and activo;
    if not found then raise exception 'PRODUCTO_INEXISTENTE'; end if;
    select stock into v_stock from stock_sedes where producto_id = pr.id and sede_id = v_sede for update;
    if coalesce(v_stock, 0) < v_cant then raise exception 'SIN_STOCK' using detail = pr.nombre; end if;
    update stock_sedes set stock = stock - v_cant where producto_id = pr.id and sede_id = v_sede;
    v_total := v_total + pr.precio * v_cant;
    v_desc := v_desc || case when v_desc = '' then '' else ', ' end || case when v_cant > 1 then v_cant || ' × ' else '' end || pr.nombre;
  end loop;

  begin
    insert into movimientos (gym_id, caja_id, sede_id, tipo, monto, medio, categoria, descripcion, usuario_id, fecha, cliente_id)
    values (yo.gym_id, v_caja, v_sede, 'ingreso', v_total, p_medio, 'venta_producto', v_desc, yo.id, v_fecha, p_cliente_id)
    returning id into v_mov;
  exception when unique_violation then
    raise exception 'OPERACION_EN_CURSO';
  end;

  insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota, movimiento_id)
  select yo.gym_id, v_sede, (x ->> 'productoId')::uuid, 'venta', -((x ->> 'cantidad')::int), yo.id, '', v_mov
  from jsonb_array_elements(p_items) x;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Vendió productos', v_desc || ' · $ ' || v_total::bigint
          || case when v_fecha < now() - interval '2 minutes' then ' · sin conexión' else '' end);
  return v_mov;
end $$;

-- ---------- Movimiento de caja (ingreso o egreso a mano) ----------
drop function public.registrar_movimiento(text, text, numeric, text, text, boolean);
create function public.registrar_movimiento(
  p_tipo text, p_categoria text, p_monto numeric, p_medio text, p_descripcion text, p_sin_caja boolean default false,
  p_fecha timestamptz default null, p_caja uuid default null, p_cliente_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_caja uuid;
  v_id uuid;
  v_fecha timestamptz;
begin
  if p_cliente_id is not null then
    select id into v_id from movimientos where gym_id = yo.gym_id and cliente_id = p_cliente_id;
    if found then return v_id; end if;
  end if;

  v_fecha := _fecha_operacion(p_fecha);
  if p_categoria in ('cuota', 'clase', 'venta_producto') then raise exception 'CATEGORIA_INVALIDA'; end if;
  if p_sin_caja then
    if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  else
    v_caja := _caja_operacion(yo.id, p_caja);
  end if;

  begin
    insert into movimientos (gym_id, caja_id, tipo, monto, medio, categoria, descripcion, usuario_id, fecha, cliente_id)
    values (yo.gym_id, v_caja, p_tipo, p_monto, p_medio, p_categoria, trim(p_descripcion), yo.id, v_fecha, p_cliente_id)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'OPERACION_EN_CURSO';
  end;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when p_tipo = 'ingreso' then 'Registró ingreso' else 'Registró egreso' end,
          trim(p_descripcion) || ' · $ ' || p_monto::bigint
          || case when v_fecha < now() - interval '2 minutes' then ' · sin conexión' else '' end);
  return v_id;
end $$;

-- Las funciones de dinero: solo usuarios con sesión (igual que antes).
revoke execute on function public.cobrar(uuid, uuid, numeric, text, uuid, timestamptz, uuid, uuid) from public, anon;
revoke execute on function public.vender(jsonb, text, timestamptz, uuid, uuid) from public, anon;
revoke execute on function public.registrar_movimiento(text, text, numeric, text, text, boolean, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.cobrar(uuid, uuid, numeric, text, uuid, timestamptz, uuid, uuid) to authenticated;
grant execute on function public.vender(jsonb, text, timestamptz, uuid, uuid) to authenticated;
grant execute on function public.registrar_movimiento(text, text, numeric, text, text, boolean, timestamptz, uuid, uuid) to authenticated;
