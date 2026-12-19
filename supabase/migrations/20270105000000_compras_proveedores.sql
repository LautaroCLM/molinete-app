-- Compras a proveedores (solo el dueño: llevan costos).
-- Una compra suma stock en la sede elegida, actualiza el costo de cada producto al de la compra y, si se paga,
-- registra el egreso "Compra de mercadería" (en la caja abierta o por fuera de la caja). Anularla deshace todo eso.

-- ---------- Proveedores ----------
create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  nombre text not null,
  telefono text not null default '',
  email text not null default '',
  cuit text not null default '',
  notas text not null default '',
  activo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index proveedores_nombre_unico on public.proveedores (gym_id, lower(trim(nombre)));
alter table public.proveedores enable row level security;
create policy proveedores_select on public.proveedores for select using (gym_id = (select mi_gym()) and (select es_dueno()));
revoke insert, update, delete on public.proveedores from anon, authenticated;

-- ---------- Compras ----------
create table public.compras (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  sede_id uuid not null references public.sedes(id),
  proveedor_id uuid references public.proveedores(id),
  fecha timestamptz not null default now(),
  total numeric(12,2) not null check (total >= 0),
  -- caja: egreso en la caja abierta; sin_caja: egreso por fuera de la caja; ninguno: no se registra el pago.
  pago text not null check (pago in ('caja', 'sin_caja', 'ninguno')),
  movimiento_id uuid references public.movimientos(id),
  nota text not null default '',
  usuario_id uuid not null references public.perfiles(id),
  anulada_at timestamptz,
  anulada_por uuid references public.perfiles(id),
  motivo_anulacion text
);
create index compras_gym_fecha on public.compras (gym_id, fecha desc);
create index compras_proveedor on public.compras (proveedor_id);
alter table public.compras enable row level security;
create policy compras_select on public.compras for select using (gym_id = (select mi_gym()) and (select es_dueno()));
revoke insert, update, delete on public.compras from anon, authenticated;

create table public.compras_items (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null references public.compras(id) on delete cascade,
  gym_id uuid not null references public.gyms(id) on delete cascade,
  producto_id uuid not null references public.productos(id) on delete cascade,
  cantidad integer not null check (cantidad > 0),
  costo numeric(12,2) not null check (costo >= 0),
  -- Costo del producto antes de esta compra (para volver a él si se anula).
  costo_anterior numeric(12,2) not null default 0
);
create index compras_items_compra on public.compras_items (compra_id);
create index compras_items_producto on public.compras_items (producto_id);
alter table public.compras_items enable row level security;
create policy compras_items_select on public.compras_items for select using (gym_id = (select mi_gym()) and (select es_dueno()));
revoke insert, update, delete on public.compras_items from anon, authenticated;

alter table public.movimientos_stock add column compra_id uuid references public.compras(id);
create index movimientos_stock_compra on public.movimientos_stock (compra_id) where compra_id is not null;

-- ---------- guardar_proveedor ----------
create or replace function public.guardar_proveedor(p_id uuid, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_nombre text := trim(coalesce(p_datos ->> 'nombre', ''));
  v_tel text := trim(coalesce(p_datos ->> 'telefono', ''));
  v_email text := lower(trim(coalesce(p_datos ->> 'email', '')));
  v_cuit text := trim(coalesce(p_datos ->> 'cuit', ''));
  v_notas text := trim(coalesce(p_datos ->> 'notas', ''));
  v_activo boolean := coalesce((p_datos ->> 'activo')::boolean, true);
  v_id uuid;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_nombre) not between 2 and 80 then raise exception 'PROVEEDOR_INVALIDO' using detail = 'El nombre tiene que tener entre 2 y 80 letras.'; end if;
  if length(v_tel) > 30 or length(v_cuit) > 20 or length(v_email) > 120 or length(v_notas) > 300 then
    raise exception 'PROVEEDOR_INVALIDO' using detail = 'Algún dato es demasiado largo.';
  end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'PROVEEDOR_INVALIDO' using detail = 'El email no es válido.'; end if;
  if exists (select 1 from proveedores where gym_id = yo.gym_id and lower(trim(nombre)) = lower(v_nombre) and id is distinct from p_id) then
    raise exception 'PROVEEDOR_REPETIDO';
  end if;
  if p_id is null then
    insert into proveedores (gym_id, nombre, telefono, email, cuit, notas, activo)
    values (yo.gym_id, v_nombre, v_tel, v_email, v_cuit, v_notas, v_activo) returning id into v_id;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Proveedores', 'Agregó a ' || v_nombre);
  else
    update proveedores set nombre = v_nombre, telefono = v_tel, email = v_email, cuit = v_cuit, notas = v_notas, activo = v_activo
     where id = p_id and gym_id = yo.gym_id returning id into v_id;
    if v_id is null then raise exception 'PROVEEDOR_INVALIDO' using detail = 'Ese proveedor no existe.'; end if;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Proveedores', 'Editó a ' || v_nombre);
  end if;
  return v_id;
