// supabase/functions/aviso-cobro/index.ts
//
// Avisos de cobro de facturas impagas — Aquatrisq (una empresa Quantrex)
//
// Regla definida por César (dic 2026):
//  - Vencimiento comercial: 2 días hábiles desde la emisión (pedidos.factura_vencimiento /
//    planes_contratados.factura_vencimiento, calculado en la base con feriados_cl).
//  - Etapa "vencida": al día siguiente del vencimiento, si no hay pago registrado, se envía
//    UNA vez el aviso de factura vencida (sin intereses).
//  - Etapa "mora": desde el día 31 desde la emisión (plazo máximo legal, Ley 19.983 art. 2°)
//    corren los intereses legales del art. 2° bis (interés corriente CMF para operaciones no
//    reajustables de 90 días o más, > 200 UF y <= 5.000 UF; tasa vigente de cada día, base 360)
//    y la comisión fija de recuperación del 1% del saldo insoluto (art. 2° ter). Se envía el
//    aviso de mora con el saldo actualizado cada `cobro_mora_cada_dias` días.
//  - Solo facturas (no boletas). Pedidos: solo los entregados con "Pago = No" en DispatchTrack
//    y sin pago registrado en Cobranzas (misma regla de la sección Cobranzas). Planes prepago:
//    la factura del plan sin pago registrado.
//  - Solo facturas con vencimiento registrado (las emitidas desde que se activó la regla).
//
// Modos (aviso_factura_config.cobro_modo): apagado | prueba (a correo_prueba + cc_prueba) | activo.
// Body:
//  { accion: "procesar" }                         → corrida diaria (cron).
//  { accion: "prueba", docs: [{ tipo: "plan"|"factura", numero: "327", hoy: "2027-01-15" }] }
//     → envía pruebas a correo_prueba simulando la fecha `hoy`, sin registrar nada.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "documentos-facturas";
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const NAVY = "#3B3975";
const AZUL = "#4472C4";
const PLAZO_LEGAL_DIAS = 30;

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
const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const isoCL = (ts: string | null) => (ts ? new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) : null);
const fCorta = (d: string | null) => { if (!d) return "—"; const [y, m, dd] = d.slice(0, 10).split("-"); return `${dd}-${m}-${y}`; };
const addDias = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const difDias = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 86400000);
const inList = (ids: string[]) => `in.(${ids.join(",")})`;
function nombreCliente(c: any): string {
  const rs = String(c?.razon_social || "").trim();
  const base = /[a-záéíóúñ]/i.test(rs) ? rs : String(c?.nombre || "cliente");
  return base.split("/")[0].trim() || "cliente";
}
function esPagoNo(ent: any): boolean {
  const raw = ent?.raw; if (!raw) return false;
  const arr = raw.evaluation_answers || raw.form_answers || raw.end_form_answers || [];
  if (!Array.isArray(arr)) return false;
  // Formulario simplificado (dic-2026): "¿Cómo se pagó?" = "No pagó (por cobrar)".
  const nuevo = arr.find((x: any) => /c[oó]mo se pag/i.test(String(x.name || x.question || x.label || "")));
  if (nuevo) return /no pag/i.test(String(nuevo.value ?? nuevo.answer ?? ""));
  const a = arr.find((x: any) => String(x.name || x.question || x.label || "").trim().toLowerCase() === "pago");
  if (!a) return false;
  let v = a.value; if (v === undefined || v === null || v === "") v = a.answer ?? a.text ?? a.option ?? a.selected ?? "";
  return /^\s*no\s*$/i.test(String(Array.isArray(v) ? v.join(",") : v));
}
function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

type Tasa = { desde: string; tasa_anual: number; certificado: string };
type Doc = {
  tipo: "factura" | "plan"; numero: string; cliente: any; emision: string; vencimiento: string;
  monto: number; correos: string[]; pdfPath: string | null; detalle: string; guias: string[];
};
type Calculo = {
  etapa: "vencida" | "mora" | null; diasVencida: number; inicioMora: string; diasMora: number;
  interes: number; comision: number; total: number; tramos: { desde: string; hasta: string; dias: number; tasa: number; interes: number }[];
};

