-- =====================================================================
-- Huecos que quedaron de etapas anteriores:
-- 1) Subir el cupo de una clase (o reactivarla) hace entrar a los de la lista de espera.
-- 2) La importación desde Excel acepta la fecha de nacimiento.
-- 3) El link de Mercado Pago cobra con el descuento fijo del socio (si aplica a ese plan y hoy),
--    y el pago acreditado guarda el descuento y el precio de lista, igual que un cobro en recepción.
-- =====================================================================

-- ---------- 1) Lista de espera ----------
-- Pasa a reservas a los primeros de la espera de una clase y fecha mientras haya lugar
-- (solo si falta más de 1 hora, así todavía pueden cancelar).
create or replace function public._promover_espera_fecha(p_horario uuid, p_fecha date)
returns void language plpgsql security definer set search_path = public as $$
declare
  h clases_horarios;
  e clases_espera;
begin
  select * into h from clases_horarios where id = p_horario and activo;
  if not found or p_fecha + h.hora - interval '1 hour' <= _ahora_gym(h.gym_id) then return; end if;
  for e in select * from clases_espera where horario_id = p_horario and fecha = p_fecha order by created_at, id loop
    exit when (select count(*) from clases_reservas where horario_id = h.id and fecha = p_fecha) >= h.cupo;
    begin
      perform _reservar_clase(h.id, p_fecha, e.socio_id, 'espera', null);
    exception when raise_exception then
      null; -- no cumple (cuota vencida, límite de reservas…): sigue esperando y pasa el siguiente
    end;
  end loop;
end $$;

create or replace function public._promover_espera()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform _promover_espera_fecha(old.horario_id, old.fecha);
  return null;
end $$;

-- Más cupo (o la clase vuelve a estar activa): entran los que esperaban en las fechas que vienen.
create or replace function public._promover_espera_cupo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  f date;
begin
  if new.activo and (new.cupo > old.cupo or not old.activo) then
    for f in select distinct fecha from clases_espera where horario_id = new.id order by fecha loop
      perform _promover_espera_fecha(new.id, f);
    end loop;
  end if;
  return null;
end $$;
create trigger promover_espera_cupo after update of cupo, activo on public.clases_horarios
  for each row execute function public._promover_espera_cupo();

revoke execute on function public._promover_espera_fecha(uuid, date), public._promover_espera(), public._promover_espera_cupo()
  from public, anon, authenticated;

-- ---------- 2) Importar con fecha de nacimiento ----------
create or replace function public.importar_socios(p_filas jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  f jsonb;
  i int := 0;
  v_plan uuid;
  v_filas int;
  v_creados int := 0;
  v_existentes int := 0;
  v_nombre text;
  v_apellido text;
  v_dni text;
  v_nac date;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) not between 1 and 2000 then
    raise exception 'IMPORTACION_INVALIDA' using detail = 'El archivo tiene que tener entre 1 y 2000 socios.';
  end if;

  for f in select * from jsonb_array_elements(p_filas) loop
    i := i + 1;
    v_nombre := trim(coalesce(f ->> 'nombre', ''));
    v_apellido := trim(coalesce(f ->> 'apellido', ''));
    v_dni := regexp_replace(coalesce(f ->> 'dni', ''), '\D', '', 'g');
    if length(v_nombre) not between 1 and 80 or length(v_apellido) not between 1 and 80 then
      raise exception 'IMPORTACION_INVALIDA' using detail = format('Fila %s: falta el nombre o el apellido.', i);
    end if;
    if v_dni !~ '^\d{7,8}$' then
      raise exception 'IMPORTACION_INVALIDA' using detail = format('Fila %s: el DNI tiene que tener 7 u 8 números.', i);
    end if;
    v_plan := nullif(f ->> 'plan_id', '')::uuid;
    if v_plan is not null and not exists (select 1 from planes where id = v_plan and gym_id = yo.gym_id) then
      raise exception 'IMPORTACION_INVALIDA' using detail = format('Fila %s: el plan no es de este gimnasio.', i);
    end if;
    v_nac := nullif(f ->> 'fecha_nacimiento', '')::date;
    if v_nac is not null and (v_nac < date '1900-01-01' or v_nac > current_date) then
      raise exception 'IMPORTACION_INVALIDA' using detail = format('Fila %s: la fecha de nacimiento no es válida.', i);
    end if;

    insert into socios (gym_id, nombre, apellido, dni, telefono, email, observaciones, fecha_alta, plan_id, vencimiento, fecha_nacimiento)
    values (
      yo.gym_id, v_nombre, v_apellido, v_dni,
      left(trim(coalesce(f ->> 'telefono', '')), 40),
      left(trim(coalesce(f ->> 'email', '')), 120),
      left(trim(coalesce(f ->> 'observaciones', '')), 500),
      coalesce(nullif(f ->> 'fecha_alta', '')::date, current_date),
      v_plan,
      nullif(f ->> 'vencimiento', '')::date,
      v_nac
    )
    on conflict (gym_id, dni) do nothing;
    get diagnostics v_filas = row_count;
    if v_filas > 0 then v_creados := v_creados + 1; else v_existentes := v_existentes + 1; end if;
  end loop;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Importó socios desde Excel',
          v_creados || ' nuevos' || case when v_existentes > 0 then ' · ' || v_existentes || ' ya existían' else '' end);
  return json_build_object('creados', v_creados, 'existentes', v_existentes);
