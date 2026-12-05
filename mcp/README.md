# Servidor MCP · Gimnasio Energía Total

**Rol 3 · Servidor MCP** · Seminario de Actualización 2026-2 · Ingeniería de Sistemas · UNIAJC

Servidor MCP propio, en Node.js con el SDK oficial, que permite al personal del gimnasio consultar y gestionar
socios, membresías, asistencias, renovaciones y reservas **en lenguaje natural desde Claude Desktop**. Trabaja sobre
la **misma base de datos de Supabase** que usa la automatización de n8n.

```
Claude Desktop  ⇄  Servidor MCP (stdio)  ⇄  Supabase / PostgreSQL  ⇇  n8n (Telegram)
```

## Herramientas (8)

| Tipo | Herramienta | Qué hace |
|---|---|---|
| Consulta | `buscar_socio` | Ficha del socio por documento o nombre (sin teléfono ni datos de pago) |
| Consulta | `estado_membresia` | Vigente o vencida, y días restantes o días de vencida |
| Consulta | `socios_por_vencer` | Socios con membresía vigente que vencen en los próximos N días |
| Consulta | `socios_inactivos` | Socios con más de N días sin asistir (14 por defecto) |
| Consulta | `listar_clases` | Próximas clases con cupos ocupados, libres y lista de espera |
| Modifica | `registrar_asistencia` | Registra el ingreso solo si la membresía está vigente |
| Modifica | `renovar_membresia` | Renueva el plan y aplica la política de descuento |
| Modifica | `reservar_clase` | Reserva con cupo o en lista de espera, de forma atómica |

Especificación completa (parámetros, salidas y errores): [`docs/especificacion_herramientas.md`](docs/especificacion_herramientas.md)
Pruebas y evidencias: [`docs/pruebas.md`](docs/pruebas.md)
Seguridad: [`../seguridad/matriz_exposicion_mcp.md`](../seguridad/matriz_exposicion_mcp.md) y [`../seguridad/prueba_inyeccion_mcp.md`](../seguridad/prueba_inyeccion_mcp.md)

## Requisitos

- Node.js **20.12 o superior** (probado con v24.14.0)
- Un proyecto de Supabase con las tablas `socios`, `asistencias`, `clases`, `reservas`, `renovaciones` y `planes`
- Claude Desktop (para el uso real) y el MCP Inspector (para las pruebas)

## Instalación

1. Clonar el repositorio y entrar a la carpeta del servidor:
   ```
   cd mcp
   npm install
   ```
2. Crear el archivo `.env` a partir del ejemplo y completar las dos variables (el `.env` **nunca** se sube al repositorio):
   ```
   copy .env.example .env
   notepad .env
   ```
   ```
   SUPABASE_URL=https://TU-PROYECTO.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=clave-secreta-propia-del-servidor-mcp
   ```
3. En el **Editor SQL de Supabase**, ejecutar una sola vez [`../datos/funcion_reservar_clase.sql`](../datos/funcion_reservar_clase.sql).
   Crea la función `reservar_clase_atomica`, que decide cupo o lista de espera sin condiciones de carrera.

## Pruebas

```
npm run test:fechas     # reglas de fechas y política de descuento (no necesita base de datos)
npm run inspector       # abre el MCP Inspector en el navegador
```

En el Inspector: **Connect → Tools → List Tools** debe mostrar las 8 herramientas.

## Registro en Claude Desktop

1. Claude Desktop → **Configuración → Aplicación de escritorio → Extensiones → Editar configuración**.
2. Agregar el bloque `mcpServers` de [`claude_desktop_config.json`](claude_desktop_config.json) con la **ruta absoluta** de `src/index.js`
   (en Windows, con barras normales `/`). Si el archivo ya tiene otras claves, solo se agrega `mcpServers` sin borrar lo demás.
3. La clave de Supabase se toma del archivo `.env`. Alternativa: ponerla en el bloque `env` **solo en la copia local** de la configuración.
4. Cerrar Claude Desktop por completo (Administrador de tareas → Finalizar tarea) y abrirlo de nuevo.
5. En **Configuración → Aplicación de escritorio → Extensiones**, `energia-total` debe aparecer **En ejecución**.

> El archivo `claude_desktop_config.json` de esta carpeta es una **plantilla con marcadores**. La configuración real vive en la carpeta de Claude Desktop y no se sube al repositorio.

## Estructura

```
mcp/
├── package.json
├── .env.example            # plantilla de variables (sin claves)
├── .gitignore              # excluye .env y node_modules
├── claude_desktop_config.json   # plantilla de registro en Claude Desktop
├── src/
│   ├── index.js            # servidor y las 8 herramientas (esquemas zod)
│   ├── lib.js              # conexión a Supabase, formato de respuestas y errores
│   ├── reglas.js           # fechas en hora de Colombia y política de descuento (funciones puras)
│   └── pruebas_fechas.js   # pruebas automáticas de reglas.js
├── docs/
│   ├── especificacion_herramientas.md
│   └── pruebas.md
└── evidencias/             # capturas del Inspector, de Claude Desktop y de Supabase
```

