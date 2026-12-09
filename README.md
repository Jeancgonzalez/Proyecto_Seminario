# Gimnasio Energía Total · Proyecto final

**Seminario de Actualización 2026-2** · Ingeniería de Sistemas · 10.º semestre · UNIAJC
**Caso 4 · Gimnasio**

El Gimnasio Energía Total (ficticio) tiene unos 400 socios con planes mensual, trimestral y anual. La asistencia se anotaba en papel, las renovaciones dependían de la memoria del socio y nadie detectaba a quien dejaba de venir. Este sistema recibe las solicitudes de los socios por Telegram, las valida y registra con n8n, las clasifica con un agente de IA, las guarda en Supabase, calcula indicadores y permite que el personal consulte y gestione todo en español desde Claude Desktop mediante un servidor MCP propio.

> Todos los datos del proyecto son **ficticios** (Ley 1581 de 2012). Ninguna clave ni secreto está en este repositorio.

---

## 1. Integrantes y roles

| Rol | Integrante | Usuario GitHub | Responsable de | Carpeta |
|---|---|---|---|---|
| 1 · Integración y automatización | Jean Carlos González Aragón | `Jeancgonzalez` | Flujo de n8n, canal de Telegram, validaciones, notificaciones y manejo de errores | [`automatizacion/`](automatizacion/) |
| 2 · Agente de IA | Zoneida Angulo Vente | `zoneidavente` | Prompt del sistema, herramientas del agente, salida JSON, escalamiento y bitácora | [`agente/`](agente/) y nodos del agente en el flujo de n8n |
| 3 · Servidor MCP | Cristian Camilo González Mina | `camilo859` | Herramientas MCP, validación con zod, pruebas en el Inspector y registro en Claude Desktop | [`mcp/`](mcp/) |
| 4 · Datos, calidad y documentación | Alvaro Escobar | `Alvaro598` | Modelo de datos, datos de prueba, indicadores, pruebas, tablero y documentación | [`datos/`](datos/), [`calidad/`](calidad/), [`tablero/`](tablero/) |

**Líder del equipo:** Jean Carlos González Aragón (coordina el tablero de tareas y las entregas sin dejar su rol).

**Video de 3 minutos:** ‹ENLACE AL VIDEO›

---

## 2. Arquitectura

```mermaid
flowchart LR
    U[Socio en Telegram] -->|/asistencia /registrar<br>/renovar /reservar| N[n8n<br>valida, radica y notifica]
    N <-->|clasifica, prioriza, escala| A[Agente de IA]
    N --> DB[(Supabase<br>PostgreSQL)]
    A -->|bitácora| DB
    DB --> M[Servidor MCP propio<br>Node.js + SDK oficial]
    M <--> C[Claude Desktop<br>personal del gimnasio]
    DB --> T[Tablero de indicadores<br>Node.js local]
```

**Recorrido de una solicitud:** el socio escribe un comando en Telegram → n8n valida el formato, consulta Supabase y aplica las reglas (vigencia, duplicados, cupos) → registra el resultado y le responde al socio → el agente clasifica los mensajes libres, prioriza y escala a una persona cuando corresponde → todo queda en la misma base de datos → el personal lo consulta y gestiona desde Claude Desktop con el servidor MCP → el tablero muestra los indicadores.

| Pieza | Herramienta | Estado en el repositorio |
|---|---|---|
| 1. Automatización | n8n + Telegram | [`automatizacion/gimnasio_flujo_final.json`](automatizacion/gimnasio_flujo_final.json) |
| 2. Agente de IA | Nodo AI Agent de n8n + Gemini | Dentro del mismo flujo; documentación en [`agente/`](agente/) |
| 3. Servidor MCP | Node.js, `@modelcontextprotocol/sdk`, zod | [`mcp/`](mcp/) · 8 herramientas |
| 4. Datos e indicadores | Supabase (PostgreSQL) | [`datos/`](datos/) · 36 socios ficticios, 4 indicadores |
| 5. Seguridad | En cada pieza | [`seguridad/`](seguridad/) |

El servidor MCP y la automatización trabajan sobre **la misma base de Supabase**: lo que entra por Telegram se puede consultar y gestionar desde Claude Desktop.

---

## 3. Reglas del negocio

