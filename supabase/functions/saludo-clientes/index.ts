// supabase/functions/saludo-clientes/index.ts
// Saludo de fin de año a clientes de Aquatrisq (dic 2026). Lista en public.saludos_clientes.
// Un correo por persona, sin copias. Autorizado con x-aviso-token (aviso_factura_config).
//   {accion:"prueba", nombre?}         → solo a correo_prueba, con [PRUEBA] en el asunto
//   {accion:"enviar", confirmar:true}  → a los pendientes de la campaña; cada uno se envía una sola vez
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOGO = `${SUPABASE_URL}/functions/v1/logo-aquatrisq`;
const PORTADA = "https://aquatrisq-pedidos.vercel.app/saludos/navidad-aquatrisq.gif";
const CAMPANA = "navidad-2026";
const ASUNTO = "🎄 ¡Felices Fiestas! Un saludo de Aquatrisq";

async function sb(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${path.split("?")[0]} -> ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function html(nombre: string, prueba: boolean) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const p = (t: string) => `<p style="color:#3F4E63;font-size:15px;line-height:1.65;margin:0 0 12px;${F}">${t}</p>`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>:root{color-scheme:light;}</style></head>
<body style="margin:0;padding:0;background:#FFFFFF;${F}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
  <tr><td align="center" style="padding:4px 0 16px;"><img src="${LOGO}" width="80" height="100" alt="Aquatrisq" style="display:block;width:80px;height:100px;border:0;"></td></tr>
  <tr><td style="line-height:0;font-size:0;"><img src="${PORTADA}" width="600" height="270" alt="Furgón de Aquatrisq con bidones y árboles de Navidad" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:18px 18px 0 0;"></td></tr>
  <tr><td align="center" style="background:#FFFFFF;border:2px solid #4472C4;border-top:0;border-radius:0 0 18px 18px;padding:20px;">
    <div style="font-size:36px;font-weight:900;line-height:1.15;${F}"><span style="color:#E11D48;">&iexcl;Felices</span> <span style="color:#16A34A;">Fiestas!</span></div>
    <div style="color:#0EA5E9;font-size:20px;font-weight:800;margin-top:6px;${F}">y un 2027 lleno de buenos momentos</div>
  </td></tr>
  <tr><td style="padding:24px 6px 6px;">
    <p style="color:#3B3975;font-size:17px;font-weight:800;margin:0 0 10px;${F}">${nombre ? `Hola, ${esc(nombre)}:` : "Hola:"}</p>
    ${p("Este a&ntilde;o fuiste parte importante de Aquatrisq. Gracias por cada pedido, por la confianza y por recibirnos siempre con buena disposici&oacute;n.")}
    ${p("En 2027 queremos seguir llev&aacute;ndote agua purificada a tiempo y con la misma cercan&iacute;a de siempre.")}
  </td></tr>
  <tr><td align="center" bgcolor="#0EA5E9" style="background:#0EA5E9;background-image:linear-gradient(135deg,#4472C4 0%,#0EA5E9 100%);border-radius:18px;padding:24px;">
    <div style="font-size:32px;line-height:38px;">&#127876;&#128167;</div>
    <div style="color:#FFFFFF;font-size:20px;font-weight:900;margin-top:6px;line-height:1.35;${F}">Que tengas una muy feliz Navidad</div>
    <div style="color:#E0F2FE;font-size:15px;margin-top:6px;${F}">junto a todos los que quieres.</div>
  </td></tr>
  <tr><td style="padding:22px 6px 0;">
    <p style="color:#3F4E63;font-size:14px;margin:0 0 8px;${F}">Con cari&ntilde;o,</p>
    <div style="color:#3B3975;font-size:16px;font-weight:900;${F}">Equipo Aquatrisq</div>
  </td></tr>
  <tr><td align="center" style="padding-top:22px;color:#94A3B8;font-size:11px;line-height:1.6;${F}"><b style="color:#3B3975;">Aquatrisq es una empresa Quantrex.</b><br/>Despacho y distribuci&oacute;n de agua purificada.${prueba ? "<br/>Correo de prueba: no se ha enviado a clientes." : ""}</td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  try {
    const [cfg] = (await sb("aviso_factura_config?id=eq.1&select=*")) || [];
    if (!cfg?.trigger_token || (req.headers.get("x-aviso-token") || "") !== cfg.trigger_token) return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
    const b = await req.json().catch(() => ({}));
    const mandar = async (to: string, asunto: string, cuerpo: string) => {
      const r = await fetch(cfg.relay_url, { method: "POST", headers: { "Content-Type": "application/json", "x-relay-token": cfg.relay_token }, body: JSON.stringify({ to: [to], cc: [], reply_to: [cfg.reply_to], subject: asunto, html: cuerpo }) });
      const o = await r.json().catch(() => ({}));
      if (!r.ok || !o.ok) throw new Error(String(o.error || r.status));
    };
    if (b.accion === "prueba") {
      await mandar(cfg.correo_prueba, `[PRUEBA] ${ASUNTO}`, html(String(b.nombre || "César"), true));
      return Response.json({ ok: true, prueba: true, para: cfg.correo_prueba });
    }
    if (b.accion === "enviar" && b.confirmar === true) {
      const filas: any[] = (await sb(`saludos_clientes?campana=eq.${CAMPANA}&estado=eq.pendiente&select=*&order=id`)) || [];
      let enviados = 0;
      const errores: string[] = [];
      for (const f of filas) {
        // Toma la fila antes de enviar, para que nadie reciba dos correos.
        const t = await sb(`saludos_clientes?id=eq.${f.id}&estado=eq.pendiente`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ estado: "enviando" }) });
        if (!t?.length) continue;
        try {
          await mandar(f.email, ASUNTO, html(f.nombre, false));
          await sb(`saludos_clientes?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ estado: "enviado", enviado_en: new Date().toISOString(), error: null }) });
          enviados++;
        } catch (e) {
          await sb(`saludos_clientes?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ estado: "error", error: String(e) }) });
          errores.push(f.email);
        }
        await new Promise((r) => setTimeout(r, 600));
      }
      return Response.json({ ok: !errores.length, enviados, errores });
    }
    return Response.json({ ok: false, error: "acción no válida" }, { status: 400 });
  } catch (e) {
    console.error("saludo-clientes:", e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
