# Diccionario de datos · Gimnasio Energía Total

Base de datos: Supabase (PostgreSQL). Versión 1.0 · diciembre de 2026.
Fuente de verdad: `datos/schema.sql`. Si este documento y el SQL difieren, manda el SQL.

## Convenciones

| Tema | Regla |
|---|---|
| Llave de un socio | `documento` (texto, 6 a 12 dígitos). No se usa UUID. |
| Zona horaria | Las columnas `timestamptz` se guardan en UTC. Toda regla de día, hora o vigencia se calcula en `America/Bogota` con `hoy_bogota()`. `CURRENT_DATE` de Supabase es UTC y no se usa. |
| Vigencia | Una membresía está vigente si `fecha_vencimiento >= hoy`. El día del vencimiento todavía cuenta. |
| Inactivo | Más de 14 días sin asistir. Si nunca asistió, se cuenta desde `fecha_inicio`. No es lo mismo que membresía vencida. |
| Duración de planes | mensual 30, trimestral 90, anual 365 días (tabla `planes`). |
| Datos de prueba | Todos ficticios. `1112000001` a `1112000036` son del seed; `99900000xx` son pruebas manuales del bot. |
| Datos de pago | No se guardan. `renovaciones.valor` es el valor contratado según el catálogo, no un pago. |

## Tablas

### socios
Un registro por socio. Guarda el plan **actual**; el historial está en `renovaciones`.

| Columna | Tipo | Nulo | Descripción | Escribe |
|---|---|---|---|---|
| documento | text (PK) | no | Cédula o documento, 6 a 12 dígitos | n8n `/registrar` |
| nombre | text | no | Nombre del socio | n8n `/registrar` |
| plan | text | no | `mensual`, `trimestral` o `anual` | n8n `/registrar`, `/renovar` |
| fecha_inicio | date | no | Inicio del plan actual | n8n |
| fecha_vencimiento | date | no | Último día de vigencia (incluido) | n8n |
| telefono | text | sí | Dato personal. **Nunca** se expone por MCP ni por el bot | no se llena hoy |
| telegram_chat_id | bigint | sí | Chat de Telegram para recordatorios | n8n `/registrar` |
| ultima_asistencia | date | sí | Día del último ingreso (hora de Colombia) | trigger de la base |
| radicado | text (único) | sí | `SOC-0001`, lo genera la base | base de datos |

### asistencias
Un registro por ingreso al gimnasio.

| Columna | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | bigint (PK) | no | Identificador |
| documento | text (FK socios) | no | Socio que ingresó |
| fecha_hora | timestamptz | no | Momento del ingreso, por defecto `now()` |

Regla en la base: no se acepta un ingreso con día posterior a `fecha_vencimiento`.

### clases
Clases grupales programadas.

| Columna | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | bigint (PK) | no | Identificador |
| nombre | text | no | Por ejemplo `Spinning` |
| fecha_hora | timestamptz | no | Inicio de la clase |
| cupo_maximo | int | no | Cupos, mayor que 0; por defecto 20 |

### reservas
Reserva de un socio en una clase.

| Columna | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | bigint (PK) | no | Identificador |
| id_clase | bigint (FK clases) | no | Clase reservada |
| documento | text (FK socios) | no | Socio |
| estado | text | no | `confirmada`, `espera` o `cancelada` |
| creada | timestamptz | no | Orden de llegada; define la posición en la lista de espera |
| radicado | text (único) | sí | `RES-0001`, lo genera la base |

Reglas en la base: un socio tiene una sola reserva activa por clase; las confirmadas nunca superan `cupo_maximo`.

### renovaciones
Historial de contratos de plan (inscripciones y renovaciones). Sirve para la tasa de renovación y los ingresos estimados.

