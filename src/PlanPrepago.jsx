// Planes prepago (dic 2026)
// - PlanFactura: la factura emitida del plan (N°, PDF). Ver / descargar, enviar o
//   reenviar al cliente, y cargarla si aún no está. La envía la función factura-plan.
// - PlanClienteFicha: en la ficha del cliente, el plan con su consumo, la factura y
//   los pedidos que descontaron del plan (historial).
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient.js";

const BUCKET = "documentos-facturas";
const CLP = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
const fechaTxt = (f) => {
  if (!f) return "";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
};
const fechaHoraTxt = (iso) => {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch { return iso; }
};
function sumarMeses(fecha, meses) {
  const [y, m, d] = String(fecha).slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + Number(meses), d));
  return dt.toISOString().slice(0, 10);
}
const PUEDE_GESTIONAR = ["admin", "operador", "gerencial"];

export function PlanFactura({ plan, cat, rol, clienteEmail, onActualizado }) {
  const [nro, setNro] = useState("");
  const [fecha, setFecha] = useState(plan.fecha_factura || "");
  const [monto, setMonto] = useState(plan.factura_monto || ((cat?.precio_unitario || 0) * (plan.unidades_compradas || 0)) || "");
  const [archivo, setArchivo] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState(null);
  const [cambiar, setCambiar] = useState(false);
  const puede = PUEDE_GESTIONAR.includes(rol);
  const tieneFactura = !!(plan.nro_factura && plan.factura_url);

  async function ver() {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(plan.factura_url, 120, { download: false });
    if (error || !data?.signedUrl) { setMsg({ ok: false, t: "No se pudo abrir la factura." }); return; }
    window.open(data.signedUrl, "_blank");
  }
  async function descargar() {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(plan.factura_url, 120, { download: `Factura_${plan.nro_factura}_Aquatrisq.pdf` });
    if (error || !data?.signedUrl) { setMsg({ ok: false, t: "No se pudo descargar la factura." }); return; }
    window.open(data.signedUrl, "_blank");
  }
  async function enviar(planId) {
    const destino = (clienteEmail || "").trim();
    let para = destino;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(destino)) {
      const p = window.prompt("El cliente no tiene un correo válido registrado. ¿A qué correo envío la factura?", "");
      if (!p) return false;
      para = p.trim();
    } else if (!window.confirm(`¿Enviar la factura N° ${plan.nro_factura || nro} a ${destino}?`)) return false;
    const { data, error } = await supabase.functions.invoke("factura-plan", { body: { plan_id: planId || plan.id, para } });
    if (error || !data?.ok) {
      let detalle = data?.error;
      if (!detalle && error?.context) { try { detalle = (await error.context.json())?.error; } catch { /* noop */ } }
      throw new Error(detalle || error?.message || "no se pudo enviar");
    }
    onActualizado?.({ factura_enviada_en: data.enviada_en, factura_enviada_a: [data.para] });
    setMsg({ ok: true, t: `Factura enviada a ${data.para}${data.cc?.length ? ` (copia a ${data.cc.join(", ")})` : ""}.` });
    return true;
  }
  async function onEnviar() {
    setTrabajando(true); setMsg(null);
    try { await enviar(); } catch (e) { setMsg({ ok: false, t: "No se pudo enviar: " + (e?.message || e) }); }
    finally { setTrabajando(false); }
  }
  async function guardar(conEnvio) {
    if (!nro.trim()) { setMsg({ ok: false, t: "Indica el N° de factura." }); return; }
    if (!archivo) { setMsg({ ok: false, t: "Adjunta el PDF de la factura." }); return; }
    if (!fecha) { setMsg({ ok: false, t: "Indica la fecha de emisión." }); return; }
    setTrabajando(true); setMsg(null);
    try {
      const path = `PLAN-${plan.id}-${Date.now()}.pdf`;
      const up = await supabase.storage.from(BUCKET).upload(path, archivo, { upsert: false, contentType: archivo.type || "application/pdf" });
      if (up.error) throw up.error;
      // El vencimiento se cuenta desde la fecha de emisión de la factura.
      const patch = {
        nro_factura: nro.trim(),
        fecha_factura: fecha,
        factura_monto: Number(monto) || null,
        factura_url: path,
        ...(cat?.vigencia_meses ? { fecha_vencimiento: sumarMeses(fecha, cat.vigencia_meses) } : {}),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("planes_contratados").update(patch).eq("id", plan.id);
      if (error) throw error;
      onActualizado?.(patch);
      setArchivo(null); setCambiar(false);
      setMsg({ ok: true, t: `Factura N° ${patch.nro_factura} guardada.` });
      if (conEnvio) {
        try { await enviar(plan.id); } catch (e) { setMsg({ ok: false, t: "Factura guardada, pero no se pudo enviar: " + (e?.message || e) }); }
      }
    } catch (e) {
      setMsg({ ok: false, t: "No se pudo guardar la factura: " + (e?.message || e) });
    } finally { setTrabajando(false); }
  }

  return (
    <div className="aq-plan-fact">
      {tieneFactura && !cambiar ? (
        <>
          <div className="aq-plan-fact-row">
            <span className="aq-plan-fact-ico" aria-hidden>📄</span>
            <div>
              <strong>Factura N° {plan.nro_factura}</strong>
              <span className="aq-plan-fact-sub">
                Emitida el {fechaTxt(plan.fecha_factura)}{plan.factura_monto ? ` · ${CLP(plan.factura_monto)}` : ""}
              </span>
              <span className="aq-plan-fact-sub">
                {plan.factura_enviada_en
                  ? `Enviada al cliente el ${fechaHoraTxt(plan.factura_enviada_en)}${plan.factura_enviada_a?.length ? " a " + plan.factura_enviada_a.join(", ") : ""}`
                  : "Aún no se envía al cliente"}
              </span>
            </div>
          </div>
          <div className="aq-plan-fact-acts">
            <button type="button" className="aq-btn-sec" onClick={ver}>Ver</button>
            <button type="button" className="aq-btn-sec" onClick={descargar}>Descargar</button>
            {puede && (
              <button type="button" className="aq-btn" disabled={trabajando} onClick={onEnviar}>
                {trabajando ? "Enviando…" : plan.factura_enviada_en ? "Reenviar al cliente" : "Enviar al cliente"}
              </button>
            )}
            {rol === "admin" && <button type="button" className="aq-link" onClick={() => { setCambiar(true); setNro(plan.nro_factura || ""); }}>Reemplazar</button>}
          </div>
        </>
      ) : (
        <>
          <div className="aq-plan-fact-row">
            <span className="aq-plan-fact-ico" aria-hidden>🧾</span>
            <div>
              <strong>{cambiar ? "Reemplazar factura del plan" : "Factura del plan pendiente"}</strong>
              <span className="aq-plan-fact-sub">
                {puede ? "Carga el N° y el PDF emitido en el SII. Al guardar se envía al cliente." : "Aún no se carga la factura del plan."}
              </span>
            </div>
          </div>
          {puede && (
            <div className="aq-plan-fact-form">
              <label>N° factura<input value={nro} onChange={(e) => setNro(e.target.value)} inputMode="numeric" placeholder="Ej: 327" /></label>
              <label>Fecha de emisión<input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
              <label>Monto total<input type="number" value={monto} onChange={(e) => setMonto(e.target.value)} /></label>
              <label className="aq-plan-fact-file">PDF de la factura<input type="file" accept="application/pdf" onChange={(e) => setArchivo(e.target.files?.[0] || null)} /></label>
              <div className="aq-plan-fact-acts">
                <button type="button" className="aq-btn" disabled={trabajando} onClick={() => guardar(true)}>{trabajando ? "Guardando…" : "Guardar y enviar al cliente"}</button>
                <button type="button" className="aq-btn-sec" disabled={trabajando} onClick={() => guardar(false)}>Solo guardar</button>
                {cambiar && <button type="button" className="aq-link" onClick={() => setCambiar(false)}>Cancelar</button>}
              </div>
            </div>
          )}
        </>
      )}
      {msg && <div className={"aq-result " + (msg.ok ? "ok" : "bad")} style={{ marginTop: 8 }}>{msg.t}</div>}
    </div>
  );
}

