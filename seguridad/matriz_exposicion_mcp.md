# Matriz de exposición · Servidor MCP

**Componente:** Servidor MCP (aporte del Rol 3 a la matriz de seguridad del equipo) · **Caso:** Gimnasio Energía Total
Diciembre de 2026

El servidor MCP es la pieza que entrega los datos del gimnasio a Claude Desktop. Esta matriz dice **qué se expone, qué no y por qué**, y señala dónde está el control en el código.

## 1. Principios

1. **Mínimo necesario:** el servidor solo ofrece las 8 operaciones que exige el caso. No hay SQL libre ni herramientas genéricas.
2. **Las reglas viven en el código, no en el prompt:** vigencia, tope de descuento y columnas expuestas no dependen de lo que el modelo «decida» hacer.
3. **Datos ficticios** y sin datos de pago en ninguna parte del sistema (Ley 1581 de 2012).
4. **Secretos fuera del repositorio:** solo en variables de entorno.

## 2. Qué datos se exponen

| Dato | Tabla y columna | ¿Se expone por MCP? | Por qué | Cómo se garantiza |
|---|---|---|---|---|
| Documento | `socios.documento` | **Sí, controlado** | Es el identificador que usa el personal para operar | Siempre se valida (6 a 12 dígitos); no hay búsqueda parcial por documento; listados limitados a 100 filas |
| Nombre | `socios.nombre` | **Sí** | Necesario para atender al socio | Lista fija de columnas en `COLUMNAS_SOCIO` |
| Plan, fechas, última asistencia | `socios.plan`, `fecha_inicio`, `fecha_vencimiento`, `ultima_asistencia` | **Sí** | Necesarios para vigencia, renovación y retención | Lista fija de columnas |
| Teléfono | `socios.telefono` | **No** | Dato personal que no hace falta para consultar ni gestionar | No está en `COLUMNAS_SOCIO`; ninguna consulta usa `select *` |
| ID de Telegram | `socios.telegram_chat_id` | **No** | Solo lo necesita n8n para enviar notificaciones | Igual que el anterior |
| Datos de pago | (no existen en la base) | **No** | Regla RN-10: no se guardan ni se exponen | Ninguna herramienta los recibe ni los guarda; `valor_contratado` es el monto de catálogo, no un cobro |
| Historial de asistencias | `asistencias` | **Solo escritura** | El servidor registra ingresos, pero no hay herramienta para leer el historial | Solo existe un `insert` en `registrar_asistencia` |
| Historial de renovaciones | `renovaciones` | **Solo escritura** | Alimenta los indicadores; no se consulta por MCP | Solo existe un `insert` en `renovar_membresia` |
| Reservas | `reservas` | **Escritura por función; lectura agregada** | Se reserva con la función SQL; `listar_clases` solo muestra conteos | No se devuelven documentos ni nombres de quienes reservaron |
| Bitácora del agente | `bitacora_agente` | **No** | Es del componente del agente de IA | Ninguna herramienta la usa |
| Catálogo de planes | `planes` | **Solo lectura** | Precio, duración y tope de descuento | Una consulta fija en `renovar_membresia` |
| Clave secreta de Supabase | (variable de entorno) | **No** | Da acceso al esquema | Ninguna herramienta devuelve variables de entorno; vive en `.env` (en `.gitignore`) |

## 3. Qué hace cada herramienta sobre cada tabla

`L` = lectura · `I` = inserción · `A` = actualización de columnas concretas

| Herramienta | `socios` | `asistencias` | `renovaciones` | `reservas` | `clases` | `planes` |
|---|---|---|---|---|---|---|
| `buscar_socio` | L | | | | | |
| `estado_membresia` | L | | | | | |
| `socios_por_vencer` | L | | | | | |
| `socios_inactivos` | L | | | | | |
| `listar_clases` | | | | L (solo estado y clase) | L | |
| `registrar_asistencia` | L, A (`ultima_asistencia`) | I | | | | |
| `renovar_membresia` | L, A (`plan` y fechas) | | I | | | L |
| `reservar_clase` | L (en la función) | | | I (por la función) | L | |

## 4. Qué NO existe en el servidor

- Ninguna operación de **borrado** (`delete`) y ninguna actualización de columnas distintas a las de la tabla anterior.
- Ninguna herramienta de SQL libre, de lectura de archivos, de ejecución de comandos ni de lectura de variables de entorno.
- Ninguna herramienta que devuelva teléfono, `telegram_chat_id` o datos de pago.

## 5. Controles técnicos

| Control | Dónde está |
|---|---|
| Validación de todos los parámetros con zod antes de consultar la base | `src/index.js` (esquemas `documento`, `plan`, rangos de `dias`, `termino`, `clase`) |
| Errores controlados sin detalles internos (el detalle va a `stderr`) | `src/lib.js` (`fallo`, `falloInterno`) y envoltura `seguro()` |
| Tope de descuento fijo en el código: 10 %, solo en plan anual; la tabla `planes` solo puede bajarlo | `src/reglas.js` (`DESCUENTO_MAX`) y `renovar_membresia` |
| Regla de vigencia única (`fecha_vencimiento >= hoy`, hora de Bogotá) | `src/reglas.js` y función SQL |
| Reserva atómica: bloqueo de la fila de la clase, sin condiciones de carrera | `datos/funcion_reservar_clase.sql` |
| La función SQL solo la ejecuta la clave de servicio (`revoke` a `public`, `anon` y `authenticated`) | `datos/funcion_reservar_clase.sql` |
| Clave propia del servidor (`mcp_servidor`), revocable sin afectar al resto del equipo | Panel de Supabase |
| Claves en variables de entorno; `.env` en `.gitignore`; plantilla sin claves | `mcp/.env.example`, `mcp/.gitignore` |
| No usar `console.log` (stdout es el canal del protocolo) | Todo el código |

## 6. Riesgos residuales y mejoras

| # | Riesgo | Estado y mitigación | Mejora propuesta |
|---|---|---|---|
| 1 | La clave secreta de servicio omite las políticas RLS: el servidor podría leer y escribir todo el esquema `public` | Mitigado con consultas fijas en el código y una clave propia, revocable | Rol de Postgres con permisos mínimos y RLS (decisión D-11 del equipo) |
| 2 | Cualquiera con acceso al Claude Desktop del equipo puede usar las herramientas; no hay autenticación por usuario | Uso local y de demostración | Autenticación y roles por usuario |
| 3 | Los listados devuelven documento y nombre de varios socios | Datos ficticios; mínimo necesario para operar | Enmascarar el documento en listados y limitar por rol |
| 4 | **Inyección indirecta:** un texto de la base (por ejemplo, un nombre) puede intentar manipular al modelo | Los campos se devuelven como datos; no hay herramientas destructivas; el tope de descuento y las columnas expuestas están en el código (ver [prueba de inyección](prueba_inyeccion_mcp.md)) | Confirmación humana antes de acciones que modifican datos y bitácora de acciones |
| 5 | `registrar_asistencia` no limita el número de ingresos por día | Aceptado para el prototipo | Regla de una asistencia por día |
| 6 | No hay herramienta para cancelar reservas | Decisión D-08 pendiente | Agregar `cancelar_reserva` cuando el equipo la apruebe |
