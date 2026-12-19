-- Inicio a medida: cada persona elige qué bloques de Inicio ve y en qué orden (null = como viene de fábrica).
alter table public.perfiles add column inicio jsonb;

-- Guarda las preferencias de quien la llama (solo las suyas). La app ignora bloques que no reconoce.
create or replace function public.guardar_inicio(p_orden text[], p_ocultas text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  yo perfiles := _yo();
begin
  if coalesce(cardinality(p_orden), 0) > 40 or coalesce(cardinality(p_ocultas), 0) > 40
     or exists (select 1 from unnest(coalesce(p_orden, '{}') || coalesce(p_ocultas, '{}')) x where x !~ '^[a-z_]{1,30}$') then
    raise exception 'PREFERENCIAS_INVALIDAS';
  end if;
  update perfiles
     set inicio = case when p_orden is null then null else jsonb_build_object('orden', to_jsonb(p_orden), 'ocultas', to_jsonb(coalesce(p_ocultas, '{}'))) end
   where id = yo.id;
end $$;
revoke execute on function public.guardar_inicio(text[], text[]) from public, anon;
grant execute on function public.guardar_inicio(text[], text[]) to authenticated;
grant select (inicio) on public.perfiles to authenticated;
