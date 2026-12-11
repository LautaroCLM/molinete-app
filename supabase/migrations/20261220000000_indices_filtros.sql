-- Índices para filtros que hoy recorren la tabla entera.
--
-- * pagos (gym_id, fecha): toda lectura de pagos filtra por gimnasio (RLS) y casi siempre por fecha
--   (reportes, descuentos de los últimos 30 días, primeros pasos). Solo existía (socio_id, fecha).
-- * pagos (movimiento_id): anular un cobro busca su pago por el movimiento.
-- * movimientos (usuario_id, fecha): recepción solo ve sus propios movimientos (RLS usuario_id = uid).
-- * socios (plan_id): conteos por plan y el chequeo de la clave foránea al tocar un plan.

create index if not exists pagos_gym_id_fecha_idx on public.pagos (gym_id, fecha desc);
create index if not exists pagos_movimiento_id_idx on public.pagos (movimiento_id);
create index if not exists movimientos_usuario_id_fecha_idx on public.movimientos (usuario_id, fecha desc);
create index if not exists socios_plan_id_idx on public.socios (plan_id);
