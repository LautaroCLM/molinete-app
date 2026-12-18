-- =====================================================================
-- "Tus datos" en la app del socio: DNI, teléfono y email completos (ya no enmascarados)
-- y el contacto de emergencia. El perfil solo se entrega tras validar el PIN del socio
-- (qr_perfil, qr_pin_crear y las funciones que pasan por _qr_auth_pin), y son sus propios datos.
-- Misma función que 20261213000000_cumpleanos, con estas claves de más (pisan las enmascaradas).
-- =====================================================================

create or replace function public._qr_perfil(p_socio uuid)
returns json language sql stable security definer set search_path = public as $$
  select (_qr_perfil_base(p_socio)::jsonb || jsonb_build_object(
    'congelado_desde', s.congelado_desde,
    'congelado_hasta', s.congelado_hasta,
    'cumple_hoy', s.fecha_nacimiento is not null and (
      to_char(s.fecha_nacimiento, 'MM-DD') = to_char(h.hoy, 'MM-DD')
      or (to_char(s.fecha_nacimiento, 'MM-DD') = '02-29' and to_char(h.hoy, 'MM-DD') = '02-28'
          and extract(day from (date_trunc('year', h.hoy) + interval '1 month 28 days')) <> 29)
    ),
    'dni', nullif(trim(coalesce(s.dni, '')), ''),
    'telefono', nullif(trim(coalesce(s.telefono, '')), ''),
    'email', nullif(trim(coalesce(s.email, '')), ''),
    'emergencia_nombre', nullif(s.emergencia_nombre, ''),
    'emergencia_telefono', nullif(s.emergencia_telefono, '')
  ))::json
  from socios s
  cross join lateral (select _hoy_gym(s.gym_id) as hoy) h
  where s.id = p_socio
$$;
revoke execute on function public._qr_perfil(uuid) from public, anon, authenticated;
