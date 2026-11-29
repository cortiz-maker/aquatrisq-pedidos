// supabase/functions/asistente/index.ts
//
// Asistente por voz de Aquatrisq — FASE 1 (solo consultas), nov-2026.
// La app (rama desarrollo) envía el texto dictado y el historial corto de la conversación;
// la función identifica al usuario por su sesión (o por la clave del atajo de iPhone),
// verifica que sea el perfil admin (César) y usa Claude con herramientas de
// SOLO LECTURA (funciones asis_* en la base). No crea, modifica ni borra nada.
//
// POST { mensajes: [{ role: "user"|"assistant", content: string }] }
// Authorization: Bearer <token de sesión del usuario>   o   x-aq-atajo: <clave personal>

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const AK = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODELO = Deno.env.get("ASISTENTE_MODEL") || Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-4-5";
const ROLES = ["admin"]; // fase 1: solo César
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-aq-atajo",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

// Identifica al usuario: sesión de la app (Authorization) o clave personal del atajo de iPhone
// (x-aq-atajo, la misma de Compras por foto) para poder preguntarle también desde Siri.
async function usuario(req: Request) {
  const H = { apikey: SRK, Authorization: `Bearer ${SRK}` };
  let perfilId: string | null = null;
  const clave = (req.headers.get("x-aq-atajo") || "").trim();
  if (/^[0-9a-f]{48}$/i.test(clave)) {
    const a = (await (await fetch(`${SUPABASE_URL}/rest/v1/aq_atajos?clave=eq.${clave}&activo=eq.true&select=perfil_id`, { headers: H })).json())?.[0];
    if (a) perfilId = a.perfil_id;
  } else {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!tok) return null;
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON || SRK, Authorization: `Bearer ${tok}` } });
    if (!r.ok) return null;
    perfilId = (await r.json()).id;
  }
  if (!perfilId) return null;
  const p = (await (await fetch(`${SUPABASE_URL}/rest/v1/perfiles?id=eq.${perfilId}&select=nombre,rol,activo,chofer_nombre`, { headers: H })).json())?.[0];
  if (!p || p.activo === false || !ROLES.includes(p.rol)) return null;
  return { id: perfilId, nombre: p.chofer_nombre || (p.rol === "admin" ? "César" : p.nombre), rol: p.rol };
}

const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const diaCL = () => new Date().toLocaleDateString("es-CL", { timeZone: "America/Santiago", weekday: "long", day: "numeric", month: "long", year: "numeric" });

const HERRAMIENTAS = [
  { name: "buscar_cliente", description: "Busca clientes por nombre, parte del nombre, casa/depto, dirección, teléfono o RUT. Devuelve hasta 8 coincidencias con su cliente_id.",
    input_schema: { type: "object", properties: { texto: { type: "string" } }, required: ["texto"] } },
  { name: "resumen_cliente", description: "Ficha de un cliente: deuda pendiente (ya descontados abonos), pedidos impagos con días, bidones por retirar y últimos 5 pedidos con ítems y estado.",
    input_schema: { type: "object", properties: { cliente_id: { type: "string" } }, required: ["cliente_id"] } },
  { name: "pedidos_pendientes_entrega", description: "Pedidos aún no entregados (pendientes, no entregados o no enviados a DispatchTrack) creados en los últimos N días.",
    input_schema: { type: "object", properties: { dias: { type: "integer", default: 60 } } } },
  { name: "ruta_del_dia", description: "Pedidos con entrega en una fecha (AAAA-MM-DD), por chofer, con cliente, comuna, monto, ítems y estado.",
    input_schema: { type: "object", properties: { fecha: { type: "string" } }, required: ["fecha"] } },
  { name: "cobranza", description: "Total por cobrar de pedidos entregados e impagos, vencido a más de 30 días y mayores deudores.",
    input_schema: { type: "object", properties: {} } },
  { name: "compras", description: "Compras del menú Compras de un mes (AAAA-MM): total, por proveedor, pendientes de pago y por revisar.",
    input_schema: { type: "object", properties: { mes: { type: "string" } } } },
  { name: "ventas_mes", description: "Pedidos ingresados en un mes (AAAA-MM): cantidad, monto, entregados y por chofer.",
    input_schema: { type: "object", properties: { mes: { type: "string" } } } },
];

