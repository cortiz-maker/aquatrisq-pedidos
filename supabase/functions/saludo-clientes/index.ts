// supabase/functions/saludo-clientes/index.ts
// Saludo de fin de año a clientes de Aquatrisq (dic 2026). Lista en public.saludos_clientes.
// Un correo por persona, sin copias. Autorizado con x-aviso-token (aviso_factura_config).
//   {accion:"prueba", nombre?}         → solo a correo_prueba, con [PRUEBA] en el asunto
//   {accion:"enviar", confirmar:true}  → a los pendientes de la campaña; cada uno se envía una sola vez
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const IMG = "https://aquatrisq-pedidos.vercel.app/saludos";
const ARBOL = `${IMG}/arbol/index.html`;
const CAMPANA = "navidad-2026";
const ASUNTO = "🎄 ¡Feliz Navidad! Te dejamos un árbol para armar";

async function sb(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${path.split("?")[0]} -> ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function html(nombre: string, prueba: boolean) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const p = (t: string) => `<p style="color:#23406B;font-size:16px;line-height:1.65;margin:0 0 14px;${F}">${t}</p>`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><style>:root{color-scheme:light;supported-color-schemes:light;}</style></head>
<body style="margin:0;padding:0;background:#FFFFFF;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 10px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
  <tr><td style="line-height:0;font-size:0;"><a href="${ARBOL}" style="text-decoration:none;"><img src="${IMG}/navidad-arbol.gif" width="560" height="672" alt="Feliz Navidad: un &aacute;rbol de gotas de agua que sale de un bid&oacute;n Aquatrisq" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:20px;"></a></td></tr>
  <tr><td align="center" style="padding:20px 10px 4px;"><a href="${ARBOL}" style="display:inline-block;background:#E11D48;color:#FFFFFF;font-size:17px;font-weight:700;text-decoration:none;padding:15px 28px;border-radius:99px;${F}">&#128167; Arma tu &aacute;rbol gota a gota</a></td></tr>
  <tr><td align="center" style="padding:22px 18px 8px;">
    <p style="color:#16A34A;font-size:21px;font-weight:700;margin:0 0 12px;${F}">${nombre ? `Hola, ${esc(nombre)}:` : "Hola:"}</p>
    ${p("Este a&ntilde;o lo armamos igual que este &aacute;rbol: gota a gota, y contigo. Gracias por la confianza y por recibirnos siempre.")}
    ${p("Que esta Navidad te encuentre cerca de quienes m&aacute;s quieres, y que el 2027 te traiga salud y muchas alegr&iacute;as.")}
    <p style="color:#23406B;font-size:15px;margin:18px 0 2px;${F}">Un abrazo grande,</p>
    <p style="color:#3B3975;font-size:19px;font-weight:700;margin:0;${F}">Tu equipo de Aquatrisq</p>
  </td></tr>
  <tr><td align="center" style="padding:18px 20px 10px;color:#7B8794;font-size:11px;line-height:1.6;${F}">Aquatrisq es una empresa Quantrex${prueba ? "<br/>Correo de prueba: no se ha enviado a clientes." : ""}</td></tr>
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