end $$;

-- ---------- registrar_compra ----------
-- p_compra: { proveedor_id, items: [{ producto_id, cantidad, costo }], pago: caja|sin_caja|ninguno, medio, nota }
create or replace function public.registrar_compra(p_compra jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_prov uuid := nullif(p_compra ->> 'proveedor_id', '')::uuid;
  v_pago text := coalesce(p_compra ->> 'pago', 'ninguno');
  v_medio text := coalesce(p_compra ->> 'medio', 'efectivo');
  v_nota text := left(trim(coalesce(p_compra ->> 'nota', '')), 200);
  v_items jsonb := coalesce(p_compra -> 'items', '[]'::jsonb);
  pv proveedores;
  pr productos;
  it jsonb;
  v_cant int;
  v_costo numeric(12,2);
  v_total numeric(12,2) := 0;
  v_sede uuid;
  v_caja uuid;
  v_mov uuid;
  v_id uuid;
  v_desc text;
  v_resumen text := '';
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'COMPRA_INVALIDA' using detail = 'Agregá al menos un producto.';
  end if;
  if jsonb_array_length(v_items) > 60 then raise exception 'COMPRA_INVALIDA' using detail = 'Hasta 60 productos por compra.'; end if;
  if (select count(distinct x ->> 'producto_id') from jsonb_array_elements(v_items) x) <> jsonb_array_length(v_items) then
    raise exception 'COMPRA_INVALIDA' using detail = 'Hay un producto repetido: sumá las cantidades en una sola línea.';
  end if;
  if v_pago not in ('caja', 'sin_caja', 'ninguno') then raise exception 'COMPRA_INVALIDA' using detail = 'Elegí cómo se pagó.'; end if;
  if v_medio not in ('efectivo', 'transferencia', 'mercado_pago', 'tarjeta') then raise exception 'COMPRA_INVALIDA' using detail = 'Elegí el medio de pago.'; end if;

  if v_prov is not null then
    select * into pv from proveedores where id = v_prov and gym_id = yo.gym_id;
    if not found then raise exception 'COMPRA_INVALIDA' using detail = 'Ese proveedor no existe.'; end if;
  end if;

  -- Validar los productos y calcular el total antes de mover nada.
  for it in select * from jsonb_array_elements(v_items) loop
    v_cant := (it ->> 'cantidad')::int;
    v_costo := (it ->> 'costo')::numeric;
    if v_cant is null or v_cant not between 1 and 100000 then raise exception 'COMPRA_INVALIDA' using detail = 'Las cantidades van de 1 a 100.000.'; end if;
    if v_costo is null or v_costo < 0 or v_costo > 99999999 then raise exception 'COMPRA_INVALIDA' using detail = 'Revisá los costos.'; end if;
    if not exists (select 1 from productos where id = (it ->> 'producto_id')::uuid and gym_id = yo.gym_id) then
      raise exception 'PRODUCTO_INEXISTENTE';
    end if;
    v_total := v_total + v_cant * v_costo;
  end loop;
  if v_total > 9999999999 then raise exception 'COMPRA_INVALIDA' using detail = 'El total es demasiado alto.'; end if;
  if v_total = 0 then v_pago := 'ninguno'; end if;

  v_sede := _sede_para(yo.gym_id);
  v_desc := 'Compra de mercadería' || case when pv.id is not null then ' · ' || pv.nombre else '' end;

  if v_pago = 'caja' then
    v_caja := _caja_operacion(yo.id, null);
    insert into movimientos (gym_id, caja_id, tipo, monto, medio, categoria, descripcion, usuario_id)
    values (yo.gym_id, v_caja, 'egreso', v_total, v_medio, 'compra_mercaderia', v_desc, yo.id) returning id into v_mov;
  elsif v_pago = 'sin_caja' then
    insert into movimientos (gym_id, sede_id, tipo, monto, medio, categoria, descripcion, usuario_id)
    values (yo.gym_id, v_sede, 'egreso', v_total, v_medio, 'compra_mercaderia', v_desc, yo.id) returning id into v_mov;
  end if;

  insert into compras (gym_id, sede_id, proveedor_id, total, pago, movimiento_id, nota, usuario_id)
  values (yo.gym_id, v_sede, v_prov, v_total, v_pago, v_mov, v_nota, yo.id) returning id into v_id;

  for it in select * from jsonb_array_elements(v_items) loop
    v_cant := (it ->> 'cantidad')::int;
    v_costo := (it ->> 'costo')::numeric;
    select * into pr from productos where id = (it ->> 'producto_id')::uuid for update;
    insert into compras_items (compra_id, gym_id, producto_id, cantidad, costo, costo_anterior)
    values (v_id, yo.gym_id, pr.id, v_cant, v_costo, pr.costo);
    -- Costo 0 = bonificado: no pisa el costo del producto.
    if v_costo > 0 and v_costo <> pr.costo then update productos set costo = v_costo where id = pr.id; end if;
    insert into stock_sedes (producto_id, sede_id, gym_id, stock) values (pr.id, v_sede, yo.gym_id, 0) on conflict do nothing;
    update stock_sedes set stock = stock + v_cant where producto_id = pr.id and sede_id = v_sede;
    insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota, compra_id)
    values (yo.gym_id, v_sede, pr.id, 'entrada', v_cant, yo.id, 'Compra' || case when pv.id is not null then ' a ' || pv.nombre else '' end, v_id);
    v_resumen := v_resumen || case when v_resumen = '' then '' else ', ' end || pr.nombre || ' ×' || v_cant;
  end loop;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Registró compra',
          coalesce(pv.nombre || ' · ', '') || left(v_resumen, 300) || ' · $ ' || v_total::bigint
          || case v_pago when 'caja' then ' · pagada con la caja' when 'sin_caja' then ' · pagada por fuera de la caja' else '' end);
  return v_id;
