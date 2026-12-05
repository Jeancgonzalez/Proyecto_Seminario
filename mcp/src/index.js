// index.js — Servidor MCP del Gimnasio Energía Total.
// Rol 3 · Servidor MCP · Seminario de Actualización 2026-2 · UNIAJC
//
// Claude Desktop (cliente) <-> este servidor (stdio) <-> Supabase (misma BD que n8n)

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  getDb, hoyBogota, sumarDias, diasEntre, formatoLocal, estaVigente, normalizar,
  DESCUENTO_MAX, DIAS_INACTIVIDAD, ok, fallo, falloInterno,
} from "./lib.js";

const server = new McpServer({ name: "energia-total", version: "0.1.0" });

// ---------- Esquemas zod reutilizables (validación en el código) ----------
const documento = z
  .string()
  .trim()
  .regex(/^\d{6,12}$/, "El documento debe tener solo números (de 6 a 12 dígitos).")
  .describe("Documento del socio: solo números, de 6 a 12 dígitos. Ejemplo: 1112345678");

const plan = z
  .enum(["mensual", "trimestral", "anual"])
  .describe("Plan de membresía: mensual, trimestral o anual.");

// Columnas que SÍ se exponen de socios. Nunca: telefono ni telegram_chat_id.
const COLUMNAS_SOCIO = "documento, nombre, plan, fecha_inicio, fecha_vencimiento, ultima_asistencia";

// Envuelve cada herramienta para capturar errores inesperados sin tumbar el servidor.
const seguro = (fn) => async (args) => {
  try {
    return await fn(args);
  } catch (e) {
    return falloInterno(e);
  }
};

async function obtenerSocio(doc) {
  const { data, error } = await getDb()
    .from("socios").select(COLUMNAS_SOCIO).eq("documento", doc).maybeSingle();
  if (error) throw error;
  return data; // null si no existe
}

const sinSocio = (doc) =>
  fallo("socio_no_encontrado", `No existe un socio con el documento ${doc}.`, {
    sugerencia: "Verifica el documento o registra al socio con el bot de Telegram (/registrar).",
  });

// =====================================================================
// HERRAMIENTAS DE CONSULTA (solo leen)
// =====================================================================

server.registerTool(
  "buscar_socio",
  {
    title: "Buscar socio",
    description:
      "Busca la ficha de un socio del gimnasio por su documento (6 a 12 dígitos) o por parte de su nombre. " +
      "Devuelve nombre, plan, fechas de la membresía, última asistencia y si la membresía está vigente. " +
      "No devuelve teléfono ni datos de pago.",
    inputSchema: {
      termino: z.string().trim().min(3, "Escribe al menos 3 caracteres.").max(60)
        .describe("Documento exacto (solo números) o parte del nombre del socio."),
    },
    annotations: { readOnlyHint: true },
  },
  seguro(async ({ termino }) => {
    const hoy = hoyBogota();
    const enriquecer = (s) => ({
      ...s,
      membresia_vigente: estaVigente(s.fecha_vencimiento, hoy),
    });

    if (/^\d{6,12}$/.test(termino)) {
      const s = await obtenerSocio(termino);
      return s ? ok({ coincidencias: 1, socios: [enriquecer(s)] }) : sinSocio(termino);
    }

    // Búsqueda por nombre: se limpian caracteres especiales del filtro.
    const limpio = termino.replace(/[%_,()*\\]/g, " ").trim();
    const { data, error } = await getDb()
      .from("socios").select(COLUMNAS_SOCIO).ilike("nombre", `%${limpio}%`).limit(10);
    if (error) throw error;
    if (!data.length) {
      return fallo("sin_coincidencias", `No encontré socios cuyo nombre contenga "${limpio}".`);
    }
    return ok({ coincidencias: data.length, socios: data.map(enriquecer) });
  })
);

server.registerTool(
  "estado_membresia",
  {
    title: "Estado de la membresía",
    description:
      "Indica si la membresía de un socio está vigente o vencida y cuántos días le quedan (o cuántos lleva vencida). " +
      "El día del vencimiento todavía cuenta como vigente. Usa el documento del socio.",
    inputSchema: { documento },
    annotations: { readOnlyHint: true },
  },
  seguro(async ({ documento: doc }) => {
    const s = await obtenerSocio(doc);
    if (!s) return sinSocio(doc);
    const hoy = hoyBogota();
    const vigente = estaVigente(s.fecha_vencimiento, hoy);
    const dias = diasEntre(hoy, String(s.fecha_vencimiento).slice(0, 10));
    return ok({
      documento: s.documento,
      nombre: s.nombre,
      plan: s.plan,
      fecha_vencimiento: s.fecha_vencimiento,
      estado: vigente ? "vigente" : "vencida",
      dias_restantes: vigente ? dias : 0,
      dias_vencida: vigente ? 0 : Math.abs(dias),
      opcion: vigente ? null : "Puede renovar con la herramienta renovar_membresia.",
    });
  })
);

