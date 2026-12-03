// supabase/functions/factura-plan/index.ts
//
// Envía al cliente la FACTURA DE UN PLAN PREPAGO (dic 2026, primer caso: Adri Quiroz, PP6).
// La factura del plan no pertenece a un pedido: se carga en planes_contratados
// (nro_factura + factura_url en el bucket documentos-facturas) y desde la app
// (Nuevo pedido o ficha del cliente) se envía o reenvía con este botón.
//
// Por el tema tributario, el correo habla del servicio de despacho y distribución
// de agua purificada Aquatrisq (la factura la emite Quantrex), no de "recargas".
// Va por el mismo relay de correo que los avisos de factura, con copia a cobranza.
//
// Llamada (con la sesión del usuario): { plan_id, para?: "correo@cliente", accion?: "factura" | "condiciones" }
//  - factura     : envía la factura del plan (PDF adjunto) + resumen de condiciones.
//  - condiciones : CONTRATO / CONDICIONES DEL PLAN, al contratarlo (sin PDF). Deja claras
//                  desde el inicio las mismas reglas que aplica el sistema.
// Permisos: admin, operador y gerencial.
// PRUEBA: { plan_id, accion, prueba: true } va solo a correo_prueba (+ cc_prueba) con
// [PRUEBA] en el asunto y NO marca nada como enviado. Si la factura aún no está cargada,
// la prueba de factura sale sin adjunto, como vista previa. También se puede llamar
// internamente con el header x-aviso-token (trigger_token de aviso_factura_config).

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "documentos-facturas";
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const NAVY = "#3B3975";
const AZUL = "#4472C4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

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
function fechaTxt(f: string | null) {
  if (!f) return "—";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}
function nombreCliente(c: any): string {
  const rs = String(c?.razon_social || "").trim();
  const base = /[a-záéíóúñ]/i.test(rs) ? rs : String(c?.nombre || "cliente");
  return base.split("/")[0].trim() || "cliente";
}
function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Condiciones del plan: las mismas que aplica la app (planes_catalogo).
function condicionesLista(plan: any, cat: any): string[] {
  const exc = Number(cat?.precio_excedente) || 2500;
  const maxMes = cat?.max_unidades_mes ?? 4;
  const maxPed = cat?.max_pedidos_mes ?? 2;
  const minPed = cat?.min_unidades_pedido ?? 2;
  return [
    `El plan incluye <b>${plan.unidades_compradas} despachos de agua purificada</b> (bid&oacute;n de 20 litros) a <b>${clp(cat?.precio_unitario)}</b> cada uno, por un total de <b>${clp(Number(plan.factura_monto) || (Number(cat?.precio_unitario) || 0) * (Number(plan.unidades_compradas) || 0))}</b>, pagado por anticipado.`,
    `Vigencia de <b>${cat?.vigencia_meses ?? ""} meses</b> contados desde la fecha de emisi&oacute;n de la factura: desde el <b>${esc(fechaTxt(plan.fecha_factura))}</b> hasta el <b>${esc(fechaTxt(plan.fecha_vencimiento))}</b>.`,
    `Puedes pedir hasta <b>${maxMes} unidades al mes</b>, en un m&aacute;ximo de <b>${maxPed} pedidos</b> al mes, con un <b>m&iacute;nimo de ${minPed} unidades por pedido</b>.`,
    `Las unidades que excedan el m&aacute;ximo mensual, los pedidos adicionales al m&aacute;ximo del mes y los pedidos de menos de ${minPed} unidades se cobran aparte, a <b>${clp(exc)} por unidad</b>.`,
    `Cada recarga requiere la entrega de un bid&oacute;n vac&iacute;o en buen estado. Si no hay bid&oacute;n vac&iacute;o para intercambiar, el envase se cobra aparte.`,
    `Las unidades no utilizadas al t&eacute;rmino de la vigencia <b>vencen con el plan</b> y no son reembolsables ni se traspasan a un plan nuevo.`,
    `Una vez utilizadas todas las unidades, el plan se da por consumido aunque no haya terminado la vigencia.`,
    `El plan <b>no se renueva autom&aacute;ticamente</b>. Se admite un plan activo por RUT.`,
    `El plan es v&aacute;lido solo con factura y con los pagos al d&iacute;a.`,
  ];
}
function condicionesHtml(plan: any, cat: any, titulo: string): string {
  return `
  <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:8px;font-family:Arial,sans-serif;">${titulo}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${condicionesLista(plan, cat).map((t, i) => `
      <tr>
        <td width="28" valign="top" style="padding:6px 0;"><div style="width:20px;height:20px;line-height:20px;border-radius:10px;background:${AZUL};color:#FFFFFF;font-size:11px;font-weight:800;text-align:center;font-family:Arial,sans-serif;">${i + 1}</div></td>
        <td style="padding:6px 0;font-size:13px;color:#0D1F3C;line-height:1.55;font-family:Arial,sans-serif;">${t}</td>
      </tr>`).join("")}
    </table>
  </td></tr>`;
}

