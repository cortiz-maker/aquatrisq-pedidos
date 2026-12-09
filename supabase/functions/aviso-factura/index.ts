// supabase/functions/aviso-factura/index.ts
//
// Aviso de documento emitido (FACTURA o BOLETA) — Aquatrisq (una empresa Quantrex)
// Se dispara desde la base (trigger trg_aviso_factura en pedidos) cuando un pedido
// queda con N° de documento y PDF adjunto. Envía al cliente el documento adjunto,
// con copia a cobranza (Jorge) e info@quantrex.cl, a través del relay de correo de Quantrex.
// El documento lo emite Quantrex (empresa de distribución) por el servicio de
// despacho y distribución: el correo no detalla productos (recargas) a propósito.
//
// FACTURA: siempre va como aviso de cobro (link SumUp + instructivo).
// BOLETA (nov 2026): mismo flujo, con redacción neutral: informa que se generó la
// boleta por el pedido, la adjunta, muestra los medios de pago disponibles y aclara
// que si el pedido ya está pagado no considere el aviso. No afirma si está pagado o no.
//
// Documento consolidado: si varios pedidos comparten el mismo N° y tipo de documento,
// se envía UN solo correo con el detalle de todos los pedidos y el total. El trigger
// llama a esta función una vez por pedido; el RPC tomar_aviso_factura_grupo deja que
// solo el primer llamado se quede con el grupo completo.
//
// CONTROL DE MONTO (nov 2026, tras la factura 283): antes de enviar se lee el TOTAL
// impreso en el PDF y se compara con el monto registrado en la app. Si no coinciden,
// el aviso NO va al cliente: queda "retenido" y llega una alerta interna (César + Jorge).
// Si el PDF no se puede leer, se envía como siempre (con el monto de la app).
//
// TOLERANCIA DE REDONDEO (dic 2026, factura 326): el facturador gratuito del SII
// redondea el IVA y a veces el total queda $1 o $2 distinto del monto de la app.
// Diferencias de hasta $2 NO retienen el aviso: se envía al cliente con el total del
// PDF (el documento fiscal) y se deja nota "ajuste de redondeo" en avisos_factura.
//
// Modos (tabla aviso_factura_config):
//  - prueba : va a correo_prueba con copia a cc_prueba, con PRUEBA en el asunto.
//  - activo : va al cliente (si tiene correo válido) + CC; sin correo válido, solo a CC.
//  - apagado: el trigger no llama a esta función.
// Llamada manual: { pedido_id, prueba: true } fuerza un envío de prueba.
//
// ORDEN DE COMPRA (nov 2026, caso SUD Producciones): si el pedido trae oc_numero se
// muestra en el aviso y en el asunto; si trae oc_adjunto_url (PDF en el mismo bucket)
// se adjunta junto a la factura; y correos_factura_extra (ej. recepción de facturas
// del cliente) se suma a los destinatarios del cliente.
//
// VENCIMIENTO (dic 2026): las facturas llevan fecha de vencimiento = 2 días hábiles
// desde la emisión (pedidos.factura_vencimiento, lo calcula la base). Se muestra en el
// aviso. Si vence sin pago, la función aviso-cobro envía el aviso de factura vencida
// y, desde el día 31, el aviso de mora con intereses (Ley 19.983 art. 2° bis y 2° ter).
// Llamada { pedido_id, vista_previa: true }: envía una prueba SIN registrar nada en
// avisos_factura (no altera el estado de envío de la factura real).

import { extractText, getDocumentProxy } from "npm:unpdf@1.9.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "documentos-facturas";
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const TOLERANCIA_REDONDEO = 2;

const NAVY = "#3B3975";
const AZUL = "#4472C4";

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
function fechaCorta(d: string | null): string {
  if (!d) return "—";
  const [y, m, dd] = String(d).slice(0, 10).split("-");
  return `${dd}-${m}-${y}`;
}
function fechaChile(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santiago" });
  } catch { return iso; }
}
function nombreCliente(c: any): string {
  const rs = String(c?.razon_social || "").trim();
  const base = /[a-záéíóúñ]/i.test(rs) ? rs : String(c?.nombre || "cliente");
  return base.split("/")[0].trim() || "cliente";
}
function nombreLocal(c: any): string {
  const partes = String(c?.nombre || "").split("/").map((s) => s.trim()).filter(Boolean);
  return (partes.length > 1 ? partes.slice(1).join(" / ") : partes[0] || "").replace(/\s+/g, " ");
}