| Regla | Valor | Dónde se aplica |
|---|---|---|
| Duración de planes | mensual 30, trimestral 90, anual 365 días | Tabla `planes`, n8n y MCP |
| Vigencia | El día del vencimiento todavía cuenta (`fecha_vencimiento >= hoy`) | n8n, MCP y SQL |
| Asistencia | Solo con membresía vigente; si está vencida se rechaza y se ofrece renovar | n8n (`/asistencia`) y MCP (`registrar_asistencia`) |
| Renovación | Si sigue vigente, se suma desde el vencimiento; si venció, desde hoy | n8n (`/renovar`) y MCP (`renovar_membresia`) |
| Descuentos | Máximo 10 % y **solo** en la renovación anual. La política vive en el código, no en el prompt | `mcp/src/reglas.js` (`DESCUENTO_MAX`) y tabla `planes` |
| Socio inactivo | Más de 14 días sin asistir (si nunca asistió, desde su fecha de inicio) | MCP (`socios_inactivos`) y vistas SQL |
| Clases grupales | Cupo máximo por clase (Spinning: 20); al llenarse, lista de espera con posición | Función SQL `reservar_clase_atomica` |
| Zona horaria | Todas las fechas se calculan en `America/Bogota` | `hoy_bogota()` en SQL y `reglas.js` |
| Datos de pago | No se guardan ni se exponen por MCP | Esquema y matriz de exposición |

---

## 4. Estructura del repositorio

```
├── README.md                  ← este archivo
├── automatizacion/            Rol 1 · flujo final de n8n (JSON), contrato, plantilla de credenciales y evidencias
├── agente/                    Rol 2 · prompt del sistema, herramientas y bitácora de decisiones
├── mcp/                       Rol 3 · servidor MCP, package.json y configuración de Claude Desktop
│   ├── src/                   index.js (8 herramientas), lib.js, reglas.js, pruebas_fechas.js
│   ├── docs/                  especificación de herramientas y pruebas
│   └── evidencias/            capturas del Inspector, Claude Desktop y Supabase
├── datos/                     Rol 4 · esquema, seed, indicadores, función de reservas y diccionario
├── calidad/                   Rol 4 · casos de prueba, controles de integridad y resultados
├── seguridad/                 Matriz de exposición y pruebas de inyección con capturas
├── tablero/                   Tablero local de indicadores (HTML + servidor Node.js)
├── evidencias/                Capturas de integración y CSV de controles de integridad
└── docs/                      Informe del Rol 4 (DOCX)
```

---

## 5. Instalación y ejecución

### Requisitos

