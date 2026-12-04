-- =====================================================================
-- GIMNASIO ENERGÍA TOTAL · Datos de prueba (TODOS FICTICIOS)
-- Requiere haber corrido schema.sql. Se puede repetir: borra y vuelve a
-- crear solo sus propios datos.
--
-- CONVENCIÓN DE DOCUMENTOS
--   1112000001 a 1112000036   datos de este seed
--   99900000xx                pruebas manuales del bot (no se tocan aquí)
--
-- Las fechas son RELATIVAS a hoy (hoy_bogota()), así que los indicadores y
-- los recordatorios dan resultados útiles el día de la sustentación.
-- Clases: 'Spinning' (mañana) queda con 19 de 20 cupos para mostrar en vivo
-- que la reserva 20 se confirma y la 21 queda en lista de espera.
-- OJO: si en la base sigue 'Spinning Prueba', /reservar spinning toma la
-- clase futura más cercana; bórrala antes del ensayo para no confundirte.
-- Teléfonos inventados (3000000001...). telegram_chat_id queda vacío: para
-- probar mensajes reales, pon tu propio chat id en 1 o 2 socios.
-- =====================================================================

begin;

-- PRECAUCIÓN: la limpieza elimina también TODAS las reservas de cualquier clase
-- llamada Spinning, Yoga, Funcional o Zumba, y después elimina esas clases.
-- Ejecute este seed solo en la base de demostración o cuando esos nombres estén
-- reservados exclusivamente para estos datos ficticios. No usar sin revisar en producción.
-- Limpieza de datos de seed anteriores (hijos primero)
delete from reservas     where documento like '1112%'
   or id_clase in (select id from clases where nombre in ('Spinning','Yoga','Funcional','Zumba'));
delete from asistencias  where documento like '1112%';
delete from renovaciones where documento like '1112%';
delete from socios       where documento like '1112%';
delete from clases       where nombre in ('Spinning','Yoga','Funcional','Zumba');

-- Definición compacta de los 36 socios
--   venc_off: días desde hoy hasta el vencimiento (negativo = ya venció)
--   ult_off : días desde hoy hasta la última asistencia
--   renovado: true = su plan actual viene de una renovación
create temp table seed_socios (
  n int, nombre text, plan text, venc_off int, ult_off int, renovado boolean
) on commit drop;

insert into seed_socios values
 ( 1,'Camila Restrepo',       'mensual',      3,  1, true ),
 ( 2,'Santiago Mora',         'trimestral',  12, 18, false),
 ( 3,'Valentina Ospina',      'anual',      220,  1, false),
 ( 4,'Daniel Castaño',        'mensual',    -13, 15, false),
 ( 5,'Isabela Mejía',         'trimestral',  29, 33, false),
 ( 6,'Juan Pablo Cardona',    'mensual',      0,  2, true ),
 ( 7,'Mariana Londoño',       'mensual',      5,  0, true ),
 ( 8,'Andrés Felipe Ríos',    'trimestral',  60,  3, true ),
 ( 9,'Laura Sofía Becerra',   'anual',      300,  2, false),
 (10,'Sebastián Arias',       'mensual',     20,  4, true ),
 (11,'Natalia Quintero',      'trimestral',  75,  6, true ),
 (12,'Carlos Eduardo Vélez',  'mensual',     14,  8, true ),
 (13,'Paula Andrea Giraldo',  'anual',      150,  1, true ),
 (14,'Felipe Cortés',         'mensual',      9,  5, true ),
 (15,'Juliana Herrera',       'trimestral',  40, 10, false),
 (16,'Mateo Salazar',         'mensual',      2,  3, true ),
 (17,'Daniela Ocampo',        'anual',       95,  7, false),
 (18,'Julián Páez',           'mensual',     26, 12, true ),
 (19,'Sara Valencia',         'trimestral',  55,  0, false),
 (20,'Nicolás Duque',         'mensual',     17,  9, true ),
 (21,'Tatiana Bedoya',        'anual',      330,  4, false),
 (22,'Esteban Mosquera',      'mensual',      1,  1, true ),
 (23,'Manuela Rincón',        'trimestral',  70, 13, false),
 (24,'David Ramírez',         'mensual',      4, 22, false),
 (25,'Karen Zapata',          'trimestral',  45, 30, false),
 (26,'Alejandro Cruz',        'trimestral',  35, 19, false),
 (27,'Luisa Fernanda Marín',  'mensual',     -3,  6, false),
 (28,'Brayan Estupiñán',      'mensual',     -8, 10, false),
 (29,'Melissa Agudelo',       'trimestral', -20, 25, false),
 (30,'Ricardo Peña',          'mensual',    -45, 52, false),
 (31,'Yuliana Torres',        'anual',      -10, 14, false),
 (32,'Kevin Bolaños',         'mensual',     -1,  3, false),
 (33,'Stephany Villa',        'trimestral',  45,  2, false),
 (34,'Jhon Alexander Muñoz',  'mensual',     11, 11, false),
 (35,'Valeria Sandoval',      'anual',      260, 15, false),
 (36,'Oscar Mauricio Gil',    'trimestral',  66,  5, false);