export function PlanClienteFicha({ clienteId, clienteEmail, rol }) {
  const [plan, setPlan] = useState(null);
  const [cat, setCat] = useState(null);
  const [peds, setPeds] = useState([]);
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargado(false); setPlan(null); setPeds([]);
      if (!clienteId) { setCargado(true); return; }
      const { data: pl } = await supabase.from("planes_contratados").select("*")
        .eq("cliente_id", clienteId).eq("tipo", "prepago").order("created_at", { ascending: false }).limit(1);
      const p = pl?.[0];
      if (!p) { if (vivo) setCargado(true); return; }
      const [c, pp] = await Promise.all([
        supabase.from("planes_catalogo").select("*").eq("codigo", p.plan_codigo).maybeSingle(),
        supabase.from("pedidos").select("id, numero_guia, plan_periodo, plan_unidades, fecha_min_entrega, created_at")
          .eq("plan_contratado_id", p.id).eq("consume_plan", true).order("created_at", { ascending: true }),
      ]);
      if (!vivo) return;
      setPlan(p); setCat(c.data || {}); setPeds(pp.data || []); setCargado(true);
    })();
    return () => { vivo = false; };
  }, [clienteId]);

  if (!cargado || !plan) return null;
  const nomMes = (per) => per ? new Date(String(per).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CL", { month: "long", year: "numeric" }) : "";
  return (
    <section className="aq-plan aq-plan-ficha">
      <div className="aq-plan-head">
        <span className="aq-plan-tag">Plan prepago · {plan.estado}</span>
        <strong>{cat?.nombre || plan.plan_codigo}</strong>
      </div>
      <div className="aq-plan-nums">
        <div><b>{plan.unidades_consumidas || 0} de {plan.unidades_compradas}</b><span>recargas consumidas</span></div>
        <div><b>{plan.unidades_saldo ?? 0}</b><span>recargas disponibles</span></div>
        <div><b>{fechaTxt(plan.fecha_vencimiento) || "—"}</b><span>vencimiento</span></div>
      </div>
      <PlanFactura plan={plan} cat={cat} rol={rol} clienteEmail={clienteEmail} onActualizado={(patch) => setPlan((x) => ({ ...x, ...patch }))} />
      {peds.length > 0 && (
        <div className="aq-plan-peds">
          <strong>Pedidos descontados del plan</strong>
          {peds.map((x) => (
            <div key={x.id} className="aq-plan-ped">
              <span>{x.numero_guia || "—"}</span>
              <span>{nomMes(x.plan_periodo)}</span>
              <span>{x.plan_unidades} recarga(s)</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
