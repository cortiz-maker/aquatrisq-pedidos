// supabase/functions/plan-programado/index.ts
//
// Planes programados (a medida) — Aquatrisq (una empresa Quantrex). Reglas de César (dic 2026):
//  - Las fechas las fija Aquatrisq según el día de ruta de la comuna (rutas_reparto); el cliente no elige.
//  - Sin pago confirmado no se habilita nada: cuando la factura del plan queda Pagada en Cobranzas,
//    un trigger llama { accion: "activar", plan_id } y recién ahí se arma el calendario.
//  - Al activar: se crean las entregas (plan_entregas) y sus pedidos en la app, se envían a DispatchTrack
//    y el cliente recibe un solo correo con todas las fechas. Feriados/días sin reparto → día hábil siguiente.
//  - Corrida diaria { accion: "diario" }: lista de entregas de plan del próximo día hábil a César y Jorge
//    (con alerta si alguna no está en DispatchTrack, y reintento) y aviso de renovación ~15 días antes del término.
//  - { accion: "activar", plan_id, prueba: true }: vista previa del calendario a correo_prueba, sin crear nada.
// La app es la fuente de verdad (calendario y pedidos); DispatchTrack solo recibe las entregas.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUENTE_URL = "https://aquatrisq-production.up.railway.app";
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const NAVY = "#3B3975";
const AZUL = "#4472C4";
const CELESTE = "#0EA5E9";
const R20 = { id: "a1473423-f23d-479e-b767-51152ebb1469", codigo: "R20", nombre: "Recarga 20 Lts" };
const CHOFER_RUTA = "Italo Loiza";
const DIAS_RENOVACION = 15;

async function sb(path: string, init: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Supabase ${init.method || "GET"} ${path} -> ${res.status}: ${await res.text()}`);
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const emailOk = (x: unknown) => typeof x === "string" && /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(x.trim());
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clp = (n: unknown) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const fLarga = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fCorta = (d: string | null) => { if (!d) return "—"; const [y, m, dd] = d.slice(0, 10).split("-"); return `${dd}-${m}-${y}`; };
function nombreCliente(c: any): string {
  const m = String(c?.nombre || "").match(/contacto\s*:?\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+)/i);
  if (m) return m[1];
  return String(c?.nombre || "").split("/")[0].trim().split(/\s+/)[0] || "";
}

async function enviarCorreo(cfg: any, para: string[], cc: string[], asunto: string, html: string) {
  const res = await fetch(cfg.relay_url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
    body: JSON.stringify({ to: para, cc, reply_to: [cfg.reply_to], subject: asunto, html }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);
}

function marco(titulo: string, sub: string, cuerpo: string, banner = "") {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>:root{color-scheme:light;}</style></head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td align="center" style="padding:4px 0 16px;"><img src="${LOGO}" width="88" height="110" alt="Aquatrisq" style="display:block;width:88px;height:110px;border:0;"></td></tr>
  ${banner}
  <tr><td align="center" bgcolor="${CELESTE}" style="background:${CELESTE};border-radius:16px;padding:22px 20px;">
    <div style="color:#E0F2FE;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">${sub}</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">${titulo}</div>
  </td></tr>
  <tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>
  ${cuerpo}
  <tr><td align="center" style="padding-top:20px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;"><b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>Despacho y distribuci&oacute;n de agua purificada.</td></tr>
</table></td></tr></table></body></html>`;
}
const bannerPrueba = (txt: string) => `<tr><td bgcolor="#F3E8FF" style="background:#F3E8FF;border:2px dashed #7C3AED;border-radius:12px;padding:12px 16px;font-size:12px;color:#5B21B6;font-family:Arial,sans-serif;text-align:center;"><b>CORREO DE PRUEBA</b> &middot; ${txt}</td></tr><tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>`;

