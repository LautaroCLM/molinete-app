-- =====================================================================
-- Notas y tareas del equipo: "Llamar a Juan el lunes", "Le debemos el cambio".
-- * Las ve todo el equipo del gimnasio; se pueden asignar a alguien y atar a un socio.
-- * Cualquiera del equipo las crea y las marca hechas; las borra quien la creó o el dueño.
-- =====================================================================

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  texto text not null check (length(trim(texto)) between 1 and 300),
  socio_id uuid references public.socios (id) on delete cascade,
  para date,
  asignada_a uuid references public.perfiles (id) on delete set null,
  creada_por uuid not null default auth.uid() references public.perfiles (id),
  creada_en timestamptz not null default now(),
  hecha_en timestamptz,
  hecha_por uuid references public.perfiles (id)
);
create index on public.tareas (gym_id, hecha_en, para);
create index on public.tareas (socio_id);
alter table public.tareas enable row level security;
create policy tareas_select on public.tareas for select using (gym_id = mi_gym());
create policy tareas_insert on public.tareas for insert with check (gym_id = mi_gym() and creada_por = auth.uid());
create policy tareas_update on public.tareas for update using (gym_id = mi_gym()) with check (gym_id = mi_gym());
create policy tareas_delete on public.tareas for delete using (gym_id = mi_gym() and (creada_por = auth.uid() or es_dueno()));

-- Coherencia: socio y asignado del mismo gimnasio; quién la creó no se cambia; "hecha" registra quién.
create or replace function public._tareas_coherentes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.socio_id is not null and not exists (select 1 from socios where id = new.socio_id and gym_id = new.gym_id) then
    raise exception 'SOCIO_INEXISTENTE';
  end if;
  if new.asignada_a is not null and not exists (select 1 from perfiles where id = new.asignada_a and gym_id = new.gym_id) then
    raise exception 'USUARIO_INEXISTENTE';
  end if;
  if tg_op = 'UPDATE' then
    new.creada_por := old.creada_por;
    new.creada_en := old.creada_en;
    new.gym_id := old.gym_id;
  end if;
  if new.hecha_en is not null and (tg_op = 'INSERT' or old.hecha_en is null) then
    new.hecha_en := now();
    new.hecha_por := auth.uid();
  elsif new.hecha_en is null then
    new.hecha_por := null;
  else
    new.hecha_por := old.hecha_por;
    new.hecha_en := old.hecha_en;
  end if;
  return new;
end $$;
revoke execute on function public._tareas_coherentes() from public, anon, authenticated;
create trigger tareas_coherentes before insert or update on public.tareas
  for each row execute function public._tareas_coherentes();

-- El texto puede tener datos del socio: se borran con sus datos (Ley 25.326).
create or replace function public._borrar_tareas_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then
    delete from tareas where socio_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public._borrar_tareas_anonimizado() from public, anon, authenticated;
create trigger borrar_tareas_anonimizado after update of anonimizado_en on public.socios
  for each row execute function public._borrar_tareas_anonimizado();