// Lee el TOTAL impreso en el PDF del SII ("TOTAL $ 3.000"). null si no se puede.
async function totalDesdePdf(bytes: Uint8Array): Promise<number | null> {
  try {
    const pdf = await getDocumentProxy(bytes.slice());
    const { text } = await extractText(pdf, { mergePages: true });
    const m = String(text).match(/(?:^|\n)\s*TOTAL\s*\$?\s*([\d.]+)/i);
    if (!m) return null;
    const n = Number(m[1].replace(/\./g, ""));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch (e) {
    console.warn("aviso-factura: no se pudo leer el total del PDF:", e);
    return null;
  }
}

type Linea = { guia: string; local: string; direccion: string; monto: number };
type Aviso = { sinCorreo?: boolean; prueba?: boolean; destinos?: string[]; diferencia?: { pdf: number; app: number } | null; retenido?: boolean };
type Doc = { tipo: string; label: string; min: string; neutral: boolean };

function buildHtml(p: any, c: any, dom: any, cfg: any, aviso: Aviso, lineas: Linea[], total: number, doc: Doc) {
  const nombre = nombreCliente(c);
  const grupo = lineas.length > 1;
  const COLOR = NAVY;
  const L = doc.label; const l = doc.min;
  const fila = (label: string, valor: string) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:12px;font-family:Arial,sans-serif;width:150px;vertical-align:top;">${label}</td>
        <td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#0D1F3C;font-size:13px;font-weight:700;font-family:Arial,sans-serif;">${valor}</td>
      </tr>`;
  const datosPago = String(cfg.datos_pago || "").trim();
  const link = String(cfg.link_pago || "").trim();
  const paso = (n: number, txt: string) => `
      <tr>
        <td width="30" valign="top" style="padding:5px 0;"><div style="width:22px;height:22px;line-height:22px;border-radius:11px;background:${NAVY};color:#FFFFFF;font-size:12px;font-weight:800;text-align:center;font-family:Arial,sans-serif;">${n}</div></td>
        <td style="padding:5px 0;font-size:13px;color:#0D1F3C;line-height:1.5;font-family:Arial,sans-serif;">${txt}</td>
      </tr>`;
  const bloqueLink = link ? `
    <div style="font-size:13px;color:#3F4E63;line-height:1.6;margin-bottom:12px;font-family:Arial,sans-serif;">Puedes pagar en l&iacute;nea con tarjeta de d&eacute;bito o cr&eacute;dito a trav&eacute;s de nuestra plataforma de pago seguro <b>SumUp</b>:</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 14px;">
      <tr><td align="center" bgcolor="${AZUL}" style="background:${AZUL};border-radius:10px;">
        <a href="${esc(link)}" target="_blank" style="display:inline-block;padding:13px 30px;color:#FFFFFF;font-size:15px;font-weight:800;text-decoration:none;font-family:Arial,sans-serif;">Pagar en l&iacute;nea &rarr;</a>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${paso(1, `Presiona el bot&oacute;n <b>Pagar en l&iacute;nea</b>.`)}
      ${paso(2, `Digita el monto exacto de tu ${l}: <b style="color:${NAVY};">${clp(total)}</b>. Si te pide una descripci&oacute;n o referencia, indica <b>${L} N&deg; ${esc(p.numero_documento_emitido)}</b>.`)}
      ${paso(3, `Sigue los pasos e ingresa los datos de tu tarjeta para confirmar el pago.`)}
      ${paso(4, `Al finalizar, responde este correo con el comprobante indicando el N&deg; de ${l}, para registrar tu pago.`)}
    </table>
    <div style="font-size:11px;color:#64748B;line-height:1.5;margin-top:8px;font-family:Arial,sans-serif;">Si el bot&oacute;n no funciona, copia este enlace en tu navegador: <a href="${esc(link)}" style="color:${AZUL};">${esc(link)}</a></div>` : "";
  const bloquePago = bloqueLink + (datosPago
    ? `<div style="font-size:13px;color:#0D1F3C;line-height:1.6;white-space:pre-line;margin-top:12px;font-family:Arial,sans-serif;">${esc(datosPago)}</div>`
    : link ? "" : `<div style="font-size:13px;color:#3F4E63;line-height:1.6;font-family:Arial,sans-serif;">Para coordinar el pago, responde este correo y te contactaremos a la brevedad.</div>`);
  const direccion = dom ? [dom.direccion, dom.comuna].filter(Boolean).join(", ") : "";

  const destinos = (aviso.destinos || []).map(esc).join(", ");
  const bannerPrueba = aviso.prueba
    ? `<tr><td bgcolor="#F3E8FF" style="background:#F3E8FF;border:2px dashed #7C3AED;border-radius:12px;padding:12px 16px;font-size:12px;color:#5B21B6;font-family:Arial,sans-serif;text-align:center;">
        <b>CORREO DE PRUEBA</b> &middot; No fue enviado al cliente.${destinos ? ` En modo activo ir&iacute;a a <b>${destinos}</b>.` : ""}
      </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>`
    : "";
  const bannerDiferencia = aviso.diferencia
    ? `<tr><td bgcolor="#FEE2E2" style="background:#FEE2E2;border:2px solid #DC2626;border-radius:12px;padding:12px 16px;font-size:12px;color:#7F1D1D;line-height:1.55;font-family:Arial,sans-serif;">
        <b>${aviso.retenido ? "AVISO RETENIDO &middot; NO SE ENVI&Oacute; AL CLIENTE" : "ATENCI&Oacute;N: DIFERENCIA DE MONTO"}</b><br/>
        El total impreso en la ${l} PDF es <b>${clp(aviso.diferencia.pdf)}</b>, pero el monto registrado en la app es <b>${clp(aviso.diferencia.app)}</b>
        (diferencia ${clp(aviso.diferencia.app - aviso.diferencia.pdf)}).<br/>
        ${aviso.retenido ? `Ajusta el monto del pedido en la app. Al guardar, el aviso se enviar&aacute; autom&aacute;ticamente al cliente con el monto correcto. Abajo va una vista previa con el monto de la app, tal como habr&iacute;a salido.` : `En modo activo este aviso quedar&iacute;a retenido hasta corregir el monto en la app.`}
      </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>`
    : "";
  const bannerInterno = bannerPrueba + bannerDiferencia + (aviso.sinCorreo
    ? `<tr><td bgcolor="#FEF3C7" style="background:#FEF3C7;border:2px solid #F59E0B;border-radius:12px;padding:12px 16px;font-size:12px;color:#92400E;font-family:Arial,sans-serif;">
        <b>Aviso interno:</b> este cliente no tiene un correo v&aacute;lido registrado${c?.email ? ` (&laquo;${esc(c.email)}&raquo;)` : ""}, por lo que el aviso no le fue enviado. Gestionar el cobro por otro canal y corregir el correo en la ficha del cliente.
      </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>`
    : "");

  const tablaPedidos = grupo ? `
  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${COLOR};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:8px;font-family:Arial,sans-serif;">Pedidos incluidos en esta ${l} (${lineas.length})</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${lineas.map((x) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-family:Arial,sans-serif;vertical-align:top;">
          <div style="font-size:13px;font-weight:700;color:#0D1F3C;">${esc(x.local || "Pedido")}</div>
          <div style="font-size:11px;color:#64748B;">Pedido ${esc(x.guia)}${x.direccion ? " &middot; " + esc(x.direccion) : ""}</div>
        </td>
        <td align="right" style="padding:8px 0 8px 10px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;color:#0D1F3C;font-family:Arial,sans-serif;white-space:nowrap;vertical-align:top;">${clp(x.monto)}</td>
      </tr>`).join("")}
      <tr>
        <td style="padding:10px 0 0;font-size:13px;font-weight:800;color:${COLOR};font-family:Arial,sans-serif;">Total ${l}</td>
        <td align="right" style="padding:10px 0 0;font-size:15px;font-weight:900;color:${COLOR};font-family:Arial,sans-serif;white-space:nowrap;">${clp(total)}</td>
      </tr>
    </table>
  </td></tr>` : "";

  // El vencimiento se muestra a clientes solo cuando la cobranza automática está activa
  // (cobro_modo = activo); en pruebas se muestra siempre.
  const venc = !doc.neutral && p.factura_vencimiento && (cfg.cobro_modo === "activo" || aviso.prueba) ? String(p.factura_vencimiento) : "";
  const pedidoTxt = grupo ? `${lineas.length} pedidos` : `Pedido ${esc(p.numero_guia || "")}`;
  const titulo = doc.neutral ? `${L.toUpperCase()} EMITIDA` : `AVISO DE COBRO &middot; ${L.toUpperCase()} EMITIDA`;
  const etiquetaMonto = doc.neutral ? "Monto total" : "Monto a pagar";
  const intro = doc.neutral
    ? `Te informamos que se gener&oacute; la <b style="color:#0D1F3C;">${l} N&deg; ${esc(p.numero_documento_emitido)}</b> por ${grupo ? `tus <b style="color:#0D1F3C;">${lineas.length} pedidos</b> detallados m&aacute;s abajo` : `tu pedido <b style="color:#0D1F3C;">${esc(p.numero_guia || "")}</b>`}, correspondiente al servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq,
      por un total de <b style="color:#0D1F3C;">${clp(total)}</b>. Te la enviamos adjunta y, m&aacute;s abajo, encontrar&aacute;s los medios de pago disponibles.`
    : `Te enviamos adjunta la <b style="color:#0D1F3C;">${l} N&deg; ${esc(p.numero_documento_emitido)}</b> por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq${grupo ? `, que agrupa en un solo documento los <b style="color:#0D1F3C;">${lineas.length} pedidos</b> detallados m&aacute;s abajo` : ""},
      por un total de <b style="color:#0D1F3C;">${clp(total)}</b>. Te agradecemos gestionar su pago${venc ? ` a m&aacute;s tardar el <b style="color:#0D1F3C;">${esc(fechaCorta(venc))}</b>` : ""}.`;
  const bloqueFinal = `
  <tr><td bgcolor="#EEF2FF" style="background:#EEF2FF;border:2px solid ${AZUL};border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${NAVY};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:6px;font-family:Arial,sans-serif;">&#128179; ${doc.neutral ? "Medios de pago disponibles" : "Forma de pago"}</div>
    ${bloquePago}
    <div style="font-size:12px;color:#64748B;line-height:1.5;margin-top:10px;font-family:Arial,sans-serif;">${doc.neutral ? "Si tu pedido ya est&aacute; pagado, no consideres este aviso." : "Si ya realizaste el pago, puedes omitir este aviso o respondernos con el comprobante."}</div>
    ${venc ? `<div style="font-size:11px;color:#64748B;line-height:1.5;margin-top:8px;font-family:Arial,sans-serif;">Las facturas impagas despu&eacute;s de su vencimiento quedan afectas a los intereses por mora y a la comisi&oacute;n de recuperaci&oacute;n que establece la Ley N&deg; 19.983 (art&iacute;culos 2&deg; bis y 2&deg; ter).</div>` : ""}
  </td></tr>`;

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

  ${bannerInterno}

  <tr><td align="center" bgcolor="${COLOR}" style="background:${COLOR};border-radius:16px;padding:24px 20px;">
    <div style="color:#C7D2FE;font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">${titulo}</div>
    <div style="color:#FFFFFF;font-size:22px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">${L} N&deg; ${esc(p.numero_documento_emitido)}</div>
    <div style="color:#E0E7FF;font-size:13px;margin-top:6px;font-family:Arial,sans-serif;">Emitida el ${esc(fechaChile(p.documento_emitido_en))} &middot; ${pedidoTxt}</div>
    ${venc ? `<div style="display:inline-block;margin-top:10px;background:#F59E0B;color:#FFFFFF;border-radius:20px;padding:5px 14px;font-size:12px;font-weight:800;font-family:Arial,sans-serif;">Vence el ${esc(fechaCorta(venc))}</div>` : ""}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px auto 0;">
      <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:12px;padding:10px 22px;">
        <div style="font-size:10px;color:#64748B;letter-spacing:1px;text-transform:uppercase;font-weight:800;font-family:Arial,sans-serif;text-align:center;">${etiquetaMonto}</div>
        <div style="font-size:26px;font-weight:900;color:${COLOR};font-family:Arial,sans-serif;text-align:center;">${clp(total)}</div>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>

  <tr><td bgcolor="#F8FAFC" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:20px;">
    <p style="color:#0D1F3C;font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">Hola ${esc(nombre)},</p>
    <p style="color:#3F4E63;font-size:13px;line-height:1.6;margin:0 0 16px;font-family:Arial,sans-serif;">
      ${intro}
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila(`N&deg; ${L}`, esc(p.numero_documento_emitido))}
      ${fila("Servicio", "Despacho y distribuci&oacute;n de agua purificada Aquatrisq")}
      ${fila("Fecha de emisi&oacute;n", esc(fechaChile(p.documento_emitido_en)))}
      ${venc ? fila("Fecha de vencimiento", `<span style="color:#B45309;">${esc(fechaCorta(venc))}</span>`) : ""}
      ${grupo ? fila("Pedidos", `${lineas.length} (ver detalle)`) : fila("Pedido", esc(p.numero_guia || "—"))}
      ${c?.rut || p.rut_factura ? fila("RUT", esc(p.rut_factura || c.rut)) : ""}
      ${p.oc_numero ? fila("Orden de compra", "N&deg; " + esc(p.oc_numero)) : ""}
      ${!grupo && direccion ? fila("Direcci&oacute;n de entrega", esc(direccion)) : ""}
      ${fila("Monto total", clp(total))}
    </table>
  </td></tr>
  ${tablaPedidos}

  <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
  ${bloqueFinal}

  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;font-family:Arial,sans-serif;line-height:1.6;">
    <b style="color:${NAVY};">Aquatrisq es una empresa Quantrex.</b><br/>
    Inversiones Log&iacute;sticas Quantrex SpA, empresa de distribuci&oacute;n, emite esta ${l} por el servicio de despacho y distribuci&oacute;n de agua purificada Aquatrisq.<br/>
    Aviso autom&aacute;tico generado al registrar la ${l}. Para consultas, responde este correo.
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const inList = (ids: string[]) => `in.(${ids.join(",")})`;

async function procesar(pedidoId: string, cfg: any, forzarPrueba: boolean, vistaPrevia = false) {
  const modo = forzarPrueba || vistaPrevia ? "prueba" : cfg.modo;
  let tomados: string[];
  if (vistaPrevia) {
    const [base] = (await sb(`pedidos?id=eq.${pedidoId}&select=numero_documento_emitido,tipo_documento`)) || [];
    if (!base?.numero_documento_emitido) return { pedido_id: pedidoId, error: "pedido sin documento" };
    const grupo = (await sb(`pedidos?numero_documento_emitido=eq.${encodeURIComponent(base.numero_documento_emitido)}&tipo_documento=eq.${base.tipo_documento}&documento_emitido_url=not.is.null&select=id`)) || [];
    tomados = grupo.map((x: any) => x.id);
  } else {
    tomados = (await sb("rpc/tomar_aviso_factura_grupo", { method: "POST", body: JSON.stringify({ p_pedido: pedidoId, p_modo: modo }) })) || [];
  }
  if (!tomados.length) return { pedido_id: pedidoId, omitido: "ya enviado o incluido en otro aviso" };

  const marcar = (patch: any) => vistaPrevia ? Promise.resolve(null) :
    sb(`avisos_factura?pedido_id=${inList(tomados)}`, { method: "PATCH", body: JSON.stringify(patch) });

  try {
    const ps: any[] = await sb(`pedidos?id=${inList(tomados)}&select=id,numero_guia,cliente_id,domicilio_id,monto_total,rut_factura,tipo_documento,tipo_pago,por_cobrar,numero_documento_emitido,documento_emitido_en,documento_emitido_url,factura_vencimiento,created_at,oc_numero,oc_adjunto_url,correos_factura_extra&order=created_at.asc`) || [];
    const p = ps.find((x) => x.id === pedidoId) || ps[0];
    if (!p || !p.numero_documento_emitido || !p.documento_emitido_url) throw new Error("pedido sin documento o sin PDF");
    if (!p.oc_numero) { const o = ps.find((x) => x.oc_numero); if (o) p.oc_numero = o.oc_numero; }
    if (vistaPrevia && !p.factura_vencimiento && String(p.tipo_documento) === "factura") {
      const emi = p.documento_emitido_en ? new Date(p.documento_emitido_en).toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) : new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
      p.factura_vencimiento = await sb("rpc/aq_sumar_habiles", { method: "POST", body: JSON.stringify({ p_desde: emi, p_n: 2 }) });
    }

    const tipo = String(p.tipo_documento || "factura");
    const esBoleta = tipo === "boleta";
    const doc: Doc = {
      tipo,
      label: esBoleta ? "Boleta" : "Factura",
      min: esBoleta ? "boleta" : "factura",
      neutral: esBoleta,
    };

    const cliIds = [...new Set(ps.map((x) => x.cliente_id).filter(Boolean))];
    const domIds = [...new Set(ps.map((x) => x.domicilio_id).filter(Boolean))];
    const [cs, doms] = await Promise.all([
      cliIds.length ? sb(`clientes?id=${inList(cliIds)}&select=id,nombre,razon_social,rut,email`) : Promise.resolve([]),
      domIds.length ? sb(`domicilios?id=${inList(domIds)}&select=id,direccion,comuna`) : Promise.resolve([]),
    ]);
    const cliPorId: Record<string, any> = Object.fromEntries((cs || []).map((x: any) => [x.id, x]));
    const domPorId: Record<string, any> = Object.fromEntries((doms || []).map((x: any) => [x.id, x]));
    const c = cliPorId[p.cliente_id] || {};

    const lineas: Linea[] = ps.map((x) => {
      const d = domPorId[x.domicilio_id];
      return {
        guia: x.numero_guia || "",
        local: nombreLocal(cliPorId[x.cliente_id]),
        direccion: d ? [d.direccion, d.comuna].filter(Boolean).join(", ") : "",
        monto: Number(x.monto_total) || 0,
      };
    });
    const totalApp = lineas.reduce((s, x) => s + x.monto, 0);

    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURI(p.documento_emitido_url)}`, {
      headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
    });
    if (!r.ok) throw new Error(`no se pudo leer el PDF (${r.status})`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    const pdf = b64(bytes);

    const totalPdf = await totalDesdePdf(bytes);
    const difAbs = totalPdf !== null ? Math.abs(totalPdf - totalApp) : 0;
    // Diferencia de redondeo del facturador del SII (hasta $2): no se retiene y el
    // aviso va con el total del documento fiscal.
    const redondeo = totalPdf !== null && difAbs > 0 && difAbs <= TOLERANCIA_REDONDEO;
    const diferencia = totalPdf !== null && difAbs > TOLERANCIA_REDONDEO ? { pdf: totalPdf, app: totalApp } : null;
    const total = redondeo ? (totalPdf as number) : totalApp;
    if (redondeo && lineas.length === 1) lineas[0].monto = total;

    const vistos = new Set<string>();
    const correosCliente: string[] = [];
    for (const x of ps) {
      const e = String(cliPorId[x.cliente_id]?.email || "").trim();
      if (emailOk(e) && !vistos.has(e.toLowerCase())) { vistos.add(e.toLowerCase()); correosCliente.push(e); }
    }
    for (const x of ps) {
      for (const raw of (Array.isArray(x.correos_factura_extra) ? x.correos_factura_extra : [])) {
        const e = String(raw || "").trim();
        if (emailOk(e) && !vistos.has(e.toLowerCase())) { vistos.add(e.toLowerCase()); correosCliente.push(e); }
      }
    }
    const clienteOk = correosCliente.length > 0;
    const cc: string[] = (cfg.cc || []).filter(emailOk);
    const retenido = !!diferencia && modo !== "prueba";
    let para: string[]; let copia: string[]; let sinCorreo = false;
    if (modo === "prueba" || retenido) { para = [cfg.correo_prueba]; copia = (cfg.cc_prueba || []).filter(emailOk); sinCorreo = !clienteOk; }
    else if (clienteOk) { para = correosCliente; copia = cc; }
    else { para = cc.slice(0, 1); copia = cc.slice(1); sinCorreo = true; }

    const L = doc.label;
    const extra = lineas.length > 1 ? ` · ${lineas.length} pedidos` : "";
    let asunto = doc.neutral
      ? `Aquatrisq · ${L} N° ${p.numero_documento_emitido} · ${lineas.length > 1 ? `${lineas.length} pedidos` : `Pedido ${p.numero_guia || ""}`} · Total ${clp(total)}`
      : `Aquatrisq · ${L} N° ${p.numero_documento_emitido} · Monto a pagar ${clp(total)}${extra}`;
    if (p.oc_numero) asunto = `${asunto} · OC ${p.oc_numero}`;
    if (sinCorreo && modo !== "prueba" && !retenido) asunto = `[SIN CORREO CLIENTE] ${asunto} · ${nombreCliente(c)}`;
    if (modo === "prueba") asunto = `🧪 [PRUEBA · NO ENVIADO AL CLIENTE] ${asunto}${clienteOk ? ` · iría a ${correosCliente.join(", ")}` : " · cliente sin correo válido"}`;
    if (retenido) asunto = `⚠️ [RETENIDO · NO ENVIADO AL CLIENTE] ${L} N° ${p.numero_documento_emitido}: el PDF dice ${clp(diferencia!.pdf)} y la app ${clp(diferencia!.app)} · ${nombreCliente(c)}`;
    else if (diferencia) asunto = `${asunto} · ⚠️ PDF ${clp(diferencia.pdf)}`;

    const adjuntos = [{ filename: `${L}_${p.numero_documento_emitido}_Aquatrisq.pdf`, content: pdf }];
    const conOc = ps.find((x) => x.oc_adjunto_url) || null;
    if (conOc) {
      const ro = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURI(conOc.oc_adjunto_url)}`, {
        headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
      });
      if (ro.ok) adjuntos.push({ filename: `OC_${conOc.oc_numero || p.oc_numero || "cliente"}.pdf`, content: b64(new Uint8Array(await ro.arrayBuffer())) });
      else console.warn("aviso-factura: no se pudo leer la OC", ro.status);
    }

    const html = buildHtml(p, c, domPorId[p.domicilio_id], cfg, { sinCorreo, prueba: modo === "prueba", destinos: correosCliente, diferencia, retenido }, lineas, total, doc);
    const res = await fetch(cfg.relay_url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
      body: JSON.stringify({
        to: para, cc: copia, reply_to: [cfg.reply_to], subject: asunto, html,
        attachments: adjuntos,
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);

    const estado = retenido ? "retenido" : modo === "prueba" ? "prueba" : (sinCorreo ? "sin_correo" : "enviado");
    const nota = diferencia
      ? `monto PDF ${diferencia.pdf} distinto de monto app ${diferencia.app}`
      : redondeo ? `ajuste de redondeo: PDF ${totalPdf}, app ${totalApp} (se envió con el total del PDF)` : null;
    await marcar({ estado, numero_documento: p.numero_documento_emitido, para, cc: copia, enviado_en: new Date().toISOString(), error: nota });
    return { pedido_id: pedidoId, tipo, documento: p.numero_documento_emitido, pedidos: tomados.length, estado, para, total_pdf: totalPdf, total_app: totalApp, redondeo, adjuntos: adjuntos.length };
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
    if (cfg.modo === "apagado" && !body.prueba && !body.vista_previa) return Response.json({ ok: true, omitido: "apagado" });
    const resultados = [];
    for (const id of ids.slice(0, 20)) resultados.push(await procesar(String(id), cfg, !!body.prueba, !!body.vista_previa));
    return Response.json({ ok: true, resultados });
  } catch (e) {
    console.error("aviso-factura error:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