function htmlCalendario(pl: any, c: any, dom: any, fechas: { n: number; fecha: string; cantidad: number }[], banner = "") {
  const filas = fechas.map((f) => `<tr>
      <td style="padding:7px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:12px;font-family:Arial,sans-serif;width:34px;">${f.n}</td>
      <td style="padding:7px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:13px;font-weight:700;font-family:Arial,sans-serif;text-transform:capitalize;">${esc(fLarga(f.fecha))}</td>
      <td align="right" style="padding:7px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:13px;font-family:Arial,sans-serif;">${f.cantidad} recarga${f.cantidad === 1 ? "" : "s"}</td></tr>`).join("");
  const cuerpo = `
  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 10px;font-family:Arial,sans-serif;">Hola ${esc(nombreCliente(c))},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 14px;font-family:Arial,sans-serif;">Recibimos el pago de tu plan y ya qued&oacute; activo. Estas son tus fechas de entrega, en el d&iacute;a de ruta de tu sector${dom?.direccion ? ` (${esc(dom.direccion)})` : ""}. No necesitas hacer pedidos: llegamos cada fecha con tus recargas.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table>
    <p style="color:#64748B;font-size:12px;line-height:1.6;margin:14px 0 0;font-family:Arial,sans-serif;">Si una fecha coincide con un feriado, la entrega pasa al d&iacute;a h&aacute;bil siguiente (ya est&aacute; considerado arriba). Si alg&uacute;n d&iacute;a necesitas recargas adicionales, p&iacute;delas como siempre y se cobran a precio normal. Recuerda tener listos tus bidones vac&iacute;os para el intercambio.</p>
  </td></tr>
  <tr><td style="height:14px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:14px 20px;font-size:13px;color:#0D1F3C;line-height:1.6;font-family:Arial,sans-serif;">
    Plan: <b>${pl.recargas_entrega} recargas</b> por entrega &middot; <b>${pl.entregas_mes}</b> entrega${pl.entregas_mes === 1 ? "" : "s"} al mes &middot; ${pl.meses} meses &middot; total ${fechas.length} entregas. Cualquier consulta, responde este correo.
  </td></tr>`;
  return marco("Tu calendario de entregas", "PLAN ACTIVO", cuerpo, banner);
}

async function cargarPlan(planId: string) {
  const [pl] = (await sb(`planes_contratados?id=eq.${planId}&select=*`)) || [];
  if (!pl) throw new Error("plan no encontrado");
  if (pl.modalidad !== "programado") throw new Error("el plan no es programado");
  const [c] = (await sb(`clientes?id=eq.${pl.cliente_id}&select=id,nombre,email,lista_negra`)) || [];
  let dom = null;
  if (pl.domicilio_id) [dom] = (await sb(`domicilios?id=eq.${pl.domicilio_id}&select=*`)) || [];
  if (!dom) [dom] = (await sb(`domicilios?cliente_id=eq.${pl.cliente_id}&order=es_principal.desc&limit=1&select=*`)) || [];
  return { pl, c, dom };
}

async function siguienteHabil(desde: string): Promise<string> {
  const ferias: any[] = (await sb(`feriados_cl?fecha=gte.${desde}&select=fecha`)) || [];
  const set = new Set(ferias.map((f) => f.fecha));
  const d = new Date(desde + "T12:00:00Z");
  do { d.setUTCDate(d.getUTCDate() + 1); } while ([0, 6].includes(d.getUTCDay()) || set.has(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

async function enviarDT(pedido: any, items: any[]) {
  const r = await fetch(`${PUENTE_URL}/api/dispatches`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pedido, items }) });
  if (!r.ok) throw new Error(`puente ${r.status}`);
  const data = await r.json().catch(() => ({}));
  return data?.dispatchtrack?.dispatch_id || null;
}

