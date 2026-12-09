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

// Contrato con las condiciones del plan: se envía al contratar y se puede reenviar.
async function enviarCondiciones(planId, para) {
  const { data, error } = await supabase.functions.invoke("factura-plan", { body: { plan_id: planId, accion: "condiciones", ...(para ? { para } : {}) } });
  if (error || !data?.ok) {
    let detalle = data?.error;
    if (!detalle && error?.context) { try { detalle = (await error.context.json())?.error; } catch { /* noop */ } }
    throw new Error(detalle || error?.message || "no se pudo enviar");
  }
  return data;
}

export function PlanContrato({ plan, rol, clienteEmail, onActualizado }) {
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState(null);
  const puede = PUEDE_GESTIONAR.includes(rol);
  async function enviar() {
    let para = (clienteEmail || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(para)) {
      const p = window.prompt("El cliente no tiene un correo válido registrado. ¿A qué correo envío el contrato del plan?", "");
      if (!p) return;
      para = p.trim();
    } else if (!window.confirm(`¿Enviar el contrato con las condiciones del plan a ${para}?`)) return;
    setTrabajando(true); setMsg(null);
    try {
      const d = await enviarCondiciones(plan.id, para);
      onActualizado?.({ condiciones_enviadas_en: d.enviada_en, condiciones_enviadas_a: [d.para] });
      setMsg({ ok: true, t: `Contrato enviado a ${d.para}.` });
    } catch (e) { setMsg({ ok: false, t: "No se pudo enviar el contrato: " + (e?.message || e) }); }
    finally { setTrabajando(false); }
  }
  return (
    <div className="aq-plan-fact">
      <div className="aq-plan-fact-row">
        <span className="aq-plan-fact-ico" aria-hidden>📋</span>
        <div>
          <strong>Contrato y condiciones del plan</strong>
          <span className="aq-plan-fact-sub">
            {plan.condiciones_enviadas_en
              ? `Enviado al cliente el ${fechaHoraTxt(plan.condiciones_enviadas_en)}${plan.condiciones_enviadas_a?.length ? " a " + plan.condiciones_enviadas_a.join(", ") : ""}`
              : "Aún no se envía al cliente"}
          </span>
        </div>
      </div>
      {puede && (
        <div className="aq-plan-fact-acts">
          <button type="button" className={plan.condiciones_enviadas_en ? "aq-btn-sec" : "aq-btn"} disabled={trabajando} onClick={enviar}>
            {trabajando ? "Enviando…" : plan.condiciones_enviadas_en ? "Reenviar contrato" : "Enviar contrato al cliente"}
          </button>
        </div>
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
      <PlanContrato plan={plan} rol={rol} clienteEmail={clienteEmail} onActualizado={(patch) => setPlan((x) => ({ ...x, ...patch }))} />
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

// ── Sección "Planes" (dic 2026) ─────────────────────────────────────────
// Lugar único para contratar un plan a un cliente (buscar cliente → elegir plan →
// fecha de la factura), ver todos los planes con su consumo y gestionar su factura.
// El consumo se hace desde Nuevo pedido, marcando "Descontar este pedido del plan".
const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const rutNorm = (r) => String(r || "").replace(/[^0-9kK]/g, "").toUpperCase();

export default function Planes({ rol }) {
  const [catalogo, setCatalogo] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [usoMes, setUsoMes] = useState({});
  const [filtro, setFiltro] = useState("vigentes");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [contratando, setContratando] = useState(false);
  const [avisoAlta, setAvisoAlta] = useState("");
  const puedeContratar = rol === "admin" || rol === "operador";

  async function cargar() {
    setCargando(true); setError("");
    try {
      const periodo = hoyCL().slice(0, 7) + "-01";
      const [cat, pl, pp] = await Promise.all([
        supabase.from("planes_catalogo").select("*").eq("tipo", "prepago").eq("activo", true).order("vigencia_meses"),
        supabase.from("planes_contratados").select("*, clientes(id, nombre, rut, email)").eq("tipo", "prepago").order("created_at", { ascending: false }),
        supabase.from("pedidos").select("plan_contratado_id, plan_unidades").eq("consume_plan", true).eq("plan_periodo", periodo),
      ]);
      if (cat.error) throw cat.error;
      if (pl.error) throw pl.error;
      setCatalogo(cat.data || []);
      setPlanes(pl.data || []);
      const u = {};
      (pp.data || []).forEach((x) => {
        const k = x.plan_contratado_id;
        u[k] = u[k] || { unidades: 0, pedidos: 0 };
        u[k].unidades += Number(x.plan_unidades) || 0; u[k].pedidos += 1;
      });
      setUsoMes(u);
    } catch (e) {
      setError("No se pudieron cargar los planes: " + (e?.message || e));
    } finally { setCargando(false); }
  }
  useEffect(() => { cargar(); }, []);

  const catPorCod = Object.fromEntries(catalogo.map((c) => [c.codigo, c]));
  const hoy = hoyCL();
  const estadoDe = (p) => (p.fecha_vencimiento && p.fecha_vencimiento < hoy && p.estado === "activo") ? "vencido" : p.estado;
  const visibles = planes.filter((p) => filtro === "todos" || ["activo", "agotado"].includes(estadoDe(p)));
  const nomMes = new Date(hoy + "T12:00:00").toLocaleDateString("es-CL", { month: "long" });

  return (
    <section className="aq-card aq-planes">
      <div className="aq-row-head">
        <h2>Planes prepago</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="aq-btn-sec" onClick={cargar} disabled={cargando}>{cargando ? "Cargando…" : "↻ Actualizar"}</button>
          {puedeContratar && !contratando && <button className="aq-btn" onClick={() => setContratando(true)}>+ Contratar plan</button>}
        </div>
      </div>

      {/* Planes ofrecidos y sus condiciones */}
      <div className="aq-planes-cat">
        {catalogo.map((c) => (
          <div key={c.codigo} className="aq-planes-cat-it">
            <strong>{c.nombre}</strong>
            <span>{c.unidades_totales} recargas · {CLP(c.precio_unitario)} c/u · total {CLP((c.precio_unitario || 0) * (c.unidades_totales || 0))}</span>
            <span>Hasta {c.max_unidades_mes}/mes en {c.max_pedidos_mes} pedidos · mín. {c.min_unidades_pedido} por pedido · excedente {CLP(c.precio_excedente)}</span>
          </div>
        ))}
      </div>
      <p className="aq-mini" style={{ color: "#5b7490", margin: "6px 0 12px" }}>
        Solo válido con factura y pago al día · vence a los meses del plan desde la fecha de la factura · las recargas no usadas vencen con el plan · no se renueva solo · un plan activo por RUT.
      </p>

      {contratando && (
        <ContratarPlan catalogo={catalogo} planes={planes}
          onCancelar={() => setContratando(false)}
          onCreado={async (id, aviso) => { setContratando(false); setAvisoAlta(aviso || "Plan contratado."); await cargar(); setAbierto(id); }} />
      )}

      {error && <div className="aq-result bad">{error}</div>}
      {avisoAlta && <div className={"aq-result " + (/no se pudo|no tiene correo/i.test(avisoAlta) ? "bad" : "ok")}>{avisoAlta}</div>}

      <div className="aq-planes-filtro">
        <button className={filtro === "vigentes" ? "on" : ""} onClick={() => setFiltro("vigentes")}>Vigentes</button>
        <button className={filtro === "todos" ? "on" : ""} onClick={() => setFiltro("todos")}>Todos</button>
      </div>

      {!cargando && visibles.length === 0 && <p className="aq-muted">No hay planes {filtro === "vigentes" ? "vigentes" : "registrados"}.</p>}

      {visibles.map((p) => {
        const cat = catPorCod[p.plan_codigo] || {};
        const u = usoMes[p.id] || { unidades: 0, pedidos: 0 };
        const prog = p.modalidad === "programado";
        const est = estadoDe(p);
        const ab = abierto === p.id;
        return (
          <div key={p.id} className={"aq-planes-it" + (ab ? " open" : "")}>
            <button className="aq-planes-it-head" onClick={() => setAbierto(ab ? null : p.id)}>
              <div>
                <strong>{(p.clientes?.nombre || "Cliente").split("/")[0].trim()}</strong>
                <span>{prog ? `Programado · ${p.recargas_entrega} recargas × ${p.entregas_mes} entrega(s)/mes · ${p.meses} meses · ${CLP(p.precio_unitario)} c/u` : (cat.nombre || p.plan_codigo)}{p.clientes?.rut ? ` · RUT ${p.clientes.rut}` : ""}</span>
              </div>
              <div className="aq-planes-it-nums">
                {!prog && <span><b>{p.unidades_consumidas || 0}/{p.unidades_compradas}</b> consumidas</span>}
                {!prog && <span><b>{u.unidades}/{cat.max_unidades_mes ?? 4}</b> en {nomMes}</span>}
                {prog && p.fecha_inicio && <span>{fechaTxt(p.fecha_inicio)} → {fechaTxt(p.fecha_termino)}</span>}
                <span className={"aq-planes-est " + est}>{est === "pendiente_pago" ? "pendiente de pago" : est}</span>
                {!prog && (
                <span className={"aq-planes-fac " + (p.condiciones_enviadas_en ? "ok" : "pend")}>
                  {p.condiciones_enviadas_en ? "Contrato enviado" : "Contrato sin enviar"}
                </span>
                )}
                {prog && <span className={"aq-planes-fac " + (p.cobro_cobrado ? "ok" : "pend")}>{p.cobro_cobrado ? "Pagado" : "Sin pago"}</span>}
                <span className={"aq-planes-fac " + (p.factura_url ? (p.factura_enviada_en ? "ok" : "warn") : "pend")}>
                  {p.factura_url ? (p.factura_enviada_en ? `Factura ${p.nro_factura} enviada` : `Factura ${p.nro_factura} sin enviar`) : "Factura pendiente"}
                </span>
              </div>
            </button>
            {ab && (
              <div className="aq-planes-it-body">
                {prog ? (
                  <p className="aq-mini" style={{ margin: "0 0 8px", color: "#5b7490" }}>
                    Total {CLP(p.factura_monto)} · {p.unidades_compradas} recargas. Se activa solo cuando la factura queda Pagada en Cobranzas: ahí se arma el calendario, se crean las entregas en la app y en DispatchTrack, y el cliente recibe sus fechas.
                    {p.observacion ? ` · ${p.observacion}` : ""}
                  </p>
                ) : (
                <>
                <p className="aq-mini" style={{ margin: "0 0 8px", color: "#5b7490" }}>
                  Desde {fechaTxt(p.fecha_factura)} hasta {fechaTxt(p.fecha_vencimiento)} · {u.pedidos} de {cat.max_pedidos_mes ?? 2} pedidos en {nomMes}
                  {p.observacion ? ` · ${p.observacion}` : ""}
                </p>
                <PlanContrato plan={p} rol={rol} clienteEmail={p.clientes?.email}
                  onActualizado={(patch) => setPlanes((xs) => xs.map((x) => (x.id === p.id ? { ...x, ...patch } : x)))} />
                </>
                )}
                <PlanFactura plan={p} cat={cat} rol={rol} clienteEmail={p.clientes?.email}
                  onActualizado={(patch) => setPlanes((xs) => xs.map((x) => (x.id === p.id ? { ...x, ...patch } : x)))} />
                {prog ? <CalendarioPlan plan={p} /> : <PedidosDelPlan planId={p.id} />}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function CalendarioPlan({ plan }) {
  const [ents, setEnts] = useState(null);
  const [msg, setMsg] = useState(null);
  const [trab, setTrab] = useState(false);
  useEffect(() => {
    supabase.from("plan_entregas").select("id, n, fecha, cantidad, estado, pedidos(numero_guia, dt_dispatch_id)")
      .eq("plan_id", plan.id).order("n").then(({ data }) => setEnts(data || []));
  }, [plan.id, plan.calendario_generado_en]);
  async function vistaPrevia() {
    setTrab(true); setMsg(null);
    try {
      const { data, error } = await supabase.functions.invoke("plan-programado", { body: { accion: "activar", plan_id: plan.id, prueba: true } });
      if (error || !data?.ok) {
        let det = data?.error;
        if (!det && error?.context) { try { det = (await error.context.json())?.error; } catch { /* noop */ } }
        throw new Error(det || error?.message || "error");
      }
      setMsg({ ok: true, t: `Vista previa enviada a tu correo: ${data.fechas.length} entregas, del ${fechaTxt(data.fechas[0].fecha)} al ${fechaTxt(data.fechas[data.fechas.length - 1].fecha)} (si se pagara hoy).` });
    } catch (e) { setMsg({ ok: false, t: "No se pudo generar la vista previa: " + (e?.message || e) }); }
    finally { setTrab(false); }
  }
  if (!ents) return null;
  const est = { programada: "Programada", enviada_dt: "En DispatchTrack", error_dt: "⚠ Falta en DispatchTrack", entregada: "Entregada", reprogramada: "Reprogramada", anulada: "Anulada" };
  return (
    <div className="aq-plan-peds">
      <strong>Calendario de entregas</strong>
      {!ents.length ? (
        <>
          <p className="aq-muted" style={{ margin: "6px 0" }}>Aún no hay calendario: se arma al confirmar el pago de la factura del plan.</p>
          <button type="button" className="aq-btn-sec" disabled={trab} onClick={vistaPrevia}>{trab ? "Generando…" : "Vista previa del calendario (a mi correo)"}</button>
        </>
      ) : ents.map((x) => (
        <div key={x.id} className="aq-plan-ped">
          <span>{x.n}. {new Date(x.fecha + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</span>
          <span>{x.pedidos?.numero_guia || "—"}</span>
          <span>{x.cantidad} recarga(s) · {est[x.estado] || x.estado}</span>
        </div>
      ))}
      {msg && <div className={"aq-result " + (msg.ok ? "ok" : "bad")}>{msg.t}</div>}
    </div>
  );
}

function PedidosDelPlan({ planId }) {
  const [peds, setPeds] = useState(null);
  useEffect(() => {
    supabase.from("pedidos").select("id, numero_guia, plan_periodo, plan_unidades, created_at")
      .eq("plan_contratado_id", planId).eq("consume_plan", true).order("created_at", { ascending: true })
      .then(({ data }) => setPeds(data || []));
  }, [planId]);
  if (!peds) return null;
  if (!peds.length) return <p className="aq-muted" style={{ marginTop: 8 }}>Aún no hay pedidos descontados del plan.</p>;
  const mes = (per) => per ? new Date(String(per).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CL", { month: "long", year: "numeric" }) : "";
  return (
    <div className="aq-plan-peds">
      <strong>Pedidos descontados del plan</strong>
      {peds.map((x) => (
        <div key={x.id} className="aq-plan-ped"><span>{x.numero_guia || "—"}</span><span>{mes(x.plan_periodo)}</span><span>{x.plan_unidades} recarga(s)</span></div>
      ))}
    </div>
  );
}

function ContratarPlan({ catalogo, planes, onCancelar, onCreado }) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState([]);
  const [cliente, setCliente] = useState(null);
  const [codigo, setCodigo] = useState("PP6");
  const [fecha, setFecha] = useState(hoyCL());
  const [obs, setObs] = useState("");
  const [enviarContrato, setEnviarContrato] = useState(true);
  // Plan programado (a medida): fechas rígidas según la ruta de la comuna; se activa con el pago.
  const [modalidad, setModalidad] = useState("a_pedido");
  const [entMes, setEntMes] = useState(4);
  const [recEnt, setRecEnt] = useState(4);
  const [meses, setMeses] = useState(6);
  const [precio, setPrecio] = useState(2400);
  const [doms, setDoms] = useState([]);
  const [domId, setDomId] = useState("");
  const [ruta, setRuta] = useState(null);
  useEffect(() => {
    setDoms([]); setDomId(""); setRuta(null);
    if (!cliente) return;
    supabase.from("domicilios").select("id, direccion, comuna, es_principal").eq("cliente_id", cliente.id).eq("activo", true)
      .order("es_principal", { ascending: false }).then(({ data }) => { setDoms(data || []); if (data?.[0]) setDomId(data[0].id); });
  }, [cliente]);
  useEffect(() => {
    const d = doms.find((x) => x.id === domId);
    if (!d) { setRuta(null); return; }
    supabase.from("rutas_reparto").select("comuna, dia_semana, modo").eq("comuna", d.comuna || "").maybeSingle().then(({ data }) => setRuta(data || { comuna: d.comuna, modo: null }));
  }, [domId, doms]);
  const totalProg = (Number(entMes) || 0) * (Number(recEnt) || 0) * (Number(meses) || 0) * (Number(precio) || 0);
  const unidadesProg = (Number(entMes) || 0) * (Number(recEnt) || 0) * (Number(meses) || 0);
  const DIAS = ["", "lunes", "martes", "miércoles", "jueves", "viernes"];
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2 || cliente) { setResultados([]); return; }
    const h = setTimeout(async () => {
      const esc = t.replace(/[%,()]/g, " ");
      const { data } = await supabase.from("clientes").select("id, nombre, rut, email, activo, lista_negra, bloqueado")
        .or(`nombre.ilike.%${esc}%,rut.ilike.%${esc}%`).limit(12);
      setResultados((data || []).filter((c) => c.activo !== false));
    }, 250);
    return () => clearTimeout(h);
  }, [q, cliente]);

  const cat = catalogo.find((c) => c.codigo === codigo) || {};
  const emailOkCli = !!cliente && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(cliente.email || "").trim());
  const vence = cat.vigencia_meses ? sumarMeses(fecha, cat.vigencia_meses) : null;
  const total = (cat.precio_unitario || 0) * (cat.unidades_totales || 0);

  async function contratar() {
    setMsg("");
    if (!cliente) { setMsg("Elige el cliente."); return; }
    if (cliente.lista_negra || cliente.bloqueado) { setMsg("El cliente está bloqueado o en lista negra."); return; }
    if (!cliente.rut) { setMsg("El plan es solo válido con factura: registra el RUT del cliente en su ficha antes de contratar."); return; }
    // Un plan activo por RUT
    const rut = rutNorm(cliente.rut);
    const choque = planes.find((p) => ["activo"].includes(p.estado) && (p.cliente_id === cliente.id || (rut && rutNorm(p.clientes?.rut) === rut)));
    if (choque) { setMsg(`Este RUT ya tiene un plan activo (${choque.plan_codigo}, ${(choque.clientes?.nombre || "").split("/")[0].trim()}). Un plan activo por RUT.`); return; }
    if (modalidad === "programado") {
      if (!domId) { setMsg("El cliente no tiene domicilio activo."); return; }
      if (!ruta?.dia_semana || ruta.modo !== "calendario") { setMsg(`La comuna ${ruta?.comuna || "(sin comuna)"} no tiene día de ruta en el calendario: corrige la comuna del domicilio o asígnale un día.`); return; }
      if (!(unidadesProg > 0) || !(Number(precio) > 0)) { setMsg("Revisa recargas, entregas, meses y precio."); return; }
      setGuardando(true);
      try {
        const { data, error } = await supabase.from("planes_contratados").insert({
          cliente_id: cliente.id, plan_codigo: "PROG", tipo: "prepago", estado: "pendiente_pago", modalidad: "programado",
          entregas_mes: Number(entMes), recargas_entrega: Number(recEnt), meses: Number(meses), precio_unitario: Number(precio),
          domicilio_id: domId, unidades_compradas: unidadesProg, unidades_consumidas: 0, factura_monto: totalProg,
          observacion: obs.trim() || null,
        }).select("id").single();
        if (error) throw error;
        onCreado(data.id, "Plan programado creado (pendiente de pago). Carga la factura en el plan para enviarla; con el pago confirmado en Cobranzas se arma el calendario y el cliente recibe sus fechas.");
      } catch (e) { setMsg("No se pudo crear el plan: " + (e?.message || e)); }
      finally { setGuardando(false); }
      return;
    }
    setGuardando(true);
    try {
      const { data, error } = await supabase.from("planes_contratados").insert({
        cliente_id: cliente.id, plan_codigo: codigo, tipo: "prepago", estado: "activo",
        fecha_factura: fecha, fecha_vencimiento: vence,
        unidades_compradas: cat.unidades_totales, unidades_consumidas: 0,
        factura_monto: total || null, observacion: obs.trim() || null,
      }).select("id").single();
      if (error) throw error;
      // Contrato con las condiciones del plan al cliente, desde el primer minuto.
      let aviso = "";
      if (enviarContrato && emailOkCli) {
        try { const d = await enviarCondiciones(data.id, cliente.email.trim()); aviso = `Contrato enviado a ${d.para}.`; }
        catch (e) { aviso = "El plan quedó contratado, pero no se pudo enviar el contrato: " + (e?.message || e) + ". Puedes reenviarlo desde el plan."; }
      } else if (enviarContrato) {
        aviso = "El plan quedó contratado. El cliente no tiene correo: envía el contrato desde el plan indicando un correo.";
      }
      onCreado(data.id, aviso);
    } catch (e) {
      setMsg("No se pudo contratar el plan: " + (e?.message || e));
    } finally { setGuardando(false); }
  }

  return (
    <div className="aq-planes-form">
      <h3>Contratar plan</h3>
      <label>Cliente</label>
      {cliente ? (
        <div className="aq-planes-cli">
          <div><strong>{cliente.nombre}</strong><span>{cliente.rut ? `RUT ${cliente.rut}` : "Sin RUT"}{cliente.email ? ` · ${cliente.email}` : " · sin correo"}</span></div>
          <button className="aq-link" onClick={() => { setCliente(null); setQ(""); }}>Cambiar</button>
        </div>
      ) : (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o RUT" autoFocus />
          {resultados.length > 0 && (
            <div className="aq-planes-res">
              {resultados.map((c) => (
                <button key={c.id} onClick={() => { setCliente(c); setResultados([]); }}>
                  <strong>{c.nombre}</strong><span>{c.rut || "sin RUT"}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <label style={{ marginTop: 10 }}>Tipo de plan</label>
      <div className="aq-planes-opc">
        <button className={modalidad === "a_pedido" ? "on" : ""} onClick={() => setModalidad("a_pedido")}>
          <strong>Prepago a pedido</strong><span>El cliente pide cuando quiere y se descuenta</span>
        </button>
        <button className={modalidad === "programado" ? "on" : ""} onClick={() => setModalidad("programado")}>
          <strong>Programado a medida</strong><span>Fechas fijas según la ruta de su comuna</span>
        </button>
      </div>

      {modalidad === "programado" ? (
        <>
          <div className="aq-planes-grid" style={{ marginTop: 10 }}>
            <label>Domicilio de entrega
              <select value={domId} onChange={(e) => setDomId(e.target.value)}>
                {doms.map((d) => <option key={d.id} value={d.id}>{d.direccion}{d.comuna ? ` · ${d.comuna}` : ""}</option>)}
              </select>
            </label>
            <div className="aq-planes-resumen">
              <span>Ruta <b>{ruta ? (ruta.dia_semana ? `${DIAS[ruta.dia_semana]} (${ruta.comuna})` : `sin día · ${ruta.comuna || "sin comuna"}`) : "—"}</b></span>
            </div>
          </div>
          <div className="aq-planes-grid">
            <label>Entregas al mes
              <select value={entMes} onChange={(e) => setEntMes(Number(e.target.value))}>
                <option value={1}>1 (cada 4 semanas)</option><option value={2}>2 (cada 2 semanas)</option><option value={4}>4 (semanal)</option>
              </select>
            </label>
            <label>Recargas por entrega<input type="number" min="1" value={recEnt} onChange={(e) => setRecEnt(e.target.value)} /></label>
            <label>Meses<input type="number" min="1" max="12" value={meses} onChange={(e) => setMeses(e.target.value)} /></label>
            <label>Precio por recarga<input type="number" min="1" step="50" value={precio} onChange={(e) => setPrecio(e.target.value)} /></label>
          </div>
          <div className="aq-planes-resumen" style={{ margin: "6px 0 10px" }}>
            <span>{unidadesProg} recargas en {(Number(entMes) || 0) * (Number(meses) || 0)} entregas · Total del plan <b>{CLP(totalProg)}</b></span>
          </div>
        </>
      ) : (
      <>
      <label style={{ marginTop: 10 }}>Plan</label>
      <div className="aq-planes-opc">
        {catalogo.map((c) => (
          <button key={c.codigo} className={codigo === c.codigo ? "on" : ""} onClick={() => setCodigo(c.codigo)}>
            <strong>{c.vigencia_meses} meses</strong>
            <span>{c.unidades_totales} recargas · {CLP(c.precio_unitario)}</span>
          </button>
        ))}
      </div>

      <div className="aq-planes-grid">
        <label>Fecha de la factura (inicio)<input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <div className="aq-planes-resumen">
          <span>Total del plan <b>{CLP(total)}</b></span>
          <span>Vence <b>{fechaTxt(vence)}</b></span>
        </div>
      </div>
      </>
      )}
      <label>Observación (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ej: se convalida el pedido AQ-01597" /></label>
      {modalidad === "a_pedido" && (
      <label className="aq-check" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <input type="checkbox" checked={enviarContrato} onChange={(e) => setEnviarContrato(e.target.checked)} />
        Enviar al cliente el contrato con las condiciones del plan{cliente ? (emailOkCli ? ` (${cliente.email.trim()})` : " (sin correo registrado)") : ""}
      </label>
      )}
      <p className="aq-mini" style={{ color: "#5b7490" }}>Después de contratarlo, carga la factura (N° y PDF) en el mismo plan para enviarla al cliente.</p>
      {msg && <div className="aq-result bad">{msg}</div>}
      <div className="aq-plan-fact-acts">
        <button className="aq-btn" disabled={guardando} onClick={contratar}>{guardando ? "Guardando…" : "Contratar plan"}</button>
        <button className="aq-btn-sec" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
