-- =====================================================================
-- Sin conexión (etapa 2): llegadas registradas en recepción sin internet.
-- La recepción las guarda en la computadora y las envía al volver la conexión con:
--   * cliente_id: id único generado en la computadora. Si el envío se repite (se cortó justo después
--     de mandarlo), la segunda vez no inserta nada: devuelve la misma asistencia.
--   * la hora real de la llegada (no la del envío). No puede ser de hace más de 30 días; si viene del futuro
--     (reloj de la computadora adelantado) se toma la hora actual.
--   * la sede elegida al registrarla (si el usuario cambia de sede antes de que se envíe, no se mueve).
-- Mismas reglas que registrar_asistencia: socio del gimnasio del usuario, descuenta una clase en planes por paquete.
-- =====================================================================

alter table public.asistencias add column cliente_id uuid;
create unique index asistencias_cliente_id on public.asistencias (gym_id, cliente_id) where cliente_id is not null;
comment on column public.asistencias.cliente_id is 'Id de la llegada generado en la computadora de recepción (registro sin conexión). Evita duplicados al reenviar.';

create or replace function public.registrar_asistencia_diferida(p_socio uuid, p_fecha timestamptz, p_cliente_id uuid, p_sede uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
  pl planes;
  v_id uuid;
  v_fecha timestamptz := coalesce(p_fecha, now());
  v_sede uuid;
begin
  if p_cliente_id is null then raise exception 'DATOS_INVALIDOS'; end if;

  -- Ya enviada antes: no se repite.
  select id into v_id from asistencias where gym_id = yo.gym_id and cliente_id = p_cliente_id;
  if found then return json_build_object('ok', true, 'id', v_id, 'repetida', true); end if;

  if v_fecha < now() - interval '30 days' then raise exception 'FECHA_INVALIDA'; end if;
  v_fecha := least(v_fecha, now());

  -- La sede tiene que ser del gimnasio; un usuario asignado a una sede solo registra en la suya.
  if p_sede is null then
    v_sede := _sede_para(yo.gym_id);
  else
    if not exists (select 1 from sedes where id = p_sede and gym_id = yo.gym_id) then raise exception 'SEDE_INVALIDA' using detail = 'La sede de la llegada ya no existe.'; end if;
    if yo.sede_id is not null and yo.sede_id <> p_sede then raise exception 'SIN_PERMISO'; end if;
    v_sede := p_sede;
  end if;

  select * into s from socios where id = p_socio and gym_id = yo.gym_id and anonimizado_en is null for update;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  select * into pl from planes where id = s.plan_id;

  begin
    insert into asistencias (gym_id, sede_id, socio_id, origen, usuario_id, fecha, cliente_id)
    values (yo.gym_id, v_sede, s.id, 'recepcion', yo.id, v_fecha, p_cliente_id)
    returning id into v_id;
  exception when unique_violation then
    -- Otro envío igual entró al mismo tiempo.
    select id into v_id from asistencias where gym_id = yo.gym_id and cliente_id = p_cliente_id;
    return json_build_object('ok', true, 'id', v_id, 'repetida', true);
  end;

  update socios set
    ultima_asistencia = greatest(coalesce(ultima_asistencia, v_fecha), v_fecha),
    clases_restantes = case when pl.tipo = 'paquete' and coalesce(clases_restantes, 0) > 0 then clases_restantes - 1 else clases_restantes end
  where id = s.id;
  return json_build_object('ok', true, 'id', v_id, 'repetida', false);
end $$;

revoke execute on function public.registrar_asistencia_diferida(uuid, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.registrar_asistencia_diferida(uuid, timestamptz, uuid, uuid) to authenticated;
