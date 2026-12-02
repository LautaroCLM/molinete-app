-- =====================================================================
-- Monitoreo de errores propio (sin servicios externos).
-- Se guardan los errores del servidor (onRequestError de Next) y los que ven los usuarios en el
-- navegador (pantallas de error). Solo los lee el administrador de la plataforma (con la clave secreta).
-- Con freno: como mucho 300 por hora, y se conservan 30 días.
-- =====================================================================

create table public.errores_app (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  origen text not null check (origen in ('servidor', 'navegador')),
  mensaje text not null,
  digest text,
  ruta text,
  tipo text,
  navegador text,
  gym_id uuid references public.gyms (id) on delete set null
);
create index on public.errores_app (fecha desc);
-- Sin políticas: nadie la lee ni la escribe directo.
alter table public.errores_app enable row level security;

create or replace function public.registrar_error(
  p_origen text, p_mensaje text, p_digest text default null, p_ruta text default null, p_tipo text default null, p_navegador text default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_origen not in ('servidor', 'navegador') or coalesce(trim(p_mensaje), '') = '' then return; end if;
  if (select count(*) from errores_app where fecha > now() - interval '1 hour') >= 300 then return; end if;
  insert into errores_app (origen, mensaje, digest, ruta, tipo, navegador, gym_id)
  values (p_origen, left(trim(p_mensaje), 500), left(p_digest, 40), left(p_ruta, 300), left(p_tipo, 40), left(p_navegador, 200), mi_gym());
  if random() < 0.05 then delete from errores_app where fecha < now() - interval '30 days'; end if;
end $$;
revoke execute on function public.registrar_error(text, text, text, text, text, text) from public;
grant execute on function public.registrar_error(text, text, text, text, text, text) to anon, authenticated, service_role;
