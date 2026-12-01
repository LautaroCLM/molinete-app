-- =====================================================================
-- Precios de productos visibles para los socios (solo consulta, sin compra)
-- * productos.visible_socios: el personal elige qué productos se muestran (por defecto, ninguno).
-- * productos.ubicacion: dónde está el producto en el gimnasio (heladera o mostrador).
-- * qr_productos: devuelve solo nombre, categoría, precio y ubicación (nunca costo ni stock).
-- =====================================================================

alter table public.productos
  add column visible_socios boolean not null default false,
  add column ubicacion text not null default 'mostrador' check (ubicacion in ('heladera', 'mostrador'));

create or replace function public.qr_productos(p_token text, p_dispositivo uuid, p_pin text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v json := _qr_auth_pin(p_token, p_dispositivo, p_pin);
begin
  if (v ->> 'ok')::boolean is not true then return v; end if;
  return json_build_object('ok', true, 'productos', coalesce((
    select json_agg(json_build_object('nombre', p.nombre, 'categoria', p.categoria, 'precio', p.precio, 'ubicacion', p.ubicacion)
                    order by p.categoria, p.nombre)
    from productos p
    where p.gym_id = (v ->> 'gym_id')::uuid and p.activo and p.visible_socios
  ), '[]'::json));
end $$;

revoke execute on function public.qr_productos(text, uuid, text) from public;
grant execute on function public.qr_productos(text, uuid, text) to anon, authenticated;
