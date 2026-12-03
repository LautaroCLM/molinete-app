-- =====================================================================
-- Multi-sede. Cada gimnasio tiene una o más sedes (los actuales arrancan con una, "Principal").
-- * Por sede: QR (token, activo, modo), asistencias, cajas y sus movimientos, stock de productos y horarios de clases.
-- * Compartido: socios (su cuota vale en todas las sedes), planes, precios y catálogo, rutinas y configuración.
-- * Usuarios: perfiles.sede_id fija la sede de un usuario (recepción); sin sede, elige con el selector
--   (perfiles.sede_actual; null = todas, solo para mirar). Las altas toman la sede sola (trigger _asignar_sede).
-- =====================================================================

-- ---------- Sedes ----------
create table public.sedes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 60),
  direccion text not null default '' check (char_length(direccion) <= 120),
  qr_token text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  qr_activo boolean not null default true,
  qr_modo text not null default 'fijo' check (qr_modo in ('fijo', 'pantalla')),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.sedes (gym_id);
alter table public.sedes enable row level security;
create policy sedes_select on public.sedes for select using (gym_id = mi_gym());
create policy sedes_update on public.sedes for update using (gym_id = mi_gym() and es_dueno()) with check (gym_id = mi_gym());
revoke insert, update, delete on public.sedes from anon, authenticated;
grant update (nombre, direccion, qr_activo, qr_modo) on public.sedes to authenticated;

-- Una sede por gimnasio existente, con su QR de siempre.
insert into public.sedes (gym_id, nombre, direccion, qr_token, qr_activo, qr_modo)
select id, 'Principal', coalesce(direccion, ''), qr_token, qr_activo, qr_modo from public.gyms;

-- Los gimnasios nuevos nacen con su sede principal.
create or replace function public._gym_sede_principal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into sedes (gym_id, nombre, direccion, qr_token)
  values (new.id, 'Principal', coalesce(new.direccion, ''), coalesce(new.qr_token, encode(extensions.gen_random_bytes(9), 'hex')));
  return new;
end $$;
create trigger gym_sede_principal after insert on public.gyms for each row execute function public._gym_sede_principal();

-- ---------- Usuarios y sede actual ----------
alter table public.perfiles
  add column sede_id uuid references public.sedes (id) on delete set null,
  add column sede_actual uuid references public.sedes (id) on delete set null;
grant update (sede_id) on public.perfiles to authenticated; -- la política perfiles_update exige dueño

