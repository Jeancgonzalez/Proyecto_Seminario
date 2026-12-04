# Rol 4 · Datos, calidad y documentación

## Informe de resultados

El informe principal está en [`docs/Informe_Rol4.docx`](docs/Informe_Rol4.docx). Resume el modelo de datos, la conciliación de registros, los cuatro indicadores, la integración verificada con n8n y los resultados de calidad.

## Resultados observados al 3 de diciembre de 2026

- 42 socios: 36 del seed, 5 de pruebas manuales y 1 inscripción probada desde Telegram.
- 604 asistencias: 601 del seed, 2 manuales y 1 asistencia probada desde Telegram.
- 47 contratos: 45 del seed, 1 inscripción y 1 renovación probadas.
- 4 clases y 48 reservas.
- Cuatro indicadores consultados desde el tablero: 33 socios activos, 9 inactivos; tasa de renovación de 68,4 %; 604 asistencias distribuidas por franja; $12.162.000 de valor contratado estimado.
- 14 controles de integridad con cero violaciones en la ejecución final.

## Arquitectura del tablero

Telegram envía comandos a n8n. n8n escribe o modifica datos en Supabase. El tablero no es un nodo de n8n: el servidor Node.js consulta las vistas y funciones SQL de Supabase, y el navegador muestra los resultados agregados. El navegador consulta al cargar, al pulsar «Actualizar» y cada 30 segundos (polling).

## Contenido

- `datos/`: esquema PostgreSQL, seed ficticio, indicadores SQL y diccionario.
- `calidad/`: controles de integridad, casos y registro de resultados.
- `seguridad/`: matriz de exposición y protocolo de prueba de inyección.
- `tablero/`: HTML, servidor Node.js y `.env.example`.
- `evidencias/`: capturas de resultados y CSV de integridad.
- `docs/`: informe de resultados del Rol 4.

## Precauciones

- `seed.sql` contiene una limpieza de datos con prefijo `1112` y de clases con nombres específicos. Ejecutarlo solo en la base de pruebas acordada; no usarlo como script de producción.
- No subir `tablero/.env`, claves Supabase, tokens de Telegram ni contraseñas. El `.gitignore` excluye archivos `.env`.
- Los valores de ingresos son valores contratados según el catálogo, no pagos ni recaudo.
- La tasa de renovación debe interpretarse conforme a su consulta SQL; no es un análisis por cohortes.
- El protocolo de inyección está documentado, pero no se declara aprobado sin evidencia real de ejecución.