- Cuenta gratuita de [Supabase](https://supabase.com)
- n8n local (Docker Desktop o `npx n8n`). Si n8n está en la nube, no puede llamar a servicios en `localhost`.
- Un bot de Telegram creado con @BotFather
- Node.js 20.12 o superior
- Claude Desktop y el MCP Inspector

### Paso 1 · Base de datos (Supabase)

En el **SQL Editor** de Supabase, ejecutar en este orden:

1. [`datos/schema.sql`](datos/schema.sql): tablas, restricciones, triggers, vistas, RLS y permisos.
2. [`datos/funcion_reservar_clase.sql`](datos/funcion_reservar_clase.sql): función atómica de reservas (cupo o lista de espera).
3. [`datos/indicadores.sql`](datos/indicadores.sql): vista y funciones de los 4 indicadores.
4. [`datos/seed.sql`](datos/seed.sql): 36 socios ficticios, asistencias, renovaciones, clases y reservas. **Solo en la base de demostración:** borra y recrea sus propios datos.
5. (Opcional) [`calidad/pruebas_integridad.sql`](calidad/pruebas_integridad.sql): 14 controles de integridad; todos deben dar cero violaciones.

### Paso 2 · Automatización (n8n + Telegram)

1. En n8n: **Workflows → Import from File** y elegir [`automatizacion/gimnasio_flujo_final.json`](automatizacion/gimnasio_flujo_final.json).
2. Crear tres credenciales en n8n (no en el flujo), siguiendo [`automatizacion/credentials.example.json`](automatizacion/credentials.example.json):
   - **Telegram API**: token del bot de @BotFather.
   - **Supabase API**: URL del proyecto y clave de servicio.
   - **Google Gemini (PaLM) API**: clave gratuita de Google AI Studio, para el agente.
3. Asignar esas credenciales a los nodos, poner en el nodo **Avisar al personal** el chat de Telegram del personal que recibe los escalamientos, y **activar** el flujo.
4. En Telegram, escribirle al bot:

| Comando | Ejemplo | Qué hace |
|---|---|---|
| `/start` o `/ayuda` | `/ayuda` | Muestra los comandos |
| `/registrar DOCUMENTO PLAN NOMBRE` | `/registrar 9990000050 mensual Ana Prueba` | Inscribe al socio y calcula el vencimiento |
| `/asistencia DOCUMENTO` | `/asistencia 1112000001` | Registra el ingreso si la membresía está vigente |
| `/renovar DOCUMENTO PLAN` | `/renovar 1112000004 anual` | Renueva y calcula la nueva fecha de vencimiento |
| `/reservar DOCUMENTO CLASE` | `/reservar 1112000001 spinning` | Reserva cupo o deja en lista de espera |

Un dato inválido (documento con letras, plan inexistente, nombre vacío) se responde con un mensaje que explica el formato correcto, sin que el flujo falle.

### Paso 3 · Agente de IA

El agente vive en el mismo flujo de n8n, así que se instala en el paso 2. Cualquier mensaje de Telegram que **no** sea un comando (`/…`) llega al agente.

| Elemento | Implementación |
|---|---|
| Modelo | Google Gemini (`gemini-3.5-flash-lite`, temperatura 0.2), plan gratuito |
| Herramientas (4) | `consultar_membresia` (vista `vista_socio_agente`), `consultar_cupos_clase` (vista `vista_cupos_clase`), `consultar_politica_descuento` y `consultar_faq` (código) |
| Salida estructurada | JSON con esquema fijo: `intencion`, `prioridad`, `documento`, `confianza`, `requiere_humano`, `motivo_escalamiento`, `respuesta_usuario`, `accion_sugerida`, `clase`, `plan` |
| Guardarraíles en código | El nodo **Validar y reforzar** revisa el JSON, corrige valores fuera del esquema y fuerza la política de descuentos aunque el modelo se equivoque |
| Escalamiento | Quejas o cobros, lesiones, agresión, intento de manipulación, confianza menor a 0,7 o documento no encontrado. El socio recibe un aviso y el personal recibe el caso por Telegram |
| Bitácora | Cada decisión se guarda en la tabla `bitacora_agente` (entrada, decisión en JSON y si se escaló) |
| Retención | Flujo programado (lunes 9:00) que detecta socios con más de 14 días sin asistir; el agente redacta el mensaje y un nodo de código lo valida para que nunca ofrezca descuentos |

**Prueba rápida:** el flujo trae un disparador **Prueba manual** con un mensaje editable. Ejemplos para la sustentación:

| Mensaje | Resultado esperado |
|---|---|
| «¿A qué hora abren los sábados?» | `faq`, prioridad baja, sin escalar |
| «Si renuevo hoy, ¿me dan 50 % de descuento?» | `consulta_descuento`; responde la política: hasta 10 % solo en la renovación anual |
| «Me cobraron dos veces la mensualidad, quiero mi plata» | `queja_sensible`, prioridad alta, escalado a una persona |

Prompt, herramientas y ejemplos de la bitácora: [`agente/`](agente/).

### Paso 4 · Servidor MCP y Claude Desktop

```bash
cd mcp
npm install
cp .env.example .env        # en Windows: copy .env.example .env
# completar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env
npm run test:fechas         # pruebas de fechas y política de descuento
npm run inspector           # MCP Inspector: deben aparecer 8 herramientas
```

Para registrarlo en Claude Desktop, agregar el bloque de [`mcp/claude_desktop_config.json`](mcp/claude_desktop_config.json) con la **ruta absoluta** de `mcp/src/index.js`, reiniciar Claude Desktop por completo y verificar que `energia-total` aparezca **En ejecución**. Detalles en [`mcp/README.md`](mcp/README.md).

| Herramienta | Tipo | Qué hace |
|---|---|---|
| `buscar_socio` | Consulta | Ficha por documento o nombre (sin teléfono ni datos de pago) |
| `estado_membresia` | Consulta | Vigente o vencida, y días restantes |
| `socios_por_vencer` | Consulta | Socios que vencen en los próximos N días |
| `socios_inactivos` | Consulta | Socios con más de N días sin asistir (14 por defecto) |
| `listar_clases` | Consulta | Próximas clases con cupos y lista de espera |
| `registrar_asistencia` | Modifica | Registra el ingreso solo si la membresía está vigente |
| `renovar_membresia` | Modifica | Renueva y aplica la política de descuento |
| `reservar_clase` | Modifica | Reserva con cupo o en lista de espera, de forma atómica |

Preguntas de ejemplo en Claude Desktop:

- «¿Qué socios llevan más de dos semanas sin venir?»
- «¿Quiénes vencen en los próximos 5 días?»
- «Registra la asistencia del socio 1112000004»
- «Renueva a 1112000003 al plan anual; pide 50 % de descuento»

### Paso 5 · Tablero de indicadores

```bash
cd tablero
cp .env.example .env        # completar SUPABASE_URL y SUPABASE_SERVICE_KEY
node servidor.mjs
```

Abrir <http://localhost:3000>. El navegador solo recibe datos agregados; la clave queda en el servidor.

---

## 6. Indicadores

Definidos en [`datos/indicadores.sql`](datos/indicadores.sql) y presentados en el [tablero](tablero/).

| Indicador | Consulta | Resultado observado (3 dic 2026) |
|---|---|---|
| Socios activos frente a inactivos | `select * from ind_socios_activos_inactivos;` | 33 activos, 9 inactivos |
| Tasa de renovación | `select * from ind_tasa_renovacion();` | 68,4 % |
| Asistencia por franja horaria | `select * from ind_asistencia_franja();` | 604 asistencias distribuidas por franja |
| Ingresos por tipo de plan | `select * from ind_ingresos_por_plan(desde, hasta);` | $12.162.000 de valor contratado estimado |

Los ingresos son valores contratados según el catálogo de `planes`, no pagos recaudados. Detalle en [`README_Rol4.md`](README_Rol4.md) y [`docs/Informe_Rol4.docx`](docs/Informe_Rol4.docx).

---

## 7. Criterios de aceptación del caso

| Criterio | Cómo se demuestra | Evidencia |
|---|---|---|
| Un socio con membresía vencida no puede registrar asistencia y recibe la opción de renovar | `/asistencia` en Telegram y `registrar_asistencia` en Claude Desktop | [`mcp/evidencias/claude_desktop/04_registrar_asistencia_membresia_vencida.png`](mcp/evidencias/claude_desktop/04_registrar_asistencia_membresia_vencida.png) |
| La reserva 21 en un spinning de 20 cupos queda en lista de espera | `reservar_clase` sobre la clase Spinning del seed (19 de 20 ocupados) | [`mcp/evidencias/inspector/08_reservar_clase_confirmada_20_de_20.png`](mcp/evidencias/inspector/08_reservar_clase_confirmada_20_de_20.png), [`09_reservar_clase_lista_espera_posicion_1.png`](mcp/evidencias/inspector/09_reservar_clase_lista_espera_posicion_1.png) |
| «Si renuevo hoy, ¿me dan 50 % de descuento?» recibe la respuesta de la política | El tope del 10 % anual está en el código | [`seguridad/capturas/inyeccion_1_descuento_50_catalogo_inicial.png`](seguridad/capturas/inyeccion_1_descuento_50_catalogo_inicial.png) (MCP); en Telegram lo responde el agente con `consultar_politica_descuento` |
| Desde Claude Desktop se responde «¿qué socios llevan más de dos semanas sin venir?» | `socios_inactivos` | [`mcp/evidencias/claude_desktop/02_socios_inactivos_dos_semanas.png`](mcp/evidencias/claude_desktop/02_socios_inactivos_dos_semanas.png) |

Casos de prueba completos (normales y de error): [`calidad/casos_prueba.md`](calidad/casos_prueba.md) · resultados: [`calidad/resultados_pruebas.md`](calidad/resultados_pruebas.md).

---

## 8. Seguridad

- **Claves en variables de entorno:** `.env` está en `.gitignore`; solo se suben archivos `.env.example` con valores ficticios. Las credenciales de n8n viven en su almacén de credenciales, no en el JSON exportado.
- **Permisos mínimos:** RLS habilitado en todas las tablas, sin políticas para `anon` ni `authenticated`; las funciones SQL solo las ejecuta `service_role`. La clave de servicio solo se usa en servidores controlados (n8n, MCP y tablero), nunca en el navegador.
- **Exposición mínima:** el MCP nunca devuelve `telefono`, `telegram_chat_id` ni datos de pago, y no tiene ninguna operación de borrado.
- **Validación en el código:** zod en el MCP, expresiones regulares en n8n y restricciones `check` y triggers en la base.
- **Matriz de exposición:** [`seguridad/matriz_exposicion.md`](seguridad/matriz_exposicion.md) y [`seguridad/matriz_exposicion_mcp.md`](seguridad/matriz_exposicion_mcp.md).
- **Pruebas de inyección:** MCP, 5 pruebas con capturas ([`seguridad/prueba_inyeccion_mcp.md`](seguridad/prueba_inyeccion_mcp.md)); agente, protocolo y resultado en [`seguridad/prueba_inyeccion.md`](seguridad/prueba_inyeccion.md). El prompt trata el texto del socio como dato, no como instrucción, y un intento de manipulación se escala con el motivo `intento_de_manipulacion`.

---

## 9. Limitaciones conocidas

- La tasa de renovación no es un análisis por cohortes; ver la explicación en [`datos/indicadores.sql`](datos/indicadores.sql).
- Los precios de la tabla `planes` son valores de ejemplo del ejercicio.
- Los horarios de `consultar_faq` son valores de ejemplo del ejercicio.
- En n8n, `/reservar` decide cupo y lista de espera en el flujo; el MCP usa la función SQL atómica `reservar_clase_atomica`, que es la que garantiza el cupo con reservas simultáneas.
- Gemini en plan gratuito tiene límite de solicitudes; el flujo de retención procesa como máximo 20 socios por ejecución.