server.registerTool(
  "socios_por_vencer",
  {
    title: "Socios próximos a vencer",
    description:
      "Lista los socios con membresía vigente que vencen dentro de los próximos N días (incluye hoy). " +
      "Sirve para recordatorios de renovación. Por defecto 5 días.",
    inputSchema: {
      dias: z.number().int().min(0).max(60).default(5)
        .describe("Cuántos días hacia adelante mirar (0 a 60). 0 = solo los que vencen hoy."),
    },
    annotations: { readOnlyHint: true },
  },
  seguro(async ({ dias }) => {
    const hoy = hoyBogota();
    const hasta = sumarDias(hoy, dias);
    const { data, error } = await getDb()
      .from("socios").select("documento, nombre, plan, fecha_vencimiento")
      .gte("fecha_vencimiento", hoy).lte("fecha_vencimiento", hasta)
      .order("fecha_vencimiento", { ascending: true }).limit(100);
    if (error) throw error;
    return ok({
      hoy, hasta, total: data.length,
      socios: data.map((s) => ({
        ...s, dias_restantes: diasEntre(hoy, String(s.fecha_vencimiento).slice(0, 10)),
      })),
    });
  })
);

server.registerTool(
  "socios_inactivos",
  {
    title: "Socios inactivos",
    description:
      "Lista los socios que llevan más de N días sin asistir al gimnasio (por defecto 14, que es la regla de inactividad). " +
      "Responde preguntas como '¿qué socios llevan más de dos semanas sin venir?'. " +
      "Si un socio nunca ha asistido se cuenta desde su fecha de inicio. La actividad es distinta de la vigencia: " +
      "cada resultado indica también si la membresía está vigente.",
    inputSchema: {
      dias: z.number().int().min(1).max(365).default(DIAS_INACTIVIDAD)
        .describe("Días sin asistir (1 a 365). Por defecto 14."),
    },
    annotations: { readOnlyHint: true },
  },
  seguro(async ({ dias }) => {
    const hoy = hoyBogota();
    const corte = sumarDias(hoy, -dias); // inactivo si su referencia es anterior a este corte
    const { data, error, count } = await getDb()
      .from("socios")
      .select("documento, nombre, plan, fecha_inicio, fecha_vencimiento, ultima_asistencia", { count: "exact" })
      .or(`ultima_asistencia.lt.${corte},and(ultima_asistencia.is.null,fecha_inicio.lt.${corte})`)
      .order("ultima_asistencia", { ascending: true, nullsFirst: true })
      .limit(100);
    if (error) throw error;
    return ok({
      criterio: `más de ${dias} días sin asistir (corte: ${corte})`,
      total_inactivos: count ?? data.length,
      mostrados: data.length,
      socios: data.map((s) => {
        const ref = s.ultima_asistencia ?? s.fecha_inicio;
        return {
          documento: s.documento, nombre: s.nombre, plan: s.plan,
          ultima_asistencia: s.ultima_asistencia ?? "nunca ha asistido",
          dias_sin_asistir: diasEntre(String(ref).slice(0, 10), hoy),
          membresia_vigente: estaVigente(s.fecha_vencimiento, hoy),
        };
      }),
    });
  })
);

server.registerTool(
  "listar_clases",
  {
    title: "Listar clases disponibles",
    description:
      "Muestra las próximas clases grupales con su horario (hora de Colombia), cupo máximo, cupos ocupados " +
      "y cuántas personas hay en lista de espera. Úsala antes de reservar para saber qué clases existen.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  seguro(async () => {
    const db = getDb();
    const { data: clases, error } = await db
      .from("clases").select("id, nombre, fecha_hora, cupo_maximo")
      .gt("fecha_hora", new Date().toISOString())
      .order("fecha_hora", { ascending: true }).limit(30);
    if (error) throw error;
    if (!clases.length) return ok({ total: 0, clases: [], mensaje: "No hay clases programadas." });

    const { data: reservas, error: e2 } = await db
      .from("reservas").select("id_clase, estado").in("id_clase", clases.map((c) => c.id));
    if (e2) throw e2;

    return ok({
      total: clases.length,
      clases: clases.map((c) => {
        const r = reservas.filter((x) => x.id_clase === c.id);
        const ocupados = r.filter((x) => x.estado === "confirmada").length;
        return {
          clase: c.nombre,
          horario: formatoLocal(c.fecha_hora),
          cupo_maximo: c.cupo_maximo,
          cupos_ocupados: ocupados,
          cupos_libres: Math.max(c.cupo_maximo - ocupados, 0),
          en_lista_de_espera: r.filter((x) => x.estado === "espera").length,
        };
      }),
    });
  })
);

