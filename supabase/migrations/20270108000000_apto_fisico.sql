-- Apto físico: fecha en que vence el certificado médico de cada socio y si el gimnasio lo pide.
alter table public.socios add column apto_vence date;
alter table public.gyms add column exigir_apto boolean not null default false;

grant update (apto_vence) on public.socios to authenticated;
grant update (exigir_apto) on public.gyms to authenticated;

-- Al borrar los datos personales del socio (Ley 25.326) también se va el dato de salud.
create or replace function public._apto_al_anonimizar()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then new.apto_vence := null; end if;
  return new;
end $$;
create trigger apto_al_anonimizar before update of anonimizado_en on public.socios
  for each row execute function public._apto_al_anonimizar();
