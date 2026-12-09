// supabase/functions/oferta-plan/index.ts
//
// Oferta de plan con despacho programado — Aquatrisq (una empresa Quantrex)
// Correo breve al cliente, hecho a la medida de su consumo real, con respuesta a Jorge
// (reply_to de aviso_factura_config). Cada envío queda en public.ofertas_plan.
//
// Body: { cliente_id, meses, precio_unitario, entregas_mes, recargas_entrega, contacto?, prueba?: true }
//  (compatibilidad: recargas_mes en vez de entregas_mes + recargas_entrega = 1 entrega al mes)
// Dic 2026: las fechas las fija Aquatrisq según el día de ruta del sector del cliente (no las elige el cliente);
// el plan se activa con el pago y ahí el cliente recibe el calendario completo.
// Vigencia: la propuesta vale hasta fin del mes en curso (o valida_hasta); después se reevalúa con las condiciones vigentes.
//  - prueba (por defecto true): va a correo_prueba + cc_prueba con PRUEBA en el asunto.
//  - prueba: false → al correo del cliente, con copia a cc de la configuración.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const NAVY = "#3B3975";
const AZUL = "#4472C4";
const CELESTE = "#0EA5E9";
const PRECIO_LISTA = 2500;

async function sb(path: string, init: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Supabase ${init.method || "GET"} ${path} -> ${res.status}: ${await res.text()}`);
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const emailOk = (x: unknown) => typeof x === "string" && /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(x.trim());
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clp = (n: unknown) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");

// Nombre para el saludo: "Contacto: Nombre Apellido" dentro del nombre del cliente, o la primera parte.
function saludoDe(c: any): string {
  const m = String(c?.nombre || "").match(/contacto\s*:?\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+)/i);
  if (m) return m[1];
  const base = String(c?.nombre || "").split("/")[0].trim();
  return base.split(/\s+/)[0] || "";
}

// Consumo real: recargas 20 L desde mayo 2026, sin contar el último pedido (aún en consumo).
async function consumo(clienteId: string) {
  const ps: any[] = (await sb(`pedidos?cliente_id=eq.${clienteId}&created_at=gte.2026-05-01&consume_plan=eq.false&select=id,created_at&order=created_at.asc`)) || [];
  if (ps.length < 2) return null;
  const items: any[] = (await sb(`pedido_items?pedido_id=in.(${ps.map((p) => p.id).join(",")})&codigo=eq.R20&select=pedido_id,cantidad`)) || [];
  const porPed: Record<string, number> = {};
  for (const it of items) porPed[it.pedido_id] = (porPed[it.pedido_id] || 0) + Number(it.cantidad || 0);
  const conR = ps.filter((p) => porPed[p.id] > 0);
  if (conR.length < 2) return null;
  const t0 = new Date(conR[0].created_at).getTime();
  const t1 = new Date(conR[conR.length - 1].created_at).getTime();
  const dias = (t1 - t0) / 86400000;
  const unid = conR.slice(0, -1).reduce((s, p) => s + porPed[p.id], 0);
  return { pedidos: conR.length, cadaDias: Math.round(dias / (conR.length - 1)), porMes: Math.round((unid / dias) * 30 * 10) / 10 };
}

function buildHtml(o: { saludo: string; recMes: number; entMes: number; recEnt: number; dia: string | null; validaHasta: string; meses: number; precio: number; total: number; porMes: number | null; cadaDias: number | null }, prueba: string[] | null) {
  const ahorro = (PRECIO_LISTA - o.precio) * o.recMes * o.meses;
  const fila = (l: string, v: string) => `<tr><td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:13px;font-family:Arial,sans-serif;">${l}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:14px;font-weight:700;font-family:Arial,sans-serif;">${v}</td></tr>`;
  const banner = prueba ? `<tr><td bgcolor="#F3E8FF" style="background:#F3E8FF;border:2px dashed #7C3AED;border-radius:12px;padding:12px 16px;font-size:12px;color:#5B21B6;font-family:Arial,sans-serif;text-align:center;"><b>CORREO DE PRUEBA</b> &middot; No fue enviado al cliente.${prueba.length ? ` Ir&iacute;a a <b>${prueba.map(esc).join(", ")}</b>.` : " El cliente no tiene correo v&aacute;lido."}</td></tr><tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>` : "";
  const habito = o.porMes ? `Revisando tus pedidos vimos que usas cerca de <b>${String(o.porMes).replace(".", ",")} recargas al mes</b>${o.cadaDias ? ` (pides cada ${o.cadaDias} d&iacute;as aprox.)` : ""}, as&iacute; que armamos una propuesta a tu medida:` : `Armamos una propuesta a tu medida:`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>:root{color-scheme:light;}</style></head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="540" cellpadding="0" cellspacing="0" style="max-width:540px;width:100%;">
  <tr><td align="center" style="padding:4px 0 16px;"><img src="${LOGO}" width="88" height="110" alt="Aquatrisq" style="display:block;width:88px;height:110px;border:0;"></td></tr>
  ${banner}
  <tr><td align="center" bgcolor="${CELESTE}" style="background:${CELESTE};border-radius:16px;padding:22px 20px;">
    <div style="color:#E0F2FE;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">AGUA SIEMPRE A TIEMPO</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">Un plan hecho a tu medida</div>
  </td></tr>
  <tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 10px;font-family:Arial,sans-serif;">Hola${o.saludo ? " " + esc(o.saludo) : ""},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 14px;font-family:Arial,sans-serif;">En Aquatrisq queremos que nunca te falte agua y que pagues solo lo justo. ${habito}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("Recargas de 20 L", `${o.recMes} al mes`)}
      ${fila("Entregas", o.entMes === 1 ? `1 al mes, de ${o.recEnt} recargas` : `${o.entMes} al mes, de ${o.recEnt} recargas cada una`)}
      ${fila("D&iacute;a de entrega", o.dia ? `Los ${o.dia}, d&iacute;a de ruta de tu sector` : "D&iacute;a fijo seg&uacute;n la ruta de tu sector")}
      ${fila("Duraci&oacute;n", `${o.meses} meses`)}
      ${fila("Valor por recarga", `${clp(o.precio)} <span style="color:#94A3B8;font-weight:400;text-decoration:line-through;">${clp(PRECIO_LISTA)}</span>`)}
      <tr><td style="padding:10px 0 0;color:${NAVY};font-size:13px;font-weight:800;font-family:Arial,sans-serif;">Total del plan (un solo pago)</td><td align="right" style="padding:10px 0 0;color:${NAVY};font-size:18px;font-weight:900;font-family:Arial,sans-serif;">${clp(o.total)}</td></tr>
    </table>
    <div style="margin-top:12px;background:#FEF3C7;color:#92400E;border-radius:10px;padding:9px 12px;font-size:12px;font-weight:700;font-family:Arial,sans-serif;">Propuesta v&aacute;lida para contratar hasta el ${o.validaHasta}. Despu&eacute;s se eval&uacute;a nuevamente seg&uacute;n las condiciones vigentes.</div>
    ${ahorro > 0 ? `<div style="margin-top:12px;background:#DCFCE7;color:#166534;border-radius:10px;padding:9px 12px;font-size:12px;font-weight:700;font-family:Arial,sans-serif;">Ahorras ${clp(ahorro)} en el per&iacute;odo, IVA incluido.</div>` : ""}
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:14px 0 0;font-family:Arial,sans-serif;">Te olvidas de hacer pedidos: el agua llega siempre en tu d&iacute;a de ruta, con fechas fijas que te enviamos desde el inicio. Si alg&uacute;n mes necesitas m&aacute;s, se suma a precio normal.</p>
  </td></tr>
  <tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 20px;font-size:13px;color:#0D1F3C;line-height:1.6;font-family:Arial,sans-serif;">
    &iquest;Te interesa? <b>Responde este correo</b> y te enviamos la factura del plan. Con el pago confirmado te llega el calendario con todas tus fechas de entrega.
  </td></tr>
  <tr><td align="center" style="padding-top:20px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;"><b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>Despacho y distribuci&oacute;n de agua purificada.</td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  try {
    const [cfg] = (await sb("aviso_factura_config?id=eq.1&select=*")) || [];
    if (!cfg) return Response.json({ ok: false, error: "sin configuración" }, { status: 500 });
    if ((req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
    const b = await req.json().catch(() => ({}));
    const prueba = b.prueba !== false;
    const entMes = Number(b.entregas_mes) || 1;
    const recEnt = Number(b.recargas_entrega) || Number(b.recargas_mes);
    const recMes = entMes * recEnt, meses = Number(b.meses), precio = Number(b.precio_unitario);
    if (!b.cliente_id || !(recMes > 0) || !(meses > 0) || !(precio > 0)) return Response.json({ ok: false, error: "faltan cliente_id, entregas_mes/recargas_entrega, meses o precio_unitario" }, { status: 400 });
    const [c] = (await sb(`clientes?id=eq.${b.cliente_id}&select=id,nombre,razon_social,email,lista_negra`)) || [];
    if (!c) return Response.json({ ok: false, error: "cliente no encontrado" }, { status: 404 });
    if (c.lista_negra) return Response.json({ ok: false, error: "cliente en lista negra" }, { status: 400 });
    const cons = await consumo(c.id);
    const [dom] = (await sb(`domicilios?cliente_id=eq.${c.id}&activo=eq.true&order=es_principal.desc&limit=1&select=comuna`)) || [];
    const [ruta] = dom?.comuna ? ((await sb(`rutas_reparto?comuna=eq.${encodeURIComponent(dom.comuna)}&modo=eq.calendario&select=dia_semana`)) || []) : [];
    const dia = ruta?.dia_semana ? ["", "lunes", "martes", "mi&eacute;rcoles", "jueves", "viernes"][ruta.dia_semana] : null;
    const total = recMes * meses * precio;
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
    const finMes = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7), 0)).toISOString().slice(0, 10);
    const vh = String(b.valida_hasta || finMes).slice(0, 10);
    const validaHasta = new Date(vh + "T12:00:00Z").toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const correo = String(c.email || "").trim();
    const destinos = emailOk(correo) ? [correo] : [];
    if (!prueba && !destinos.length) return Response.json({ ok: false, error: "el cliente no tiene correo válido" }, { status: 400 });
    const para = prueba ? [cfg.correo_prueba] : destinos;
    const cc = prueba ? (cfg.cc_prueba || []).filter(emailOk) : (cfg.cc || []).filter(emailOk);
    let asunto = `Aquatrisq · Un plan a tu medida: ${recMes} recargas al mes con entregas en fecha fija`;
    if (prueba) asunto = `🧪 [PRUEBA · NO ENVIADO AL CLIENTE] ${asunto}${destinos.length ? ` · iría a ${destinos.join(", ")}` : ""}`;
    const html = buildHtml({ saludo: b.contacto || saludoDe(c), recMes, entMes, recEnt, dia, validaHasta, meses, precio, total, porMes: cons?.porMes ?? null, cadaDias: cons?.cadaDias ?? null }, prueba ? destinos : null);
    const res = await fetch(cfg.relay_url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
      body: JSON.stringify({ to: para, cc, reply_to: [cfg.reply_to], subject: asunto, html }),
    });
    const out = await res.json().catch(() => ({}));
    const ok = res.ok && out.ok;
    await sb("ofertas_plan", { method: "POST", body: JSON.stringify({ cliente_id: c.id, recargas_mes: recMes, meses, precio_unitario: precio, total, consumo_mes: cons?.porMes ?? null, valida_hasta: vh, entregas_mes: entMes, recargas_entrega: recEnt, modo: prueba ? "prueba" : "activo", estado: ok ? (prueba ? "prueba" : "enviada") : "error", para, cc, error: ok ? null : String(out.error || res.status) }) });
    if (!ok) throw new Error(`relay: ${out.error || res.status}`);
    return Response.json({ ok: true, prueba, para, cc, reply_to: cfg.reply_to, total, consumo: cons });
  } catch (e) {
    console.error("oferta-plan error:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