// Interés legal: desde el día siguiente al plazo legal (emisión + 30) hasta `hoy`, con la tasa
// vigente de cada día (base 360). Comisión 1% del saldo insoluto desde que hay mora legal.
function calcular(doc: Doc, hoy: string, tasas: Tasa[]): Calculo {
  const diasVencida = difDias(hoy, doc.vencimiento);
  const inicioMora = addDias(doc.emision, PLAZO_LEGAL_DIAS + 1);
  const diasMora = Math.max(0, difDias(hoy, inicioMora) + 1);
  const tramos: Calculo["tramos"] = [];
  let interes = 0;
  if (diasMora > 0) {
    const ord = [...tasas].sort((a, b) => a.desde.localeCompare(b.desde));
    let d = inicioMora;
    while (d <= hoy) {
      const t = [...ord].reverse().find((x) => x.desde <= d) || ord[0];
      const sig = ord.find((x) => x.desde > d);
      const hasta = sig && addDias(sig.desde, -1) < hoy ? addDias(sig.desde, -1) : hoy;
      const dias = difDias(hasta, d) + 1;
      const i = doc.monto * (Number(t.tasa_anual) / 100) / 360 * dias;
      tramos.push({ desde: d, hasta, dias, tasa: Number(t.tasa_anual), interes: i });
      interes += i;
      d = addDias(hasta, 1);
    }
  }
  const comision = diasMora > 0 ? doc.monto * 0.01 : 0;
  interes = Math.round(interes);
  const com = Math.round(comision);
  const etapa = diasMora > 0 ? "mora" : diasVencida > 0 ? "vencida" : null;
  return { etapa, diasVencida, inicioMora, diasMora, interes, comision: com, total: doc.monto + interes + com, tramos };
}

