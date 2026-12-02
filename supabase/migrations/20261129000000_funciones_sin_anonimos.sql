-- =====================================================================
-- Las funciones del personal (dinero, stock, caja, reportes) ya fallaban sin sesión porque
-- exigen un usuario activo; ahora además los anónimos ni siquiera pueden llamarlas.
-- Las funciones del QR (qr_*) siguen abiertas: el socio no tiene sesión y se valida con token, celular y PIN.
-- mi_gym / mi_rol / es_dueno quedan como estaban: las usan las políticas RLS.
-- =====================================================================

do $$
declare f text;
begin
  foreach f in array array[
    'public.calcular_vencimiento(text,integer,text,integer,integer,date,date)',
    'public.cobrar(uuid,uuid,numeric,text)',
    'public.registrar_asistencia(uuid)',
    'public.vender(jsonb,text)',
    'public.abrir_caja(numeric,text)',
    'public.cerrar_caja(uuid,numeric,text)',
    'public.registrar_movimiento(text,text,numeric,text,text,boolean)',
    'public.anular_movimiento(uuid,text)',
    'public.ajustar_stock(uuid,text,integer,text)',
    'public.resumen_movimientos(timestamp with time zone,timestamp with time zone)',
    'public.movimientos_por_dia(timestamp with time zone,timestamp with time zone)',
    'public.asistencias_dia_hora(timestamp with time zone)',
    'public.ventas_por_producto(timestamp with time zone)',
    'public.registrar_acceso()',
    'public.qr_regenerar()',
    'public.proteger_stock()',
    'public.proteger_cuota()'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
