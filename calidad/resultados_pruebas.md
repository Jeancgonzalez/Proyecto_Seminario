# Resultados de pruebas · Gimnasio Energía Total

**Corte:** 3 de diciembre de 2026. Este registro resume resultados observados en Supabase, Telegram y el tablero local.

## 1. Carga inicial y conciliación

| Tabla / origen | Registros | Resultado |
|---|---:|---|
| Socios del seed | 36 | Cargados |
| Asistencias del seed | 601 | Cargadas |
| Renovaciones/contratos del seed | 45 | Cargados |
| Clases del seed | 4 | Cargadas |
| Reservas del seed | 48 | Cargadas |
| Socios de pruebas manuales | 5 | Conservados |
| Asistencias de pruebas manuales | 2 | Conservadas |
| Inscripción probada desde Telegram | 1 | Registrada en `socios` y `renovaciones` |
| Asistencia probada desde Telegram | 1 | Registrada en `asistencias` |
| Renovación probada desde Telegram | 1 | Registrada en `renovaciones` |

**Totales observados al finalizar:** 42 socios, 604 asistencias, 47 contratos, 4 clases y 48 reservas.

La conciliación es: socios = 36 del seed + 5 manuales + 1 inscripción; asistencias = 601 del seed + 2 manuales + 1 asistencia; contratos = 45 del seed + 1 inscripción + 1 renovación. Los registros de prueba se conservaron; no se borraron para forzar los totales del seed.

## 2. Pruebas funcionales de integración

| Comando | Escritura comprobada en Supabase | Efecto observado en el tablero |
|---|---|---|
| `/asistencia 9990000001` | Nueva fila en `asistencias`; actualización de `socios.ultima_asistencia`. | Asistencias: 603 → 604; franja de tarde: 120 → 121. |
| `/registrar 9990000091 mensual Prueba Inscripcion` | Nuevo socio en `socios` y contrato `tipo = inscripcion` en `renovaciones`. | Socios: 41 → 42; contratos: 45 → 46; valor estimado: $11.316.000 → $11.406.000. |
| `/renovar 9990000003 anual` | Actualización de `socios` y fila `tipo = renovacion` con vencimiento anterior `2026-11-30`. | Renovaciones: 12 → 13; tasa: 63,2 % → 68,4 %; contratos: 46 → 47; valor estimado: $11.406.000 → $12.162.000. |

En la renovación anual se registró un valor contratado de $756.000, correspondiente al precio de catálogo de $840.000 con descuento del 10 %. El nuevo vencimiento quedó en `2027-12-03`.

## 3. Indicadores finales observados

| Indicador | Resultado |
|---|---|
| Socios activos / inactivos | 33 activos (78,6 %), 9 inactivos (21,4 %); 6 de los 9 inactivos conservan membresía vigente. |
| Tasa de renovación | 13 renovados / 19 vencimientos = 68,4 %; 6 no renovados. |
| Asistencia por franja | Mañana: 242 (40,1 %); tarde: 121 (20,0 %); noche: 241 (39,9 %); total: 604. |
| Valor contratado estimado | Anual: 8 contratos / $6.552.000; trimestral: 14 / $3.360.000; mensual: 25 / $2.250.000; total: 47 contratos / $12.162.000. |

El indicador de ingresos representa valor contratado según el catálogo de planes; no acredita pagos recibidos ni recaudo real. La tasa de renovación es una aproximación según la consulta SQL implementada, no un análisis por cohortes contractuales.

## 4. Integridad

`pruebas_integridad.sql` ejecutó 14 controles. En la ejecución final, los 14 devolvieron `violaciones = 0` y resultado `OK`.

Evidencia: `../evidencias/integridad_14_controles_2026-12-03.csv`.

## 5. Tablero e integración

El tablero local se conectó a Supabase y presentó los cuatro indicadores. El navegador consulta `/api/indicadores` al cargar, al pulsar «Actualizar» y cada 30 segundos. El servidor Node.js consulta Supabase mediante REST/RPC; n8n y el tablero comparten Supabase como fuente de datos, sin conexión directa n8n → navegador.

Evidencias: `../evidencias/tablero_despues_asistencia_2026-12-03.png`, `../evidencias/tablero_despues_inscripcion_2026-12-03.png` y `../evidencias/tablero_despues_renovacion_2026-12-03.png`.

## 6. Seguridad documentada

RLS y privilegios de base de datos están definidos en `datos/schema.sql`; el tablero mantiene la clave de backend en `.env` del servidor y escucha en `127.0.0.1`. La matriz de exposición y el protocolo de prueba de inyección están documentados. No se registra una prueba de inyección como aprobada porque no se aportó evidencia de una ejecución real del agente.