function buildHtml(doc: Doc, calc: Calculo, hoy: string, cfg: any, prueba: { destinos: string[] } | null) {
  const mora = calc.etapa === "mora";
  const ACC = mora ? "#DC2626" : "#F59E0B";
  const ACC_BG = mora ? "#FEE2E2" : "#FEF3C7";
  const ACC_TX = mora ? "#7F1D1D" : "#92400E";
  const titulo = mora ? "AVISO DE MORA &middot; FACTURA VENCIDA" : "AVISO DE FACTURA VENCIDA";
  const nombre = nombreCliente(doc.cliente);
  const link = String(cfg.link_pago || "").trim();
  const fila = (l: string, v: string, fuerte = false) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:12px;font-family:Arial,sans-serif;width:170px;vertical-align:top;">${l}</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:${fuerte ? NAVY : "#0D1F3C"};font-size:${fuerte ? 15 : 13}px;font-weight:${fuerte ? 900 : 700};font-family:Arial,sans-serif;">${v}</td>
      </tr>`;
  const banner = prueba ? `<tr><td bgcolor="#F3E8FF" style="background:#F3E8FF;border:2px dashed #7C3AED;border-radius:12px;padding:12px 16px;font-size:12px;color:#5B21B6;font-family:Arial,sans-serif;text-align:center;">
        <b>CORREO DE PRUEBA</b> &middot; No fue enviado al cliente. Simula la fecha <b>${fCorta(hoy)}</b>.${prueba.destinos.length ? ` En modo activo ir&iacute;a a <b>${prueba.destinos.map(esc).join(", ")}</b>.` : " El cliente no tiene correo v&aacute;lido."}
      </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>` : "";
  const intro = mora
    ? `Te escribimos por la <b style="color:#0D1F3C;">factura N&deg; ${esc(doc.numero)}</b>, emitida el ${fCorta(doc.emision)} por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq, que venci&oacute; el ${fCorta(doc.vencimiento)} y a la fecha no registra pago.
       Al haber superado el plazo legal de pago de 30 d&iacute;as, la deuda devenga desde el ${fCorta(calc.inicioMora)} el inter&eacute;s por mora y la comisi&oacute;n fija de recuperaci&oacute;n que establece la Ley N&deg; 19.983. El inter&eacute;s seguir&aacute; aumentando cada d&iacute;a hasta la fecha de pago efectivo.`
    : `Te recordamos que la <b style="color:#0D1F3C;">factura N&deg; ${esc(doc.numero)}</b>, emitida el ${fCorta(doc.emision)} por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq, venci&oacute; el <b style="color:#0D1F3C;">${fCorta(doc.vencimiento)}</b> y a la fecha no registra pago.
       Te agradecemos regularizarla a la brevedad. Si el pago no se realiza dentro del plazo legal de 30 d&iacute;as desde su emisi&oacute;n, la deuda quedar&aacute; afecta al inter&eacute;s por mora y a la comisi&oacute;n de recuperaci&oacute;n que establece la Ley N&deg; 19.983.`;
  const tasaHoy = calc.tramos.length ? calc.tramos[calc.tramos.length - 1].tasa : null;
  const detalleMora = mora ? `
      ${fila(`Inter&eacute;s por mora (${calc.diasMora} d&iacute;a${calc.diasMora === 1 ? "" : "s"})`, clp(calc.interes))}
      ${fila("Comisi&oacute;n de recuperaci&oacute;n (1%)", clp(calc.comision))}
      ${fila(`Total adeudado al ${fCorta(hoy)}`, clp(calc.total), true)}` : fila("Monto adeudado", clp(doc.monto), true);
  const notaLegal = mora ? `
  <tr><td style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>
  <tr><td style="font-size:11px;color:#64748B;line-height:1.55;font-family:Arial,sans-serif;padding:0 4px;">
    C&aacute;lculo seg&uacute;n Ley N&deg; 19.983: art. 2&deg; bis (inter&eacute;s corriente para operaciones no reajustables en moneda nacional de 90 d&iacute;as o m&aacute;s, superiores a 200 UF e inferiores o iguales a 5.000 UF, publicado por la CMF${tasaHoy ? `; tasa vigente ${tasaHoy.toLocaleString("es-CL")}% anual` : ""}, base 360 d&iacute;as, desde el primer d&iacute;a de mora hasta el pago efectivo) y art. 2&deg; ter (comisi&oacute;n fija de recuperaci&oacute;n del 1% del saldo insoluto).
    El monto total cambia a diario; al pagar, consulta el saldo actualizado respondiendo este correo.
  </td></tr>` : "";
  const montoPagar = mora ? calc.total : doc.monto;
  const pago = link ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px auto 12px;">
      <tr><td align="center" bgcolor="${AZUL}" style="background:${AZUL};border-radius:10px;">
        <a href="${esc(link)}" target="_blank" style="display:inline-block;padding:13px 30px;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;font-family:Arial,sans-serif;">Pagar en l&iacute;nea &rarr;</a>
      </td></tr>
    </table>
    <div style="font-size:13px;color:#0D1F3C;line-height:1.6;font-family:Arial,sans-serif;">Digita el monto <b style="color:${NAVY};">${clp(montoPagar)}</b> e indica como referencia <b>Factura N&deg; ${esc(doc.numero)}</b>. Al finalizar, responde este correo con el comprobante para registrar tu pago.</div>
    <div style="font-size:11px;color:#64748B;line-height:1.5;margin-top:8px;font-family:Arial,sans-serif;">Si el bot&oacute;n no funciona, copia este enlace: <a href="${esc(link)}" style="color:${AZUL};">${esc(link)}</a></div>` : "";
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<style>:root { color-scheme: light; supported-color-schemes: light; }</style></head>
<body style="margin:0;padding:0;background:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td align="center" style="padding:4px 0 18px;"><img src="${LOGO}" width="96" height="120" alt="Aquatrisq" style="display:block;width:96px;height:120px;border:0;"></td></tr>
  ${banner}
  <tr><td align="center" bgcolor="${NAVY}" style="background:${NAVY};border-radius:16px;padding:24px 20px;">
    <div style="color:#C7D2FE;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">${titulo}</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">Factura N&deg; ${esc(doc.numero)}</div>
    <div style="display:inline-block;margin-top:10px;background:${ACC};color:#FFFFFF;border-radius:20px;padding:5px 14px;font-size:12px;font-weight:800;font-family:Arial,sans-serif;">Venci&oacute; el ${fCorta(doc.vencimiento)} &middot; ${calc.diasVencida} d&iacute;a${calc.diasVencida === 1 ? "" : "s"} de atraso</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px auto 0;">
      <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:12px;padding:10px 22px;">
        <div style="font-size:10px;color:#64748B;letter-spacing:1px;text-transform:uppercase;font-weight:800;font-family:Arial,sans-serif;text-align:center;">${mora ? `Total adeudado al ${fCorta(hoy)}` : "Monto adeudado"}</div>
        <div style="font-size:26px;font-weight:900;color:${mora ? "#DC2626" : NAVY};font-family:Arial,sans-serif;text-align:center;">${clp(montoPagar)}</div>
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">Hola ${esc(nombre)},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 16px;font-family:Arial,sans-serif;">${intro}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("N&deg; Factura", esc(doc.numero))}
      ${fila("Detalle", esc(doc.detalle))}
      ${fila("Fecha de emisi&oacute;n", fCorta(doc.emision))}
      ${fila("Fecha de vencimiento", `<span style="color:${ACC_TX};">${fCorta(doc.vencimiento)}</span>`)}
      ${fila("Monto de la factura", clp(doc.monto))}
      ${detalleMora}
    </table>
  </td></tr>
  ${notaLegal}
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:6px;font-family:Arial,sans-serif;">&#128179; Forma de pago</div>
    ${pago}
    <div style="font-size:12px;color:${ACC_TX};background:${ACC_BG};border-radius:10px;padding:10px 12px;line-height:1.5;margin-top:12px;font-family:Arial,sans-serif;">Si ya realizaste el pago, te pedimos disculpas por la molestia y te agradecemos respondernos con el comprobante para registrarlo.</div>
  </td></tr>
  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;">
    <b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>
    Inversiones Log&iacute;sticas Quantrex SpA, empresa de distribuci&oacute;n, emite esta factura por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq.<br/>
    Aviso autom&aacute;tico de cobranza. Para consultas, responde este correo.
  </td></tr>