## Reglas de negocio implementadas

| Regla | Dónde vive |
|---|---|
| Vigente si `fecha_vencimiento >= hoy` en `America/Bogota` (el día del vencimiento cuenta) | `reglas.js` y función SQL |
| Duración y precio de cada plan | Tabla `planes` de Supabase (fuente única, compartida con n8n) |
| Renovación: suma desde el vencimiento si sigue vigente; desde hoy si ya venció | `index.js` (mismo criterio que n8n) |
| Descuento: máximo 10 % y solo en plan anual | **Código** (`DESCUENTO_MAX` en `reglas.js`); la tabla `planes` solo puede bajar ese tope |
| Inactivo: más de 14 días sin asistir (si nunca asistió, se cuenta desde `fecha_inicio`) | `index.js` |
| Cupo máximo y lista de espera; una reserva cancelada no cuenta | Función SQL `reservar_clase_atomica` |
| No se exponen teléfono, `telegram_chat_id` ni datos de pago | Lista fija de columnas en `index.js` |

## Seguridad en resumen

- Validación de **todos** los parámetros con zod; los errores devuelven mensajes claros y controlados, sin detalles internos.
- El servidor **no tiene** herramientas de borrado ni de SQL libre.
- Clave propia del servidor (`mcp_servidor`), solo en variables de entorno; `.env` está en `.gitignore`.
- La función SQL de reservas solo puede ejecutarla la clave de servicio.
- No se usa `console.log` (stdout es el canal del protocolo); los mensajes internos van a `console.error`.

## Decisiones de diseño y limitaciones conocidas

- **Permisos:** el servidor usa una clave secreta de servicio, que omite RLS. Está mitigado con una clave propia y revocable y con consultas fijas en el código. Mejora futura: un rol de Postgres con permisos mínimos (decisión D-11 del equipo).
- **Cancelación de reservas:** el servidor no cancela reservas (decisión D-08 pendiente). La base ya reconoce el estado `cancelada` y la función de reservas lo ignora al contar cupos y duplicados.
- **Asistencia:** no se limita a una por día.
- **Límites de resultados:** 100 socios en `socios_por_vencer` y `socios_inactivos`, 30 clases en `listar_clases` y 10 coincidencias por nombre.
- **Reserva por nombre de clase:** se toma la próxima clase con ese nombre exacto; si el texto coincide con varias clases de nombres distintos, el servidor devuelve `clase_ambigua` y Claude pregunta cuál.

## Puntos de integración con el resto del equipo

- El flujo de n8n actualiza `socios` en `/renovar`; para que los indicadores de renovación e ingresos incluyan las renovaciones por Telegram, también debe insertar en `renovaciones` (el servidor MCP ya lo hace).
- La función `reservar_clase_atomica` puede ser usada también por n8n para evitar reservas simultáneas por encima del cupo.
- Las vistas `v_socios_inactivos` y `v_membresias_por_vencer` deben usar la misma regla que las herramientas `socios_inactivos` y `socios_por_vencer`.

## Bitácora de uso de IA (Rol 3)

La IA está permitida por el proyecto con la condición de registrarla. Todo el código generado con IA fue instalado, ejecutado y probado por el integrante antes de incluirlo en el repositorio.

| Fecha | Herramienta | Para qué se usó | Qué se hizo para verificarlo |
|---|---|---|---|
| 3 dic 2026 | Claude | Análisis del enunciado, del Documento Maestro y de la automatización de n8n; propuesta de 8 herramientas | Se contrastó con la rúbrica y con el esquema real de Supabase; se detectó que el Documento Maestro no coincidía con las tablas reales |
| 3 dic 2026 | Claude | Código inicial del servidor (`index.js`, `lib.js`, `reglas.js`), función SQL de reservas y pruebas de fechas | Se instaló, se ejecutó `npm run test:fechas` y se probaron las herramientas en el Inspector con casos normales y de error |
| 3 dic 2026 | Claude | Guía para registrar el servidor en Claude Desktop | Se registró el servidor y se probó con preguntas en español |
| 3–4 dic 2026 | Claude | Corrección de un hallazgo de las pruebas: «yoga» reservaba en «Yoga Prueba» | Se cambió la selección de clase (nombre exacto primero, `clase_ambigua`) y se repitió la prueba: la reserva fue a la clase correcta |
| 4 dic 2026 | Claude | Ajuste para leer precios y duración de la tabla `planes`, tope doble de descuento y reservas canceladas | Se verificó contra la tabla `planes` (90.000 / 240.000 / 840.000) |
| 4 dic 2026 | Claude | Redacción de la documentación y de la matriz de exposición | Revisada contra el código y las capturas |
