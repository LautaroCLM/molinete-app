-- La tabla gyms solo deja editar columnas con permiso explícito (ver 20261128000000_seguridad_columnas_y_codigo_alta).
-- Faltaba el de la comunidad: el dueño no podía activarla. La política gyms_update ya exige ser dueño.
-- socios.comunidad_visible queda sin permiso a propósito: solo la cambia el socio desde la app (qr_comunidad_visible).
grant update (comunidad_activa) on public.gyms to authenticated;

-- socios se edita por tabla completa (no por columna), así que el personal podría tocar comunidad_visible.
-- Mostrarse es decisión del socio: desde el panel solo se puede ocultar a alguien, nunca mostrarlo.
-- (qr_comunidad_visible es security definer: corre como su dueño y no entra en esta restricción.)
create or replace function public._comunidad_solo_socio()
returns trigger language plpgsql as $$
begin
  if new.comunidad_visible and not old.comunidad_visible and current_user in ('authenticated', 'anon') then
    new.comunidad_visible := false;
  end if;
  return new;
end $$;
create trigger socios_comunidad_solo_socio before update of comunidad_visible on public.socios
  for each row execute function public._comunidad_solo_socio();
