-- Rol "profesor": da clases y arma rutinas. Ve socios (sin pagos), anota y saca de las clases, marca quién vino,
-- crea y asigna rutinas y carga mediciones. No cobra, no vende, no usa la caja, no toca stock, no registra
-- llegadas ni edita socios.

alter table public.perfiles drop constraint perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('dueno', 'recepcionista', 'profesor'));

create or replace function public.es_profesor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() = 'profesor', false)
$$;
grant execute on function public.es_profesor() to authenticated;

-- Corta las funciones de mostrador (plata, caja, stock, llegadas) para el profesor. Sin sesión de usuario
-- (servidor, webhooks) mi_rol() es null y no corta.
create or replace function public._no_profesor()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if mi_rol() = 'profesor' then raise exception 'SIN_PERMISO'; end if;
end $$;
revoke execute on function public._no_profesor() from public, anon;
grant execute on function public._no_profesor() to authenticated;

-- ---------- Lectura y escritura directa (RLS) ----------
alter policy pagos_select on public.pagos
  using (gym_id = (select mi_gym()) and not (select es_profesor()));
alter policy pagos_online_select on public.pagos_online
  using (gym_id = (select mi_gym()) and not (select es_profesor()));
alter policy recordatorios_select on public.recordatorios
  using (gym_id = (select mi_gym()) and not (select es_profesor()));
alter policy socios_insert on public.socios
  with check (gym_id = (select mi_gym()) and not (select es_profesor()));
alter policy socios_update on public.socios
  using (gym_id = (select mi_gym()) and not (select es_profesor()))
  with check (gym_id = (select mi_gym()));

-- ---------- Funciones ----------
-- Se reescriben sobre su definición actual (para no duplicar cuerpos largos) y se controla que el cambio entre
-- exactamente una vez. Si alguna migración futura las vuelve a crear, tiene que conservar estas líneas:
-- `npm run verificar` lo controla en la sección "Rol profesor".
do $$
declare
  f regprocedure;
  def text;
  nuevo text;
begin
  -- Mostrador: el profesor queda afuera.
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cobrar', 'vender', 'abrir_caja', 'ajustar_stock', 'registrar_asistencia', 'registrar_asistencia_diferida')
  loop
    def := pg_get_functiondef(f);
    -- Primer "begin" = inicio del bloque principal (la sección declare no puede contenerlo).
    nuevo := regexp_replace(def, '\ybegin\y', E'begin\n  perform _no_profesor();');
    if nuevo = def then raise exception 'No se pudo restringir %', f; end if;
    execute nuevo;
  end loop;

  -- Clases y rutinas: el profesor puede, como recepción.
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('reservar_clase', 'cancelar_reserva', 'quitar_de_espera', 'marcar_asistencia_clase',
                        'guardar_rutina', 'archivar_rutina', 'duplicar_rutina', 'asignar_rutina', 'quitar_rutina',
                        'guardar_ejercicio_biblioteca', 'eliminar_ejercicio_biblioteca')
  loop
    def := pg_get_functiondef(f);
    if (select count(*) from regexp_matches(def, '''recepcionista''\)', 'g')) <> 1 then raise exception 'Revisar a mano %', f; end if;
    execute replace(def, '''recepcionista'')', '''recepcionista'', ''profesor'')');
  end loop;
end $$;

-- ---------- Profesor a cargo de cada clase ----------
alter table public.clases_horarios add column profesor_id uuid references public.perfiles (id) on delete set null;

