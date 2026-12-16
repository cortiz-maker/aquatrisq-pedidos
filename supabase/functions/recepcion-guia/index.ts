// supabase/functions/recepcion-guia/index.ts
//
// Comprobante de recepción con documento tributario — Aquatrisq by Quantrex
//
// Se dispara desde la base (trigger trg_recepcion_guia en dt_entregas) cuando el chofer
// cierra en DispatchTrack una entrega como "Venta" (o "Venta con Guía", que queda por
// compatibilidad) y el pedido tiene cargada una guía de despacho y/o una factura.
//
//   - Guía de despacho: va a los destinatarios del pedido (recepcion_correos; si no hay,
//     el correo del cliente), con copia a info@quantrex.cl.
//   - Factura: va al correo registrado del cliente (y los correos extra de factura), con
//     copia a info@quantrex.cl. El acuse de recibo es la aceptación de la factura.
//
// Adjuntos: SOLO la copia CEDIBLE de cada documento, con el acuse de recibo completado
// (Nombre, RUT, Fecha, Recinto = geolocalización donde se tomó la firma, y Firma) y la
// línea de tiempo de trazabilidad al pie. Se guarda una copia en el pedido
// (guia_recepcion_url / factura_recepcion_url).
//
// Llamada manual: { pedido_id, prueba: true } → va solo a correo_prueba, con PRUEBA en el asunto,
// y no marca el pedido como enviado. { pedido_id, reenviar: true } permite reenviar.
// Sin RUT de quien recibe → "No lo indica". Aquatrisq entrega siempre el documento en digital.
// 16-12-2026 (César): acuse de recibo en la copia cedible, solo hoja cedible, sin recuadro de
// recepción en el pie; transporte "Aquatrisq by Quantrex"; Recinto = GPS de la firma; facturas.

import * as PDFLib from "https://esm.sh/pdf-lib@1.17.1";
import { getDocumentProxy } from "npm:unpdf@0.12.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "documentos-facturas";
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const INFO = "info@quantrex.cl";
const TRANSPORTE = "Aquatrisq by Quantrex";
// Trazo de firma de muestra (solo pruebas sin entrega cerrada).
const FIRMA_SVG = "M0 12 C 4 2, 8 2, 10 10 S 14 20, 18 10 S 24 0, 27 9 S 31 18, 35 8 S 41 2, 44 11 S 50 18, 54 6 S 60 4, 62 14 M6 13 L 58 11";

const ACENTO = "#0EA5E9"; // celeste
const TEXTO = "#0F172A";
const SUAVE = "#64748B";
const BORDE = "#E2E8F0";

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
function fechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" });
  } catch { return String(iso); }
}
function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santiago" }).replace(/\//g, "-");
  } catch { return ""; }
}
function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function nombreEmpresa(c: any): string {
  const rs = String(c?.razon_social || "").trim();
  const base = /[a-záéíóúñ]/i.test(rs) ? rs : String(c?.nombre || "cliente");
  return base.split("/")[0].trim() || "cliente";
}
// Coordenadas legibles (4 decimales ≈ 10 m).
function coords(lat: unknown, lng: unknown): string {
  const a = Number(lat), b = Number(lng);
  if (!isFinite(a) || !isFinite(b) || (a === 0 && b === 0)) return "";
  return `${a.toFixed(4)}, ${b.toFixed(4)}`;
}

type Resp = { name: string; val: string };
function respuestas(e: any): Resp[] {
  const ea = e?.raw?.evaluation_answers;
  if (!Array.isArray(ea)) return [];
  return ea.map((x: any) => ({ name: String(x?.name || ""), val: x?.value == null ? "" : String(x.value) }));
}
const busca = (rs: Resp[], re: RegExp) => rs.find((x) => re.test(x.name.trim()))?.val?.trim() || "";