async function activar(planId: string, cfg: any, prueba: boolean) {
  const { pl, c, dom } = await cargarPlan(planId);
  if (!prueba && !pl.cobro_cobrado) throw new Error("la factura del plan no está pagada");
  if (!prueba && pl.calendario_generado_en) return { omitido: "calendario ya generado" };
  if (!dom) throw new Error("el cliente no tiene domicilio");
  const desde = await siguienteHabil(hoyCL());
  const fechas: any[] = (await sb("rpc/aq_calendario_plan", { method: "POST", body: JSON.stringify({ p_plan: planId, p_desde: desde }) })) || [];
  if (!fechas.length) throw new Error("no se pudo armar el calendario");

  const correoCli = String(c?.email || "").trim();
  if (prueba) {
    const html = htmlCalendario(pl, c, dom, fechas, bannerPrueba(`Vista previa: el plan se activa solo cuando la factura queda pagada. Iría a ${emailOk(correoCli) ? esc(correoCli) : "(cliente sin correo)"}.`));
    await enviarCorreo(cfg, [cfg.correo_prueba], (cfg.cc_prueba || []).filter(emailOk), `🧪 [PRUEBA] Aquatrisq · Calendario de entregas · ${String(c?.nombre || "").split("/")[0].trim()}`, html);
    return { prueba: true, fechas };
  }

  // Marca de inicio (evita doble activación si el trigger llama dos veces)
  const marca: any[] = (await sb(`planes_contratados?id=eq.${planId}&calendario_generado_en=is.null`, { method: "PATCH", body: JSON.stringify({ calendario_generado_en: new Date().toISOString() }) })) || [];
  if (!marca.length) return { omitido: "calendario ya generado" };

  const resultado: any[] = [];
  for (const f of fechas) {
    const [ent] = (await sb("plan_entregas", { method: "POST", body: JSON.stringify({ plan_id: planId, n: f.n, fecha: f.fecha, cantidad: f.cantidad }) })) || [];
    const monto = f.cantidad * Number(pl.precio_unitario || 0);
    const [ped] = (await sb("pedidos", {
      method: "POST",
      body: JSON.stringify({
        cliente_id: pl.cliente_id, domicilio_id: dom.id,
        fecha_min_entrega: `${f.fecha}T09:00:00-03:00`, fecha_max_entrega: `${f.fecha}T17:00:00-03:00`,
        marca: "TrisQ", tipo_pago: "Plan PrePago", por_cobrar: false, tipo_documento: "factura", factura_no_requerida: true,
        monto_total: monto, origen: "plan_programado", consume_plan: true, plan_contratado_id: planId,
        plan_unidades: f.cantidad, plan_periodo: f.fecha.slice(0, 7) + "-01", creado_por: CHOFER_RUTA, reparto_motivo: "ruta",
        observacion: `Plan programado · entrega ${f.n} de ${fechas.length}`,
      }),
    })) || [];
    const items = [{ pedido_id: ped.id, producto_id: R20.id, nombre: R20.nombre, codigo: R20.codigo, cantidad: f.cantidad, precio_unit: Number(pl.precio_unitario || 0) }];
    await sb("pedido_items", { method: "POST", body: JSON.stringify(items) });
    let estado = "enviada_dt";
    try {
      const dispatchId = await enviarDT(ped, items.map((x) => ({ ...x, subtotal: x.cantidad * x.precio_unit })));
      await sb(`pedidos?id=eq.${ped.id}`, { method: "PATCH", body: JSON.stringify({ estado_sync: "enviado_dt", dt_dispatch_id: dispatchId, enviado_at: new Date().toISOString() }) });
    } catch (e) {
      estado = "error_dt";
      console.warn("plan-programado: envío a DT falló", ped.numero_guia, e);
    }
    await sb(`plan_entregas?id=eq.${ent.id}`, { method: "PATCH", body: JSON.stringify({ pedido_id: ped.id, estado }) });
    resultado.push({ n: f.n, fecha: f.fecha, guia: ped.numero_guia, estado });
  }

  const inicio = fechas[0].fecha, termino = fechas[fechas.length - 1].fecha;
  const patch: any = { estado: "activo", fecha_inicio: inicio, fecha_termino: termino, fecha_vencimiento: termino };
  let correo = "sin correo";
  if (emailOk(correoCli)) {
    try {
      await enviarCorreo(cfg, [correoCli], (cfg.cc || []).filter(emailOk), `Aquatrisq · Tu plan está activo: calendario de entregas`, htmlCalendario(pl, c, dom, fechas));
      patch.calendario_enviado_en = new Date().toISOString(); correo = correoCli;
    } catch (e) { correo = "error: " + String(e); }
  }
  await sb(`planes_contratados?id=eq.${planId}`, { method: "PATCH", body: JSON.stringify(patch) });
  return { activado: true, inicio, termino, entregas: resultado, correo, errores_dt: resultado.filter((r) => r.estado === "error_dt").length };
}

