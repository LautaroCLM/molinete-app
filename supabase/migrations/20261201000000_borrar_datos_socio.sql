-- =====================================================================
-- Ley 25.326 (protección de datos personales): borrar los datos de un socio a pedido.
-- No se borra la fila: se anonimiza (nombre, DNI, teléfono, email y notas) para que la caja,
-- los pagos y las estadísticas de asistencia sigan cuadrando, sin datos que lo identifiquen.
-- Se eliminan sus celulares, PIN, códigos, avisos, entrenamientos y rutinas propias, y su nombre
-- en el historial (auditoría y descripción de movimientos). Es irreversible y solo lo hace el dueño.
-- =====================================================================

alter table public.socios add column anonimizado_en timestamptz;

-- Un socio anonimizado no se puede reactivar ni volver a cargarle datos (por ejemplo, cobrándole).
create or replace function public.proteger_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.anonimizado_en is not null and (
    new.activo or new.anonimizado_en is null
    or (new.nombre, new.apellido, new.dni, new.telefono, new.email, new.observaciones)
       is distinct from (old.nombre, old.apellido, old.dni, old.telefono, old.email, old.observaciones)
  ) then
    raise exception 'SOCIO_ANONIMIZADO';
  end if;
  return new;
end $$;
create trigger proteger_anonimizado before update on public.socios for each row execute function public.proteger_anonimizado();
revoke execute on function public.proteger_anonimizado() from public, anon;

create or replace function public.socio_anonimizar(p_socio uuid, p_confirmacion text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  s socios;
  v_nombre text;
  v_dni text;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if coalesce(p_confirmacion, '') <> 'BORRAR' then raise exception 'CONFIRMACION_INVALIDA'; end if;
  select * into s from socios where id = p_socio and gym_id = yo.gym_id for update;
  if not found then raise exception 'SOCIO_INEXISTENTE'; end if;
  if s.anonimizado_en is not null then raise exception 'SOCIO_ANONIMIZADO'; end if;

  v_nombre := s.nombre || ' ' || s.apellido;
  -- DNI de reemplazo: empieza con 0 (ningún DNI real) y no choca con otro del gimnasio.
  loop
    v_dni := '0' || lpad((floor(random() * 10000000))::int::text, 7, '0');
    exit when not exists (select 1 from socios where gym_id = s.gym_id and dni = v_dni);
  end loop;

  delete from socio_dispositivos where socio_id = s.id;
  delete from socio_pins where socio_id = s.id;
  delete from socio_codigos_alta where socio_id = s.id;
  delete from recordatorios where socio_id = s.id;
  delete from entrenamientos where socio_id = s.id;          -- con sus series (cascade)
  delete from entrenamiento_series where socio_id = s.id;
  delete from rutinas where socio_id = s.id;                 -- rutinas propias del socio
  delete from socio_rutinas where socio_id = s.id;

  update socios set
    nombre = 'Socio', apellido = 'eliminado', dni = v_dni, telefono = '', email = '', observaciones = '',
    activo = false, anonimizado_en = now()
  where id = s.id;

  -- Su nombre deja de figurar en el historial del gimnasio (los montos y fechas se conservan).
  if length(v_nombre) > 3 then
    update auditoria set detalle = replace(detalle, v_nombre, 'Socio eliminado') where gym_id = s.gym_id and detalle like '%' || v_nombre || '%';
    update movimientos set descripcion = replace(descripcion, v_nombre, 'Socio eliminado') where gym_id = s.gym_id and descripcion like '%' || v_nombre || '%';
  end if;

  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Borró los datos personales de un socio', 'Socio eliminado · ref. ' || left(s.id::text, 8));
end $$;
revoke execute on function public.socio_anonimizar(uuid, text) from public, anon;
grant execute on function public.socio_anonimizar(uuid, text) to authenticated;
