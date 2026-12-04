-- =====================================================================
-- Notificaciones push en la app del socio (Web Push estándar, claves VAPID).
-- * El socio las activa desde su perfil (con su PIN) en el celular vinculado.
-- * La suscripción queda atada a ese celular: si lo desvincula o se borran sus datos, se va con él.
-- * Solo el servidor (clave secreta) las lee para mandar avisos; nadie del panel ni sin sesión las ve.
-- =====================================================================

create table public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  socio_id uuid not null references public.socios (id) on delete cascade,
  dispositivo uuid not null references public.socio_dispositivos (token) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://[^\s]+$' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}={0,2}$'),
  -- QR de la sede con el que se activó: la notificación abre la app en ese enlace.
  qr_token text not null check (length(qr_token) between 1 and 100),
  creada_en timestamptz not null default now()
);
create index on public.push_suscripciones (socio_id);
alter table public.push_suscripciones enable row level security;
-- Sin políticas: solo las funciones de abajo y el servidor con la clave secreta.

alter table public.recordatorios drop constraint if exists recordatorios_canal_check;
alter table public.recordatorios add constraint recordatorios_canal_check check (canal in ('whatsapp', 'email', 'otro', 'push'));

create or replace function public.qr_push_suscribir(p_token text, p_dispositivo uuid, p_pin text, p_endpoint text, p_p256dh text, p_auth text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  if coalesce(p_endpoint, '') !~ '^https://[^\s]+$' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}={0,2}$'
     or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,32}={0,2}$' then
    return json_build_object('ok', false, 'error', 'SUSCRIPCION_INVALIDA');
  end if;
  -- El mismo endpoint (mismo navegador) pasa a ser de este socio y este celular.
  insert into push_suscripciones (gym_id, socio_id, dispositivo, endpoint, p256dh, auth, qr_token)
  values ((v ->> 'gym_id')::uuid, (v ->> 'socio_id')::uuid, p_dispositivo, p_endpoint, p_p256dh, p_auth, p_token)
  on conflict (endpoint) do update set
    gym_id = excluded.gym_id, socio_id = excluded.socio_id, dispositivo = excluded.dispositivo,
    p256dh = excluded.p256dh, auth = excluded.auth, qr_token = excluded.qr_token, creada_en = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.qr_push_desuscribir(p_token text, p_dispositivo uuid, p_pin text, p_endpoint text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  delete from push_suscripciones where endpoint = p_endpoint and socio_id = (v ->> 'socio_id')::uuid;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.qr_push_suscribir(text, uuid, text, text, text, text), public.qr_push_desuscribir(text, uuid, text, text) from public;
grant execute on function public.qr_push_suscribir(text, uuid, text, text, text, text), public.qr_push_desuscribir(text, uuid, text, text) to anon, authenticated;

-- Se borran con los datos del socio (Ley 25.326), aunque el celular siga en la tabla.
create or replace function public._borrar_push_anonimizado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.anonimizado_en is not null and old.anonimizado_en is null then
    delete from push_suscripciones where socio_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public._borrar_push_anonimizado() from public, anon, authenticated;
create trigger borrar_push_anonimizado after update of anonimizado_en on public.socios
  for each row execute function public._borrar_push_anonimizado();
