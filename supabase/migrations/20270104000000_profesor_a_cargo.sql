-- Profesor a cargo de una clase: cualquiera que pueda editar Clases (el dueño, Profesor, Recepción o un rol
-- propio con ese permiso), no solo el rol Profesor de fábrica. Si alguien deja de poder editar Clases (cambio de
-- rol o de permisos del rol), sus clases quedan sin profesor asignado; el nombre escrito se conserva.

create or replace function public._da_clases(p_perfil perfiles)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_perfil.rol = 'dueno' or exists (
    select 1 from roles r where r.id = p_perfil.rol_id and r.permisos ->> 'clases' = 'editar'))
$$;
revoke execute on function public._da_clases(perfiles) from public, anon, authenticated;

-- Saca como profesor a cargo a quien del gimnasio ya no pueda editar Clases.
create or replace function public._limpiar_profesores(p_gym uuid)
returns void language sql security definer set search_path = public as $$
  update clases_horarios h set profesor_id = null
   where h.gym_id = p_gym and h.profesor_id is not null
     and not exists (select 1 from perfiles p where p.id = h.profesor_id and p.gym_id = p_gym and _da_clases(p))
$$;
revoke execute on function public._limpiar_profesores(uuid) from public, anon, authenticated;

-- guardar_horario_clase: acepta a quien pueda editar Clases (se reemplaza exactamente la búsqueda anterior).
do $$
declare
  def text;
  viejo constant text := 'select * into pr from perfiles where id = v_prof and gym_id = yo.gym_id and rol = ''profesor'';
    if not found then raise exception ''CLASE_INVALIDA'' using detail = ''Ese profesor no es de este gimnasio.''; end if;';
  nuevo constant text := 'select * into pr from perfiles where id = v_prof and gym_id = yo.gym_id;
    if not found or not _da_clases(pr) then raise exception ''CLASE_INVALIDA'' using detail = ''Esa persona no puede dar clases: su rol no puede editar Clases.''; end if;';
begin
  select pg_get_functiondef('public.guardar_horario_clase'::regproc) into def;
  def := replace(def, E'\r\n', E'\n');
  if (length(def) - length(replace(def, viejo, ''))) / length(viejo) <> 1 then raise exception 'Revisar a mano guardar_horario_clase'; end if;
  execute replace(def, viejo, nuevo);
end $$;

-- cambiar_rol_usuario: igual que antes, pero limpia según el permiso de Clases del rol nuevo.
create or replace function public.cambiar_rol_usuario(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  pr perfiles;
  r roles;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  r := _rol_del_gimnasio(yo.gym_id, p_rol);
  select * into pr from perfiles where id = p_usuario and gym_id = yo.gym_id for update;
  if not found then raise exception 'USUARIO_INEXISTENTE'; end if;
  if pr.id = yo.id or pr.rol = 'dueno' then raise exception 'ROL_INVALIDO'; end if;
  if pr.rol_id = r.id then return; end if;
  update perfiles set rol_id = r.id where id = pr.id;
  perform _limpiar_profesores(yo.gym_id);
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Cambio de rol', trim(pr.nombre || ' ' || pr.apellido) || ' · ' || r.nombre);
end $$;

-- guardar_rol: si el rol deja de poder editar Clases, sus personas dejan de estar a cargo de clases.
create or replace function public.guardar_rol(p_id uuid, p_nombre text, p_permisos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_id uuid;
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if length(v_nombre) < 2 or length(v_nombre) > 40 then raise exception 'ROL_NOMBRE_INVALIDO'; end if;
  if p_permisos is null or not _permisos_validos(p_permisos) then raise exception 'PERMISOS_INVALIDOS'; end if;
  if exists (select 1 from roles where gym_id = yo.gym_id and lower(trim(nombre)) = lower(v_nombre) and id is distinct from p_id) then
    raise exception 'ROL_REPETIDO';
  end if;

  if p_id is null then
    if (select count(*) from roles where gym_id = yo.gym_id) >= 20 then raise exception 'DEMASIADOS_ROLES'; end if;
    insert into roles (gym_id, nombre, permisos) values (yo.gym_id, v_nombre, p_permisos) returning id into v_id;
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Roles', 'Creó el rol ' || v_nombre);
  else
    update roles set nombre = v_nombre, permisos = p_permisos where id = p_id and gym_id = yo.gym_id returning id into v_id;
    if v_id is null then raise exception 'ROL_INVALIDO'; end if;
    perform _limpiar_profesores(yo.gym_id);
    insert into auditoria (gym_id, usuario_id, accion, detalle) values (yo.gym_id, yo.id, 'Roles', 'Cambió los permisos de ' || v_nombre);
  end if;
  return v_id;
end $$;
