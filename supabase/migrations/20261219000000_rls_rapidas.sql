-- Políticas RLS más rápidas, mismas reglas.
--
-- Las políticas llamaban a mi_gym(), es_dueno(), mi_rol(), mi_sede() y auth.uid() directamente,
-- y Postgres las evaluaba una vez por fila (son security definer, no se pueden "inlinear").
-- Envueltas en (select …) se calculan una sola vez por consulta (initplan).
-- Medido en local como dueño: 1.400 movimientos de ~41 ms a ~2 ms; 730 pagos de ~15 ms a ~1 ms.
-- Generado desde pg_policies: solo cambia la forma de llamar a esas funciones.

alter policy asistencias_select on public.asistencias
  using (gym_id = (select mi_gym()));
alter policy auditoria_select on public.auditoria
  using ((gym_id = (select mi_gym())) AND (select es_dueno()));
alter policy aumentos_precios_select on public.aumentos_precios
  using ((gym_id = (select mi_gym())) AND (select es_dueno()));
alter policy biblioteca_select on public.biblioteca_ejercicios
  using (gym_id = (select mi_gym()));
alter policy cajas_select on public.cajas
  using ((gym_id = (select mi_gym())) AND ((select es_dueno()) OR (usuario_id = (select auth.uid()))));
alter policy clases_espera_select on public.clases_espera
  using (gym_id = (select mi_gym()));
alter policy clases_horarios_select on public.clases_horarios
  using (gym_id = (select mi_gym()));
alter policy clases_reservas_select on public.clases_reservas
  using (gym_id = (select mi_gym()));
alter policy congelamientos_select on public.congelamientos
  using (gym_id = (select mi_gym()));
alter policy descuentos_insert on public.descuentos
  with check ((gym_id = (select mi_gym())) AND (select es_dueno()));
alter policy descuentos_select on public.descuentos
  using (gym_id = (select mi_gym()));
alter policy descuentos_update on public.descuentos
  using ((gym_id = (select mi_gym())) AND (select es_dueno()))
  with check (gym_id = (select mi_gym()));
alter policy entrenamiento_series_select on public.entrenamiento_series
  using (gym_id = (select mi_gym()));
alter policy entrenamientos_select on public.entrenamientos
  using (gym_id = (select mi_gym()));
alter policy gyms_select on public.gyms
  using (id = (select mi_gym()));
alter policy gyms_update on public.gyms
  using ((id = (select mi_gym())) AND (select es_dueno()))
  with check (id = (select mi_gym()));
alter policy mediciones_delete on public.mediciones
  using ((gym_id = (select mi_gym())) AND ((cargada_por = (select auth.uid())) OR (select es_dueno())));
alter policy mediciones_insert on public.mediciones
  with check ((gym_id = (select mi_gym())) AND (origen = 'personal'::text) AND (cargada_por = (select auth.uid())));
alter policy mediciones_select on public.mediciones
  using (gym_id = (select mi_gym()));
alter policy movimientos_select on public.movimientos
  using ((gym_id = (select mi_gym())) AND ((select es_dueno()) OR (usuario_id = (select auth.uid()))));
alter policy movimientos_stock_select on public.movimientos_stock
  using (gym_id = (select mi_gym()));
alter policy pagos_select on public.pagos
  using (gym_id = (select mi_gym()));
alter policy pagos_online_select on public.pagos_online
  using (gym_id = (select mi_gym()));
alter policy perfiles_select on public.perfiles
  using ((gym_id = (select mi_gym())) OR (id = (select auth.uid())));
alter policy perfiles_update on public.perfiles
  using ((gym_id = (select mi_gym())) AND (select es_dueno()))
  with check (gym_id = (select mi_gym()));
alter policy planes_insert on public.planes
  with check ((gym_id = (select mi_gym())) AND (select es_dueno()));
alter policy planes_select on public.planes
  using (gym_id = (select mi_gym()));
alter policy planes_update on public.planes
  using ((gym_id = (select mi_gym())) AND (select es_dueno()))
  with check (gym_id = (select mi_gym()));
alter policy productos_insert on public.productos
  with check ((gym_id = (select mi_gym())) AND (select es_dueno()));
alter policy productos_select on public.productos
  using (gym_id = (select mi_gym()));
alter policy productos_update on public.productos
  using ((gym_id = (select mi_gym())) AND (select es_dueno()))
  with check (gym_id = (select mi_gym()));
alter policy recordatorios_select on public.recordatorios
  using (gym_id = (select mi_gym()));
alter policy rutina_dias_select on public.rutina_dias
  using ((gym_id = (select mi_gym())) AND (EXISTS ( SELECT 1
   FROM rutinas r
  WHERE (r.id = rutina_dias.rutina_id))));
alter policy rutina_ejercicios_select on public.rutina_ejercicios
  using ((gym_id = (select mi_gym())) AND (EXISTS ( SELECT 1
   FROM rutina_dias d
  WHERE (d.id = rutina_ejercicios.dia_id))));
alter policy rutinas_select on public.rutinas
  using ((gym_id = (select mi_gym())) AND (socio_id IS NULL));
alter policy sedes_select on public.sedes
  using (gym_id = (select mi_gym()));
alter policy sedes_update on public.sedes
  using ((gym_id = (select mi_gym())) AND (select es_dueno()))
  with check (gym_id = (select mi_gym()));
alter policy socio_rutinas_select on public.socio_rutinas
  using (gym_id = (select mi_gym()));
alter policy socios_insert on public.socios
  with check (gym_id = (select mi_gym()));
alter policy socios_select on public.socios
  using (gym_id = (select mi_gym()));
alter policy socios_update on public.socios
  using (gym_id = (select mi_gym()))
  with check (gym_id = (select mi_gym()));
alter policy stock_sedes_select on public.stock_sedes
  using (gym_id = (select mi_gym()));
alter policy tareas_delete on public.tareas
  using ((gym_id = (select mi_gym())) AND ((creada_por = (select auth.uid())) OR (select es_dueno())));
alter policy tareas_insert on public.tareas
  with check ((gym_id = (select mi_gym())) AND (creada_por = (select auth.uid())));
alter policy tareas_select on public.tareas
  using (gym_id = (select mi_gym()));
alter policy tareas_update on public.tareas
  using (gym_id = (select mi_gym()))
  with check (gym_id = (select mi_gym()));
