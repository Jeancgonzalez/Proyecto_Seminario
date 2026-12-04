// Tablero de indicadores · Gimnasio Energía Total
// Servidor local sin dependencias (Node 18 o superior).
//   1. Copia .env.example a .env y llena SUPABASE_URL y SUPABASE_SERVICE_KEY
//   2. node servidor.mjs
//   3. Abre http://localhost:3000
// La llave de servicio vive solo aquí, en el servidor: el navegador nunca la ve.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));

// Lectura mínima de .env (junto a este archivo o en la carpeta superior)
for (const ruta of [path.join(dir, '.env'), path.join(dir, '..', '.env')]) {
  if (!fs.existsSync(ruta)) continue;
  for (const linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, PORT = '3000' } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY. Copia .env.example a .env y llénalas.');
  process.exit(1);
}

const base = SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1';
const cabeceras = {
  apikey: SUPABASE_SERVICE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  'Content-Type': 'application/json',
};

async function pedir(url, opciones) {
  const r = await fetch(url, { ...opciones, headers: cabeceras });
  if (!r.ok) {
    console.error(`Supabase respondió ${r.status} en ${url.replace(base, '')}: ${(await r.text()).slice(0, 300)}`);
    throw new Error(`Supabase respondió ${r.status}`);
  }
  return r.json();
}
const vista = (nombre) => pedir(`${base}/${nombre}`);
const funcion = (nombre) => pedir(`${base}/rpc/${nombre}`, { method: 'POST', body: '{}' });

async function indicadores() {
  const [activos, renovacion, franja, ingresos] = await Promise.all([
    vista('ind_socios_activos_inactivos'),
    funcion('ind_tasa_renovacion'),
    funcion('ind_asistencia_franja'),
    funcion('ind_ingresos_por_plan'),
  ]);
  return { generado: new Date().toISOString(), activos: activos[0] ?? null, renovacion: renovacion[0] ?? null, franja, ingresos };
}

const servidor = http.createServer(async (req, res) => {
  const ruta = new URL(req.url, 'http://localhost').pathname;
  try {
    if (req.method === 'GET' && (ruta === '/' || ruta === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(fs.readFileSync(path.join(dir, 'index.html')));
    }
    if (req.method === 'GET' && ruta === '/api/indicadores') {
      const datos = await indicadores();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(datos));
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'No se pudo consultar Supabase. Revisa la terminal del servidor.' }));
  }
});

// Solo esta computadora: el tablero no queda expuesto en la red
servidor.listen(Number(PORT), '127.0.0.1', () => console.log(`Tablero en http://localhost:${PORT}`));
