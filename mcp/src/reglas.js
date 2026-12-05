// reglas.js — reglas del negocio y utilidades de fecha (funciones puras, sin dependencias).
// Se separan para poder probarlas sin base de datos: node src/pruebas_fechas.js

// ---------- Reglas del negocio (viven en el CÓDIGO, no en el prompt) ----------
export const ZONA = "America/Bogota";

// Precios y duración de cada plan: NO viven aquí. Se leen de la tabla "planes" de Supabase
// (fuente única de verdad compartida con n8n y los indicadores).

// RN-09: descuento máximo 10 % y SOLO en renovaciones anuales.
// Es el tope FIJO del código: la tabla planes solo puede bajarlo, nunca subirlo.
export const DESCUENTO_MAX = { mensual: 0, trimestral: 0, anual: 10 };

export const DIAS_INACTIVIDAD = 14; // RN-05

// ---------- Fechas (todo en hora de Colombia) ----------
const fmtISO = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
});

/** Fecha de hoy en Bogotá como "YYYY-MM-DD". */
export function hoyBogota(ahora = new Date()) {
  return fmtISO.format(ahora);
}

const aMs = (iso) => Date.parse(`${iso}T00:00:00Z`);

/** Suma (o resta) días a una fecha "YYYY-MM-DD". */
export function sumarDias(iso, dias) {
  return new Date(aMs(iso) + dias * 86400000).toISOString().slice(0, 10);
}

/** Días entre dos fechas ISO (b - a). */
export function diasEntre(a, b) {
  return Math.round((aMs(b) - aMs(a)) / 86400000);
}

/** Texto legible en hora de Colombia, p. ej. "martes, 8 de diciembre de 2026, 6:00 p. m." */
export function formatoLocal(isoTimestamp) {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA, dateStyle: "full", timeStyle: "short",
  }).format(new Date(isoTimestamp));
}

/** Franja horaria (propuesta del documento maestro) según la hora de Bogotá. */
export function franjaDe(isoTimestamp) {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, hour: "2-digit", hour12: false })
      .format(new Date(isoTimestamp))
  );
  if (h >= 6 && h < 12) return "mañana";
  if (h >= 12 && h < 18) return "tarde";
  return "noche";
}

/** Regla de vigencia acordada: el día del vencimiento TODAVÍA cuenta (>= hoy). */
export function estaVigente(fechaVencimiento, hoy = hoyBogota()) {
  return String(fechaVencimiento).slice(0, 10) >= hoy;
}

/** Quita tildes y mayúsculas para comparar nombres de clase. */
export function normalizar(t) {
  return String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}
