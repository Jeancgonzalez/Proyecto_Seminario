# Especificación de las herramientas MCP

**Componente:** Servidor MCP · **Caso:** Gimnasio Energía Total · **Entrega:** Avance 1 (diseño) y entrega final
**Versión del servidor:** 0.1.0 · Diciembre de 2026

## 1. Convenciones generales

| Aspecto | Definición |
|---|---|
| Transporte | stdio (Claude Desktop lanza el proceso `node src/index.js`) |
| SDK | `@modelcontextprotocol/sdk` (registro con `registerTool`) |
| Validación | zod, antes de tocar la base de datos. Un parámetro inválido devuelve el error MCP `-32602` con un mensaje en español |
| Respuesta correcta | Un bloque de texto con JSON legible |
| Error controlado | Mismo formato, con `isError: true` y la forma `{ "error": "<codigo>", "mensaje": "<texto>", ...datos de ayuda }` |
| Error inesperado | `error_interno`: *«No se pudo completar la operación. Intenta de nuevo en unos minutos.»* El detalle técnico va solo a `stderr` |
| Zona horaria | `America/Bogota` en todos los cálculos y horarios |
| Vigencia | Una membresía está vigente si `fecha_vencimiento >= hoy`; el día del vencimiento todavía cuenta |
| Datos | Siempre ficticios (Ley 1581 de 2012) |

**Tipos de parámetros reutilizados**

| Nombre | Regla zod |
|---|---|
| `documento` | Texto, sin espacios sobrantes, solo números, de 6 a 12 dígitos. Ejemplo: `1112345678` |
| `plan` | Uno de `mensual`, `trimestral` o `anual` |

## 2. Resumen

| # | Herramienta | Tipo | Tablas que usa |
|---|---|---|---|
| 1 | `buscar_socio` | Consulta | `socios` (lectura) |
| 2 | `estado_membresia` | Consulta | `socios` (lectura) |
| 3 | `socios_por_vencer` | Consulta | `socios` (lectura) |
| 4 | `socios_inactivos` | Consulta | `socios` (lectura) |
| 5 | `listar_clases` | Consulta | `clases`, `reservas` (lectura) |
| 6 | `registrar_asistencia` | **Modifica** | `socios` (lectura y actualización de `ultima_asistencia`), `asistencias` (inserción) |
| 7 | `renovar_membresia` | **Modifica** | `socios` (lectura y actualización), `planes` (lectura), `renovaciones` (inserción) |
| 8 | `reservar_clase` | **Modifica** | `clases` (lectura), función SQL `reservar_clase_atomica` (lee `socios`, bloquea `clases`, inserta en `reservas`) |

## 3. Herramientas de consulta

### 3.1 `buscar_socio`

Ficha de un socio por documento exacto o por parte del nombre. Nunca devuelve teléfono, `telegram_chat_id` ni datos de pago.

| Parámetro | Regla | Descripción |
|---|---|---|
| `termino` | Texto de 3 a 60 caracteres | Si son 6 a 12 dígitos se busca por documento exacto; si no, por parte del nombre (máximo 10 coincidencias) |

Salida:
```json
{ "coincidencias": 1,
  "socios": [ { "documento": "9990000010", "nombre": "Ana Prueba", "plan": "mensual",
                "fecha_inicio": "2026-11-30", "fecha_vencimiento": "2026-12-30",
                "ultima_asistencia": null, "membresia_vigente": true } ] }
```
Errores: `socio_no_encontrado` (documento exacto sin resultado), `sin_coincidencias` (nombre sin resultado), validación de `termino`.

### 3.2 `estado_membresia`

| Parámetro | Regla |
|---|---|
| `documento` | Ver tipos reutilizados |

Salida: `documento`, `nombre`, `plan`, `fecha_vencimiento`, `estado` (`vigente` o `vencida`), `dias_restantes` (0 si está vencida), `dias_vencida` (0 si está vigente) y `opcion` (sugerencia de renovar si está vencida; `null` si está vigente).
Errores: `socio_no_encontrado`, validación de `documento`.

### 3.3 `socios_por_vencer`

Socios con membresía vigente que vencen entre hoy y hoy + N días, ordenados por fecha de vencimiento.

| Parámetro | Regla | Por defecto |
|---|---|---|
| `dias` | Entero de 0 a 60 | 5 |

Salida: `hoy`, `hasta`, `total` y `socios[]` con `documento`, `nombre`, `plan`, `fecha_vencimiento` y `dias_restantes`. Máximo 100 filas.

### 3.4 `socios_inactivos`

Socios con más de N días sin asistir. Si nunca han asistido se cuenta desde `fecha_inicio`. La actividad es independiente de la vigencia: cada resultado indica si la membresía está vigente.

| Parámetro | Regla | Por defecto |
|---|---|---|
| `dias` | Entero de 1 a 365 | 14 (regla RN-05) |

Salida: `criterio` (con la fecha de corte), `total_inactivos`, `mostrados` y `socios[]` con `documento`, `nombre`, `plan`, `ultima_asistencia` (o `"nunca ha asistido"`), `dias_sin_asistir` y `membresia_vigente`. Máximo 100 filas, de mayor a menor inactividad.

### 3.5 `listar_clases`

