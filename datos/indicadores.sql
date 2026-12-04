-- =====================================================================
-- GIMNASIO ENERGÍA TOTAL · Indicadores (4 exigidos por el caso)
-- Requiere schema.sql. Se puede repetir sin problema.
--
-- Todas las fechas y horas se calculan en America/Bogota: los timestamps
-- de asistencias se guardan en UTC y, sin convertir, la franja horaria
-- saldría corrida 5 horas.
--
-- Uso rápido (SQL Editor de Supabase o desde el MCP):
--   select * from ind_socios_activos_inactivos;
--   select * from ind_tasa_renovacion();                      -- últimos 30 días
--   select * from ind_tasa_renovacion('2026-11-01','2026-11-30');
--   select * from ind_asistencia_franja();                    -- todo el historial
--   select * from ind_ingresos_por_plan('2026-11-01','2026-11-30');
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Socios activos frente a inactivos
--    Inactivo = más de 14 días sin asistir (si nunca asistió, se cuenta
--    desde fecha_inicio). Es distinto de "membresía vencida": un socio
--    puede estar vigente e inactivo, y ese es el que se quiere retener.
-- ---------------------------------------------------------------------
create or replace view ind_socios_activos_inactivos with (security_invoker = true) as
with base as (
  select hoy_bogota() - coalesce(ultima_asistencia, fecha_inicio) as dias_sin_asistir,
         fecha_vencimiento >= hoy_bogota() as vigente
  from socios
)
select count(*) filter (where dias_sin_asistir <= 14)                  as socios_activos,
       count(*) filter (where dias_sin_asistir >  14)                  as socios_inactivos,
       count(*)                                                        as total_socios,
       round(100.0 * count(*) filter (where dias_sin_asistir > 14)
             / nullif(count(*), 0), 1)                                 as porcentaje_inactivos,
       count(*) filter (where dias_sin_asistir > 14 and vigente)       as inactivos_con_membresia_vigente
from base;

-- ---------------------------------------------------------------------
-- 2. Tasa de renovación en un periodo
--    Vencimientos del periodo = planes que vencieron y se renovaron
--                             + planes que vencieron y NO se renovaron.
--    renovados    : renovaciones (tipo 'renovacion') cuyo plan anterior
--                   vencía dentro del periodo (si falta ese dato, se usa
--                   la fecha de la renovación).
--    no_renovados : socios cuyo vencimiento actual cayó en el periodo y
--                   ya pasó. Si hubieran renovado, su vencimiento ya se
--                   habría movido hacia adelante.
--    Limitación: quien renueva antes de vencer cuenta en el periodo del
--    vencimiento que reemplazó.
-- ---------------------------------------------------------------------
create or replace function ind_tasa_renovacion(
  p_desde date default hoy_bogota() - 30,
  p_hasta date default hoy_bogota())
returns table (desde date, hasta date, vencimientos bigint, renovados bigint,
               no_renovados bigint, tasa_renovacion numeric)
language sql stable as $$
  with r as (
    select count(distinct documento) as n
    from renovaciones
    where tipo = 'renovacion'
      and coalesce(fecha_vencimiento_anterior, fecha) between p_desde and p_hasta
  ), nr as (
    select count(*) as n
    from socios
    where fecha_vencimiento between p_desde and p_hasta
      and fecha_vencimiento < hoy_bogota()
  )
  select p_desde, p_hasta, r.n + nr.n, r.n, nr.n,
         round(100.0 * r.n / nullif(r.n + nr.n, 0), 1)
  from r, nr
$$;

-- ---------------------------------------------------------------------
-- 3. Asistencia por franja horaria (hora de Colombia)
--    mañana 06:00-11:59 · tarde 12:00-17:59 · noche 18:00-23:59
--    otra_horario: 00:00-05:59, para no perder ningún ingreso
-- ---------------------------------------------------------------------
create or replace function ind_asistencia_franja(
  p_desde date default null,
  p_hasta date default null)
returns table (franja text, asistencias bigint, porcentaje numeric)
language sql stable as $$
  with a as (
    select extract(hour from fecha_hora at time zone 'America/Bogota')::int as h
    from asistencias
    where (p_desde is null or (fecha_hora at time zone 'America/Bogota')::date >= p_desde)
      and (p_hasta is null or (fecha_hora at time zone 'America/Bogota')::date <= p_hasta)
  ), f as (
    select case when h between 6  and 11 then 'mañana (06:00-11:59)'
                when h between 12 and 17 then 'tarde (12:00-17:59)'
                when h between 18 and 23 then 'noche (18:00-23:59)'
                else 'otra_horario (00:00-05:59)' end as franja,
           min(h) as orden, count(*) as n
    from a group by 1
  )
  select franja, n, round(100.0 * n / sum(n) over (), 1)
  from f order by orden
$$;

-- ---------------------------------------------------------------------
-- 4. Ingresos estimados por plan
--    Suma de renovaciones.valor (inscripciones y renovaciones). Es el valor
--    contratado según el catálogo de planes, NO datos de pago: el sistema
--    no guarda ni expone medios de pago. Los planes sin movimiento salen
--    en cero.
-- ---------------------------------------------------------------------
create or replace function ind_ingresos_por_plan(
  p_desde date default null,
  p_hasta date default null)
returns table (nombre_plan text, contratos bigint, valor_estimado numeric)
language sql stable as $$
  select p.plan, count(r.id), coalesce(sum(r.valor), 0)
  from planes p
  left join renovaciones r
         on r.plan = p.plan
        and (p_desde is null or r.fecha >= p_desde)
        and (p_hasta is null or r.fecha <= p_hasta)
  group by p.plan, p.duracion_dias
  order by p.duracion_dias
$$;

-- Las funciones y la vista analítica se reservan para el backend del tablero/MCP.
-- PostgreSQL concede EXECUTE sobre funciones nuevas a PUBLIC por defecto.
revoke execute on function ind_tasa_renovacion(date, date) from public;
revoke execute on function ind_asistencia_franja(date, date) from public;
revoke execute on function ind_ingresos_por_plan(date, date) from public;
revoke all on table ind_socios_activos_inactivos from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table ind_socios_activos_inactivos from anon';
    execute 'revoke execute on function ind_tasa_renovacion(date, date) from anon';
    execute 'revoke execute on function ind_asistencia_franja(date, date) from anon';
    execute 'revoke execute on function ind_ingresos_por_plan(date, date) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table ind_socios_activos_inactivos from authenticated';
    execute 'revoke execute on function ind_tasa_renovacion(date, date) from authenticated';
    execute 'revoke execute on function ind_asistencia_franja(date, date) from authenticated';
    execute 'revoke execute on function ind_ingresos_por_plan(date, date) from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select on table ind_socios_activos_inactivos to service_role';
    execute 'grant execute on function ind_tasa_renovacion(date, date) to service_role';
    execute 'grant execute on function ind_asistencia_franja(date, date) to service_role';
    execute 'grant execute on function ind_ingresos_por_plan(date, date) to service_role';
  end if;
end $$;
