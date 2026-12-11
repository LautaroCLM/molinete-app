-- Búsqueda de socios en el servidor (Ctrl+K, registrar llegada y cobrar).
--
-- Antes el panel mandaba al navegador el índice de TODOS los socios en cada pantalla (~1 MB con 3.000).
-- Ahora el navegador pide solo lo que se escribe y la base devuelve hasta 50 candidatos; el servidor
-- calcula el estado de la cuota y los ordena. Respeta RLS (security invoker): solo socios del propio gimnasio.
-- Sin acentos ni mayúsculas: "pena" encuentra "Peña". Con solo números (y puntos) busca por DNI.

create or replace function public.buscar_socios(p_q text, p_limite int default 30)
returns setof public.socios language sql stable security invoker set search_path = public as $fn$
  with q as (
    select
      translate(lower(trim(coalesce(p_q, ''))), 'áéíóúüñàèìòù', 'aeiouunaeiou') as texto,
      replace(trim(coalesce(p_q, '')), '.', '') as numeros,
      trim(coalesce(p_q, '')) ~ '^[0-9.]+$' as es_dni
  )
  select s.*
  from socios s, q
  where s.anonimizado_en is null
    and length(q.texto) > 0
    and (
      (q.es_dni and s.dni like '%' || q.numeros || '%')
      or (not q.es_dni and not exists (
        select 1 from regexp_split_to_table(q.texto, '[[:space:]]+') as p
        where translate(lower(s.nombre || ' ' || s.apellido), 'áéíóúüñàèìòù', 'aeiouunaeiou') not like '%' || p || '%'
      ))
    )
  order by (q.es_dni and s.dni like q.numeros || '%') desc, s.activo desc, s.apellido, s.nombre
  limit least(greatest(coalesce(p_limite, 30), 1), 50)
$fn$;

revoke all on function public.buscar_socios(text, int) from public, anon;
grant execute on function public.buscar_socios(text, int) to authenticated;