create or replace function public.guardar_horario_clase(p_horario jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_id uuid := nullif(p_horario ->> 'id', '')::uuid;
  v_act text := trim(coalesce(p_horario ->> 'actividad', ''));
  v_inst text := trim(coalesce(p_horario ->> 'instructor', ''));
  v_prof uuid := nullif(p_horario ->> 'profesor_id', '')::uuid;
  v_dia int := (p_horario ->> 'dia_semana')::int;
  v_hora time := (p_horario ->> 'hora')::time;
  v_dur int := coalesce((p_horario ->> 'duracion_min')::int, 60);
  v_cupo int := (p_horario ->> 'cupo')::int;
  pr perfiles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_act) not between 2 and 60 then raise exception 'CLASE_INVALIDA' using detail = 'La actividad tiene que tener entre 2 y 60 letras.'; end if;
  if v_dia is null or v_dia not between 1 and 7 or v_hora is null then raise exception 'CLASE_INVALIDA' using detail = 'Elegí el día y la hora.'; end if;
  if v_cupo is null or v_cupo not between 1 and 200 then raise exception 'CLASE_INVALIDA' using detail = 'El cupo va de 1 a 200.'; end if;
  if v_dur not between 15 and 240 then raise exception 'CLASE_INVALIDA' using detail = 'La duración va de 15 a 240 minutos.'; end if;
  if v_prof is not null then
    select * into pr from perfiles where id = v_prof and gym_id = yo.gym_id and rol = 'profesor';
    if not found then raise exception 'CLASE_INVALIDA' using detail = 'Ese profesor no es de este gimnasio.'; end if;
    -- Sin instructor escrito, la clase muestra el nombre del profesor.
    if v_inst = '' then v_inst := trim(pr.nombre || ' ' || pr.apellido); end if;
  end if;
  if v_id is null then
    insert into clases_horarios (gym_id, actividad, instructor, profesor_id, dia_semana, hora, duracion_min, cupo)
    values (yo.gym_id, v_act, left(v_inst, 60), v_prof, v_dia, v_hora, v_dur, v_cupo) returning id into v_id;
  else
    update clases_horarios set actividad = v_act, instructor = left(v_inst, 60), profesor_id = v_prof, dia_semana = v_dia, hora = v_hora, duracion_min = v_dur, cupo = v_cupo
    where id = v_id and gym_id = yo.gym_id;
    if not found then raise exception 'CLASE_INEXISTENTE'; end if;
  end if;
  return v_id;
end $$;

-- ---------- Rol de cada usuario ----------
-- El dueño pasa a alguien de su equipo entre recepción y profesor (no a dueño, ni a sí mismo).
create or replace function public.cambiar_rol_usuario(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  pr perfiles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if p_rol not in ('recepcionista', 'profesor') then raise exception 'ROL_INVALIDO'; end if;
  select * into pr from perfiles where id = p_usuario and gym_id = yo.gym_id for update;
  if not found then raise exception 'USUARIO_INEXISTENTE'; end if;
  if pr.id = yo.id or pr.rol = 'dueno' then raise exception 'ROL_INVALIDO'; end if;
  if pr.rol = p_rol then return; end if;
  update perfiles set rol = p_rol where id = pr.id;
  -- Deja de ser profesor: sus clases quedan sin profesor asignado (el nombre escrito se conserva).
  if p_rol <> 'profesor' then update clases_horarios set profesor_id = null where profesor_id = pr.id; end if;
end $$;
revoke execute on function public.cambiar_rol_usuario(uuid, text) from public, anon;
grant execute on function public.cambiar_rol_usuario(uuid, text) to authenticated;

-- El administrador de Molinete también puede dar de alta profesores.
do $$
declare
  def text := pg_get_functiondef('public.agregar_empleado_admin(uuid, text, text, text, text)'::regprocedure);
  nuevo text;
begin
  nuevo := replace(def, 'if p_rol not in (''dueno'', ''recepcionista'')', 'if p_rol not in (''dueno'', ''recepcionista'', ''profesor'')');
  nuevo := replace(nuevo, 'case p_rol when ''dueno'' then ''Dueño'' else ''Recepción'' end', 'case p_rol when ''dueno'' then ''Dueño'' when ''profesor'' then ''Profesor'' else ''Recepción'' end');
  if nuevo = def or (select count(*) from regexp_matches(nuevo, '''profesor''', 'g')) <> 2 then raise exception 'Revisar agregar_empleado_admin'; end if;
  execute nuevo;
end $$;
