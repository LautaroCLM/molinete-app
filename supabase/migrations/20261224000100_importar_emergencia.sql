-- Importación desde Excel: suma las columnas opcionales del contacto de emergencia (misma función que 20261218000000).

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

    insert into socios (gym_id, nombre, apellido, dni, telefono, email, observaciones, fecha_alta, plan_id, vencimiento, fecha_nacimiento,
                        emergencia_nombre, emergencia_telefono)
    values (
      yo.gym_id, v_nombre, v_apellido, v_dni,
      left(trim(coalesce(f ->> 'telefono', '')), 40),
      left(trim(coalesce(f ->> 'email', '')), 120),
      left(trim(coalesce(f ->> 'observaciones', '')), 500),
      coalesce(nullif(f ->> 'fecha_alta', '')::date, current_date),
      v_plan,
      nullif(f ->> 'vencimiento', '')::date,
      v_nac,
      left(regexp_replace(trim(coalesce(f ->> 'emergencia_nombre', '')), '\s+', ' ', 'g'), 60),
      left(regexp_replace(coalesce(f ->> 'emergencia_telefono', ''), '[^0-9+]', '', 'g'), 20)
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
