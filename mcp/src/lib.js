// lib.js — configuración, fechas, políticas del negocio y utilidades.
// IMPORTANTE: el servidor habla con Claude Desktop por stdout (stdio).
// Por eso NUNCA se usa console.log; para depurar se usa console.error.

import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

// ---------- Variables de entorno ----------
// Si existe un archivo .env junto a /mcp, se carga (útil para el Inspector).
// En Claude Desktop las variables llegan por el bloque "env" de la configuración.
try {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
  }
} catch {
  /* no hay .env: se usan las variables del sistema */
}

let _db = null;
export function getDb() {
  if (_db) return _db;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.");
  }
  _db = createClient(url, key, { auth: { persistSession: false } });
  return _db;
}

// Las reglas y fechas viven en reglas.js; se re-exportan aquí para importarlas desde un solo lugar.
export * from "./reglas.js";

// ---------- Respuestas de las herramientas ----------
export const ok = (datos) => ({
  content: [{ type: "text", text: JSON.stringify(datos, null, 2) }],
});

/** Error controlado: Claude Desktop recibe un mensaje claro, el servidor no se cae. */
export const fallo = (codigo, mensaje, extra = {}) => ({
  isError: true,
  content: [{ type: "text", text: JSON.stringify({ error: codigo, mensaje, ...extra }, null, 2) }],
});

/** Convierte un error técnico en un mensaje seguro (sin detalles internos). */
export function falloInterno(e) {
  console.error("[error interno]", e?.message ?? e);
  return fallo("error_interno", "No se pudo completar la operación. Intenta de nuevo en unos minutos.");
}
