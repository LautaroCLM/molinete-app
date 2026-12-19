-- Meta del mes: objetivo de ingresos y de socios nuevos que el dueño fija para su gimnasio (vale todos los meses
-- hasta que la cambie). La lee quien ve Reportes (los totales de plata); solo el dueño la cambia.

create table public.metas_gimnasio (
  gym_id uuid primary key references public.gyms(id) on delete cascade,
  ingresos numeric(14,2) check (ingresos is null or ingresos > 0),
  altas integer check (altas is null or altas > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.perfiles(id)
);
alter table public.metas_gimnasio enable row level security;
create policy metas_select on public.metas_gimnasio for select using (gym_id = (select mi_gym()) and (select puede_ver('reportes')));
revoke insert, update, delete on public.metas_gimnasio from anon, authenticated;

-- Sin valor (null) = sin meta para eso.
create or replace function public.guardar_meta(p_ingresos numeric, p_altas integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
begin
  if yo.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  if (p_ingresos is not null and (p_ingresos <= 0 or p_ingresos > 999999999999)) or (p_altas is not null and (p_altas <= 0 or p_altas > 100000)) then
    raise exception 'META_INVALIDA';
  end if;
  insert into metas_gimnasio (gym_id, ingresos, altas, updated_at, updated_by)
  values (yo.gym_id, p_ingresos, p_altas, now(), yo.id)
  on conflict (gym_id) do update set ingresos = excluded.ingresos, altas = excluded.altas, updated_at = now(), updated_by = yo.id;
  insert into auditoria (gym_id, usuario_id, accion, detalle)
  values (yo.gym_id, yo.id, 'Cambió la meta del mes',
          coalesce('Ingresos $ ' || p_ingresos::bigint, 'Sin meta de ingresos') || ' · ' || coalesce(p_altas || ' socios nuevos', 'sin meta de altas'));
end $$;
revoke execute on function public.guardar_meta(numeric, integer) from public, anon;
grant execute on function public.guardar_meta(numeric, integer) to authenticated;
