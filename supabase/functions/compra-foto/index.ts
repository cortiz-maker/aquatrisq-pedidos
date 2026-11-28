// supabase/functions/compra-foto/index.ts
//
// Compras por foto desde el atajo de iPhone "Compra Aquatrisq" (nov-2026, César).
// El usuario saca foto a la boleta o factura y la comparte al atajo, con un texto opcional
// ("recargas Fine ruta Ítalo") y, si quiere, el estado de pago elegido en el menú.
// Si el servidor tiene ANTHROPIC_API_KEY, la IA lee proveedor, fecha, total, documento e
// ítems; si no, la compra queda creada solo con la foto. En ambos casos entra al menú
// Compras como "por revisar" cuando falta algo, para completarla desde la app.
// No se envía nada a DispatchTrack.
//
// POST { imagenes: ["data:image/...;base64,..." | base64], texto?: string, pago?: "pagado_efectivo" | "pagado_transferencia" | "pagado_tarjeta" | "pendiente" }
// Cabecera x-aq-atajo = clave personal (tabla aq_atajos), creada desde el menú Compras.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const AK = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODELO = Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-4-5";
const H = { apikey: SRK, Authorization: `Bearer ${SRK}` };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-aq-atajo, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const AGUA = ["recarga_20", "recarga_1012", "bidon_nuevo_20", "bidon_nuevo_12"];
const ETQ: Record<string, string> = { recarga_20: "Recarga 20 L", recarga_1012: "Recarga 10/12 L", bidon_nuevo_20: "Bidón nuevo 20 L", bidon_nuevo_12: "Bidón nuevo 12 L" };
const PAGO: Record<string, [string, string | null]> = {
  pagado_efectivo: ["pagado", "efectivo_ruta"], pagado_transferencia: ["pagado", "transferencia"],
  pagado_tarjeta: ["pagado", "tarjeta"], pendiente: ["pendiente", null],
};

async function sb(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...H, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Supabase ${init.method || "GET"} ${path.slice(0, 80)} -> ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const limpio = (v: unknown) => { const s = String(v ?? "").trim(); return s && !/^(null|n\/a|ninguno|-)$/i.test(s) ? s : ""; };
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

async function usuarioDeAtajo(req: Request) {
  const clave = (req.headers.get("x-aq-atajo") || "").trim();
  if (!/^[0-9a-f]{48}$/i.test(clave)) return null;
  const a = (await sb(`aq_atajos?clave=eq.${clave}&activo=eq.true&select=perfil_id`))?.[0];
  if (!a) return null;
  const p = (await sb(`perfiles?id=eq.${a.perfil_id}&select=id,nombre,rol,activo,chofer_nombre`))?.[0];
  if (!p || p.activo === false || !["admin", "operador", "gerencial", "distribuidor"].includes(p.rol)) return null;
  await sb(`aq_atajos?clave=eq.${clave}`, { method: "PATCH", body: JSON.stringify({ ultimo_uso: new Date().toISOString() }) }).catch(() => {});
  return { id: p.id, nombre: p.chofer_nombre || p.nombre || "Atajo" };
}

function aImagen(dataUrl: string) {
  const txt = String(dataUrl || "").trim();
  const m = /^data:(image\/[a-zA-Z+.-]+);base64,(.*)$/s.exec(txt) || (/^[A-Za-z0-9+/=\s]{100,}$/.test(txt) ? [txt, txt.startsWith("iVBOR") ? "image/png" : "image/jpeg", txt] : null);
  if (!m) return null;
  const data = m[2].replace(/\s+/g, "");
  const tipo = m[1] === "image/jpg" ? "image/jpeg" : m[1];
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(tipo)) return null;
  return { type: "image", source: { type: "base64", media_type: tipo, data } };
}