</table></td></tr></table></body></html>`;
}

// Documentos impagos con vencimiento registrado.
async function documentosImpagos(filtro?: { tipo: string; numero: string }): Promise<Doc[]> {
  const docs: Doc[] = [];
  // Facturas de pedidos
  if (!filtro || filtro.tipo === "factura") {
    let q = `pedidos?tipo_documento=eq.factura&numero_documento_emitido=not.is.null&cobro_cobrado=eq.false&cobro_incobrable=eq.false&consume_plan=eq.false&select=id,numero_guia,cliente_id,monto_total,numero_documento_emitido,documento_emitido_en,documento_emitido_url,factura_vencimiento,correos_factura_extra`;
    q += filtro ? `&numero_documento_emitido=eq.${encodeURIComponent(filtro.numero)}` : `&factura_vencimiento=not.is.null`;
    const ps: any[] = (await sb(q)) || [];
    const guias = ps.map((p) => p.numero_guia).filter(Boolean);
    const ents: any[] = guias.length ? (await sb(`dt_entregas?guide=${inList(guias.map((g) => `"${g}"`))}&select=guide,raw`)) || [] : [];
    const pagoNo = new Set(ents.filter(esPagoNo).map((e) => e.guide));
    const grupos: Record<string, any[]> = {};
    for (const p of ps) {
      if (!pagoNo.has(p.numero_guia)) continue;
      const k = String(p.numero_documento_emitido).trim();
      (grupos[k] ||= []).push(p);
    }
    const cliIds = [...new Set(ps.map((p) => p.cliente_id).filter(Boolean))];
    const cs: any[] = cliIds.length ? (await sb(`clientes?id=${inList(cliIds)}&select=id,nombre,razon_social,rut,email`)) || [] : [];
    const cli = Object.fromEntries(cs.map((c) => [c.id, c]));
    for (const [numero, g] of Object.entries(grupos)) {
      const p0 = g[0];
      const emision = isoCL(p0.documento_emitido_en) || hoyCL();
      let venc = p0.factura_vencimiento as string | null;
      if (!venc) venc = await sb("rpc/aq_sumar_habiles", { method: "POST", body: JSON.stringify({ p_desde: emision, p_n: 2 }) });
      const correos: string[] = []; const vistos = new Set<string>();
      for (const p of g) {
        for (const e of [cli[p.cliente_id]?.email, ...(Array.isArray(p.correos_factura_extra) ? p.correos_factura_extra : [])]) {
          const x = String(e || "").trim();
          if (emailOk(x) && !vistos.has(x.toLowerCase())) { vistos.add(x.toLowerCase()); correos.push(x); }
        }
      }
      docs.push({
        tipo: "factura", numero, cliente: cli[p0.cliente_id] || {}, emision, vencimiento: String(venc),
        monto: g.reduce((s, p) => s + (Number(p.monto_total) || 0), 0), correos, pdfPath: p0.documento_emitido_url,
        detalle: g.length > 1 ? `${g.length} pedidos (${g.map((p) => p.numero_guia).join(", ")})` : `Pedido ${p0.numero_guia}`,
        guias: g.map((p) => p.numero_guia),
      });
    }
  }
  // Facturas de planes prepago
  if (!filtro || filtro.tipo === "plan") {
    let q = `planes_contratados?tipo=eq.prepago&nro_factura=not.is.null&cobro_cobrado=eq.false&factura_monto=gt.0&select=id,cliente_id,plan_codigo,nro_factura,fecha_factura,factura_monto,factura_url,factura_vencimiento,unidades_compradas`;
    q += filtro ? `&nro_factura=eq.${encodeURIComponent(filtro.numero)}` : `&factura_vencimiento=not.is.null`;
    const pls: any[] = (await sb(q)) || [];
    const cliIds = [...new Set(pls.map((p) => p.cliente_id).filter(Boolean))];
    const cs: any[] = cliIds.length ? (await sb(`clientes?id=${inList(cliIds)}&select=id,nombre,razon_social,rut,email`)) || [] : [];
    const cli = Object.fromEntries(cs.map((c) => [c.id, c]));
    for (const pl of pls) {
      const emision = pl.fecha_factura || hoyCL();
      let venc = pl.factura_vencimiento as string | null;
      if (!venc) venc = await sb("rpc/aq_sumar_habiles", { method: "POST", body: JSON.stringify({ p_desde: emision, p_n: 2 }) });
      const e = String(cli[pl.cliente_id]?.email || "").trim();
      docs.push({
        tipo: "plan", numero: String(pl.nro_factura), cliente: cli[pl.cliente_id] || {}, emision, vencimiento: String(venc),
        monto: Number(pl.factura_monto) || 0, correos: emailOk(e) ? [e] : [], pdfPath: pl.factura_url,
        detalle: `Plan prepago ${pl.plan_codigo || ""} (${pl.unidades_compradas || ""} recargas)`.replace(/\s+/g, " ").trim(),
        guias: [],
      });
    }
  }
  return docs;
}

async function enviar(doc: Doc, calc: Calculo, hoy: string, cfg: any, modo: string) {
  const prueba = modo === "prueba";
  const cc: string[] = (cfg.cc || []).filter(emailOk);
  let para: string[]; let copia: string[];
  if (prueba) { para = [cfg.correo_prueba]; copia = (cfg.cc_prueba || []).filter(emailOk); }
  else if (doc.correos.length) { para = doc.correos; copia = cc; }
  else { para = cc.slice(0, 1); copia = cc.slice(1); }
  const mora = calc.etapa === "mora";
  let asunto = mora
    ? `Aquatrisq · Aviso de mora · Factura N° ${doc.numero} · Total adeudado ${clp(calc.total)}`
    : `Aquatrisq · Factura N° ${doc.numero} vencida el ${fCorta(doc.vencimiento)} · ${clp(doc.monto)}`;
  if (!prueba && !doc.correos.length) asunto = `[SIN CORREO CLIENTE] ${asunto} · ${nombreCliente(doc.cliente)}`;
  if (prueba) asunto = `🧪 [PRUEBA · NO ENVIADO AL CLIENTE] ${asunto} · simula ${fCorta(hoy)}`;
  const adjuntos: any[] = [];
  if (doc.pdfPath) {
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURI(doc.pdfPath)}`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } });
    if (r.ok) adjuntos.push({ filename: `Factura_${doc.numero}_Aquatrisq.pdf`, content: b64(new Uint8Array(await r.arrayBuffer())) });
  }
  const html = buildHtml(doc, calc, hoy, cfg, prueba ? { destinos: doc.correos } : null);
  const res = await fetch(cfg.relay_url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
    body: JSON.stringify({ to: para, cc: copia, reply_to: [cfg.reply_to], subject: asunto, html, attachments: adjuntos }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);
  return { para, copia };
}

