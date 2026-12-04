-- =====================================================================
-- Cumpleaños: fecha de nacimiento opcional del socio.
-- * Inicio avisa quién cumple hoy y en la semana; la app del socio lo saluda.
-- * Es un dato personal: se borra al anonimizar (Ley 25.326) y no se puede volver a cargar.
-- =====================================================================

alter table public.socios add column fecha_nacimiento date
  check (fecha_nacimiento is null or (fecha_nacimiento >= date '1900-01-01' and fecha_nacimiento <= current_date));

create or replace function public._nacimiento_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null then
    if old.anonimizado_en is null then
      new.fecha_nacimiento := null;
    elsif new.fecha_nacimiento is not null then
      raise exception 'SOCIO_ANONIMIZADO';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public._nacimiento_anonimizado() from public, anon, authenticated;
create trigger nacimiento_anonimizado before update on public.socios
  for each row execute function public._nacimiento_anonimizado();

-- La app del socio sabe si hoy es su cumpleaños (el 29/2 se festeja el 28/2 los años no bisiestos).
create or replace function public._qr_perfil(p_socio uuid)
returns json language sql stable security definer set search_path = public as $$
  select (_qr_perfil_base(p_socio)::jsonb || jsonb_build_object(
    'congelado_desde', s.congelado_desde,
    'congelado_hasta', s.congelado_hasta,
    'cumple_hoy', s.fecha_nacimiento is not null and (
      to_char(s.fecha_nacimiento, 'MM-DD') = to_char(h.hoy, 'MM-DD')
      or (to_char(s.fecha_nacimiento, 'MM-DD') = '02-29' and to_char(h.hoy, 'MM-DD') = '02-28'
          and extract(day from (date_trunc('year', h.hoy) + interval '1 month 28 days')) <> 29)
    )
  ))::json
  from socios s
  cross join lateral (select _hoy_gym(s.gym_id) as hoy) h
  where s.id = p_socio
$$;
revoke execute on function public._qr_perfil(uuid) from public, anon, authenticated;