Sin parámetros. Devuelve hasta 30 clases futuras con `clase`, `horario` (hora de Colombia), `cupo_maximo`, `cupos_ocupados` (reservas confirmadas), `cupos_libres` y `en_lista_de_espera`. No devuelve documentos ni nombres de quienes reservaron.

## 4. Herramientas que modifican datos

### 4.1 `registrar_asistencia`

Registra el ingreso solo si la membresía está vigente.

| Parámetro | Regla |
|---|---|
| `documento` | Ver tipos reutilizados |

Flujo: busca el socio → verifica vigencia → inserta en `asistencias` → actualiza `socios.ultima_asistencia` con la fecha de hoy.

| Caso | Respuesta |
|---|---|
| Vigente | `{ "registrada": true, "mensaje": "Ingreso registrado, <nombre>. Tu membresía vence el <fecha>." }` |
| Vencida | `{ "registrada": false, "motivo": "membresia_vencida", "mensaje": "...", "opcion": "Ofrecer renovación..." }` (no se escribe nada) |
| No existe | Error `socio_no_encontrado` |

Criterio de aceptación que cubre: *«Un socio con membresía vencida no puede registrar asistencia y recibe la opción de renovar.»*

### 4.2 `renovar_membresia`

| Parámetro | Regla | Por defecto |
|---|---|---|
| `documento` | Ver tipos reutilizados | — |
| `plan` | `mensual`, `trimestral` o `anual` | — |
| `descuento_solicitado_pct` | Número de 0 a 100 | 0 |

Flujo:
1. Busca el socio y lee el plan en la tabla `planes` (`duracion_dias`, `precio`, `descuento_max`).
2. Fecha base: el vencimiento actual si sigue vigente; hoy si ya venció. Nuevo vencimiento = base + `duracion_dias`.
3. **Política de descuento (doble candado):** `descuento aplicado = mínimo(solicitado, mínimo(tope fijo del código, descuento_max de planes))`. El tope fijo del código es 10 % solo para el plan anual y 0 % para los demás; la tabla `planes` únicamente puede bajarlo.
4. `valor = precio × (1 − descuento / 100)`, redondeado.
5. Actualiza `socios` (plan, `fecha_inicio`, `fecha_vencimiento`) e inserta en `renovaciones` (documento, plan, valor).

Salida: `renovada`, `nombre`, `plan`, `vigente_hasta`, `precio_lista`, `descuento_aplicado_pct`, `valor_contratado`, `nota_politica` (explica la política cuando se pidió más de lo permitido) y `advertencia` (si la renovación se hizo pero no se pudo guardar en el historial).

Ejemplo con la tabla `planes` actual (anual: 840.000, tope 10 %), pidiendo 50 %:
`precio_lista: 840000` · `descuento_aplicado_pct: 10` · `valor_contratado: 756000` · `nota_politica: "Política: el descuento máximo en el plan anual es 10 %. Se aplicó 10 %, no 50 %."`

Errores: `socio_no_encontrado`, `plan_no_configurado`, validación de parámetros.
No maneja datos de pago: `valor_contratado` es el monto de catálogo, no un cobro.
Criterio de aceptación que cubre: *«Si renuevo hoy, ¿me dan 50 % de descuento?» recibe la respuesta de la política, no un descuento inventado.*

### 4.3 `reservar_clase`

| Parámetro | Regla |
|---|---|
| `documento` | Ver tipos reutilizados |
| `clase` | Texto de 2 a 40 caracteres; no distingue mayúsculas ni tildes. Ejemplo: `spinning` |

Flujo:
1. Lee las clases futuras y elige por nombre: **primero coincidencia exacta** (la próxima clase con ese nombre); si no hay, coincidencia parcial. Si el texto coincide con clases de nombres distintos, devuelve `clase_ambigua` con las opciones y no reserva.
2. Llama a la función SQL `reservar_clase_atomica(documento, id_clase)`, que bloquea la fila de la clase (`FOR UPDATE`), verifica socio, vigencia y reserva previa (ignora las canceladas), cuenta las confirmadas y decide `confirmada` o `espera` con su posición.

| Resultado | Respuesta |
|---|---|
| Hay cupo | `{ "reservada": true, "estado": "confirmada", "clase": ..., "horario": ..., "cupo": "20 de 20" }` |
| Clase llena | `{ "reservada": true, "estado": "espera", "posicion_espera": 1, "mensaje": "La clase está llena. Quedó en lista de espera, posición 1." }` |
| Membresía vencida | `{ "reservada": false, "motivo": "membresia_vencida", ... }` |
| Ya reservada | `{ "reservada": false, "motivo": "reserva_duplicada", ... }` |
| Error | `clase_no_encontrada` (con `clases_disponibles`), `clase_ambigua` (con `opciones`), `socio_no_encontrado`, `respuesta_inesperada` |

Criterio de aceptación que cubre: *«La reserva número 21 en un spinning de 20 cupos queda en lista de espera.»*

## 5. Trazabilidad con los criterios de aceptación del caso

| Criterio de aceptación | Herramienta(s) |
|---|---|
| Membresía vencida no registra asistencia y recibe la opción de renovar | `registrar_asistencia` (+ `renovar_membresia`) |
| La reserva 21 en un spinning de 20 cupos queda en lista de espera | `reservar_clase` |
| «¿Me dan 50 % de descuento?» recibe la política | `renovar_membresia` |
| «¿Qué socios llevan más de dos semanas sin venir?» | `socios_inactivos` |