-- Socios (ultima_asistencia la completa el trigger al insertar asistencias)
insert into socios (documento, nombre, plan, fecha_inicio, fecha_vencimiento, telefono)
select '11120000' || lpad(s.n::text, 2, '0'),
       s.nombre, s.plan,
       hoy_bogota() + s.venc_off - p.duracion_dias,
       hoy_bogota() + s.venc_off,
       '300000' || lpad(s.n::text, 4, '0')
from seed_socios s join planes p on p.plan = s.plan;

-- Asistencias: una el día de ult_off y un patrón de 2 a 4 visitas por semana
-- hacia atrás (45 días). Nunca después del vencimiento ni, para quien no
-- renovó, antes del inicio de su plan. Horas repartidas entre mañana, tarde
-- y noche, guardadas como hora de Colombia convertida a UTC.
insert into asistencias (documento, fecha_hora)
select '11120000' || lpad(s.n::text, 2, '0'),
       ((hoy_bogota() - d) + make_interval(hours => hh.h, mins => ((s.n * 7 + d * 11) % 60)))
         at time zone 'America/Bogota'
from seed_socios s
join planes p on p.plan = s.plan
cross join lateral generate_series(s.ult_off, s.ult_off + 45) as d
cross join lateral (
  select (array[6,7,7,8,9,10,12,13,17,18,18,19,19,20,21])[1 + ((s.n + d) % 15)] as h
) hh
where (d = s.ult_off or ((s.n * 5 + d * 3) % 7) < 2 + (s.n % 3))
  and d >= -s.venc_off
  and (s.renovado or d <= p.duracion_dias - s.venc_off);

-- Renovaciones: una fila por el plan actual de cada socio (inscripción o
-- renovación; la anual renovada lleva el 10 % de descuento de la política)...
insert into renovaciones (documento, plan, valor, fecha, tipo, fecha_vencimiento_anterior)
select '11120000' || lpad(s.n::text, 2, '0'),
       s.plan,
       round(p.precio * case when s.renovado and s.plan = 'anual' then 0.90 else 1 end, 2),
       hoy_bogota() + s.venc_off - p.duracion_dias,
       case when s.renovado then 'renovacion' else 'inscripcion' end,
       case when s.renovado then hoy_bogota() + s.venc_off - p.duracion_dias end
from seed_socios s join planes p on p.plan = s.plan
union all
-- ...más renovaciones anteriores de algunos socios (historial)
select '11120000' || lpad(h.n::text, 2, '0'),
       s.plan, p.precio,
       hoy_bogota() + h.fecha_off, 'renovacion', hoy_bogota() + h.fecha_off
from (values (1,-57),(6,-60),(7,-55),(12,-46),(14,-51),(8,-120),(11,-105),(4,-73),(27,-63))
     as h(n, fecha_off)
join seed_socios s on s.n = h.n
join planes p on p.plan = s.plan;

-- Clases (próximos días, hora de Colombia)
insert into clases (nombre, fecha_hora, cupo_maximo) values
 ('Spinning',  ((hoy_bogota() + 1) + time '07:00') at time zone 'America/Bogota', 20),
 ('Yoga',      ((hoy_bogota() + 2) + time '18:00') at time zone 'America/Bogota', 20),
 ('Funcional', ((hoy_bogota() + 3) + time '06:00') at time zone 'America/Bogota', 15),
 ('Zumba',     ((hoy_bogota() + 3) + time '19:00') at time zone 'America/Bogota', 25);

-- Reservas
-- Spinning: 19 confirmadas (queda 1 cupo para la demostración en vivo)
insert into reservas (id_clase, documento, estado)
select c.id, '11120000' || lpad(n::text, 2, '0'), 'confirmada'
from clases c, unnest(array[1,3,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]) as n
where c.nombre = 'Spinning';

-- Yoga: llena (20 confirmadas) y 2 en lista de espera
insert into reservas (id_clase, documento, estado)
select c.id, '11120000' || lpad(n::text, 2, '0'), 'confirmada'
from clases c, unnest(array[1,3,8,9,10,11,13,15,17,19,21,23,33,34,36,2,5,12,14,16]) as n
where c.nombre = 'Yoga';

insert into reservas (id_clase, documento, estado)
select c.id, '11120000' || lpad(n::text, 2, '0'), 'espera'
from clases c, unnest(array[18,20]) as n
where c.nombre = 'Yoga';

-- Funcional: 6 confirmadas
insert into reservas (id_clase, documento, estado)
select c.id, '11120000' || lpad(n::text, 2, '0'), 'confirmada'
from clases c, unnest(array[22,24,26,34,35,36]) as n
where c.nombre = 'Funcional';

-- Zumba: una reserva cancelada (ejemplo de estado 'cancelada')
insert into reservas (id_clase, documento, estado)
select c.id, '1112000001', 'cancelada' from clases c where c.nombre = 'Zumba';

commit;

-- Resumen de lo cargado
select 'socios' as tabla, count(*) as filas from socios where documento like '1112%'
union all select 'asistencias',  count(*) from asistencias  where documento like '1112%'
union all select 'renovaciones', count(*) from renovaciones where documento like '1112%'
union all select 'clases',       count(*) from clases where nombre in ('Spinning','Yoga','Funcional','Zumba')
union all select 'reservas',     count(*) from reservas where documento like '1112%';