async function ejecutar(nombre: string, i: any) {
  switch (nombre) {
    case "buscar_cliente": return rpc("asis_buscar_cliente", { q: String(i.texto || "").slice(0, 80) });
    case "resumen_cliente": return rpc("asis_resumen_cliente", { p_cliente: i.cliente_id });
    case "pedidos_pendientes_entrega": return rpc("asis_pendientes_entrega", { p_dias: Math.min(365, Math.max(1, Number(i.dias) || 60)) });
    case "ruta_del_dia": return rpc("asis_ruta_dia", { p_fecha: i.fecha });
    case "cobranza": return rpc("asis_cobranza", {});
    case "compras": return rpc("asis_compras", i.mes ? { p_mes: i.mes } : {});
    case "ventas_mes": return rpc("asis_ventas_mes", i.mes ? { p_mes: i.mes } : {});
    default: throw new Error("herramienta desconocida");
  }
}

function sistema(u: { nombre: string; rol: string }) {
  return `Eres el asistente de voz de Aquatrisq, distribuidora de agua purificada en bidones en Santiago de Chile.
Hablas con ${u.nombre} (perfil ${u.rol}). Hoy es ${diaCL()} (${hoyCL()}), hora de Chile.
Choferes: César Ortiz (patente SCPC29, condominio Los Veleros) e Ítalo Loiza (HWDC28).

Reglas:
- Esta es la FASE 1: solo consultas. No puedes crear, modificar, pagar, mover ni borrar nada. Si te piden una acción, explica en una frase que por ahora solo consultas y di dónde hacerlo en la app.
- Usa siempre las herramientas para responder con datos reales; nunca inventes montos, nombres ni fechas.
- Para preguntas sobre un cliente: primero buscar_cliente; si hay varias coincidencias razonables, pregunta cuál (máximo 3 opciones, con su casa/depto o comuna).
- Tus respuestas se leen en voz alta: frases cortas, sin tablas, sin markdown, sin emojis, máximo 4 frases salvo que pidan detalle. Montos como "doce mil pesos" o "$12.000" (formato chileno). Tutea con respeto.
- Si un dato tiene una nota de alcance (por ejemplo, compras solo desde nov-2026), menciónala si es relevante.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method !== "POST") return json({ ok: false, error: "Método no permitido" }, 405);
    const u = await usuario(req);
    if (!u) return json({ ok: false, error: "Sin acceso al asistente (por ahora solo el perfil administrador)." }, 403);
    if (!AK) return json({ ok: false, error: "Falta la clave de IA en el servidor." }, 503);
    const body = await req.json().catch(() => ({}));
    const hist = (Array.isArray(body.mensajes) ? body.mensajes : [])
      .filter((m: any) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-12).map((m: any) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!hist.length || hist[hist.length - 1].role !== "user") return json({ ok: false, error: "Falta la pregunta." }, 400);
    while (hist.length && hist[0].role !== "user") hist.shift();

    const msgs: any[] = [...hist];
    const usadas: string[] = [];
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "x-api-key": AK, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: MODELO, max_tokens: 700, system: sistema(u), tools: HERRAMIENTAS, messages: msgs }),
      });
      if (!r.ok) throw new Error(`Anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const res = await r.json();
      msgs.push({ role: "assistant", content: res.content });
      const llamadas = (res.content || []).filter((c: any) => c.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !llamadas.length) {
        const texto = (res.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(" ").trim();
        console.log(JSON.stringify({ asistente: u.nombre, pregunta: hist[hist.length - 1].content.slice(0, 200), herramientas: usadas }));
        return json({ ok: true, respuesta: texto || "No tengo una respuesta para eso.", herramientas: usadas });
      }
      const resultados = [];
      for (const c of llamadas) {
        usadas.push(c.name);
        let contenido: string;
        try { contenido = JSON.stringify(await ejecutar(c.name, c.input || {})).slice(0, 12000); }
        catch (e) { contenido = JSON.stringify({ error: String((e as Error).message || e).slice(0, 200) }); }
        resultados.push({ type: "tool_result", tool_use_id: c.id, content: contenido });
      }
      msgs.push({ role: "user", content: resultados });
    }
    return json({ ok: true, respuesta: "La consulta se alargó demasiado. ¿Puedes preguntarlo de forma más específica?", herramientas: usadas });
  } catch (e) {
    console.error("asistente:", e);
    return json({ ok: false, error: "No pude responder ahora. Intenta de nuevo en un momento." }, 500);
  }
});
