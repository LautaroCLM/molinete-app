-- =====================================================================
-- Mediciones corporales: peso, altura, % de grasa, masa muscular y perímetros.
-- * Las carga el personal desde la ficha o el socio desde su app (con su PIN); los dos ven la evolución.
-- * Son datos de salud: solo el gimnasio del socio y el propio socio; se borran al anonimizar (Ley 25.326).
-- * No se editan: se borra y se vuelve a cargar (la borra quien la cargó o el dueño; el socio, las suyas).
-- =====================================================================

create table public.mediciones (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  socio_id uuid not null references public.socios (id) on delete cascade,
  fecha date not null check (fecha >= date '2000-01-01' and fecha <= current_date + 1),
  peso numeric(5, 1) check (peso between 20 and 400),
  altura numeric(4, 1) check (altura between 90 and 250),
  grasa numeric(4, 1) check (grasa between 2 and 75),
  musculo numeric(4, 1) check (musculo between 5 and 150),
  cintura numeric(4, 1) check (cintura between 30 and 250),
  cadera numeric(4, 1) check (cadera between 30 and 250),
  pecho numeric(4, 1) check (pecho between 30 and 250),
  brazo numeric(4, 1) check (brazo between 10 and 100),
  muslo numeric(4, 1) check (muslo between 20 and 150),
  notas text not null default '' check (length(notas) <= 300),
  origen text not null default 'personal' check (origen in ('personal', 'socio')),
  cargada_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint medicion_con_algun_dato check (num_nonnulls(peso, altura, grasa, musculo, cintura, cadera, pecho, brazo, muslo) > 0)
);
create index on public.mediciones (socio_id, fecha);
alter table public.mediciones enable row level security;
create policy mediciones_select on public.mediciones for select using (gym_id = mi_gym());
create policy mediciones_insert on public.mediciones for insert
  with check (gym_id = mi_gym() and origen = 'personal' and cargada_por = auth.uid());
create policy mediciones_delete on public.mediciones for delete
  using (gym_id = mi_gym() and (cargada_por = auth.uid() or es_dueno()));

-- El socio tiene que ser del mismo gimnasio y no estar anonimizado.
create or replace function public._medicion_coherente()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from socios where id = new.socio_id and gym_id = new.gym_id and anonimizado_en is null) then
    raise exception 'SOCIO_INEXISTENTE';
  end if;
  return new;
end $$;
revoke execute on function public._medicion_coherente() from public, anon, authenticated;
create trigger medicion_coherente before insert on public.mediciones
  for each row execute function public._medicion_coherente();

create or replace function public._borrar_mediciones_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then
    delete from mediciones where socio_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public._borrar_mediciones_anonimizado() from public, anon, authenticated;
create trigger borrar_mediciones_anonimizado after update of anonimizado_en on public.socios
  for each row execute function public._borrar_mediciones_anonimizado();

-- ---------- App del socio ----------
create or replace function public.qr_mediciones(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  return json_build_object('ok', true, 'mediciones', coalesce((
    select json_agg(json_build_object(
      'id', m.id, 'fecha', m.fecha, 'peso', m.peso, 'altura', m.altura, 'grasa', m.grasa, 'musculo', m.musculo,
      'cintura', m.cintura, 'cadera', m.cadera, 'pecho', m.pecho, 'brazo', m.brazo, 'muslo', m.muslo,
      'notas', m.notas, 'origen', m.origen
    ) order by m.fecha, m.created_at)
    from (select * from mediciones where socio_id = (v ->> 'socio_id')::uuid order by fecha desc, created_at desc limit 100) m
  ), '[]'::json));
end $$;

create or replace function public.qr_medicion_guardar(p_token text, p_dispositivo uuid, p_pin text, p_datos jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
  v_socio uuid;
  v_id uuid;
  n numeric;
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  v_socio := (v ->> 'socio_id')::uuid;
  if (select count(*) from mediciones where socio_id = v_socio and origen = 'socio' and created_at > now() - interval '1 day') >= 10 then
    return json_build_object('ok', false, 'error', 'MEDICION_LIMITE');
  end if;
  begin
    insert into mediciones (gym_id, socio_id, fecha, peso, altura, grasa, musculo, cintura, cadera, pecho, brazo, muslo, notas, origen, cargada_por)
    values (
      (v ->> 'gym_id')::uuid, v_socio,
      coalesce(nullif(p_datos ->> 'fecha', '')::date, _hoy_gym((v ->> 'gym_id')::uuid)),
      nullif(p_datos ->> 'peso', '')::numeric, nullif(p_datos ->> 'altura', '')::numeric,
      nullif(p_datos ->> 'grasa', '')::numeric, nullif(p_datos ->> 'musculo', '')::numeric,
      nullif(p_datos ->> 'cintura', '')::numeric, nullif(p_datos ->> 'cadera', '')::numeric,
      nullif(p_datos ->> 'pecho', '')::numeric, nullif(p_datos ->> 'brazo', '')::numeric,
      nullif(p_datos ->> 'muslo', '')::numeric,
      left(coalesce(p_datos ->> 'notas', ''), 300), 'socio', null
    ) returning id into v_id;
  exception when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
    return json_build_object('ok', false, 'error', 'MEDICION_INVALIDA');
  end;
  return json_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.qr_medicion_borrar(p_token text, p_dispositivo uuid, p_pin text, p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  delete from mediciones where id = p_id and socio_id = (v ->> 'socio_id')::uuid and origen = 'socio';
  if not found then return json_build_object('ok', false, 'error', 'MEDICION_INEXISTENTE'); end if;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.qr_mediciones(text, uuid, text), public.qr_medicion_guardar(text, uuid, text, jsonb), public.qr_medicion_borrar(text, uuid, text, uuid) from public;
grant execute on function public.qr_mediciones(text, uuid, text), public.qr_medicion_guardar(text, uuid, text, jsonb), public.qr_medicion_borrar(text, uuid, text, uuid) to anon, authenticated;
