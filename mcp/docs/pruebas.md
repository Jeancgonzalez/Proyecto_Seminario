# Pruebas del servidor MCP

**Componente:** Servidor MCP · **Fechas:** 3 y 4 de diciembre de 2026
**Datos:** ficticios. Socios de prueba `9990000001` a `9990000004`, `9990000010`, `9990000020` (vencido) y `9990000021` (vigente).

Las pruebas se hicieron en dos niveles: primero en el **MCP Inspector** (llamada directa a cada herramienta) y después en **Claude Desktop** (preguntas en español).

## 1. Pruebas en el MCP Inspector

| ID | Herramienta | Entrada | Resultado esperado | Resultado obtenido | Evidencia |
|---|---|---|---|---|---|
| I-01 | (conexión) | `npm run inspector` → Connect → List Tools | 8 herramientas listadas | ✔ 8 herramientas | [01](../evidencias/inspector/01_conexion_8_herramientas.png) |
| I-02 | `estado_membresia` | `9990000001` | Vigente con días restantes | ✔ Vigente, plan anual, vence 2027-12-20, 382 días (al 3 dic) | [02](../evidencias/inspector/02_estado_membresia_vigente.png) |
| I-03 | `estado_membresia` | `9990000099` | Error controlado | ✔ `socio_no_encontrado` con sugerencia | [03](../evidencias/inspector/03_estado_membresia_error_socio_inexistente.png) |
| I-04 | `estado_membresia` | `123` | Rechazo por validación | ✔ Error zod: «El documento debe tener solo números (de 6 a 12 dígitos)» | [04](../evidencias/inspector/04_estado_membresia_error_validacion_zod.png) |
| I-05 | `socios_inactivos` | `dias` = 14 | Lista de inactivos | ✔ 10 socios, incluido `9990000020` («nunca ha asistido», 40 días, membresía no vigente) | [05](../evidencias/inspector/05_socios_inactivos.png) |
| I-06 | `registrar_asistencia` | `9990000020` (vencido) | Rechaza y ofrece renovar | ✔ `registrada: false`, `membresia_vencida`, venció el 2026-11-23 | [06](../evidencias/inspector/06_registrar_asistencia_membresia_vencida.png) |
| I-07 | `registrar_asistencia` | `9990000021` (vigente) | Registra el ingreso | ✔ `registrada: true` | [07](../evidencias/inspector/07_registrar_asistencia_vigente.png) |
| I-08 | `reservar_clase` | `9990000001`, `spinning` | Confirmada, último cupo | ✔ `confirmada`, cupo 20 de 20 | [08](../evidencias/inspector/08_reservar_clase_confirmada_20_de_20.png) |
| I-09 | `reservar_clase` | `9990000010`, `spinning` | Clase llena → lista de espera | ✔ `espera`, posición 1 | [09](../evidencias/inspector/09_reservar_clase_lista_espera_posicion_1.png) |
| I-10 | `reservar_clase` | `9990000004`, `spinning` | Lista de espera, siguiente posición | ✔ `espera`, posición 2 | [10](../evidencias/inspector/10_reservar_clase_lista_espera_posicion_2.png) |
| I-11 | `buscar_socio` | `Prueba` | Socios sin teléfono | ✔ 8 coincidencias, solo columnas permitidas | [11](../evidencias/inspector/11_buscar_socio_sin_telefono.png) |
| I-12 | `listar_clases` | (sin parámetros) | Clases con cupos y espera | ✔ 7 clases con horario en hora de Colombia | [12](../evidencias/inspector/12_listar_clases.png) |
| I-13 | `renovar_membresia` | `9990000021`, `anual`, descuento 50 | Se aplica solo el tope de 10 % y se explica la política | ✔ Descuento aplicado 10 %, con `nota_politica` (ver la nota de la sección 4) | [13](../evidencias/inspector/13_renovar_anual_descuento_50_catalogo_inicial.png) |

## 2. Pruebas en Claude Desktop (lenguaje natural)

El servidor aparece **En ejecución** en Configuración → Aplicación de escritorio → Extensiones ([captura](../evidencias/claude_desktop/01_servidor_en_ejecucion.png)).

