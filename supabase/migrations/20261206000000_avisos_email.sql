-- =====================================================================
-- Avisos de cuota automáticos por email.
-- * gyms.avisos_email: el dueño los activa (por defecto, apagados).
-- * socios.avisos_email: el socio puede darse de baja desde el enlace del mail (o recepción).
-- * recordatorios.canal: los avisos quedan registrados igual que los de WhatsApp, para no repetirlos.
-- El envío lo hace una tarea diaria del servidor con la clave secreta.
-- =====================================================================

alter table public.gyms add column avisos_email boolean not null default false;
grant update (avisos_email) on public.gyms to authenticated; -- la política gyms_update exige dueño

alter table public.socios add column avisos_email boolean not null default true;

alter table public.recordatorios add column canal text not null default 'whatsapp' check (canal in ('whatsapp', 'email'));