async function leerObjeto(path: string): Promise<Uint8Array | null> {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURI(path)}`, {
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
  });
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}

async function incrustarFirma(doc: any, firmaBytes: Uint8Array | null) {
  if (!firmaBytes || !firmaBytes.length) return null;
  const esPng = firmaBytes[0] === 0x89 && firmaBytes[1] === 0x50;
  try { return esPng ? await doc.embedPng(firmaBytes) : await doc.embedJpg(firmaBytes); } catch { return null; }
}

// ---------- Acuse de recibo en la copia CEDIBLE (líneas Nombre/RUT/Fecha/Recinto/Firma del SII) ----------
type Campo = { x: number; xLab: number; y: number; ancho: number; size: number };
const ETIQ: { k: string; re: RegExp }[] = [
  { k: "nombre", re: /Nombre\s*:/ },
  { k: "rut", re: /R\.?U\.?T\.?\s*:/ },
  { k: "fecha", re: /Fecha\s*:/ },
  { k: "recinto", re: /Recinto\s*:/ },
  { k: "firma", re: /Firma/ },
];

async function anclasCedible(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes.slice());
  const ref = await PDFLib.PDFDocument.create();
  const times = await ref.embedFont(PDFLib.StandardFonts.TimesRoman);
  const out: { pagina: number; cedible: boolean; campos: Record<string, Campo> }[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const pg = await pdf.getPage(p);
    const items = (await pg.getTextContent()).items as any[];
    const txt = items.map((i) => String(i.str || "")).join(" ");
    const todos: Record<string, Campo[]> = {};
    for (const it of items) {
      const s = String(it.str || "");
      if (!s.trim()) continue;
      const t = it.transform || [1, 0, 0, 1, 0, 0];
      const size = Math.hypot(t[0], t[1]) || 8;
      const wMed = times.widthOfTextAtSize(s, size) || 1;
      const k = it.width ? it.width / wMed : 1;
      for (const e of ETIQ) {
        const m = e.re.exec(s);
        if (!m) continue;
        const xLab = t[4] + k * times.widthOfTextAtSize(s.slice(0, m.index), size);
        const x = t[4] + k * times.widthOfTextAtSize(s.slice(0, m.index + m[0].length), size);
        const u = (s.slice(m.index + m[0].length).match(/^\s*_+/) || [""])[0];
        const ancho = u ? k * times.widthOfTextAtSize(u, size) : 0;
        (todos[e.k] ||= []).push({ x, xLab, y: t[5], ancho, size });
      }
    }
    // La fila del acuse: la línea "Nombre:" que tiene RUT y Firma en la misma altura.
    for (const n of todos.nombre || []) {
      const enFila = (k: string) => (todos[k] || []).find((c) => Math.abs(c.y - n.y) < 4);
      const campos: Record<string, Campo> = { nombre: n };
      for (const k of ["rut", "fecha", "recinto", "firma"]) { const c = enFila(k); if (c) campos[k] = c; }
      if (!campos.rut || !campos.firma) continue;
      const w = pg.getViewport({ scale: 1 }).width;
      const orden = Object.values(campos).sort((a, b) => a.x - b.x);
      orden.forEach((c, i) => { if (!c.ancho) c.ancho = Math.max(20, (orden[i + 1] ? orden[i + 1].xLab : w - 36) - c.x - 4); });
      out.push({ pagina: p - 1, cedible: /CEDIBLE/i.test(txt), campos });
      break;
    }
  }
  return out;
}

async function llenarCedible(bytes: Uint8Array, d: { nombre: string; rut: string; fecha: string; recinto: string }, firmaBytes: Uint8Array | null, firmaEjemplo: boolean) {
  let anclas: Awaited<ReturnType<typeof anclasCedible>> = [];
  try { anclas = await anclasCedible(bytes); } catch (e) { console.error("cedible: no se pudo leer el documento", e); return { bytes, paginas: [] as number[] }; }
  if (!anclas.length) return { bytes, paginas: [] as number[] };
  const ced = anclas.filter((a) => a.cedible);
  const usar = ced.length ? ced : [anclas[anclas.length - 1]];
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.load(bytes);
  const f = await doc.embedFont(StandardFonts.HelveticaBold);
  const tinta = rgb(0.05, 0.18, 0.55);
  const firma = await incrustarFirma(doc, firmaBytes);
  for (const a of usar) {
    const page = doc.getPage(a.pagina);
    const escribe = (c: Campo | undefined, txt: string) => {
      if (!c || !txt) return;
      const max = c.ancho - 3;
      let sz = Math.min(8, c.size + 0.5);
      while (sz > 5 && f.widthOfTextAtSize(txt, sz) > max) sz -= 0.25;
      let s = txt;
      while (s.length > 3 && f.widthOfTextAtSize(s, sz) > max) s = s.slice(0, -1);
      if (s !== txt) s = s.slice(0, -1) + "…";
      page.drawText(s, { x: c.x + 2, y: c.y + 1.8, size: sz, font: f, color: tinta });
    };
    escribe(a.campos.nombre, d.nombre);
    escribe(a.campos.rut, d.rut);
    escribe(a.campos.fecha, d.fecha);
    escribe(a.campos.recinto, d.recinto);
    const c = a.campos.firma;
    if (c) {
      const bw = Math.min(c.ancho - 4, 95), bh = 20;
      if (firma) {
        const r = Math.min(bw / firma.width, bh / firma.height);
        const iw = firma.width * r, ih = firma.height * r;
        page.drawImage(firma, { x: c.x + 2 + (bw - iw) / 2, y: c.y - 1, width: iw, height: ih });
      } else if (firmaEjemplo) {
        const sc = Math.min(bw / 62, 1.3);
        page.drawSvgPath(FIRMA_SVG, { x: c.x + 4, y: c.y + 19 * sc, scale: sc, borderColor: tinta, borderWidth: 0.9 });
      }
    }
  }
  return { bytes: new Uint8Array(await doc.save()), paginas: usar.map((a) => a.pagina + 1) };
}

// Deja en el PDF solo las páginas indicadas (1-based).
async function soloPaginas(bytes: Uint8Array, paginas: number[]): Promise<Uint8Array> {
  const src = await PDFLib.PDFDocument.load(bytes);
  const nd = await PDFLib.PDFDocument.create();
  const cp = await nd.copyPages(src, paginas.map((n) => n - 1));
  cp.forEach((pg: any) => nd.addPage(pg));
  return new Uint8Array(await nd.save());
}

// ---------- Trazabilidad al pie del documento (formato e-Docs Quantrex) ----------
async function conTrazabilidad(bytes: Uint8Array, datos: any): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const TEXTO = rgb(0.06, 0.09, 0.16), GRIS = rgb(0.39, 0.45, 0.55), LINEA = rgb(0.80, 0.88, 0.93);
  const CELESTE = rgb(0.05, 0.65, 0.91), VERDE = rgb(0.02, 0.59, 0.41);
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const f = await out.embedFont(StandardFonts.Helvetica);
  const fb = await out.embedFont(StandardFonts.HelveticaBold);
  const pags = src.getPages();
  const emb = await out.embedPages(pags);
  const S = 0.86;
  const corta = (t: any, fo: any, sz: number, max: number) => {
    let s = String(t || "");
    if (fo.widthOfTextAtSize(s, sz) <= max) return s;
    while (s.length > 3 && fo.widthOfTextAtSize(s + "…", sz) > max) s = s.slice(0, -1);
    return s + "…";
  };
  emb.forEach((ep: any, i: number) => {
    const { width: w, height: h } = pags[i].getSize();
    const p = out.addPage([w, h]);
    const dw = w * S, dh = h * S, x0 = (w - dw) / 2, y0 = h - dh - 10;
    p.drawPage(ep, { x: x0, y: y0, width: dw, height: dh });
    p.drawRectangle({ x: x0, y: y0, width: dw, height: dh, borderColor: LINEA, borderWidth: 0.6 });

    const mx = 28, ancho = w - mx * 2;
    const top = y0 - 8;
    p.drawText("TRAZABILIDAD DE LA ENTREGA", { x: mx, y: top - 10, size: 7.5, font: fb, color: CELESTE });
    if (pags.length > 1) p.drawText(`Pág. ${i + 1}/${pags.length}`, { x: w - mx - 38, y: top - 10, size: 7, font: f, color: GRIS });

    const nodos = datos.nodos || [];
    const yl = top - 26, paso = ancho / Math.max(nodos.length, 1);
    if (nodos.length > 1) p.drawLine({ start: { x: mx + paso / 2, y: yl }, end: { x: mx + paso * (nodos.length - 0.5), y: yl }, thickness: 1.4, color: LINEA });
    nodos.forEach((n: any, k: number) => {
      const cx = mx + paso * k + paso / 2, col = n.final ? VERDE : CELESTE;
      p.drawCircle({ x: cx, y: yl, size: 4.2, color: col });
      const ln = (t: string, dy: number, sz: number, fo: any, c: any) => {
        if (!t) return; const s = corta(t, fo, sz, paso - 10);
        p.drawText(s, { x: cx - fo.widthOfTextAtSize(s, sz) / 2, y: yl - dy, size: sz, font: fo, color: c });
      };
      ln(n.titulo, 13, 6.8, fb, col); ln(n.linea1, 22, 6.8, fb, TEXTO); ln(n.linea2, 30.5, 6.3, f, GRIS);
    });
    const nota = corta(datos.nota || "", f, 5.8, ancho);
    p.drawText(nota, { x: mx, y: Math.max(yl - 44, 8), size: 5.8, font: f, color: GRIS });
  });
  out.setTitle(`Documento con recepción · ${datos.pedido || ""}`);
  out.setProducer("Aquatrisq by Quantrex");
  return await out.save();
}

type Doc = { tipo: "guia" | "factura"; numero: string; path: string; campoCopia: string };

async function procesar(pedidoId: string, cfg: any, prueba: boolean, reenviar: boolean) {
  const ps = await sb(`pedidos?id=eq.${pedidoId}&select=*`);
  const p = ps?.[0];
  if (!p) throw new Error("pedido no encontrado");
  if (p.recepcion_enviada_at && !prueba && !reenviar) return { pedido_id: pedidoId, omitido: "ya enviado" };

  const [cs, ds, items, ents] = await Promise.all([
    sb(`clientes?id=eq.${p.cliente_id}&select=id,nombre,razon_social,rut,email`),
    p.domicilio_id ? sb(`domicilios?id=eq.${p.domicilio_id}&select=direccion,comuna,etiqueta,latitud,longitud`) : Promise.resolve([]),
    sb(`pedido_items?pedido_id=eq.${pedidoId}&select=nombre,codigo,cantidad,precio_unit,subtotal`),
    sb(`dt_entregas?guide=eq.${encodeURIComponent(p.numero_guia)}&select=*&order=actualizado_en.desc`),
  ]);
  const c = cs?.[0] || {};
  const d = ds?.[0] || null;

  // Documentos del pedido que requieren acuse de recibo.
  const docs: Doc[] = [];
  if (p.guia_despacho_url) docs.push({ tipo: "guia", numero: String(p.guia_despacho_numero || ""), path: p.guia_despacho_url, campoCopia: "guia_recepcion_url" });
  if (p.tipo_documento === "factura" && p.documento_emitido_url && (cfg.recepcion_factura_activa || prueba)) docs.push({ tipo: "factura", numero: String(p.numero_documento_emitido || ""), path: p.documento_emitido_url, campoCopia: "factura_recepcion_url" });
  if (!docs.length && !prueba) return { pedido_id: pedidoId, omitido: "sin guía ni factura cargada" };

  const cerrada = (ents || []).find((x: any) => Number(x.status) === 2);
  // En prueba, si la entrega aún no se cierra, se muestran datos de recepción de ejemplo.
  const ejemplo = prueba && !cerrada;
  const ahora = new Date().toISOString();
  const e = cerrada || (ejemplo ? { ...(ents?.[0] || {}), arrived_at: ahora, gestionado_en: ahora, raw: { evaluation_answers: [
    { name: "Nombre Quien Recibe", value: "Nombre de ejemplo" },
    { name: "RUT Quien Recibe", value: "12.345.678-9" },
    { name: "Comentarios", value: "Observación de ejemplo (opcional)" },
  ] } } : null);
  if (!e) throw new Error("la entrega aún no está cerrada en DispatchTrack");

  const rs = respuestas(e);
  const nombre = busca(rs, /nombre.*recibe/i) || String(e.recibido_por || "").trim();
  const rut = busca(rs, /rut/i);
  // Si quien recibe no entrega su RUT se registra igual el resto (misma metodología Quantrex).
  const rutDoc = rut || "No lo indica";
  const firma = busca(rs, /firma/i);
  const obs = busca(rs, /^comentarios?$/i);
  const bidPend = busca(rs, /bid[oó]n.*pendiente/i);
  const fotos = rs.filter((x) => /foto/i.test(x.name) && /^https?:\/\//i.test(x.val)).map((x) => x.val);
  // Geolocalización donde se cerró la entrega (se tomó la firma). En prueba sin cierre: la del domicilio.
  const gps = ejemplo
    ? coords(d?.latitud, d?.longitud) || coords(e?.latitude, e?.longitude)
    : coords(e?.raw?.management_latitude, e?.raw?.management_longitude) || coords(e?.latitude, e?.longitude);
  const mapa = gps ? `https://maps.google.com/?q=${encodeURIComponent(gps.replace(/\s/g, ""))}` : "";

  // Destinatarios: guía → los del pedido (o el cliente); factura → el correo registrado del cliente (+ extra de factura).
  const vistos = new Set<string>();
  const para: string[] = [];
  const add = (x: unknown) => { const s = String(x || "").trim(); if (emailOk(s) && !vistos.has(s.toLowerCase())) { vistos.add(s.toLowerCase()); para.push(s); } };
  const hayGuia = docs.some((x) => x.tipo === "guia"), hayFactura = docs.some((x) => x.tipo === "factura");
  if (hayGuia) (Array.isArray(p.recepcion_correos) && p.recepcion_correos.length ? p.recepcion_correos : [c.email]).forEach(add);
  if (hayFactura || !docs.length) {
    add(c.email);
    const extra = Array.isArray(p.correos_factura_extra) ? p.correos_factura_extra : String(p.correos_factura_extra || "").split(/[,;\s]+/);
    extra.forEach(add);
  }
  let to: string[]; let cc: string[];
  if (prueba) { to = [cfg.correo_prueba]; cc = []; }
  else if (para.length) { to = para; cc = [INFO]; }
  else { to = [INFO]; cc = []; }

  const empresa = nombreEmpresa(c);
  // Firma (URL o base64 desde el formulario DT): va en el acuse de recibo del documento, no en el correo.
  let firmaBytes: Uint8Array | null = null;
  if (/^https?:\/\//i.test(firma)) {
    try { const rf = await fetch(firma); if (rf.ok) firmaBytes = new Uint8Array(await rf.arrayBuffer()); } catch { /* sin firma */ }
  } else if (/^data:image|^[A-Za-z0-9+/=]{200,}$/.test(firma)) {
    try { firmaBytes = Uint8Array.from(atob(firma.replace(/^data:image\/\w+;base64,/, "")), (ch) => ch.charCodeAt(0)); } catch { /* sin firma */ }
  }
  const firmaEjemplo = !firmaBytes && ejemplo;

  const hm = (iso: string | null | undefined) => { const t = fechaHora(iso); return (t.match(/(\d{2}:\d{2})/) || [])[1] || "—"; };
  const choferPat = [String(e.chofer || p.creado_por || "").trim(), String(e.truck_identifier || "").trim()].filter(Boolean).join(" · ");
  const nodos = [
    { titulo: "LLEGADA A DESTINO", linea1: `${hm(e.arrived_at)} hrs`, linea2: [d?.etiqueta?.split("/")[0]?.trim(), d?.comuna].filter(Boolean).join(", ") || String(e.contact_address || "") },
    { titulo: "ENTREGA Y RECEPCIÓN", linea1: `${hm(e.gestionado_en)} hrs${gps ? " · GPS " + gps : ""}`, linea2: [nombre, rut ? "RUT " + rut : "RUT no lo indica"].filter(Boolean).join(" · "), final: true },
    { titulo: "TRANSPORTE", linea1: TRANSPORTE, linea2: choferPat || "—" },
  ];
  const nota = `Pedido ${p.numero_guia} · ${empresa} · Registro de recepción generado por la plataforma Aquatrisq al cerrar la entrega (nombre, RUT, firma, hora y geolocalización). Aquatrisq es una empresa Quantrex.`;

  const adjuntos: any[] = [];
  const resumenDocs: string[] = [];
  const cedibleInfo: Record<string, number[]> = {};
  for (const doc of docs) {
    let bytes = await leerObjeto(doc.path);
    if (!bytes) continue;
    const r = await llenarCedible(bytes, { nombre, rut: rutDoc, fecha: fechaCorta(e.gestionado_en || e.arrived_at), recinto: gps }, firmaBytes, firmaEjemplo);
    bytes = r.bytes; cedibleInfo[doc.tipo] = r.paginas;
    if (r.paginas.length) bytes = await soloPaginas(bytes, r.paginas);
    const sellado = await conTrazabilidad(bytes, { pedido: p.numero_guia, nodos, nota });
    const etiqueta = doc.tipo === "guia" ? "Guia_Despacho" : "Factura";
    adjuntos.push({ filename: `${etiqueta}_${doc.numero || p.numero_guia}_cedible_recepcion.pdf`, content: b64(sellado) });
    resumenDocs.push(doc.tipo === "guia" ? `Guía N° ${doc.numero}` : `Factura N° ${doc.numero}`);
    if (!prueba) {
      const path = `${doc.tipo === "guia" ? "GUIA" : "FACT"}-REC-${p.numero_guia}-${Date.now()}.pdf`;
      const up = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
        method: "POST", headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/pdf" }, body: sellado,
      });
      if (up.ok) await sb(`pedidos?id=eq.${pedidoId}`, { method: "PATCH", body: JSON.stringify({ [doc.campoCopia]: path }) }).catch(() => {});
    }
  }
  if (!adjuntos.length && !prueba) throw new Error("no se pudo leer el documento cargado en el pedido");

  const direccion = d ? [d.direccion, d.comuna].filter(Boolean).join(", ") : String(e.contact_address || "");
  const totalBidones = (items || []).filter((i: any) => /^R|^B/i.test(String(i.codigo || "")) || /recarga|bid[oó]n/i.test(i.nombre)).reduce((s: number, i: any) => s + (Number(i.cantidad) || 0), 0);
  const docsTxt = resumenDocs.join(" y ");
  const nombreDocs = hayGuia && hayFactura ? "la guía de despacho y la factura" : hayFactura ? "la factura" : "la guía de despacho electrónica";

  const fila = (l: string, v: string) => `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid ${BORDE};color:${SUAVE};font-size:12px;width:150px;vertical-align:top;font-family:Arial,sans-serif;">${l}</td>
      <td style="padding:8px 0;border-bottom:1px solid ${BORDE};color:${TEXTO};font-size:13px;font-weight:700;font-family:Arial,sans-serif;">${v}</td>
    </tr>`;
  const tarjeta = (titulo: string, cuerpo: string) => `
  <tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
  <tr><td style="background:#FFFFFF;border:1px solid ${BORDE};border-radius:14px;padding:16px 20px;">
    <div style="font-size:10px;color:${ACENTO};letter-spacing:1px;text-transform:uppercase;font-weight:800;margin-bottom:8px;font-family:Arial,sans-serif;">${titulo}</div>
    ${cuerpo}
  </td></tr>`;

  const filasItems = (items || []).map((i: any) => `
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid ${BORDE};font-size:13px;color:${TEXTO};font-family:Arial,sans-serif;">${esc(i.nombre)}</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid ${BORDE};font-size:13px;font-weight:700;color:${TEXTO};font-family:Arial,sans-serif;">${esc(i.cantidad)}</td>
        <td align="right" style="padding:7px 0 7px 12px;border-bottom:1px solid ${BORDE};font-size:13px;color:${TEXTO};font-family:Arial,sans-serif;white-space:nowrap;">${clp(i.subtotal ?? (Number(i.cantidad) || 0) * (Number(i.precio_unit) || 0))}</td>
      </tr>`).join("");

  const paso = (titulo: string, cuando: string, ultimo = false) => `
      <tr>
        <td width="22" valign="top" style="padding-top:3px;"><div style="width:12px;height:12px;border-radius:6px;background:${ACENTO};"></div>${ultimo ? "" : `<div style="width:2px;height:26px;background:#BAE6FD;margin-left:5px;"></div>`}</td>
        <td valign="top" style="font-size:13px;color:${TEXTO};font-family:Arial,sans-serif;"><b>${titulo}</b><br/><span style="color:${SUAVE};font-size:12px;">${cuando}</span></td>
      </tr>`;

  const bannerPrueba = prueba ? `
  <tr><td style="background:#F0F9FF;border:2px dashed ${ACENTO};border-radius:12px;padding:12px 16px;font-size:12px;color:#075985;text-align:center;font-family:Arial,sans-serif;">
    <b>CORREO DE PRUEBA</b> &middot; No fue enviado al cliente.${ejemplo ? ` La entrega a&uacute;n no se cierra: nombre, RUT, observaci&oacute;n, firma y horas son de ejemplo, y la ubicaci&oacute;n es la del domicilio.` : ""}${para.length ? ` En real ir&iacute;a a <b>${esc(para.join(", "))}</b> con copia a ${INFO}.` : ""}
  </td></tr><tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>` : "";

  const estadoPago = p.cobro_cobrado ? "Pagado" : hayFactura ? "Pendiente &middot; seg&uacute;n condiciones de la factura" : "Pendiente &middot; se emitir&aacute; la factura correspondiente";

  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td align="center" style="padding:4px 0 18px;"><img src="${LOGO}" width="80" height="100" alt="Aquatrisq" style="display:block;width:80px;height:100px;border:0;"></td></tr>
  ${bannerPrueba}
  <tr><td align="center" style="background:#FFFFFF;border:1px solid ${BORDE};border-top:4px solid ${ACENTO};border-radius:16px;padding:22px 20px;">
    <div style="color:${ACENTO};font-size:11px;font-weight:800;letter-spacing:2px;font-family:Arial,sans-serif;">RECEPCI&Oacute;N CONFORME</div>
    <div style="color:${TEXTO};font-size:21px;font-weight:900;margin-top:8px;font-family:Arial,sans-serif;">Pedido ${esc(p.numero_guia)}${docsTxt ? ` &middot; ${esc(docsTxt)}` : ""}</div>
    <div style="color:${SUAVE};font-size:13px;margin-top:6px;font-family:Arial,sans-serif;">Entregado el ${esc(fechaHora(e.gestionado_en || e.arrived_at))}</div>
  </td></tr>
  <tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
  <tr><td style="background:#FFFFFF;border:1px solid ${BORDE};border-radius:14px;padding:18px 20px;">
    <p style="color:${TEXTO};font-size:14px;margin:0 0 8px;font-family:Arial,sans-serif;">Hola,</p>
    <p style="color:#334155;font-size:13px;line-height:1.6;margin:0;font-family:Arial,sans-serif;">
      Un integrante de nuestro equipo de distribuci&oacute;n hizo entrega del pedido de <b>${esc(empresa)}</b> en ${esc(d?.etiqueta?.split("/")[0]?.trim() || "su domicilio")}${direccion ? `, ${esc(direccion)}` : ""}.
      Te dejamos el resumen de la recepci&oacute;n${adjuntos.length ? ` y adjunta la copia cedible de ${nombreDocs}, con el acuse de recibo completado y la trazabilidad de la entrega al pie` : ""}.
    </p>
  </td></tr>
  ${tarjeta("Recibido por", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("Nombre", esc(nombre || "—"))}
      ${fila("RUT", esc(rut || "No lo indica quien recibe"))}
      ${gps ? fila("Ubicaci&oacute;n", `<a href="${esc(mapa)}" style="color:${ACENTO};text-decoration:none;">${esc(gps)}</a>`) : ""}
      ${obs ? fila("Observaci&oacute;n", esc(obs)) : ""}
    </table>
    <div style="margin-top:10px;font-size:12px;color:${SUAVE};font-family:Arial,sans-serif;">${adjuntos.length ? "La firma de quien recibe va en el acuse de recibo de la copia cedible adjunta." : "Registro de recepci&oacute;n digital."}</div>`)}
  ${tarjeta("Detalle entregado", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="font-size:11px;color:${SUAVE};padding-bottom:4px;font-family:Arial,sans-serif;">Producto</td><td align="right" style="font-size:11px;color:${SUAVE};font-family:Arial,sans-serif;">Cant.</td><td align="right" style="font-size:11px;color:${SUAVE};font-family:Arial,sans-serif;">Subtotal</td></tr>
      ${filasItems}
      <tr><td style="padding-top:10px;font-size:13px;font-weight:800;color:${TEXTO};font-family:Arial,sans-serif;">Total</td><td></td><td align="right" style="padding-top:10px;font-size:15px;font-weight:900;color:${TEXTO};font-family:Arial,sans-serif;">${clp(p.monto_total)}</td></tr>
    </table>`)}
  ${tarjeta("Condiciones", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${fila("Estado de pago", estadoPago)}
      ${hayGuia && totalBidones ? fila("Bidones en pr&eacute;stamo", `${totalBidones} bidones de 20 L, a devolver al t&eacute;rmino de la temporada`) : ""}
      ${bidPend && Number(bidPend) > 0 ? fila("Bidones pendientes", esc(bidPend)) : ""}
    </table>`)}
  ${tarjeta("Trazabilidad", `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${paso("Llegada al destino", esc(fechaHora(e.arrived_at)))}
      ${paso("Entrega y recepci&oacute;n", esc(fechaHora(e.gestionado_en)) + (gps ? ` &middot; GPS ${esc(gps)}` : ""), true)}
    </table>
    <div style="margin-top:8px;font-size:12px;color:${SUAVE};font-family:Arial,sans-serif;">Transporte: <b style="color:${TEXTO};">${TRANSPORTE}</b>${choferPat ? ` &middot; ${esc(choferPat)}` : ""}</div>`)}
  ${fotos.length ? tarjeta("Registro fotogr&aacute;fico", fotos.slice(0, 3).map((u) => `<a href="${esc(u)}" style="color:${ACENTO};font-size:13px;font-family:Arial,sans-serif;">Ver foto</a>`).join(" &middot; ")) : ""}
  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;line-height:1.6;font-family:Arial,sans-serif;">
    <b style="color:${TEXTO};">Aquatrisq es una empresa Quantrex.</b><br/>
    Comprobante autom&aacute;tico generado al cerrar la entrega. Para consultas, responde este correo.
  </td></tr>
</table></td></tr></table></body></html>`;

  let asunto = `Aquatrisq · Recepción pedido ${p.numero_guia}${docsTxt ? ` · ${docsTxt}` : ""} · ${empresa}`;
  if (prueba) asunto = `🧪 [PRUEBA] ${asunto}`;

  const res = await fetch(cfg.relay_url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token },
    body: JSON.stringify({ to, cc, reply_to: [cfg.reply_to || INFO], subject: asunto, html, attachments: adjuntos }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) throw new Error(`relay: ${out.error || res.status}`);

  if (!prueba) {
    await sb(`pedidos?id=eq.${pedidoId}`, { method: "PATCH", body: JSON.stringify({ recepcion_enviada_at: new Date().toISOString(), recepcion_estado: para.length ? "enviado" : "sin_correo", recepcion_error: null }) });
  }
  return { pedido_id: pedidoId, estado: prueba ? "prueba" : "enviado", to, cc, adjuntos: adjuntos.map((a) => a.filename), nombre, rut, gps, firma: !!firmaBytes || firmaEjemplo, cedible_paginas: cedibleInfo };
}

Deno.serve(async (req) => {
  let pedidoId = "";
  let prueba = false;
  try {
    const cfgs = await sb("aviso_factura_config?id=eq.1&select=*");
    const cfg = cfgs?.[0];
    if (!cfg) return Response.json({ ok: false, error: "sin configuración" }, { status: 500 });
    if ((req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    pedidoId = String(body.pedido_id || "");
    prueba = !!body.prueba;
    if (!pedidoId) return Response.json({ ok: false, error: "falta pedido_id" }, { status: 400 });
    const r = await procesar(pedidoId, cfg, prueba, !!body.reenviar);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("recepcion-guia error:", e);
    if (pedidoId && !prueba) await sb(`pedidos?id=eq.${pedidoId}`, { method: "PATCH", body: JSON.stringify({ recepcion_estado: "error", recepcion_error: String(e).slice(0, 500) }) }).catch(() => {});
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