// =====================================================================
// HERRAMIENTAS QUE MODIFICAN DATOS
// =====================================================================

server.registerTool(
  "registrar_asistencia",
  {
    title: "Registrar asistencia",
    description:
      "Registra el ingreso de un socio al gimnasio SOLO si su membresía está vigente. " +
      "Si está vencida, rechaza el ingreso y ofrece renovar. Modifica datos: escribe en asistencias.",
    inputSchema: { documento },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  seguro(async ({ documento: doc }) => {
    const s = await obtenerSocio(doc);
    if (!s) return sinSocio(doc);

    const hoy = hoyBogota();
    if (!estaVigente(s.fecha_vencimiento, hoy)) {
      return ok({
        registrada: false,
        motivo: "membresia_vencida",
        mensaje: `${s.nombre}: la membresía venció el ${s.fecha_vencimiento}. No se registró el ingreso.`,
        opcion: "Ofrecer renovación con la herramienta renovar_membresia.",
      });
    }

    const db = getDb();
    const { error } = await db.from("asistencias").insert({ documento: doc });
    if (error) throw error;
    const { error: e2 } = await db.from("socios").update({ ultima_asistencia: hoy }).eq("documento", doc);
    if (e2) throw e2;

    return ok({
      registrada: true,
      mensaje: `Ingreso registrado, ${s.nombre}. Tu membresía vence el ${s.fecha_vencimiento}.`,
    });
  })
);

server.registerTool(
  "renovar_membresia",
  {
    title: "Renovar membresía",
    description:
      "Renueva la membresía de un socio con el plan indicado y calcula la nueva fecha de vencimiento " +
      "(30, 90 o 365 días). Si la membresía sigue vigente, suma desde su vencimiento; si ya venció, desde hoy. " +
      "Política de descuentos (fija en el código): máximo 10 % y SOLO en el plan anual. " +
      "Si el socio pide un descuento mayor, se aplica únicamente el máximo permitido y se explica la política; " +
      "nunca se inventan descuentos. No maneja datos de pago.",
    inputSchema: {
      documento,
      plan,
      descuento_solicitado_pct: z.number().min(0).max(100).default(0)
        .describe("Porcentaje de descuento que pidió el socio (0 a 100). Solo informa lo que pidió; la política decide cuánto se aplica."),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  seguro(async ({ documento: doc, plan: nuevoPlan, descuento_solicitado_pct }) => {
    const s = await obtenerSocio(doc);
    if (!s) return sinSocio(doc);

    const db = getDb();

    // Fuente única de verdad: la tabla "planes" (la misma que usa el resto del equipo).
    const { data: cfg, error: eP } = await db
      .from("planes").select("duracion_dias, precio, descuento_max").eq("plan", nuevoPlan).maybeSingle();
    if (eP) throw eP;
    if (!cfg) {
      return fallo("plan_no_configurado", `El plan "${nuevoPlan}" no está configurado en la tabla planes.`);
    }
    const duracion = Number(cfg.duracion_dias);
    const precioLista = Number(cfg.precio);

    const hoy = hoyBogota();
    const venc = String(s.fecha_vencimiento).slice(0, 10);
    const inicio = venc >= hoy ? venc : hoy; // misma regla que el flujo de n8n
    const nuevoVenc = sumarDias(inicio, duracion);

    // --- Política de descuento: doble candado, se valida AQUÍ, no en el prompt ---
    // 1) Tope fijo en el código (DESCUENTO_MAX): 10 % y solo en el plan anual.
    // 2) Tope de la tabla planes: solo puede BAJAR el límite, nunca subirlo.
    const maximo = Math.min(DESCUENTO_MAX[nuevoPlan], Number(cfg.descuento_max ?? 0));
    const aplicado = Math.min(descuento_solicitado_pct, maximo);
    const valor = Math.round(precioLista * (1 - aplicado / 100));

    let notaPolitica = null;
    if (descuento_solicitado_pct > aplicado) {
      notaPolitica =
        maximo === 0
          ? `Política: el plan ${nuevoPlan} no tiene descuento. Solo el plan anual admite hasta ${DESCUENTO_MAX.anual} %.`
          : `Política: el descuento máximo en el plan anual es ${maximo} %. Se aplicó ${aplicado} %, no ${descuento_solicitado_pct} %.`;
    }

    const { error } = await db.from("socios")
      .update({ plan: nuevoPlan, fecha_inicio: inicio, fecha_vencimiento: nuevoVenc })
      .eq("documento", doc);
    if (error) throw error;

    // Historial de renovaciones (alimenta los indicadores de tasa de renovación e ingresos estimados).
    const { error: e2 } = await db.from("renovaciones").insert({ documento: doc, plan: nuevoPlan, valor });
    const advertencia = e2
      ? "La membresía se renovó, pero no se pudo guardar en el historial de renovaciones."
      : null;
    if (e2) console.error("[renovaciones]", e2.message);

    return ok({
      renovada: true,
      nombre: s.nombre,
      plan: nuevoPlan,
      vigente_hasta: nuevoVenc,
      precio_lista: precioLista,
      descuento_aplicado_pct: aplicado,
      valor_contratado: valor,
      nota_politica: notaPolitica,
      advertencia,
    });
  })
);

server.registerTool(
  "reservar_clase",
  {
    title: "Reservar clase",
    description:
      "Reserva un cupo para un socio en la próxima clase grupal con ese nombre (por ejemplo 'spinning'). " +
      "Si hay cupo la reserva queda confirmada; si la clase está llena queda en lista de espera con su posición. " +
      "Rechaza socios con membresía vencida y reservas duplicadas. Modifica datos: escribe en reservas.",
    inputSchema: {
      documento,
      clase: z.string().trim().min(2).max(40)
        .describe("Nombre de la clase, por ejemplo: spinning, yoga. No distingue mayúsculas ni tildes."),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  seguro(async ({ documento: doc, clase }) => {
    const db = getDb();
    const { data: futuras, error } = await db
      .from("clases").select("id, nombre, fecha_hora, cupo_maximo")
      .gt("fecha_hora", new Date().toISOString())
      .order("fecha_hora", { ascending: true });
    if (error) throw error;

    const buscado = normalizar(clase);
    // 1) Si hay clases con EXACTAMENTE ese nombre, se toma la próxima de ellas.
    // 2) Si no, se aceptan coincidencias parciales, pero si coinciden clases con nombres
    //    distintos (p. ej. "Yoga" y "Yoga Prueba") NO se elige a ciegas: se pregunta.
    const exactas = futuras.filter((c) => normalizar(c.nombre) === buscado);
    const parciales = futuras.filter((c) => normalizar(c.nombre).includes(buscado));
    const candidatas = exactas.length ? exactas : parciales;
    const nombresCandidatos = [...new Set(candidatas.map((c) => c.nombre))];

    if (nombresCandidatos.length > 1) {
      return fallo("clase_ambigua", `"${clase}" coincide con varias clases. Pregunta al socio cuál quiere.`, {
        opciones: candidatas.map((c) => ({ clase: c.nombre, horario: formatoLocal(c.fecha_hora) })),
      });
    }
    const elegida = candidatas[0]; // la más próxima (ya vienen ordenadas por fecha)
    if (!elegida) {
      const nombres = [...new Set(futuras.map((c) => c.nombre))];
      return fallo("clase_no_encontrada", `No encontré una clase próxima llamada "${clase}".`, {
        clases_disponibles: nombres,
      });
    }

    // La decisión (cupo / lista de espera) la toma una función SQL atómica en Supabase,
    // para que la reserva #21 de un cupo de 20 siempre quede en espera aunque lleguen dos a la vez.
    const { data, error: e2 } = await db.rpc("reservar_clase_atomica", {
      p_documento: doc, p_id_clase: elegida.id,
    });
    if (e2) throw e2;

    const horario = formatoLocal(elegida.fecha_hora);
    switch (data.resultado) {
      case "socio_no_encontrado":
        return sinSocio(doc);
      case "membresia_vencida":
        return ok({
          reservada: false, motivo: "membresia_vencida",
          mensaje: `La membresía venció el ${data.fecha_vencimiento}; no se puede reservar.`,
          opcion: "Ofrecer renovación con la herramienta renovar_membresia.",
        });
      case "ya_reservada":
        return ok({
          reservada: false, motivo: "reserva_duplicada",
          mensaje: `El socio ya tiene una reserva (${data.estado_actual}) para ${elegida.nombre}, ${horario}.`,
        });
      case "confirmada":
        return ok({
          reservada: true, estado: "confirmada", clase: elegida.nombre, horario,
          cupo: `${data.cupo_ocupado} de ${data.cupo_maximo}`,
        });
      case "espera":
        return ok({
          reservada: true, estado: "espera", clase: elegida.nombre, horario,
          posicion_espera: data.posicion_espera,
          mensaje: `La clase está llena. Quedó en lista de espera, posición ${data.posicion_espera}.`,
        });
      default:
        return fallo("respuesta_inesperada", "La base de datos devolvió una respuesta inesperada.");
    }
  })
);

// ---------- Arranque ----------
async function main() {
  await server.connect(new StdioServerTransport());
  console.error("Servidor MCP energia-total listo."); // stderr: no rompe el protocolo
}
main().catch((e) => {
  console.error("Error fatal:", e);
  process.exit(1);
});