end $$;

-- ---------- anular_compra ----------
create or replace function public.anular_compra(p_compra uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  c compras;
  it compras_items;
  pr productos;
  v_stock int;
  v_motivo text := left(trim(coalesce(p_motivo, '')), 200);
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_motivo) < 3 then raise exception 'MOTIVO_REQUERIDO'; end if;
  select * into c from compras where id = p_compra and gym_id = yo.gym_id for update;
  if not found then raise exception 'COMPRA_INVALIDA' using detail = 'Esa compra no existe.'; end if;
  if c.anulada_at is not null then raise exception 'YA_ANULADO'; end if;

  for it in select * from compras_items where compra_id = c.id loop
    select * into pr from productos where id = it.producto_id for update;
    select stock into v_stock from stock_sedes where producto_id = it.producto_id and sede_id = c.sede_id for update;
    if coalesce(v_stock, 0) < it.cantidad then
      raise exception 'COMPRA_SIN_STOCK' using detail = pr.nombre;
    end if;
    update stock_sedes set stock = stock - it.cantidad where producto_id = it.producto_id and sede_id = c.sede_id;
    insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota, compra_id)
    values (yo.gym_id, c.sede_id, it.producto_id, 'anulacion', -it.cantidad, yo.id, 'Anulación de compra', c.id);
    -- Si el costo sigue siendo el de esta compra, vuelve al anterior.
    if it.costo > 0 and pr.costo = it.costo then update productos set costo = it.costo_anterior where id = pr.id; end if;
  end loop;

  if c.movimiento_id is not null then
    update movimientos set anulado_at = now(), anulado_por = yo.id, motivo_anulacion = 'Compra anulada: ' || v_motivo
     where id = c.movimiento_id and anulado_at is null;
  end if;
  update compras set anulada_at = now(), anulada_por = yo.id, motivo_anulacion = v_motivo where id = c.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Anuló compra', '$ ' || c.total::bigint || ' · ' || v_motivo);
end $$;

revoke execute on function public.guardar_proveedor(uuid, jsonb) from public, anon;
revoke execute on function public.registrar_compra(jsonb) from public, anon;
revoke execute on function public.anular_compra(uuid, text) from public, anon;
grant execute on function public.guardar_proveedor(uuid, jsonb) to authenticated;
grant execute on function public.registrar_compra(jsonb) to authenticated;
grant execute on function public.anular_compra(uuid, text) to authenticated;