| Columna | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | bigint (PK) | no | Identificador |
| documento | text (FK socios) | no | Socio |
| plan | text | no | Plan contratado |
| valor | numeric | no | Valor según el catálogo, con descuento si aplica (máximo 10 % en anual) |
| fecha | date | no | Día en que se contrató, hora de Colombia |
| tipo | text | no | `inscripcion` o `renovacion` |
| fecha_vencimiento_anterior | date | sí | Cuándo vencía el plan que se renovó |

### planes
Catálogo de planes. Fuente única de duración, precio y política de descuento.

| Columna | Tipo | Descripción |
|---|---|---|
| plan | text (PK) | `mensual`, `trimestral`, `anual` |
| duracion_dias | int | 30, 90, 365 |
| precio | numeric | **Valor de ejemplo, pendiente de confirmar por el equipo** |
| descuento_max | numeric | Porcentaje máximo permitido (anual: 10) |

### bitacora_agente
Registro de decisiones del agente de IA (responsable: rol 2). El formato del JSON `decision` lo define quien construye el agente.

| Columna | Tipo | Descripción |
|---|---|---|
| id | bigint (PK) | Identificador |
| fecha | timestamptz | Momento de la decisión |
| entrada | text | Mensaje recibido |
| decision | jsonb | Salida estructurada del agente |
| escalado | boolean | `true` si pasó a una persona |

## Relaciones

```
socios (documento) 1 ──< asistencias
socios (documento) 1 ──< reservas >── 1 clases (id)
socios (documento) 1 ──< renovaciones
planes (plan)      1 ──< socios.plan, renovaciones.plan   (validado por CHECK)
```

## Funciones y vistas

| Objeto | Para qué sirve | Quién lo usa |
|---|---|---|
| `hoy_bogota()` | Fecha de hoy en Colombia | todas las reglas |
| `reservar_clase(documento, id_clase)` | Reserva con cupo y lista de espera; devuelve `ok`, `socio_inexistente`, `clase_inexistente`, `membresia_vencida` o `ya_reservada` | MCP, n8n (opcional) |
| `v_membresias_por_vencer` | Vencimientos de los próximos 30 días con `dias_restantes` | n8n (recordatorios en 5 y 0), MCP |
| `v_socios_inactivos` | Socios con más de 14 días sin asistir y `membresia_vigente`; incluye `telegram_chat_id` para notificaciones | n8n (retención), solo backend |
| `v_membresias_por_vencer_mcp` | Versión de consulta sin `telegram_chat_id` | MCP |
| `v_socios_inactivos_mcp` | Versión de consulta sin `telegram_chat_id` | MCP |
| `ind_socios_activos_inactivos` | Indicador 1 | tablero |
| `ind_tasa_renovacion(desde, hasta)` | Indicador 2 | tablero |
| `ind_asistencia_franja(desde, hasta)` | Indicador 3 | tablero |
| `ind_ingresos_por_plan(desde, hasta)` | Indicador 4 (valor estimado) | tablero |

## Qué se expone y qué no

| Dato | Bot de Telegram | Servidor MCP | Motivo |
|---|---|---|---|
| nombre, plan, fechas, días restantes | sí | sí | necesarios para operar |
| `telefono` | no | no | dato personal |
| `telegram_chat_id` | no | no | identificador interno; solo lo usa n8n. Las vistas operativas de notificación lo contienen; las vistas `*_mcp` lo omiten. |
| valores de `renovaciones` | no | solo agregados | son ingresos del negocio |
| llave `service_role` | no | solo en variable de entorno | RLS activado; `anon` no ve nada |


## Vistas seguras para MCP (versión revisada)

Las vistas `v_membresias_por_vencer` y `v_socios_inactivos` se conservan para que n8n pueda direccionar recordatorios mediante `telegram_chat_id`. El servidor MCP debe consultar `v_membresias_por_vencer_mcp` y `v_socios_inactivos_mcp`, que devuelven los mismos datos operativos necesarios pero excluyen ese identificador. Si se consultan otras tablas, usar columnas explícitas y no `SELECT *` en herramientas expuestas a Claude Desktop.