function prompt(provs: string[], texto: string) {
  return `Eres el asistente administrativo de Aquatrisq, distribuidora de agua purificada en bidones en Santiago de Chile.
La imagen es una boleta o factura de una COMPRA hecha por Aquatrisq (a un proveedor de agua, una ferretería, combustible, insumos, etc.).
Proveedores ya registrados: ${provs.join(", ") || "(ninguno)"}.
${texto ? `Aclaración de quien envió la foto: "${texto}" (manda sobre lo que se vea).\n` : ""}
Extrae SOLO lo que se ve; si algo no aparece usa null.
- es_documento: false si la imagen no es una boleta/factura/comprobante de compra.
- proveedor: razón social o nombre del local. Si corresponde a uno de los registrados, escríbelo EXACTAMENTE como en la lista.
- rut_proveedor, fecha (AAAA-MM-DD), documento_tipo ("boleta" o "factura"), documento_numero (folio).
- total: total pagado en pesos, entero sin puntos.
- items: lista de {descripcion, cantidad, precio_unit} (precio unitario con IVA, entero). Para agua usa códigos: si es recarga de 20 litros agrega "codigo":"recarga_20"; de 10 o 12 litros "recarga_1012"; bidón nuevo/envase de 20 L "bidon_nuevo_20"; de 12 L "bidon_nuevo_12".
- pagado: true si el documento muestra que se pagó (boleta, "pagado", voucher); false si es a crédito; null si no se sabe.
Responde SOLO con JSON: {"es_documento":true,"proveedor":null,"rut_proveedor":null,"fecha":null,"documento_tipo":null,"documento_numero":null,"total":null,"items":[],"pagado":null}`;
}
async function leer(imgs: any[], txt: string) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": AK, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO, max_tokens: 1200, messages: [{ role: "user", content: [...imgs, { type: "text", text: txt }] }] }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const texto = ((await r.json()).content || []).map((c: any) => c.text || "").join("");
  const m = texto.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("respuesta sin JSON");
  return JSON.parse(m[0]);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method !== "POST") return json({ ok: false, mensaje: "✖ Método no permitido." }, 405);
    const u = await usuarioDeAtajo(req);
    if (!u) return json({ ok: false, mensaje: "✖ Clave no válida o desactivada. Genérala de nuevo en Compras." }, 401);
    const body = await req.json().catch(() => ({}));
    const crudo = body.imagenes ?? body.imagen;
    const imgs = (Array.isArray(crudo) ? crudo : crudo ? [crudo] : []).slice(0, 3).map(aImagen).filter(Boolean) as any[];
    if (!imgs.length) return json({ ok: false, mensaje: "✖ No llegó ninguna foto." }, 400);
    const texto = String(body.texto || "").trim().slice(0, 300);
    const pagoElegido = PAGO[String(body.pago || "").trim()] || null;

    const provs: any[] = (await sb("proveedores?select=id,nombre,rut,tipo_items,clasificacion,activo")) || [];
    let l: any = {};
    let leido = false;
    if (AK) {
      try { l = await leer(imgs, prompt(provs.filter((p) => p.activo).map((p) => p.nombre), texto)); leido = true; }
      catch (e) { console.error("compra-foto lectura:", e); }
    }
    if (leido && l.es_documento === false && !texto) return json({ ok: false, mensaje: "✖ La foto no parece una boleta o factura. Reenvíala con una aclaración si igual es una compra." }, 422);

    // Proveedor: por RUT, luego por nombre; si no existe, se inscribe (ítems libres, por clasificar).
    const rut = norm(l.rut_proveedor);
    const nom = limpio(l.proveedor);
    let prov = (rut && provs.find((p) => norm(p.rut) === rut)) || (nom && provs.find((p) => norm(p.nombre) === norm(nom)))
      || (nom && provs.find((p) => norm(nom).includes(norm(p.nombre)) && norm(p.nombre).length >= 4)) || null;
    if (!prov && nom) {
      prov = (await sb("proveedores", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ nombre: nom, rut: limpio(l.rut_proveedor) || null, tipo_items: "libre", creado_por: `${u.nombre} (atajo)` }) }))?.[0] || null;
    }

    // Foto al bucket privado.
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(l.fecha || "") ? l.fecha : hoyCL();
    const im = imgs[0];
    const ext = im.source.media_type.split("/")[1].replace("jpeg", "jpg");
    const ruta = `${fecha.slice(0, 7)}/atajo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const bin = Uint8Array.from(atob(im.source.data), (c) => c.charCodeAt(0));
    const up = await fetch(`${SUPABASE_URL}/storage/v1/object/respaldos-compras/${ruta}`, { method: "POST", headers: { ...H, "Content-Type": im.source.media_type }, body: bin });

    // Ítems: agua con precio general vigente si el proveedor es de agua; si no, lo leído.
    let items = (Array.isArray(l.items) ? l.items : []).map((it: any) => ({
      codigo: AGUA.includes(it.codigo) ? it.codigo : null,
      descripcion: limpio(it.descripcion) || (AGUA.includes(it.codigo) ? ETQ[it.codigo] : "Ítem"),
      cantidad: Number(it.cantidad) > 0 ? Number(it.cantidad) : 1,
      precio_unit: Math.max(0, Math.round(Number(String(it.precio_unit ?? "").replace(/[^\d.]/g, "")) || 0)),
    }));
    if (prov?.tipo_items === "agua") {
      const pr = (await sb("precios_proveedor?proveedor=eq.*&select=*&order=vigente_desde.desc,id.desc&limit=1"))?.[0] || {};
      items = items.filter((it: any) => it.codigo).map((it: any) => ({ ...it, descripcion: ETQ[it.codigo], precio_unit: Number(pr[it.codigo]) || it.precio_unit }));
    } else {
      items = items.map((it: any) => ({ ...it, codigo: null }));
    }
    const sumItems = items.reduce((s: number, it: any) => s + Math.round(it.cantidad * it.precio_unit), 0);
    const totalLeido = Number(String(l.total ?? "").replace(/[^\d]/g, "")) || 0;
    const total = prov?.tipo_items === "agua" && sumItems ? sumItems : (totalLeido || sumItems);
    if (!items.length && total) items = [{ codigo: null, descripcion: texto || "Compra (ver foto)", cantidad: 1, precio_unit: total }];

    const [estado_pago, medio_pago] = pagoElegido || (l.pagado === true ? ["pagado", null] : ["pendiente", null]);
    const faltan: string[] = [];
    if (!prov) faltan.push("proveedor");
    if (!total) faltan.push("total");
    if (!items.length) faltan.push("ítems");
    if (!pagoElegido) faltan.push("confirmar pago");
    if (estado_pago === "pagado" && !medio_pago) faltan.push("medio de pago");

    const compra = (await sb("compras", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      fecha, proveedor_id: prov?.id || null, proveedor_nombre: prov?.nombre || nom || "Por identificar (ver foto)",
      clasificacion: prov?.clasificacion || null, comprador: u.nombre, registrado_por: `${u.nombre} (atajo)`, user_id: u.id,
      total, estado_pago, medio_pago, fecha_pago: estado_pago === "pagado" ? fecha : null,
      documento_tipo: ["boleta", "factura"].includes(l.documento_tipo) ? l.documento_tipo : null,
      documento_numero: limpio(l.documento_numero) || null, respaldo_path: up.ok ? ruta : null,
      origen: "atajo", nota: texto || null, por_revisar: faltan.length > 0, lectura: leido ? { ...l, faltan } : { sin_ia: true, faltan },
    }) }))?.[0];
    if (items.length) await sb("compra_items", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(items.map((it: any) => ({ ...it, compra_id: compra.id }))) });

    const mensaje = [
      `${faltan.length ? "⚠" : "✔"} Compra ${compra.numero}: ${compra.proveedor_nombre} ${total ? clp(total) : "(total por revisar)"}`,
      estado_pago === "pagado" ? "Pagada" : "Pendiente de pago",
      ...(faltan.length ? [`Por revisar en Compras: ${faltan.join(", ")}`] : []),
    ].join("\n");
    return json({ ok: true, numero: compra.numero, total, por_revisar: faltan.length > 0, mensaje });
  } catch (e) {
    console.error("compra-foto:", e);
    return json({ ok: false, mensaje: "✖ Error al registrar la compra. Guarda la foto y reintenta más tarde." }, 500);
  }
});
