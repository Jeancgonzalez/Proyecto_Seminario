// Pruebas rápidas de las funciones de fecha y políticas (no necesitan base de datos).
// Ejecutar: node src/pruebas_fechas.js
import assert from "node:assert/strict";
import { sumarDias, diasEntre, estaVigente, hoyBogota, franjaDe, normalizar, DESCUENTO_MAX } from "./reglas.js";

assert.equal(sumarDias("2026-11-30", 30), "2026-12-30");           // coincide con el registro de Ana Prueba
assert.equal(sumarDias("2026-12-20", 365), "2027-12-20");
assert.equal(diasEntre("2026-12-03", "2026-12-20"), 17);
assert.equal(estaVigente("2026-12-03", "2026-12-03"), true);       // el día del vencimiento cuenta
assert.equal(estaVigente("2026-12-02", "2026-12-03"), false);
assert.match(hoyBogota(), /^\d{4}-\d{2}-\d{2}$/);
assert.equal(hoyBogota(new Date("2026-12-01T03:37:40Z")), "2026-11-30"); // 03:37 UTC = 22:37 en Bogotá
assert.equal(franjaDe("2026-12-01T03:37:40Z"), "noche");
assert.equal(franjaDe("2026-12-01T13:00:00Z"), "mañana");           // 08:00 Bogotá
assert.equal(normalizar("  Natación "), "natacion");
assert.equal(Math.min(50, DESCUENTO_MAX.anual), 10);               // 50 % pedido -> 10 % aplicado
assert.equal(Math.min(50, DESCUENTO_MAX.mensual), 0);
console.log("Todas las pruebas de fechas y políticas pasaron.");