function buildCondiciones(plan: any, cat: any, c: any) {
  const meses = cat?.vigencia_meses ? `${cat.vigencia_meses} meses` : "";
  const nombrePlan = `Plan Prepago${meses ? " " + meses : ""}`;
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td align="center" style="padding:4px 0 18px;"><img src="${LOGO}" width="96" height="120" alt="Aquatrisq" style="display:block;width:96px;height:120px;border:0;"></td></tr>
  <tr><td align="center" bgcolor="${AZUL}" style="background:${AZUL};border-radius:16px;padding:24px 20px;">
    <div style="color:#E0E7FF;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">CONTRATO DE PLAN PREPAGO</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">${esc(nombrePlan)}</div>
    <div style="color:#E0E7FF;font-size:13px;margin-top:6px;font-family:Arial,sans-serif;">Vigente desde el ${esc(fechaTxt(plan.fecha_factura))} hasta el ${esc(fechaTxt(plan.fecha_vencimiento))}</div>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">Hola ${esc(nombreCliente(c))},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0;font-family:Arial,sans-serif;">
      Gracias por contratar tu <b style="color:#0D1F3C;">${esc(nombrePlan)}</b> del servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq${c?.rut ? ` (RUT ${esc(c.rut)})` : ""}.
      Para que todo quede claro desde el inicio, te detallamos las condiciones del plan. La factura te llegar&aacute; en un correo aparte.
    </p>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  ${condicionesHtml(plan, cat, "Condiciones del plan")}
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:14px 20px;font-size:13px;color:#0D1F3C;line-height:1.6;font-family:Arial,sans-serif;">
    Cada vez que hagas un pedido te informaremos cu&aacute;ntas unidades llevas utilizadas del plan. Al utilizar el plan se entienden aceptadas estas condiciones; si tienes alguna duda o no est&aacute;s de acuerdo con alguna, resp&oacute;ndenos este correo antes de tu pr&oacute;ximo pedido.
  </td></tr>
  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;">
    <b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>
    Inversiones Log&iacute;sticas Quantrex SpA, empresa de distribuci&oacute;n, presta el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq.<br/>
    Para consultas, responde este correo.
  </td></tr>
</table></td></tr></table></body></html>`;
}

function buildHtml(plan: any, cat: any, c: any, cfg: any, total: number) {
  const fila = (l: string, v: string) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:12px;font-family:Arial,sans-serif;width:150px;vertical-align:top;">${l}</td>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:13px;font-weight:700;font-family:Arial,sans-serif;">${v}</td>
      </tr>`;
  const link = String(cfg.link_pago || "").trim();
  const meses = cat?.vigencia_meses ? `${cat.vigencia_meses} meses` : "";
  const nombrePlan = `Plan Prepago${meses ? " " + meses : ""}`;
  const pago = link ? `
    <div style="font-size:13px;color:#3F4E63;line-height:1.6;margin-bottom:12px;font-family:Arial,sans-serif;">Puedes pagar en l&iacute;nea con tarjeta de d&eacute;bito o cr&eacute;dito en nuestra plataforma de pago seguro <b>SumUp</b>, digitando el monto <b style="color:${NAVY};">${clp(total)}</b> e indicando <b>Factura N&deg; ${esc(plan.nro_factura)}</b> como referencia. Tambi&eacute;n puedes responder este correo con el comprobante de transferencia.</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 4px;">
      <tr><td align="center" bgcolor="${AZUL}" style="background:${AZUL};border-radius:10px;">
        <a href="${esc(link)}" target="_blank" style="display:inline-block;padding:13px 30px;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;font-family:Arial,sans-serif;">Pagar en l&iacute;nea &rarr;</a>
      </td></tr>
    </table>` : `<div style="font-size:13px;color:#3F4E63;line-height:1.6;font-family:Arial,sans-serif;">Para coordinar el pago, responde este correo y te contactaremos a la brevedad.</div>`;

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td align="center" style="padding:4px 0 18px;"><img src="${LOGO}" width="96" height="120" alt="Aquatrisq" style="display:block;width:96px;height:120px;border:0;"></td></tr>
  <tr><td align="center" bgcolor="${NAVY}" style="background:${NAVY};border-radius:16px;padding:24px 20px;">
    <div style="color:#C7D2FE;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">${esc(nombrePlan.toUpperCase())} &middot; FACTURA EMITIDA</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">Factura N&deg; ${esc(plan.nro_factura)}</div>
    <div style="color:#E0E7FF;font-size:13px;margin-top:6px;font-family:Arial,sans-serif;">Emitida el ${esc(fechaTxt(plan.fecha_factura))}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px auto 0;"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:12px;padding:10px 22px;">
      <div style="font-size:10px;color:#64748B;letter-spacing:1px;text-transform:uppercase;font-weight:800;text-align:center;font-family:Arial,sans-serif;">Monto total</div>
      <div style="font-size:26px;font-weight:900;color:${NAVY};text-align:center;font-family:Arial,sans-serif;">${clp(total)}</div>
    </td></tr></table>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">Hola ${esc(nombreCliente(c))},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 16px;font-family:Arial,sans-serif;">
      Te enviamos adjunta la <b style="color:#0D1F3C;">factura N&deg; ${esc(plan.nro_factura)}</b> de tu <b style="color:#0D1F3C;">${esc(nombrePlan)}</b>, correspondiente al servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq, por un total de <b style="color:#0D1F3C;">${clp(total)}</b>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("N&deg; Factura", esc(plan.nro_factura))}
      ${fila("Plan", esc(nombrePlan))}
      ${fila("Servicio", "Despacho y distribuci&oacute;n de agua purificada Aquatrisq")}
      ${plan.unidades_compradas ? fila("Unidades del plan", `${plan.unidades_compradas}${cat?.max_unidades_mes ? ` (hasta ${cat.max_unidades_mes} al mes)` : ""}`) : ""}
      ${fila("Vigencia", `Desde ${esc(fechaTxt(plan.fecha_factura))} hasta ${esc(fechaTxt(plan.fecha_vencimiento))}`)}
      ${c?.rut ? fila("RUT", esc(c.rut)) : ""}
      ${fila("Monto total", clp(total))}
    </table>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  ${condicionesHtml(plan, cat, "Recuerda las condiciones de tu plan")}
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:6px;font-family:Arial,sans-serif;">&#128179; Forma de pago</div>
    ${pago}
    <div style="font-size:12px;color:#64748B;line-height:1.5;margin-top:10px;font-family:Arial,sans-serif;">Si ya realizaste el pago, puedes omitir este aviso.</div>
  </td></tr>
  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;">
    <b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>
    Inversiones Log&iacute;sticas Quantrex SpA, empresa de distribuci&oacute;n, emite esta factura por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq.<br/>
    Para consultas, responde este correo.
  </td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // 1) Usuario y rol (o llamada interna con el token de avisos)
    const tokenInterno = req.headers.get("x-aviso-token") || "";
    let interno = false;
    if (tokenInterno) {
      const t = (await sb("aviso_factura_config?id=eq.1&select=trigger_token"))?.[0]?.trigger_token;
      interno = !!t && t === tokenInterno;
      if (!interno) return json({ ok: false, error: "no autorizado" }, 401);
    } else {
      const auth = req.headers.get("Authorization") || "";
      const ur = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: auth } });
      if (!ur.ok) return json({ ok: false, error: "Sesión no válida. Vuelve a iniciar sesión." }, 401);
      const user = await ur.json();
      const perfil = (await sb(`perfiles?id=eq.${user.id}&select=nombre,rol,activo`))?.[0];
      if (!perfil || perfil.activo === false || !["admin", "operador", "gerencial"].includes(perfil.rol)) {
        return json({ ok: false, error: "Tu usuario no tiene permiso para enviar facturas." }, 403);
      }
    }

    // 2) Plan, catálogo, cliente y configuración de correo
    const body = await req.json().catch(() => ({}));
    const planId = String(body.plan_id || "");
    if (!planId) return json({ ok: false, error: "Falta el plan." }, 400);
    const accion = body.accion === "condiciones" ? "condiciones" : "factura";
    const prueba = !!body.prueba;
    const plan = (await sb(`planes_contratados?id=eq.${planId}&select=*`))?.[0];
    if (!plan) return json({ ok: false, error: "El plan no existe." }, 404);
    const sinFactura = !plan.nro_factura || !plan.factura_url;
    if (prueba && sinFactura) plan.nro_factura = plan.nro_factura || "(por emitir)";
    if (accion === "factura" && sinFactura && !prueba) return json({ ok: false, error: "El plan aún no tiene la factura cargada (N° y PDF)." }, 400);
    const [cats, clis, cfgs] = await Promise.all([
      sb(`planes_catalogo?codigo=eq.${encodeURIComponent(plan.plan_codigo)}&select=*`),
      sb(`clientes?id=eq.${plan.cliente_id}&select=id,nombre,razon_social,rut,email`),
      sb("aviso_factura_config?id=eq.1&select=relay_url,relay_token,reply_to,link_pago,cc,correo_prueba,cc_prueba"),
    ]);
    const cat = cats?.[0] || {};
    const c = clis?.[0] || {};
    const cfg = cfgs?.[0];
    if (!cfg?.relay_url) return json({ ok: false, error: "Falta la configuración de correo." }, 500);

    const destinoCliente = String(body.para || c.email || "").trim();
    const destino = prueba ? String(cfg.correo_prueba || "").trim() : destinoCliente;
    const tagPrueba = prueba ? `🧪 [PRUEBA · NO ENVIADO AL CLIENTE${emailOk(destinoCliente) ? ` · iría a ${destinoCliente}` : ""}] ` : "";
    if (!emailOk(destino)) return json({ ok: false, error: "El cliente no tiene un correo válido. Regístralo en su ficha o indícalo al enviar." }, 400);
    const total = Number(plan.factura_monto) || (Number(cat.precio_unitario) || 0) * (Number(plan.unidades_compradas) || 0);

    // 3a) Contrato / condiciones del plan (sin adjunto)
    if (accion === "condiciones") {
      const ccC = ((prueba ? cfg.cc_prueba : cfg.cc) || []).filter(emailOk);
      const asuntoC = `${tagPrueba}Aquatrisq · Contrato Plan Prepago${cat.vigencia_meses ? " " + cat.vigencia_meses + " meses" : ""} · condiciones del plan · ${nombreCliente(c)}`;
      const rc = await fetch(cfg.relay_url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
        body: JSON.stringify({ to: [destino], cc: ccC, reply_to: [cfg.reply_to], subject: asuntoC, html: buildCondiciones(plan, cat, c) }),
      });
      const oc = await rc.json().catch(() => ({}));
      if (!rc.ok || !oc.ok) return json({ ok: false, error: `No se pudo enviar el correo: ${oc.error || rc.status}` }, 502);
      const en = new Date().toISOString();
      if (!prueba) await sb(`planes_contratados?id=eq.${planId}`, { method: "PATCH", body: JSON.stringify({ condiciones_enviadas_en: en, condiciones_enviadas_a: [destino], updated_at: en }) });
      return json({ ok: true, accion, prueba, para: destino, cc: ccC, enviada_en: en });
    }

    // 3) PDF y envío
    const adjuntos: { filename: string; content: string }[] = [];
    if (!sinFactura) {
      const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURI(plan.factura_url)}`, {
        headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
      });
      if (!r.ok) return json({ ok: false, error: `No se pudo leer el PDF de la factura (${r.status}).` }, 500);
      adjuntos.push({ filename: `Factura_${plan.nro_factura}_Aquatrisq.pdf`, content: b64(new Uint8Array(await r.arrayBuffer())) });
    }

    const cc = ((prueba ? cfg.cc_prueba : cfg.cc) || []).filter(emailOk);
    const asunto = `${tagPrueba}Aquatrisq · Factura N° ${plan.nro_factura} · Plan Prepago${cat.vigencia_meses ? " " + cat.vigencia_meses + " meses" : ""} · ${clp(total)}`;
    const res = await fetch(cfg.relay_url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
      body: JSON.stringify({
        to: [destino], cc, reply_to: [cfg.reply_to], subject: asunto,
        html: buildHtml(plan, cat, c, cfg, total),
        ...(adjuntos.length ? { attachments: adjuntos } : {}),
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) return json({ ok: false, error: `No se pudo enviar el correo: ${out.error || res.status}` }, 502);

    const enviadaEn = new Date().toISOString();
    if (!prueba) await sb(`planes_contratados?id=eq.${planId}`, { method: "PATCH", body: JSON.stringify({ factura_enviada_en: enviadaEn, factura_enviada_a: [destino], updated_at: enviadaEn }) });
    return json({ ok: true, accion, prueba, para: destino, cc, enviada_en: enviadaEn });
  } catch (e) {
    console.error("factura-plan:", e);
    return json({ ok: false, error: String(e) }, 500);
  }
});
