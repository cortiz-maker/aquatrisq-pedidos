// supabase/functions/aviso-pedido/index.ts
//
// Confirmación de pedido ingresado — Aquatrisq (una empresa Quantrex)
// Se dispara desde la base (trigger trg_aviso_pedido, after insert en pedidos).
// Envía al cliente la confirmación del pedido (versión correo del mensaje de WhatsApp),
// con el link de pago SumUp cuando el pedido queda por pagar.
// No se envía para: pedidos en $0, compras a proveedor (ítem "Compra") ni despachos Fine.
//
// PLAN PREPAGO (dic 2026): si el pedido descuenta del plan, el correo no pide pago y
// muestra el contador del plan: unidades de este pedido, consumidas del total, las que
// quedan, uso del mes (máximo mensual) y vencimiento, como recordatorio.
//
// Modo (aviso_factura_config.modo_pedido):
//  - prueba : va a correo_prueba con copia a cc_prueba, con PRUEBA en el asunto.
//  - activo : va al cliente si tiene correo válido.
//  - apagado: el trigger no llama a esta función.
// Copia oculta (bcc_pedido) a info@ mientras now() <= bcc_pedido_hasta, como control interno.
// Llamada manual: { pedido_id, prueba: true } fuerza un envío de prueba.
// Llamada manual: { pedido_id, copia_a: [correos] } reenvía el correo tal como lo recibió
// el cliente solo a esos correos internos, sin tocar el registro del aviso.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const NAVY = "#3B3975";
const AZUL = "#4472C4";
const PAGADOS = ["Pedido Pagado", "Plan PrePago"];
const CAMPOS_PEDIDO = "id,numero_guia,cliente_id,domicilio_id,monto_total,tipo_pago,consume_plan,plan_contratado_id,plan_unidades,plan_periodo,es_fine,fecha_min_entrega,fecha_max_entrega";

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
function esc(v: unknown): string {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const clp = (n: unknown) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
function nombreCliente(c: any): string {
  return String(c?.razon_social || c?.nombre || "").split("/")[0].trim();
}
function fechaDespacho(ini: string | null, fin: string | null): string {
  if (!ini) return "";
  const tz = "America/Santiago";
  const d = new Date(ini);
  const dia = d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: tz });
  const h = (x: Date) => x.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  return fin ? `${dia}, entre las ${h(d)} y las ${h(new Date(fin))} hrs` : dia;
}
function fechaTxt(f: string | null) {
  if (!f) return "";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type PlanInfo = {
  nombre: string; esteP: number; consumidas: number; total: number; quedan: number;
  mesUsadas: number; mesMax: number; mesNombre: string; vence: string; excedente: number;
};

// Contador del plan para el correo (consumo recalculado desde los pedidos del plan).
async function infoPlan(p: any): Promise<PlanInfo | null> {
  if (!p.consume_plan || !p.plan_contratado_id) return null;
  const plan = (await sb(`planes_contratados?id=eq.${p.plan_contratado_id}&select=*`))?.[0];
  if (!plan) return null;
  const [cats, peds] = await Promise.all([
    sb(`planes_catalogo?codigo=eq.${encodeURIComponent(plan.plan_codigo)}&select=*`),
    sb(`pedidos?plan_contratado_id=eq.${plan.id}&consume_plan=eq.true&select=id,plan_unidades,plan_periodo`),
  ]);
  const cat = cats?.[0] || {};
  const consumidas = (peds || []).reduce((s: number, x: any) => s + (Number(x.plan_unidades) || 0), 0);
  const per = String(p.plan_periodo || "").slice(0, 10);
  const mesUsadas = (peds || []).filter((x: any) => String(x.plan_periodo || "").slice(0, 10) === per)
    .reduce((s: number, x: any) => s + (Number(x.plan_unidades) || 0), 0);
  const total = Number(plan.unidades_compradas) || 0;
  return {
    nombre: cat.nombre || "Plan Prepago",
    esteP: Number(p.plan_unidades) || 0,
    consumidas, total, quedan: Math.max(0, total - consumidas),
    mesUsadas, mesMax: Number(cat.max_unidades_mes) || 4,
    mesNombre: per ? new Date(per + "T12:00:00").toLocaleDateString("es-CL", { month: "long" }) : "",
    vence: fechaTxt(plan.fecha_vencimiento),
    excedente: Number(cat.precio_excedente) || 2500,
  };
}

function bloquePlan(pl: PlanInfo): string {
  const pct = pl.total ? Math.min(100, Math.round((pl.consumidas / pl.total) * 100)) : 0;
  const celda = (valor: string, label: string, destacado = false) => `
        <td width="33%" align="center" valign="top" style="padding:4px;">
          <div style="background:${destacado ? "#EEF2FF" : "#FFFFFF"};border:${destacado ? `2px solid ${AZUL}` : "1px solid #E2E8F0"};border-radius:12px;padding:10px 6px;">
            <div style="font-size:20px;font-weight:900;color:${NAVY};font-family:Arial,sans-serif;">${valor}</div>
            <div style="font-size:11px;color:#64748B;font-family:Arial,sans-serif;line-height:1.3;margin-top:2px;">${label}</div>
          </div>
        </td>`;
  return `
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#F5F9FF" style="background:#F5F9FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 16px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:6px;font-family:Arial,sans-serif;">&#128167; Tu ${esc(pl.nombre)}</div>
    <div style="font-size:13px;color:#3F4E63;line-height:1.6;margin-bottom:10px;font-family:Arial,sans-serif;">
      Este pedido usa <b style="color:#0D1F3C;">${pl.esteP} unidad${pl.esteP === 1 ? "" : "es"}</b> de tu plan prepago, por lo que <b style="color:#0D1F3C;">no tienes nada que pagar</b>.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${celda(`${pl.consumidas} de ${pl.total}`, "unidades utilizadas")}
      ${celda(String(pl.quedan), "unidades disponibles", true)}
      ${celda(`${pl.mesUsadas} de ${pl.mesMax}`, `usadas en ${esc(pl.mesNombre)}`)}
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;"><tr>
      <td bgcolor="#E2E8F0" style="background:#E2E8F0;border-radius:6px;height:8px;line-height:8px;font-size:0;">
        <div style="width:${pct}%;height:8px;background:${AZUL};border-radius:6px;font-size:0;line-height:8px;">&nbsp;</div>
      </td>
    </tr></table>
    <div style="font-size:12px;color:#64748B;line-height:1.55;margin-top:10px;font-family:Arial,sans-serif;">
      ${pl.quedan > 0
        ? `Te quedan <b style="color:#0D1F3C;">${pl.quedan} unidades</b> por utilizar${pl.vence ? ` hasta el <b style="color:#0D1F3C;">${esc(pl.vence)}</b>` : ""}. Recuerda que las unidades no utilizadas vencen con el plan.`
        : `Con este pedido completaste las unidades de tu plan. &iexcl;Gracias por preferirnos! Si quieres, podemos activarte un nuevo plan.`}
      Puedes pedir hasta ${pl.mesMax} unidades al mes; lo que exceda se cobra a ${clp(pl.excedente)} por unidad.
    </div>
  </td></tr>`;
}

function buildHtml(p: any, c: any, dom: any, cfg: any, porPagar: boolean, prueba: boolean, plan: PlanInfo | null = null) {
  const nombre = nombreCliente(c);
  const despacho = fechaDespacho(p.fecha_min_entrega, p.fecha_max_entrega);
  const direccion = dom ? [dom.direccion, dom.comuna].filter(Boolean).join(", ") : "";
  const link = String(cfg.link_pago || "").trim();
  const fila = (label: string, valor: string) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:12px;font-family:Arial,sans-serif;width:150px;vertical-align:top;">${label}</td>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:13px;font-weight:700;font-family:Arial,sans-serif;">${valor}</td>
      </tr>`;
  const paso = (n: number, txt: string) => `
      <tr>
        <td width="30" valign="top" style="padding:5px 0;"><div style="width:22px;height:22px;line-height:22px;border-radius:11px;background:${NAVY};color:#FFFFFF;font-size:12px;font-weight:800;text-align:center;font-family:Arial,sans-serif;">${n}</div></td>
        <td style="padding:5px 0;font-size:13px;color:#0D1F3C;line-height:1.5;font-family:Arial,sans-serif;">${txt}</td>
      </tr>`;
  const bloquePago = porPagar && link ? `
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:6px;font-family:Arial,sans-serif;">&#128179; Paga en l&iacute;nea</div>
    <div style="font-size:13px;color:#3F4E63;line-height:1.6;margin-bottom:12px;font-family:Arial,sans-serif;">Para tu comodidad, puedes pagar de forma r&aacute;pida y segura con tarjeta a trav&eacute;s de nuestro enlace de pago <b>SumUp</b>:</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 14px;">
      <tr><td align="center" bgcolor="${AZUL}" style="background:${AZUL};border-radius:10px;">
        <a href="${esc(link)}" target="_blank" style="display:inline-block;padding:13px 30px;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;font-family:Arial,sans-serif;">Pagar en l&iacute;nea &rarr;</a>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${paso(1, `Ingresa el monto de tu pedido: <b style="color:${NAVY};">${clp(p.monto_total)}</b>.`)}
      ${paso(2, `En el campo <b>&laquo;Tu nombre completo&raquo;</b>, escribe tu nombre junto con el n&uacute;mero de pedido: <b>${esc(nombre || "Tu nombre")} - N&deg; ${esc(p.numero_guia)}</b>.`)}
      ${paso(3, `Sigue los pasos e ingresa los datos de tu tarjeta para confirmar el pago.`)}
      ${paso(4, `Una vez realizado el pago, resp&oacute;ndenos este correo con el comprobante para actualizar nuestros registros.`)}
    </table>
    <div style="font-size:11px;color:#64748B;line-height:1.5;margin-top:8px;font-family:Arial,sans-serif;">Si el bot&oacute;n no funciona, copia este enlace en tu navegador: <a href="${esc(link)}" style="color:${AZUL};">${esc(link)}</a></div>
  </td></tr>` : "";
  const bannerPrueba = prueba ? `
  <tr><td bgcolor="#F3E8FF" style="background:#F3E8FF;border:2px dashed #7C3AED;border-radius:12px;padding:12px 16px;font-size:12px;color:#5B21B6;font-family:Arial,sans-serif;text-align:center;">
    <b>CORREO DE PRUEBA</b> &middot; No fue enviado al cliente.${emailOk(String(c?.email || "")) ? ` En modo activo ir&iacute;a a <b>${esc(c.email)}</b>.` : " El cliente no tiene un correo v&aacute;lido."}
  </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>` : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<style>:root { color-scheme: light; supported-color-schemes: light; }</style>
</head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">

  <tr><td align="center" style="padding:4px 0 18px;">
    <img src="${LOGO}" width="96" height="120" alt="Aquatrisq" style="display:block;width:96px;height:120px;border:0;">
  </td></tr>

  ${bannerPrueba}

  <tr><td align="center" bgcolor="#0EA5E9" style="background-color:#0EA5E9;background-image:linear-gradient(135deg,#06B6D4 0%,#0EA5E9 45%,#2563EB 100%);border-radius:16px;padding:26px 20px;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
      <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:20px;padding:5px 14px;color:#0369A1;font-size:11px;font-weight:900;letter-spacing:2px;font-family:Arial,sans-serif;">&#10004; PEDIDO CONFIRMADO</td></tr>
    </table>
    <div style="color:#FFFFFF;font-size:24px;font-weight:900;margin-top:12px;font-family:Arial,sans-serif;">Pedido N&deg; ${esc(p.numero_guia)}</div>
    ${despacho ? `<div style="color:#E0F2FE;font-size:13px;margin-top:8px;font-family:Arial,sans-serif;">&#128666; Despacho programado para el <b style="color:#FFFFFF;">${esc(despacho)}</b></div>` : ""}
  </td></tr>

  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>

  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">&iexcl;Hola${nombre ? ` ${esc(nombre)}` : ""}! &#128075;</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 16px;font-family:Arial,sans-serif;">
      Tu pedido <b style="color:#0D1F3C;">N&deg; ${esc(p.numero_guia)}</b> ha sido ingresado a nuestra agenda${despacho ? ` y se encuentra programado para despacho el <b style="color:#0D1F3C;">${esc(despacho)}</b>` : ""}. &#128666;&#128167;
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("N&deg; Pedido", esc(p.numero_guia))}
      ${despacho ? fila("Despacho", esc(despacho)) : ""}
      ${direccion ? fila("Direcci&oacute;n", esc(direccion)) : ""}
      ${plan ? fila("Monto", `Incluido en tu plan prepago (${plan.esteP} unidad${plan.esteP === 1 ? "" : "es"})`) : fila("Monto", clp(p.monto_total))}
    </table>
  </td></tr>

  ${plan ? bloquePlan(plan) : ""}

  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>

  <tr><td bgcolor="#FFFBEB" style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:#92400E;letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:8px;font-family:Arial,sans-serif;">&#128993; Informaci&oacute;n importante</div>
    <div style="font-size:13px;color:#3F4E63;line-height:1.6;font-family:Arial,sans-serif;">
      &bull; Si solicitaste recargas, recuerda tener disponible para intercambio la misma cantidad de bidones.<br/>
      &bull; Las fechas de despacho podr&iacute;an sufrir modificaciones por motivos operacionales. En caso de cualquier cambio, te informaremos oportunamente.
    </div>
  </td></tr>

  ${bloquePago}

  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>

  <tr><td align="center" style="padding:4px 10px;font-size:13px;color:#3F4E63;line-height:1.6;font-family:Arial,sans-serif;">
    &#128242; S&iacute;guenos en Instagram <a href="https://www.instagram.com/aquatrisq/" style="color:${AZUL};font-weight:800;text-decoration:none;">@aquatrisq</a> y no olvides etiquetarnos cuando recibas tu pedido. &iexcl;Nos encanta conocer tu experiencia! &#128166;&#128153;<br/><br/>
    &iexcl;Muchas gracias por preferirnos!<br/><b style="color:${NAVY};">Equipo TrisQ &#128167;</b>
  </td></tr>

  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;">
    <b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>
    Despacho y distribuci&oacute;n de agua purificada Aquatrisq realizado por Inversiones Log&iacute;sticas Quantrex SpA, empresa de distribuci&oacute;n.<br/>
    Confirmaci&oacute;n autom&aacute;tica generada al ingresar tu pedido. Para consultas, responde este correo.
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

async function copiaInterna(pedidoId: string, cfg: any, destinos: string[]) {
  const para = destinos.filter(emailOk).filter((e) => /@quantrex\.cl$/i.test(e));
  if (!para.length) throw new Error("copia_a debe ser un correo @quantrex.cl");
  const ps = await sb(`pedidos?id=eq.${pedidoId}&select=${CAMPOS_PEDIDO}`);
  const p = ps?.[0];
  if (!p) throw new Error("pedido no encontrado");
  const [cs, doms] = await Promise.all([
    sb(`clientes?id=eq.${p.cliente_id}&select=id,nombre,razon_social,email`),
    p.domicilio_id ? sb(`domicilios?id=eq.${p.domicilio_id}&select=direccion,comuna`) : Promise.resolve([]),
  ]);
  const c = cs?.[0] || {};
  const plan = await infoPlan(p).catch(() => null);
  const porPagar = !PAGADOS.includes(String(p.tipo_pago || "")) && !p.consume_plan && Number(p.monto_total) > 0;
  const asunto = `[COPIA INTERNA · enviado a ${c.email || "cliente"}] ✅ Aquatrisq · Tu pedido N° ${p.numero_guia} fue ingresado`;
  const res = await fetch(cfg.relay_url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
    body: JSON.stringify({ to: para, subject: asunto, html: buildHtml(p, c, doms?.[0], cfg, porPagar, false, plan) }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);
  return { pedido_id: pedidoId, pedido: p.numero_guia, estado: "copia_interna", para };
}

async function procesar(pedidoId: string, cfg: any, forzarPrueba: boolean) {
  const modo = forzarPrueba ? "prueba" : cfg.modo_pedido;
  const tomado = await sb("rpc/tomar_aviso_pedido", { method: "POST", body: JSON.stringify({ p_pedido: pedidoId, p_modo: modo }) });
  if (!tomado) return { pedido_id: pedidoId, omitido: "ya enviado" };
  const marcar = (patch: any) => sb(`avisos_pedido?pedido_id=eq.${pedidoId}`, { method: "PATCH", body: JSON.stringify(patch) });

  try {
    // Los ítems se graban justo después del pedido: espera breve antes de leer.
    if (!forzarPrueba) await sleep(5000);
    const ps = await sb(`pedidos?id=eq.${pedidoId}&select=${CAMPOS_PEDIDO}`);
    const p = ps?.[0];
    if (!p) throw new Error("pedido no encontrado");
    const [cs, items, doms] = await Promise.all([
      sb(`clientes?id=eq.${p.cliente_id}&select=id,nombre,razon_social,email`),
      sb(`pedido_items?pedido_id=eq.${pedidoId}&select=nombre`),
      p.domicilio_id ? sb(`domicilios?id=eq.${p.domicilio_id}&select=direccion,comuna`) : Promise.resolve([]),
    ]);
    const c = cs?.[0] || {};

    // Pedidos internos: no se confirman al cliente.
    const esCompra = (items || []).some((i: any) => /^compra/i.test(String(i.nombre || "")));
    let omitir = "";
    if (!(Number(p.monto_total) > 0) && !p.consume_plan) omitir = "monto $0";
    else if (esCompra) omitir = "compra a proveedor";
    else if (p.es_fine) omitir = "despacho Fine";
    if (omitir && !forzarPrueba) {
      await marcar({ estado: "omitido", numero_guia: p.numero_guia, error: omitir });
      return { pedido_id: pedidoId, estado: "omitido", motivo: omitir };
    }

    const correo = String(c.email || "").trim();
    const clienteOk = emailOk(correo);
    let para: string[]; let copia: string[] = [];
    if (modo === "prueba") { para = [cfg.correo_prueba]; copia = (cfg.cc_prueba || []).filter(emailOk); }
    else if (clienteOk) { para = [correo]; }
    else {
      await marcar({ estado: "sin_correo", numero_guia: p.numero_guia });
      return { pedido_id: pedidoId, estado: "sin_correo" };
    }
    // Control interno temporal: copia oculta a info@ hasta la fecha configurada.
    const bcc: string[] = modo !== "prueba" && cfg.bcc_pedido_hasta && Date.now() <= new Date(cfg.bcc_pedido_hasta).getTime()
      ? (cfg.bcc_pedido || []).filter(emailOk) : [];

    const plan = await infoPlan(p).catch((e) => { console.warn("aviso-pedido: plan", e); return null; });
    const porPagar = !PAGADOS.includes(String(p.tipo_pago || "")) && !p.consume_plan && Number(p.monto_total) > 0;
    let asunto = `✅ Aquatrisq · Tu pedido N° ${p.numero_guia} fue ingresado`;
    if (plan) asunto = `${asunto} · Plan prepago: ${plan.consumidas} de ${plan.total} utilizadas`;
    if (modo === "prueba") asunto = `🧪 [PRUEBA · NO ENVIADO AL CLIENTE] ${asunto}${clienteOk ? ` · iría a ${correo}` : " · cliente sin correo válido"}`;

    const res = await fetch(cfg.relay_url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
      body: JSON.stringify({ to: para, cc: copia, bcc, reply_to: [cfg.reply_to], subject: asunto, html: buildHtml(p, c, doms?.[0], cfg, porPagar, modo === "prueba", plan) }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);

    const estado = modo === "prueba" ? "prueba" : "enviado";
    await marcar({ estado, numero_guia: p.numero_guia, para, cc: [...copia, ...bcc.map((b) => "bcc:" + b)], enviado_en: new Date().toISOString(), error: null });
    return { pedido_id: pedidoId, pedido: p.numero_guia, estado, para };
  } catch (e) {
    await marcar({ estado: "error", error: String(e).slice(0, 500) }).catch(() => {});
    return { pedido_id: pedidoId, estado: "error", error: String(e) };
  }
}

Deno.serve(async (req) => {
  try {
    const cfgs = await sb("aviso_factura_config?id=eq.1&select=*");
    const cfg = cfgs?.[0];
    if (!cfg) return Response.json({ ok: false, error: "sin configuración" }, { status: 500 });
    if ((req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) {
      return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.pedido_ids) ? body.pedido_ids : body.pedido_id ? [body.pedido_id] : [];
    if (!ids.length) return Response.json({ ok: false, error: "falta pedido_id" }, { status: 400 });
    if (Array.isArray(body.copia_a) && body.copia_a.length) {
      const r = [];
      for (const id of ids.slice(0, 20)) r.push(await copiaInterna(String(id), cfg, body.copia_a));
      return Response.json({ ok: true, resultados: r });
    }
    if (cfg.modo_pedido === "apagado" && !body.prueba) return Response.json({ ok: true, omitido: "apagado" });
    const resultados = [];
    for (const id of ids.slice(0, 20)) resultados.push(await procesar(String(id), cfg, !!body.prueba));
    return Response.json({ ok: true, resultados });
  } catch (e) {
    console.error("aviso-pedido error:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