end $$;

-- ---------- 3) Mercado Pago con el descuento fijo del socio ----------
alter table public.pagos_online
  add column descuento_id uuid references public.descuentos (id) on delete set null,
  add column descuento_nombre text,
  add column monto_lista numeric(12, 2);

create or replace function public._pago_online_nuevo(p_gym uuid, p_socio uuid, p_plan uuid, p_origen text, p_usuario uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  s socios;
  pl planes;
  g gyms;
  d descuentos;
  po pagos_online;
  v_hoy date;
  v_monto numeric;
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

  -- Descuento fijo del socio: mismas reglas que al cobrar en recepción (activo, vigente y para ese plan).
  v_hoy := (now() at time zone g.zona_horaria)::date;
  v_monto := pl.precio;
  if s.descuento_id is not null then
    select * into d from descuentos
    where id = s.descuento_id and gym_id = p_gym and activo
      and (desde is null or v_hoy >= desde) and (hasta is null or v_hoy <= hasta)
      and (planes is null or pl.id = any (planes));
    if found then
      v_monto := greatest(0, round(case when d.tipo = 'porcentaje' then pl.precio * (1 - d.valor / 100) else pl.precio - d.valor end));
      if v_monto <= 0 then
        raise exception 'PAGO_ONLINE_INVALIDO' using detail = 'Con su descuento la cuota queda en $ 0: registrala en recepción.';
      end if;
    end if;
  end if;

  update pagos_online set estado = 'vencido' where socio_id = s.id and estado = 'pendiente' and vence_en < now();
  select * into po from pagos_online
  where socio_id = s.id and plan_id = pl.id and estado = 'pendiente' and monto = v_monto and link is not null and vence_en > now() + interval '1 hour'
  order by created_at desc limit 1;
  if not found then
    insert into pagos_online (gym_id, socio_id, plan_id, monto, origen, creado_por, descuento_id, descuento_nombre, monto_lista)
    values (p_gym, s.id, pl.id, v_monto, p_origen, p_usuario, d.id, d.nombre, pl.precio) returning * into po;
  end if;
  return json_build_object(
    'id', po.id, 'link', po.link, 'monto', po.monto, 'vence_en', po.vence_en,
    'monto_lista', coalesce(po.monto_lista, pl.precio), 'descuento', po.descuento_nombre,
    'titulo', pl.nombre || coalesce(' (' || po.descuento_nombre || ')', '') || ' · ' || g.nombre,
    'socio', s.nombre || ' ' || s.apellido, 'email', nullif(s.email, ''), 'telefono', s.telefono
  );
end $$;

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
          pl.nombre || ' · ' || s.nombre || ' ' || s.apellido || coalesce(' · ' || po.descuento_nombre, '') || ' (online)', v_usuario)
  returning id into v_mov;

  insert into pagos (gym_id, socio_id, plan_id, monto, medio, usuario_id, movimiento_id, vencimiento_hasta,
                     snapshot, plan_anterior, vencimiento_anterior, clases_anterior, activo_anterior,
                     descuento_id, descuento_nombre, monto_lista)
  values (po.gym_id, s.id, pl.id, po.monto, 'mercado_pago', v_usuario, v_mov, v_venc,
          true, s.plan_id, s.vencimiento, s.clases_restantes, s.activo,
          po.descuento_id, po.descuento_nombre, coalesce(po.monto_lista, pl.precio))
  returning id into v_pago;

  update socios set
    plan_id = pl.id,
    activo = true,
    vencimiento = case when pl.tipo in ('por_clase', 'paquete') then null else v_venc end,
    clases_restantes = case when pl.tipo = 'paquete' then coalesce(clases_restantes, 0) + pl.cantidad_clases else null end
  where id = s.id;

  update pagos_online set estado = 'aprobado', mp_payment_id = p_mp_payment_id, acreditado_en = now(), pago_id = v_pago where id = po.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (po.gym_id, null, 'Cobró cuota online (Mercado Pago)',
          s.nombre || ' ' || s.apellido || ' · ' || pl.nombre || ' · $ ' || po.monto::bigint || coalesce(' · ' || po.descuento_nombre, ''));
  return 'ACREDITADO';
end $$;

-- create or replace conserva los permisos; se repiten por claridad.
revoke execute on function public._pago_online_nuevo(uuid, uuid, uuid, text, uuid), public.acreditar_pago_online(uuid, text, numeric)
  from public, anon, authenticated;
grant execute on function public.acreditar_pago_online(uuid, text, numeric) to service_role;