Deno.serve(async (req) => {
  try {
    const [cfg] = (await sb("aviso_factura_config?id=eq.1&select=*")) || [];
    if (!cfg) return Response.json({ ok: false, error: "sin configuración" }, { status: 500 });
    if ((req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const tasas: Tasa[] = (await sb("tasas_mora_cmf?select=desde,tasa_anual,certificado&order=desde.asc")) || [];
    if (!tasas.length) return Response.json({ ok: false, error: "sin tasas CMF" }, { status: 500 });

    // Pruebas: simulan la fecha y no registran nada.
    if (body.accion === "prueba") {
      const out = [];
      for (const d of (Array.isArray(body.docs) ? body.docs : []).slice(0, 6)) {
        const [doc] = await documentosImpagos({ tipo: d.tipo, numero: String(d.numero) });
        if (!doc) { out.push({ ...d, error: "documento no encontrado o ya pagado" }); continue; }
        const hoy = d.hoy || hoyCL();
        const calc = calcular(doc, hoy, tasas);
        if (!calc.etapa) { out.push({ ...d, omitido: "aún no vence a esa fecha" }); continue; }
        const env = await enviar(doc, calc, hoy, cfg, "prueba");
        out.push({ ...d, etapa: calc.etapa, monto: doc.monto, interes: calc.interes, comision: calc.comision, total: calc.total, tramos: calc.tramos, ...env });
      }
      return Response.json({ ok: true, resultados: out });
    }

    // Corrida diaria
    const modo = String(cfg.cobro_modo || "apagado");
    if (modo === "apagado") return Response.json({ ok: true, omitido: "apagado" });
    const hoy = hoyCL();
    const docs = await documentosImpagos();
    const resultados = [];
    for (const doc of docs) {
      if (cfg.cobro_desde && doc.emision < cfg.cobro_desde) continue;
      const calc = calcular(doc, hoy, tasas);
      if (!calc.etapa) continue;
      const prev: any[] = (await sb(`avisos_cobro?ref_tipo=eq.${doc.tipo}&numero_documento=eq.${encodeURIComponent(doc.numero)}&etapa=eq.${calc.etapa}&modo=eq.${modo}&estado=in.(enviado,sin_correo,prueba)&select=fecha&order=fecha.desc&limit=1`)) || [];
      if (calc.etapa === "vencida" && prev.length) continue;
      if (calc.etapa === "mora" && prev.length && difDias(hoy, prev[0].fecha) < Number(cfg.cobro_mora_cada_dias || 7)) continue;
      const reg: any = { ref_tipo: doc.tipo, numero_documento: doc.numero, cliente_id: doc.cliente?.id || null, etapa: calc.etapa, fecha: hoy, monto: doc.monto, interes: calc.interes, comision: calc.comision, total: calc.total, modo };
      try {
        const env = await enviar(doc, calc, hoy, cfg, modo);
        await sb("avisos_cobro", { method: "POST", body: JSON.stringify({ ...reg, estado: modo === "prueba" ? "prueba" : (doc.correos.length ? "enviado" : "sin_correo"), para: env.para, cc: env.copia }) });
        resultados.push({ numero: doc.numero, tipo: doc.tipo, etapa: calc.etapa, total: calc.total });
      } catch (e) {
        await sb("avisos_cobro", { method: "POST", body: JSON.stringify({ ...reg, estado: "error", error: String(e).slice(0, 500) }) }).catch(() => {});
        resultados.push({ numero: doc.numero, error: String(e) });
      }
    }
    return Response.json({ ok: true, hoy, enviados: resultados.length, resultados });
  } catch (e) {
    console.error("aviso-cobro error:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