async function diario(cfg: any) {
  const hoy = hoyCL();
  const manana = await siguienteHabil(hoy);
  const out: any = { manana, alerta: null, renovaciones: [] };

  // 1) Entregas de plan del próximo día hábil → César y Jorge. Reintenta las que no llegaron a DispatchTrack.
  const ents: any[] = (await sb(`plan_entregas?fecha=eq.${manana}&estado=neq.anulada&select=*,planes_contratados(cliente_id,clientes(nombre)),pedidos(id,numero_guia,dt_dispatch_id,estado_sync,domicilio_id)`)) || [];
  if (ents.length) {
    for (const e of ents) {
      if (e.pedidos && !e.pedidos.dt_dispatch_id) {
        try {
          const [ped] = (await sb(`pedidos?id=eq.${e.pedidos.id}&select=*`)) || [];
          const items: any[] = (await sb(`pedido_items?pedido_id=eq.${ped.id}&select=*`)) || [];
          const id = await enviarDT(ped, items);
          await sb(`pedidos?id=eq.${ped.id}`, { method: "PATCH", body: JSON.stringify({ estado_sync: "enviado_dt", dt_dispatch_id: id, enviado_at: new Date().toISOString() }) });
          await sb(`plan_entregas?id=eq.${e.id}`, { method: "PATCH", body: JSON.stringify({ estado: "enviada_dt" }) });
          e.pedidos.dt_dispatch_id = id; e.reintentado = true;
        } catch { e.falla = true; }
      }
    }
    const faltan = ents.filter((e) => !e.pedidos?.dt_dispatch_id);
    const filas = ents.map((e) => `<tr>
      <td style="padding:7px 0;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0D1F3C;font-weight:700;font-family:Arial,sans-serif;">${esc(String(e.planes_contratados?.clientes?.nombre || "").split("/")[0].trim())}</td>
      <td style="padding:7px 0;border-bottom:1px solid #E2E8F0;font-size:12px;color:#64748B;font-family:Arial,sans-serif;">${esc(e.pedidos?.numero_guia || "—")} &middot; ${e.cantidad} recargas</td>
      <td align="right" style="padding:7px 0;border-bottom:1px solid #E2E8F0;font-size:12px;font-weight:700;font-family:Arial,sans-serif;color:${e.pedidos?.dt_dispatch_id ? "#166534" : "#B91C1C"};">${e.pedidos?.dt_dispatch_id ? (e.reintentado ? "En DT (reenviado)" : "En DT") : "NO está en DT"}</td></tr>`).join("");
    const cuerpo = `<tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
      ${faltan.length ? `<div style="background:#FEE2E2;color:#7F1D1D;border-radius:10px;padding:10px 12px;font-size:12px;font-weight:700;margin-bottom:12px;font-family:Arial,sans-serif;">&#9888; ${faltan.length} entrega(s) no est&aacute;n en DispatchTrack. Hay que cargarlas a mano o reenviarlas desde la app.</div>` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table></td></tr>`;
    await enviarCorreo(cfg, [cfg.correo_prueba], ["jmartinez@quantrex.cl"], `Aquatrisq · Entregas de plan para ${fCorta(manana)}${faltan.length ? ` · ⚠ ${faltan.length} sin DispatchTrack` : ""}`,
      marco(`${ents.length} entrega(s) de plan`, `PR&Oacute;XIMO D&Iacute;A H&Aacute;BIL &middot; ${esc(fLarga(manana)).toUpperCase()}`, cuerpo));
    out.alerta = { entregas: ents.length, sin_dt: faltan.length };
  }

  // 2) Aviso de renovación al cliente, ~15 días antes del término.
  const lim = new Date(hoy + "T12:00:00Z"); lim.setUTCDate(lim.getUTCDate() + DIAS_RENOVACION);
  const pls: any[] = (await sb(`planes_contratados?modalidad=eq.programado&estado=eq.activo&renovacion_avisada_en=is.null&fecha_termino=lte.${lim.toISOString().slice(0, 10)}&select=*,clientes(nombre,email)`)) || [];
  for (const pl of pls) {
    const pend: any[] = (await sb(`plan_entregas?plan_id=eq.${pl.id}&fecha=gte.${hoy}&estado=neq.anulada&select=fecha&order=fecha`)) || [];
    const correo = String(pl.clientes?.email || "").trim();
    if (!emailOk(correo)) { out.renovaciones.push({ plan: pl.id, omitido: "sin correo" }); continue; }
    const finMes = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7), 0)).toISOString().slice(0, 10);
    const cuerpo = `<tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;font-family:Arial,sans-serif;">
      <p style="color:#0D1F3C;font-size:14px;margin:0 0 10px;">Hola ${esc(nombreCliente(pl.clientes))},</p>
      <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0;">Tu plan de agua est&aacute; por terminar: la &uacute;ltima entrega es el <b>${esc(fLarga(pl.fecha_termino))}</b>${pend.length ? ` y te queda${pend.length === 1 ? "" : "n"} <b>${pend.length} entrega${pend.length === 1 ? "" : "s"}</b>` : ""}.
      Si quieres seguir con tus entregas programadas sin cortes, responde este correo y te enviamos la factura de renovaci&oacute;n; con el pago confirmado antes del <b>${esc(fCorta(finMes))}</b> tu nuevo calendario parte justo despu&eacute;s del actual.</p>
    </td></tr>`;
    try {
      await enviarCorreo(cfg, [correo], (cfg.cc || []).filter(emailOk), "Aquatrisq · Tu plan está por terminar: ¿lo renovamos?", marco("Tu plan está por terminar", "RENOVACI&Oacute;N", cuerpo));
      await sb(`planes_contratados?id=eq.${pl.id}`, { method: "PATCH", body: JSON.stringify({ renovacion_avisada_en: new Date().toISOString() }) });
      out.renovaciones.push({ plan: pl.id, para: correo });
    } catch (e) { out.renovaciones.push({ plan: pl.id, error: String(e) }); }
  }
  return out;
}

Deno.serve(async (req) => {
  try {
    const [cfg] = (await sb("aviso_factura_config?id=eq.1&select=*")) || [];
    if (!cfg) return Response.json({ ok: false, error: "sin configuración" }, { status: 500 });
    const b = await req.json().catch(() => ({}));
    if ((req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) {
      // Desde la app: usuario autenticado con rol admin u operador, solo para la vista previa o activar un plan ya pagado.
      const auth = req.headers.get("Authorization") || "";
      const u = auth ? await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: SERVICE_ROLE_KEY } }) : null;
      const user = u && u.ok ? await u.json() : null;
      const [perf] = user?.id ? ((await sb(`perfiles?id=eq.${user.id}&select=rol`).catch(() => [])) || []) : [];
      if (!user?.id || !["admin", "operador"].includes(perf?.rol) || b.accion !== "activar") {
        return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
      }
    }
    if (b.accion === "activar") return Response.json({ ok: true, ...(await activar(String(b.plan_id), cfg, !!b.prueba)) });
    if (b.accion === "diario") return Response.json({ ok: true, ...(await diario(cfg)) });
    return Response.json({ ok: false, error: "accion inválida" }, { status: 400 });
  } catch (e) {
    console.error("plan-programado error:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