create or replace function public._sede_principal(p_gym uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from sedes where gym_id = p_gym order by activo desc, created_at limit 1
$$;

-- Sede con la que mira/trabaja el usuario. Null = todas (solo el dueño o quien no tenga sede fija, y si hay más de una).
create or replace function public.mi_sede()
returns uuid language sql stable security definer set search_path = public as $$
  select case
    when p.sede_id is not null then p.sede_id
    when p.sede_actual is not null and exists (select 1 from sedes s where s.id = p.sede_actual and s.activo) then p.sede_actual
    when (select count(*) from sedes s where s.gym_id = p.gym_id and s.activo) = 1 then (select s.id from sedes s where s.gym_id = p.gym_id and s.activo)
  end
  from perfiles p where p.id = auth.uid() and p.activo
$$;
revoke execute on function public.mi_sede() from public, anon;
grant execute on function public.mi_sede() to authenticated;

-- Sede para registrar algo nuevo: la del usuario; sin sesión (cargas del sistema), la principal.
create or replace function public._sede_para(p_gym uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then return _sede_principal(p_gym); end if;
  v := mi_sede();
  if v is null then raise exception 'ELEGI_SEDE' using detail = 'Elegí una sede arriba (no “Todas”) para registrar esto.'; end if;
  return v;
end $$;

create or replace function public.elegir_sede(p_sede uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.sede_id is not null then raise exception 'SIN_PERMISO' using detail = 'Tu usuario está asignado a una sede.'; end if;
  if p_sede is not null and not exists (select 1 from sedes where id = p_sede and gym_id = yo.gym_id and activo) then raise exception 'SEDE_INEXISTENTE'; end if;
  update perfiles set sede_actual = p_sede where id = yo.id;
end $$;
revoke execute on function public.elegir_sede(uuid) from public, anon;
grant execute on function public.elegir_sede(uuid) to authenticated;

-- ---------- Sede en asistencias, cajas, movimientos, stock y clases ----------
alter table public.asistencias add column sede_id uuid references public.sedes (id);
alter table public.cajas add column sede_id uuid references public.sedes (id);
alter table public.movimientos add column sede_id uuid references public.sedes (id); -- null: gastos de administración sin caja
alter table public.movimientos_stock add column sede_id uuid references public.sedes (id);
alter table public.clases_horarios add column sede_id uuid references public.sedes (id);

update public.asistencias a set sede_id = _sede_principal(a.gym_id) where sede_id is null;
update public.cajas c set sede_id = _sede_principal(c.gym_id) where sede_id is null;
update public.movimientos m set sede_id = c.sede_id from public.cajas c where m.caja_id = c.id and m.sede_id is null;
update public.movimientos_stock ms set sede_id = _sede_principal(ms.gym_id) where sede_id is null;
update public.clases_horarios h set sede_id = _sede_principal(h.gym_id) where sede_id is null;

create index on public.asistencias (sede_id, fecha desc);
create index on public.cajas (sede_id);
create index on public.movimientos (sede_id, fecha);
create index on public.clases_horarios (sede_id);

create or replace function public._asignar_sede()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sede_id is null then new.sede_id := _sede_para(new.gym_id); end if;
  return new;
end $$;
create trigger asignar_sede before insert on public.asistencias for each row execute function public._asignar_sede();
create trigger asignar_sede before insert on public.cajas for each row execute function public._asignar_sede();
create trigger asignar_sede before insert on public.movimientos_stock for each row execute function public._asignar_sede();
create trigger asignar_sede before insert on public.clases_horarios for each row execute function public._asignar_sede();

create or replace function public._sede_de_caja()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sede_id is null and new.caja_id is not null then select sede_id into new.sede_id from cajas where id = new.caja_id; end if;
  return new;
end $$;
create trigger sede_de_caja before insert on public.movimientos for each row execute function public._sede_de_caja();

alter table public.asistencias alter column sede_id set not null;
alter table public.cajas alter column sede_id set not null;
alter table public.movimientos_stock alter column sede_id set not null;
alter table public.clases_horarios alter column sede_id set not null;

revoke execute on function public._sede_principal(uuid), public._sede_para(uuid), public._asignar_sede(), public._sede_de_caja(), public._gym_sede_principal()
  from public, anon, authenticated;

-- ---------- Stock por sede ----------
create table public.stock_sedes (
  producto_id uuid not null references public.productos (id) on delete cascade,
  sede_id uuid not null references public.sedes (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  stock int not null default 0 check (stock >= 0),
  primary key (producto_id, sede_id)
);
alter table public.stock_sedes enable row level security;
create policy stock_sedes_select on public.stock_sedes for select using (gym_id = mi_gym());
insert into public.stock_sedes (producto_id, sede_id, gym_id, stock) select id, _sede_principal(gym_id), gym_id, stock from public.productos;

-- Producto nuevo: arranca en la sede principal con el stock con el que se creó (cargas del sistema).
create or replace function public._producto_stock_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into stock_sedes (producto_id, sede_id, gym_id, stock) values (new.id, _sede_principal(new.gym_id), new.gym_id, new.stock) on conflict do nothing;
  return new;
end $$;
create trigger producto_stock_inicial after insert on public.productos for each row execute function public._producto_stock_inicial();
revoke execute on function public._producto_stock_inicial() from public, anon, authenticated;

create or replace function public.vender(p_items jsonb, p_medio text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_caja uuid;
  v_sede uuid;
  v_mov uuid;
  v_total numeric := 0;
  v_desc text := '';
  it jsonb;
  pr productos;
  v_cant int;
  v_stock int;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'SIN_ITEMS'; end if;
  v_caja := _caja_abierta(yo.id);
  if v_caja is null then raise exception 'SIN_CAJA'; end if;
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

  insert into movimientos (gym_id, caja_id, sede_id, tipo, monto, medio, categoria, descripcion, usuario_id)
  values (yo.gym_id, v_caja, v_sede, 'ingreso', v_total, p_medio, 'venta_producto', v_desc, yo.id)
  returning id into v_mov;

  insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota, movimiento_id)
  select yo.gym_id, v_sede, (x ->> 'productoId')::uuid, 'venta', -((x ->> 'cantidad')::int), yo.id, '', v_mov
  from jsonb_array_elements(p_items) x;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Vendió productos', v_desc || ' · $ ' || v_total::bigint);
  return v_mov;
end $$;

create or replace function public.ajustar_stock(p_producto uuid, p_tipo text, p_cantidad integer, p_nota text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  pr productos;
  v_sede uuid;
  v_stock int;
begin
  if p_tipo not in ('entrada', 'ajuste') or p_cantidad = 0 then raise exception 'AJUSTE_INVALIDO'; end if;
  if p_tipo = 'entrada' and p_cantidad < 0 then raise exception 'AJUSTE_INVALIDO'; end if;
  select * into pr from productos where id = p_producto and gym_id = yo.gym_id;
  if not found then raise exception 'PRODUCTO_INEXISTENTE'; end if;
  v_sede := _sede_para(yo.gym_id);
  insert into stock_sedes (producto_id, sede_id, gym_id, stock) values (pr.id, v_sede, yo.gym_id, 0) on conflict do nothing;
  select stock into v_stock from stock_sedes where producto_id = pr.id and sede_id = v_sede for update;
  if v_stock + p_cantidad < 0 then raise exception 'SIN_STOCK' using detail = pr.nombre; end if;
  update stock_sedes set stock = stock + p_cantidad where producto_id = pr.id and sede_id = v_sede;
  insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota)
  values (yo.gym_id, v_sede, pr.id, p_tipo, p_cantidad, yo.id, trim(p_nota));
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when p_tipo = 'entrada' then 'Cargó mercadería' else 'Ajustó stock' end,
          pr.nombre || ': ' || case when p_cantidad > 0 then '+' else '' end || p_cantidad || ' (' || trim(p_nota) || ')');
  return v_stock + p_cantidad;
end $$;

create or replace function public.anular_movimiento(p_movimiento uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  m movimientos;
  pg pagos;
  s socios;
  pl planes;
  ln movimientos_stock;
  v_efecto text := '';
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  select * into m from movimientos where id = p_movimiento and gym_id = yo.gym_id for update;
  if not found then raise exception 'MOVIMIENTO_INEXISTENTE'; end if;
  if m.anulado_at is not null then raise exception 'YA_ANULADO'; end if;

  -- Cobro: devolver al socio a como estaba antes de pagar
  select * into pg from pagos where movimiento_id = m.id;
  if found and pg.snapshot then
    select * into s from socios where id = pg.socio_id for update;
    -- Hay que deshacer los cobros en orden: primero el último.
    if exists (
      select 1 from pagos p join movimientos mv on mv.id = p.movimiento_id
      where p.socio_id = pg.socio_id and p.id <> pg.id and mv.anulado_at is null and p.fecha > pg.fecha
    ) then
      raise exception 'ANULAR_ANTES_EL_ULTIMO_COBRO';
    end if;
    select * into pl from planes where id = pg.plan_id;
    update socios set
      plan_id = pg.plan_anterior,
      -- si el dueño corrigió el vencimiento a mano después del cobro, se respeta
      vencimiento = case when vencimiento is not distinct from pg.vencimiento_hasta then pg.vencimiento_anterior else vencimiento end,
      clases_restantes = case
        when pl.tipo = 'paquete' then
          case when pg.clases_anterior is null then null
               else greatest(coalesce(clases_restantes, 0) - pl.cantidad_clases, 0) end
        else pg.clases_anterior end,
      activo = pg.activo_anterior
    where id = s.id;
    v_efecto := ' · se revirtió la cuota del socio';
  end if;

  -- Venta: devolver el stock a la sede donde se vendió
  for ln in select * from movimientos_stock where movimiento_id = m.id and tipo = 'venta' loop
    insert into stock_sedes (producto_id, sede_id, gym_id, stock) values (ln.producto_id, ln.sede_id, yo.gym_id, 0) on conflict do nothing;
    update stock_sedes set stock = stock - ln.cantidad where producto_id = ln.producto_id and sede_id = ln.sede_id; -- cantidad es negativa
    insert into movimientos_stock (gym_id, sede_id, producto_id, tipo, cantidad, usuario_id, nota, movimiento_id)
    values (yo.gym_id, ln.sede_id, ln.producto_id, 'anulacion', -ln.cantidad, yo.id, 'Anulación de venta', m.id);
    v_efecto := ' · se devolvió el stock';
  end loop;

  update movimientos set anulado_at = now(), anulado_por = yo.id, motivo_anulacion = trim(p_motivo) where id = m.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Anuló movimiento',
          m.descripcion || ' · $ ' || m.monto::bigint || ' · ' || trim(p_motivo) || v_efecto);
end $$;

-- ---------- Sedes: alta, edición y archivo (dueño) ----------
create or replace function public.guardar_sede(p_sede jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_id uuid := nullif(p_sede ->> 'id', '')::uuid;
  v_nombre text := trim(coalesce(p_sede ->> 'nombre', ''));
  v_dir text := left(trim(coalesce(p_sede ->> 'direccion', '')), 120);
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_nombre) not between 2 and 60 then raise exception 'SEDE_INVALIDA' using detail = 'El nombre de la sede tiene que tener entre 2 y 60 letras.'; end if;
  if v_id is null then
    if (select count(*) from sedes where gym_id = yo.gym_id) >= 20 then raise exception 'SEDE_INVALIDA' using detail = 'Hasta 20 sedes por gimnasio.'; end if;
    insert into sedes (gym_id, nombre, direccion) values (yo.gym_id, v_nombre, v_dir) returning id into v_id;
    insert into stock_sedes (producto_id, sede_id, gym_id, stock) select id, v_id, yo.gym_id, 0 from productos where gym_id = yo.gym_id;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Creó una sede', v_nombre);
  else
    update sedes set nombre = v_nombre, direccion = v_dir where id = v_id and gym_id = yo.gym_id;
    if not found then raise exception 'SEDE_INEXISTENTE'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.archivar_sede(p_id uuid, p_activo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare yo perfiles := _yo();
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if not p_activo and (select count(*) from sedes where gym_id = yo.gym_id and activo and id <> p_id) = 0 then
    raise exception 'SEDE_INVALIDA' using detail = 'Tiene que quedar al menos una sede activa.';
  end if;
  update sedes set activo = p_activo where id = p_id and gym_id = yo.gym_id;
  if not found then raise exception 'SEDE_INEXISTENTE'; end if;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, case when p_activo then 'Reactivó una sede' else 'Archivó una sede' end, (select nombre from sedes where id = p_id));
end $$;
revoke execute on function public.guardar_sede(jsonb), public.archivar_sede(uuid, boolean) from public, anon;
grant execute on function public.guardar_sede(jsonb), public.archivar_sede(uuid, boolean) to authenticated;

-- ---------- QR por sede ----------
create or replace function public._qr_socio(p_token text, p_dispositivo uuid)
returns table (socio_id uuid, gym_id uuid, error text) language sql stable security definer set search_path = public as $$
  select d.socio_id, g.id,
    case when s.id is null then 'QR_INVALIDO'
         when not s.qr_activo or not s.activo or g.suspendido then 'QR_INACTIVO'
         when d.token is null then 'DISPOSITIVO_DESCONOCIDO' end
  from (select 1) x
  left join sedes s on s.qr_token = p_token
  left join gyms g on g.id = s.gym_id
  left join socio_dispositivos d on d.token = p_dispositivo and d.gym_id = g.id
$$;

create or replace function public.qr_gimnasio(p_token text)
returns table (id uuid, nombre text, activo boolean, logo_url text, color_acento text, msg_bienvenida text)
language sql stable security definer set search_path = public as $$
  select g.id, g.nombre, s.qr_activo and s.activo and not g.suspendido, g.logo_url, g.color_acento, g.msg_bienvenida
  from sedes s join gyms g on g.id = s.gym_id where s.qr_token = p_token
$$;

-- El código del QR rotativo se firma por sede: el de una sede no sirve en otra.
drop function if exists public._qr_codigo(uuid, bigint);
create function public._qr_codigo(p_sede uuid, p_ventana bigint)
returns text language sql stable security definer set search_path = public as $$
  select substr(encode(extensions.hmac(convert_to(p_sede::text || ':' || p_ventana::text, 'UTF8'), k.secreto, 'sha256'), 'hex'), 1, 10)
  from sedes s join gym_qr_secretos k on k.gym_id = s.gym_id where s.id = p_sede
$$;

drop function if exists public._qr_codigo_valido(gyms, text);
create or replace function public._qr_codigo_valido(p_sede sedes, p_codigo text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v bigint := floor(extract(epoch from now()) / 30);
  i int;
begin
  if p_sede.qr_modo <> 'pantalla' then return true; end if;
  if coalesce(p_codigo, '') !~ '^[0-9a-f]{10}$' then return false; end if;
  for i in 0..6 loop
    if _qr_codigo(p_sede.id, v - i) = p_codigo then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.qr_codigo_pantalla()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s sedes;
  ahora numeric := extract(epoch from now());
begin
  select * into s from sedes where id = _sede_para(yo.gym_id);
  return json_build_object(
    'token', s.qr_token, 'codigo', _qr_codigo(s.id, floor(ahora / 30)::bigint), 'restan', ceil(30 - mod(ahora, 30)),
    'modo', s.qr_modo, 'activo', s.qr_activo, 'sede', s.nombre
  );
end $$;

create or replace function public.qr_regenerar()
returns text language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_sede uuid;
  v_token text := encode(extensions.gen_random_bytes(9), 'hex');
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  v_sede := _sede_para(yo.gym_id);
  update sedes set qr_token = v_token where id = v_sede;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Generó un QR nuevo', 'Sede ' || (select nombre from sedes where id = v_sede) || ': el QR anterior dejó de funcionar');
  return v_token;
end $$;

drop function if exists public._qr_registrar(gyms, uuid, uuid);
create or replace function public._qr_registrar(p_gym gyms, p_sede uuid, p_socio uuid, p_dispositivo uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  s socios;
  pl planes;
  v_ultima timestamptz;
  v_ya boolean := false;
begin
  select * into s from socios where id = p_socio and gym_id = p_gym.id for update;
  if not s.activo then
    return json_build_object('ok', false, 'error', 'INACTIVO', 'nombre', split_part(s.nombre, ' ', 1));
  end if;
  select * into pl from planes where id = s.plan_id;
  -- Evita contar dos veces si escanea de nuevo dentro de las 3 horas (en cualquier sede)
  select max(fecha) into v_ultima from asistencias where socio_id = s.id;
  if v_ultima is not null and v_ultima > now() - interval '3 hours' then
    v_ya := true;
  else
    insert into asistencias (gym_id, sede_id, socio_id, origen, usuario_id) values (p_gym.id, p_sede, s.id, 'qr', null);
    update socios set
      ultima_asistencia = now(),
      clases_restantes = case when pl.tipo = 'paquete' and coalesce(clases_restantes, 0) > 0 then clases_restantes - 1 else clases_restantes end
    where id = s.id
    returning * into s;
    v_ultima := now();
  end if;
  return json_build_object(
    'ok', true, 'dispositivo', p_dispositivo, 'nombre', split_part(s.nombre, ' ', 1), 'plan_tipo', pl.tipo,
    'vencimiento', s.vencimiento, 'clases_restantes', s.clases_restantes, 'dias_gracia', p_gym.dias_gracia,
    'ya_registrado', v_ya, 'hora', v_ultima
  );
end $$;
revoke execute on function public._qr_registrar(gyms, uuid, uuid, uuid), public._qr_codigo(uuid, bigint), public._qr_codigo_valido(sedes, text)
  from public, anon, authenticated;

create or replace function public.qr_vincular(p_token text, p_dni text, p_codigo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  s sedes;
  g gyms;
  v_socio uuid;
  v_disp uuid;
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
begin
  select * into s from sedes where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  select * into g from gyms where id = s.gym_id;
  if not s.qr_activo or not s.activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  if not _qr_codigo_valido(s, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;
  if (select count(*) from qr_intentos_fallidos where gym_id = g.id and fecha > now() - interval '10 minutes') >= 20 then
    return json_build_object('ok', false, 'error', 'DEMASIADOS_INTENTOS');
  end if;
  select id into v_socio from socios where gym_id = g.id and dni = v_dni;
  if v_socio is null then
    insert into qr_intentos_fallidos (gym_id) values (g.id);
    delete from qr_intentos_fallidos where fecha < now() - interval '1 day';
    return json_build_object('ok', false, 'error', 'NO_ENCONTRADO');
  end if;
  insert into socio_dispositivos (gym_id, socio_id) values (g.id, v_socio) returning token into v_disp;
  return _qr_registrar(g, s.id, v_socio, v_disp);
end $$;

create or replace function public.qr_ingresar(p_token text, p_dispositivo uuid, p_codigo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  s sedes;
  g gyms;
  d socio_dispositivos;
begin
  select * into s from sedes where qr_token = p_token;
  if not found then return json_build_object('ok', false, 'error', 'QR_INVALIDO'); end if;
  select * into g from gyms where id = s.gym_id;
  if not s.qr_activo or not s.activo or g.suspendido then return json_build_object('ok', false, 'error', 'QR_INACTIVO'); end if;
  select * into d from socio_dispositivos where token = p_dispositivo and gym_id = g.id;
  if not found then return json_build_object('ok', false, 'error', 'DISPOSITIVO_DESCONOCIDO'); end if;
  if not _qr_codigo_valido(s, p_codigo) then return json_build_object('ok', false, 'error', 'QR_VENCIDO'); end if;
  update socio_dispositivos set ultimo_uso = now() where token = d.token;
  return _qr_registrar(g, s.id, d.socio_id, d.token);
end $$;

-- ---------- Clases: la app del socio muestra las de todas las sedes, con su nombre ----------
create or replace function public.qr_clases(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_gym uuid;
  v_socio uuid;
  ahora timestamp;
  v_varias boolean;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_gym := (v ->> 'gym_id')::uuid;
  v_socio := (v ->> 'socio_id')::uuid;
  ahora := _ahora_gym(v_gym);
  v_varias := (select count(*) from sedes where gym_id = v_gym and activo) > 1;
  return json_build_object('ok', true, 'clases', coalesce((
    select json_agg(json_build_object(
      'horario_id', h.id, 'fecha', d.fecha, 'hora', to_char(h.hora, 'HH24:MI'), 'duracion', h.duracion_min,
      'actividad', h.actividad, 'instructor', h.instructor, 'cupo', h.cupo,
      'sede', case when v_varias then sd.nombre else '' end,
      'ocupados', (select count(*) from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha),
      'reservada', exists (select 1 from clases_reservas r where r.horario_id = h.id and r.fecha = d.fecha and r.socio_id = v_socio),
      'cancelable', d.fecha + h.hora - interval '1 hour' > ahora
    ) order by d.fecha, h.hora, sd.nombre)
    from (select gs::date as fecha from generate_series(ahora::date, ahora::date + 7, interval '1 day') gs) d
    join clases_horarios h on h.gym_id = v_gym and h.activo and h.dia_semana = extract(isodow from d.fecha)
    join sedes sd on sd.id = h.sede_id and sd.activo
    where d.fecha + h.hora > ahora
  ), '[]'::json));
end $$;

-- ---------- Reportes: siguen a la sede elegida (null = todas) ----------
create or replace function public.resumen_movimientos(p_desde timestamptz, p_hasta timestamptz default now())
returns table (tipo text, medio text, categoria text, total numeric) language sql stable as $$
  select tipo, medio, categoria, sum(monto)
  from movimientos
  where gym_id = mi_gym() and anulado_at is null and fecha >= p_desde and fecha <= p_hasta
    and (mi_sede() is null or sede_id = mi_sede())
  group by tipo, medio, categoria
$$;

create or replace function public.movimientos_por_dia(p_desde timestamptz, p_hasta timestamptz default now())
returns table (dia date, ingresos numeric, egresos numeric) language sql stable as $$
  select (m.fecha at time zone g.zona_horaria)::date,
         coalesce(sum(m.monto) filter (where m.tipo = 'ingreso'), 0),
         coalesce(sum(m.monto) filter (where m.tipo = 'egreso'), 0)
  from movimientos m join gyms g on g.id = m.gym_id
  where m.gym_id = mi_gym() and m.anulado_at is null and m.fecha >= p_desde and m.fecha <= p_hasta
    and (mi_sede() is null or m.sede_id = mi_sede())
  group by 1 order by 1
$$;

create or replace function public.asistencias_dia_hora(p_desde timestamptz)
returns table (dow int, hora int, cantidad int) language sql stable as $$
  select extract(dow from a.fecha at time zone g.zona_horaria)::int,
         extract(hour from a.fecha at time zone g.zona_horaria)::int,
         count(*)::int
  from asistencias a join gyms g on g.id = a.gym_id
  where a.gym_id = mi_gym() and a.fecha >= p_desde and (mi_sede() is null or a.sede_id = mi_sede())
  group by 1, 2
$$;

create or replace function public.ventas_por_producto(p_desde timestamptz)
returns table (producto_id uuid, unidades int) language sql stable as $$
  select producto_id, (-sum(cantidad))::int
  from movimientos_stock
  where gym_id = mi_gym() and tipo = 'venta' and fecha >= p_desde and (mi_sede() is null or sede_id = mi_sede())
  group by producto_id
$$;
