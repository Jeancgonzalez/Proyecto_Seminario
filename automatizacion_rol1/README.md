# Automatizacion (ROL_1)

## Objetivo
Almacenar los artefactos de automatizacion del ROL_1 para el caso del gimnasio (asistencia por Telegram con n8n).

## Contenido
- `Gimnasio - Asistencia Telegram n8n.json`: flujo exportado de n8n con la logica de automatizacion.
- `Contrato de automatizacion.pdf`: documento de contrato/definicion de la automatizacion.
- `credentials.example.json`: plantilla (sin secretos) de las credenciales requeridas por el flujo.

## Credenciales (configuracion)
El JSON exportado de n8n **no incluye secretos** (tokens/keys), solo referencias a credenciales. Para ejecutar el flujo:

1. En n8n, crea las credenciales indicadas en `credentials.example.json`:
   - **Telegram account** (`telegramApi`): configurar el Bot Token de Telegram.
   - **Supabase account** (`supabaseApi`): configurar URL del proyecto y Service Role Key de Supabase.
2. Asocia esas credenciales a los nodos correspondientes al importar el workflow.
3. **No** subas credenciales reales al repositorio ni las compartas en el chat.

## Referencias encontradas en el workflow
- `telegramApi` -> "Telegram account" (id en workflow: `KByrweDfvzRIhsyf`)
- `supabaseApi` -> "Supabase account" (id en workflow: `e2RjK5uDNCCkSkIH`)

## Notas
Carpeta nombrada `automatizacion_rol1` para diferenciarla de la carpeta `automatizacion` existente en el repositorio.
