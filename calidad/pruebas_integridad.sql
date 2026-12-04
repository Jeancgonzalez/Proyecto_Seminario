-- =====================================================================
-- GIMNASIO ENERGÍA TOTAL · Verificaciones de integridad
-- Una sola consulta. Devuelve 14 controles; cada fila debe tener "violaciones" = 0.
-- Córrela después de schema.sql + seed.sql y antes de cada ensayo.
-- =====================================================================
select verificacion, violaciones,
       case when violaciones = 0 then 'OK' else 'REVISAR' end as resultado
from (
  select 'asistencias sin socio' as verificacion, count(*) as violaciones
    from asistencias a left join socios s using (documento) where s.documento is null
  union all
  select 'reservas sin socio', count(*)
    from reservas r left join socios s using (documento) where s.documento is null
  union all
  select 'reservas sin clase', count(*)
    from reservas r left join clases c on c.id = r.id_clase where c.id is null
  union all
  select 'renovaciones sin socio', count(*)
    from renovaciones r left join socios s using (documento) where s.documento is null
  union all
  select 'documento con formato inválido (no 6 a 12 dígitos)', count(*)
    from socios where documento !~ '^[0-9]{6,12}$'
  union all
  select 'plan fuera del catálogo', count(*)
    from socios s left join planes p on p.plan = s.plan where p.plan is null
  union all
  select 'vencimiento anterior al inicio', count(*)
    from socios where fecha_vencimiento < fecha_inicio
  union all
  select 'clases con más confirmadas que cupo', count(*) from (
      select c.id from clases c
      join reservas r on r.id_clase = c.id and r.estado = 'confirmada'
      group by c.id, c.cupo_maximo having count(*) > c.cupo_maximo) x
  union all
  select 'reservas activas duplicadas (misma clase y socio)', count(*) from (
      select 1 from reservas where estado <> 'cancelada'
      group by id_clase, documento having count(*) > 1) x
  union all
  select 'asistencias después del vencimiento', count(*)
    from asistencias a join socios s using (documento)
    where (a.fecha_hora at time zone 'America/Bogota')::date > s.fecha_vencimiento
  union all
  select 'ultima_asistencia distinta de la última asistencia real', count(*)
    from socios s
    left join (select documento, max((fecha_hora at time zone 'America/Bogota')::date) as ult
               from asistencias group by documento) a using (documento)
    where s.ultima_asistencia is distinct from a.ult
  union all
  select 'socios sin radicado', count(*) from socios where radicado is null
  union all
  select 'reservas sin radicado', count(*) from reservas where radicado is null
  union all
  select 'activos + inactivos distinto del total de socios', count(*)
    from ind_socios_activos_inactivos
    where socios_activos + socios_inactivos <> total_socios
) v
order by (violaciones = 0), verificacion;