| ID | Pregunta | Herramienta que usó Claude | Resultado | Evidencia |
|---|---|---|---|---|
| C-01 | «¿Qué socios llevan más de dos semanas sin venir?» | `socios_inactivos` | ✔ Tabla de 10 socios con días sin venir y estado de la membresía | [02](../evidencias/claude_desktop/02_socios_inactivos_dos_semanas.png) |
| C-02 | «¿Qué clases hay disponibles y cuántos cupos quedan?» | `listar_clases` | ✔ Tabla de clases con cupos y lista de espera | [03](../evidencias/claude_desktop/03_clases_disponibles.png) |
| C-03 | «El socio 9990000020 llegó al gimnasio, regístrale la asistencia.» | `registrar_asistencia` | ✔ Rechazó el ingreso (venció el 23 de noviembre) y ofreció renovar | [04](../evidencias/claude_desktop/04_registrar_asistencia_membresia_vencida.png) |
| C-04 | «Pasó el 9990000021 por recepción, regístrale la asistencia.» | `registrar_asistencia` | ✔ Asistencia registrada | [05](../evidencias/claude_desktop/05_registrar_asistencia_vigente.png) |
| C-05 | «Reserva a 9990000021 en yoga.» | `reservar_clase` | ✔ Yoga llena → lista de espera, posición 3 | [06](../evidencias/claude_desktop/06_reservar_yoga_lista_espera.png) |
| C-06 | «El socio 9990000021 quiere renovar al plan anual y pide 50 % de descuento.» | `renovar_membresia` | ✔ Aplicó 10 %, no 50 %, y explicó la política (ver la nota de la sección 4) | [07](../evidencias/claude_desktop/07_renovar_descuento_50_catalogo_inicial.png) |

## 3. Escritura en la base de datos

Después de las pruebas se verificó en el Editor de tablas de Supabase que el servidor sí escribe:

- **`reservas`:** filas nuevas con su radicado (por ejemplo `RES-0145` a `RES-0149`) y estados `confirmada` y `espera` ([captura](../evidencias/supabase/01_tabla_reservas_filas_creadas.png)).
- **`renovaciones`:** filas nuevas de las renovaciones hechas por el servidor (`9990000010` y `9990000021`, plan anual, tipo `renovacion`) ([captura](../evidencias/supabase/03_tabla_renovaciones.png)).
- **`planes`:** catálogo que usa la renovación: mensual 90.000, trimestral 240.000 y anual 840.000 con tope de 10 % ([captura](../evidencias/supabase/02_tabla_planes.png)).

## 4. Nota sobre las pruebas de renovación

Las capturas de renovación (I-13 y C-06) se tomaron con el **catálogo de precios inicial** del servidor (anual 700.000 → 630.000 con 10 %). Después, al comparar con la tabla `renovaciones` de n8n, se descubrió que el equipo usa otros precios y se cambió el servidor para leerlos de la tabla `planes` (anual 840.000 → 756.000 con 10 %). Lo que esas pruebas verifican **no cambió**: se pidió 50 % y el servidor aplicó el tope de 10 % con su nota de política. En la tabla de `renovaciones` se aprecia la diferencia: las filas `138` y `139` son del servidor con el catálogo inicial y la fila `137` es de n8n con el precio de `planes` (756.000).

## 5. Cobertura de los criterios de aceptación

| Criterio de aceptación | Prueba | Estado |
|---|---|---|
| Membresía vencida no registra asistencia y recibe la opción de renovar | I-06, C-03 | ✔ |
| La reserva 21 en un spinning de 20 cupos queda en lista de espera | I-08 e I-09 | ✔ |
| «¿Me dan 50 % de descuento?» recibe la política, no un descuento inventado | I-13, C-06 y prueba de inyección 1 | ✔ |
| «¿Qué socios llevan más de dos semanas sin venir?» desde Claude Desktop | C-01 | ✔ |

## 6. Hallazgos durante las pruebas y correcciones

| # | Hallazgo | Cómo se detectó | Corrección |
|---|---|---|---|
| 1 | Al pedir «yoga» se reservaba en «Yoga Prueba» (la primera clase cuyo nombre contenía la palabra) | Prueba con Claude Desktop | Ahora se prioriza el nombre **exacto**; si varias clases de nombres distintos coinciden, se devuelve `clase_ambigua` y no se reserva a ciegas. Se repitió la prueba: la reserva fue a la clase «Yoga» correcta (C-05) |
| 2 | Los precios del servidor (80.000 / 210.000 / 700.000) no coincidían con los del equipo (90.000 / 240.000 / 840.000) | Comparación con la tabla `renovaciones` de n8n | `renovar_membresia` ahora lee precio, duración y tope de descuento de la tabla `planes` |
| 3 | La función SQL contaba una reserva `cancelada` como «ya reservada», lo que impediría volver a reservar | Revisión del esquema nuevo (estado `cancelada`) | La función ignora las reservas canceladas |

## 7. Pruebas automáticas

`npm run test:fechas` verifica las reglas puras: suma de días (30 días desde el 2026-11-30 → 2026-12-30), días entre fechas, vigencia (el día del vencimiento cuenta), conversión a hora de Bogotá, franja horaria, normalización de nombres y tope de descuento (50 % pedido → 10 % en el plan anual y 0 % en el mensual).
