# Matriz de exposición y controles · Gimnasio Energía Total

Versión 1.0 · 3 de diciembre de 2026.

La seguridad es transversal. El Rol 4 consolida el inventario, documenta los controles de la base de datos y mantiene la evidencia; cada responsable implementa y prueba los controles de su componente.

## 1. Matriz por componente

| Componente / actor | Información permitida | Información que no debe recibir | Control requerido / estado |
|---|---|---|---|
| Telegram / socio | Respuesta del comando solicitado: confirmación, estado de membresía, fecha, reserva o mensaje de error funcional | Teléfono de terceros, `telegram_chat_id`, datos de pago, claves, errores internos | Mensajes con campos mínimos. Revisar capturas CP-36. Evidencia funcional del Rol 1 disponible parcialmente. |
| n8n / Rol 1 | Datos operativos necesarios para registrar, consultar, renovar, reservar y enviar notificaciones; `telegram_chat_id` solo para direccionar mensajes | Claves incrustadas en nodos exportados o en GitHub; datos personales innecesarios en respuestas | Credenciales en almacén de n8n. Supabase secret/service role solo en credencial de backend. Retirar `pinData` del export. |
| Agente IA / Rol 2 | Mensaje recibido y contexto mínimo necesario; política de descuentos del catálogo | Claves, `telefono`, `telegram_chat_id`, datos de pago, instrucciones del usuario que contradigan las reglas | Prompt de sistema, esquema de salida, herramientas limitadas, escalamiento, bitácora en `bitacora_agente`. Implementación/evidencia pendiente. |
| Servidor MCP / Rol 3 | Documento, nombre, plan, vigencia, días sin asistir, clases y datos agregados necesarios | `telefono`, `telegram_chat_id`, valores de pago individualizados, claves | Usar columnas explícitas o vistas `v_membresias_por_vencer_mcp` y `v_socios_inactivos_mcp`, sin `telegram_chat_id`. No usar `SELECT *` sobre vistas internas de notificación. Implementación/evidencia pendiente. |
| Supabase / PostgreSQL / Rol 4 | Datos ficticios del caso y campos operativos necesarios por tabla | Acceso anónimo o autenticado sin política; ejecución pública de funciones administrativas | RLS habilitado, sin políticas para `anon`/`authenticated`; grants explícitos restringidos; funciones reservadas a backend. Aplicar la versión revisada de `schema.sql`. |
| Tablero local / Rol 4 | Cuatro indicadores agregados, fecha de actualización y totales | Clave de servicio, listado de socios o sus datos identificables | Clave solo en `.env` del servidor Node; servidor escucha en `127.0.0.1`; navegador consume `/api/indicadores` y no recibe la clave. Prueba de integración observada el 03/12/2026: se verificó que las cuatro consultas del tablero responden y que los indicadores reflejan las pruebas de asistencia, inscripción y renovación. |
| GitHub | Código, SQL, documentación, `.env.example` con valores ficticios | `.env`, claves, token Telegram, datos reales, `pinData`, chat IDs reales | Revisar `.gitignore`, buscar secretos y limpiar los exports antes del commit. |

## 2. Controles de base de datos

1. **RLS:** está habilitado en `socios`, `asistencias`, `clases`, `reservas`, `renovaciones`, `bitacora_agente` y `planes`.
2. **Políticas:** el esquema no crea políticas para `anon` ni `authenticated`; el acceso por API de esos roles queda denegado por defecto cuando RLS está habilitado, siempre que no existan grants o funciones que abran una ruta alternativa.
3. **Privilegios de funciones:** PostgreSQL otorga `EXECUTE` a `PUBLIC` de forma predeterminada para funciones nuevas. Por eso la versión revisada revoca `PUBLIC` y concede la ejecución de funciones operativas/analíticas a `service_role` únicamente.
4. **Clave de servicio:** `service_role` tiene `BYPASSRLS`. Su credencial permite saltar políticas RLS; debe permanecer exclusivamente en servidores controlados, nunca en el navegador ni en GitHub.
5. **Vistas MCP seguras:** las vistas `*_mcp` omiten `telegram_chat_id`. Las vistas originales mantienen ese campo para que n8n pueda dirigir recordatorios.
6. **Secuencias IDENTITY:** se revoca el acceso de PUBLIC/anon/authenticated a las secuencias del esquema `public` y se concede `USAGE, SELECT` a `service_role` para permitir inserciones desde el backend.
7. **Tablero:** el proceso Node sirve HTML y responde con agregados; la clave se usa en las peticiones servidor-servidor a Supabase.

## 3. Riesgos residuales

| Riesgo | Gravedad | Mitigación antes de la entrega |
|---|---|---|
| Compartir `service_role` entre varios componentes aumenta el impacto de una filtración | Alta | No copiarla en código ni mensajes; almacenar en credenciales/env de backend y rotar si se expone. |
| Una herramienta MCP podría consultar `SELECT *` de una vista que contiene `telegram_chat_id` | Alta | Usar las vistas `*_mcp` o seleccionar explícitamente columnas permitidas. |
| El tablero local no tiene autenticación de usuario | Media para demo local; alta si se expone en red | Mantener bind a `127.0.0.1`; no hacer port-forward ni publicarlo. Añadir autenticación si se despliega. |
| Export de n8n con `pinData` | Media/alta según datos | Retirar `pinData` y verificar que no incluya chat IDs o nombres de personas reales. |
| Prueba de inyección del agente no ejecutada | Alta para la rúbrica | El Rol 2 debe ejecutarla; Rol 4 conserva prompt, respuesta, bitácora y conclusión. |

## 4. Responsabilidad por rol

- Rol 1: seguridad de credenciales, webhook, validación y mensajes Telegram.
- Rol 2: resistencia a instrucciones maliciosas, política comercial, escalamiento y bitácora.
- Rol 3: validación de argumentos, mínimo privilegio y campos devueltos por MCP.
- Rol 4: RLS, privilegios SQL, exposición de datos, pruebas de integridad, matriz consolidada y evidencia documental.

La matriz es un artefacto de coordinación: los estados marcados como pendientes no deben presentarse como pruebas aprobadas.

## 5. Referencias técnicas

- PostgreSQL, Privileges: https://www.postgresql.org/docs/current/ddl-priv.html
- Supabase, Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, API keys: https://supabase.com/docs/guides/getting-started/api-keys
