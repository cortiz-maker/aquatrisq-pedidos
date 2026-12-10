// ── Oportunidades (dic-2026) ─────────────────────────────────────────────
// Hábito de compra de cada cliente para anticiparse a sus pedidos:
//  - Ruta: clientes a ≤1,5 km de un pedido ya agendado (próximos 7 días) que están cerca
//    de su próxima compra, para ofrecerles despacho ese mismo día.
//  - Recordar: clientes a los que, según su ritmo, ya les toca pedir o se atrasaron.
//  - Plan prepago: clientes cuyo consumo calza con el plan (máx. 4 recargas/mes, pedidos de 2+).
// Habilitado para admin (César) y operador (Jorge) desde el 10-dic-2026. Los datos salen de las
// funciones habitos_clientes() y oportunidades_ruta(), que rechazan a cualquier otro perfil.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabaseClient.js";

export const habitosHabilitado = (rol) => rol === "admin" || rol === "operador";

const PRECIO_PLAN6 = 2000; // recarga 20 L en el plan de 6 meses (planes_catalogo PP6)
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const CLP = (n) => (n == null ? "—" : "$" + Math.round(Number(n)).toLocaleString("es-CL"));
const dec = (v) => (v == null ? "—" : String(v).replace(".", ","));
const fechaTxt = (f) => {
  if (!f) return "—";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
};
const diaTxt = (f) => {
  const [y, m, d] = String(f).slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DIAS[dt.getUTCDay()]} ${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}`;
};
const distTxt = (m, mismo) => (mismo ? "Mismo edificio" : m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${m} m`);

function primerNombre(r) {
  if (r.empresa) return "";
  const base = String(r.cliente || "").split(/[/(,]| - /)[0].trim();
  return base.split(/\s+/)[0] || "";
}
function linkWhatsApp(tel, texto) {
  let d = String(tel || "").replace(/\D/g, "");
  if (d.length === 9 && d[0] === "9") d = "56" + d;
  else if (d.length === 8) d = "569" + d;
  if (d.length < 10) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}

const MSJ = {
  recordar: (n) => `¡Hola${n ? " " + n : ""}! 👋 Te escribimos de Aquatrisq 💧. Según tus pedidos anteriores, ya te estaría tocando la recarga de agua. ¿Te agendamos un despacho? Responde este mensaje y lo dejamos listo.`,
  plan: (n) => `¡Hola${n ? " " + n : ""}! 👋 Te escribimos de Aquatrisq 💧. Como pides agua seguido, te queremos ofrecer nuestro Plan Prepago: con el plan de 6 meses la recarga de 20 L te queda a $2.000 (hasta 4 recargas al mes). ¿Te cuento los detalles?`,
  ruta: (n, dia) => `¡Hola${n ? " " + n : ""}! 👋 Te escribimos de Aquatrisq 💧. El ${dia} vamos a estar despachando en tu sector. ¿Quieres que te dejemos tus recargas de agua aprovechando la pasada? Responde este mensaje y lo agendamos.`,
};

const ESTADO = {
  "Al día": { t: "Al día", c: "ok" },
  Agendado: { t: "Agendado", c: "ok" },
  Recordar: { t: "Toca recordar", c: "warn" },
  Atrasado: { t: "Atrasado", c: "bad" },
  Inactivo: { t: "Inactivo", c: "mut" },
  "Un solo pedido": { t: "Un solo pedido", c: "mut" },
};
const MOTIVO = { Atrasado: "bad", "Le toca": "warn", Casi: "ok", Recuperar: "mut" };

function BotonWA({ tel, texto }) {
  const url = linkWhatsApp(tel, texto);
  if (!url) return <span className="hb-sin">Sin teléfono</span>;
  return <a className="hb-wa" href={url} target="_blank" rel="noopener noreferrer">WhatsApp</a>;
}

export default function Habitos() {
  const [clientes, setClientes] = useState(null);
  const [ruta, setRuta] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [tab, setTab] = useState("ruta");
  const [dia, setDia] = useState(null);
  const [fRec, setFRec] = useState("rec_atr");
  const [fPlan, setFPlan] = useState("ideal");
  const [enviados, setEnviados] = useState(() => {
    try { return JSON.parse(localStorage.getItem("aq_hb_enviados") || "{}"); } catch { return {}; }
  });

  async function cargar() {
    setCargando(true); setError("");
    try {
      const [a, b] = await Promise.all([supabase.rpc("habitos_clientes"), supabase.rpc("oportunidades_ruta")]);
      if (a.error) throw a.error;
      if (b.error) throw b.error;
      setClientes(a.data || []);
      setRuta(b.data || []);
    } catch (e) {
      setError(e?.message || "No se pudo cargar la información.");
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { cargar(); }, []);

  // Marca "avisado hoy" para no escribirle dos veces al mismo cliente (se guarda en este equipo).
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  function marcar(clave) {
    const nx = { ...enviados, [clave]: hoy };
    setEnviados(nx);
    try { localStorage.setItem("aq_hb_enviados", JSON.stringify(nx)); } catch { /* noop */ }
  }
  const avisadoHoy = (clave) => enviados[clave] === hoy;

  const resumen = useMemo(() => {
    const c = clientes || [];
    const n = (f) => c.filter(f).length;
    return {
      recordar: n((r) => r.estado === "Recordar"),
      atrasados: n((r) => r.estado === "Atrasado"),
      ideal: n((r) => r.plan_prepago === "Ideal"),
      posible: n((r) => r.plan_prepago === "Posible"),
    };
  }, [clientes]);

  const fechas = useMemo(() => [...new Set((ruta || []).map((r) => r.fecha))].sort(), [ruta]);
  const diaSel = fechas.includes(dia) ? dia : fechas[0] || null;
  const rutaDia = (ruta || []).filter((r) => r.fecha === diaSel);

  const listaRec = useMemo(() => {
    const ok = { rec_atr: ["Recordar", "Atrasado"], rec: ["Recordar"], atr: ["Atrasado"], ina: ["Inactivo"] }[fRec];
    return (clientes || []).filter((r) => ok.includes(r.estado))
      .sort((a, b) => String(a.proximo_estimado).localeCompare(String(b.proximo_estimado)));
  }, [clientes, fRec]);

  const listaPlan = useMemo(() => {
    const ok = fPlan === "todos" ? ["Ideal", "Posible"] : ["Ideal"];
    return (clientes || []).filter((r) => ok.includes(r.plan_prepago))
      .sort((a, b) => (a.plan_prepago === b.plan_prepago ? (b.recargas_mes || 0) - (a.recargas_mes || 0) : a.plan_prepago === "Ideal" ? -1 : 1));
  }, [clientes, fPlan]);

  return (
    <section className="aq-card hb">
      <style>{css}</style>
      <div className="aq-card-head">
        <h2>Oportunidades</h2>
        <button className="aq-btn-sec" onClick={cargar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</button>
      </div>
      <p className="hb-nota">Versión de prueba, visible solo en tu perfil. Basado en los pedidos con recargas desde junio de 2026.</p>

      {error && <div className="aq-result bad">{error}</div>}

      <div className="hb-kpis">
        <button className={tab === "ruta" ? "on" : ""} onClick={() => setTab("ruta")}>
          <b>{ruta ? ruta.length : "—"}</b><span>En ruta</span>
        </button>
        <button className={tab === "recordar" ? "on" : ""} onClick={() => { setTab("recordar"); setFRec("rec_atr"); }}>
          <b>{clientes ? resumen.recordar + resumen.atrasados : "—"}</b><span>Por recordar</span>
        </button>
        <button className={tab === "plan" ? "on" : ""} onClick={() => setTab("plan")}>
          <b>{clientes ? resumen.ideal : "—"}</b><span>Para plan</span>
        </button>
      </div>

      {!clientes && !error && <p className="aq-muted">Cargando…</p>}

      {clientes && tab === "ruta" && (
        <>
          <p className="hb-ayuda">Clientes a menos de 1,5 km de un pedido ya agendado, que están cerca de su próxima compra y no tienen otro pedido pendiente. Primero los del mismo edificio.</p>
          {fechas.length === 0 ? (
            <p className="aq-muted">No hay pedidos agendados con ubicación para los próximos 7 días.</p>
          ) : (
            <>
              <div className="hb-dias">
                {fechas.map((f) => {
                  const n = ruta.filter((r) => r.fecha === f).length;
                  return <button key={f} className={f === diaSel ? "on" : ""} onClick={() => setDia(f)}>{diaTxt(f)} <em>{n}</em></button>;
                })}
              </div>
              <div className="hb-lista">
                {rutaDia.map((r) => {
                  const clave = "ruta|" + r.id;
                  const diaNom = diaTxt(r.fecha).split(" ")[0];
                  return (
                    <div key={r.id} className={"hb-item" + (avisadoHoy(clave) ? " hecho" : "")}>
                      <div className="hb-top">
                        <strong>{r.cliente}</strong>
                        <span className={"hb-chip " + (MOTIVO[r.motivo] || "mut")}>{r.motivo}</span>
                      </div>
                      <div className="hb-dir">{r.direccion}</div>
                      <div className="hb-det">
                        <span className="hb-cerca">{distTxt(r.distancia_m, r.mismo_edificio)} de <b>{r.parada}</b></span>
                      </div>
                      <div className="hb-det">
                        {r.avance != null && <span>{Math.round(r.avance * 100)}% del ciclo</span>}
                        {r.ciclo_dias != null && <span>pide cada {r.ciclo_dias} días</span>}
                        <span>{dec(r.rec_pedido)} recargas por pedido</span>
                        <span>último {fechaTxt(r.ultimo_pedido)}</span>
                      </div>
                      <div className="hb-acc" onClick={() => marcar(clave)}>
                        <BotonWA tel={r.telefono} texto={MSJ.ruta(primerNombre(r), diaNom)} />
                        {avisadoHoy(clave) && <span className="hb-ok">Avisado hoy</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {clientes && tab === "recordar" && (
        <>
          <div className="hb-filtro">
            {[["rec_atr", "Recordar y atrasados"], ["rec", "Toca recordar"], ["atr", "Atrasados"], ["ina", "Inactivos"]].map(([v, l]) => (
              <button key={v} className={fRec === v ? "on" : ""} onClick={() => setFRec(v)}>{l}</button>
            ))}
          </div>
          <p className="hb-ayuda">Ordenados por la fecha en que les tocaba pedir según su ritmo habitual.</p>
          <div className="hb-lista">
            {listaRec.length === 0 && <p className="aq-muted">No hay clientes en esta categoría hoy.</p>}
            {listaRec.map((r) => {
              const clave = "rec|" + r.codigo;
              const e = ESTADO[r.estado] || { t: r.estado, c: "mut" };
              return (
                <div key={r.codigo} className={"hb-item" + (avisadoHoy(clave) ? " hecho" : "")}>
                  <div className="hb-top">
                    <strong>{r.cliente}</strong>
                    <span className={"hb-chip " + e.c}>{e.t}</span>
                  </div>
                  <div className="hb-det">
                    <span>pide cada {r.ciclo_dias} días</span>
                    <span>último {fechaTxt(r.ultimo_pedido)}</span>
                    <span>le tocaba {fechaTxt(r.proximo_estimado)}{r.dias_vs_ciclo > 0 ? ` (${r.dias_vs_ciclo} días atrás)` : ""}</span>
                    <span>{dec(r.rec_pedido)} recargas por pedido</span>
                  </div>
                  <div className="hb-acc" onClick={() => marcar(clave)}>
                    <BotonWA tel={r.telefono} texto={MSJ.recordar(primerNombre(r))} />
                    {avisadoHoy(clave) && <span className="hb-ok">Avisado hoy</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {clientes && tab === "plan" && (
        <>
          <div className="hb-filtro">
            <button className={fPlan === "ideal" ? "on" : ""} onClick={() => setFPlan("ideal")}>Ideales ({resumen.ideal})</button>
            <button className={fPlan === "todos" ? "on" : ""} onClick={() => setFPlan("todos")}>Ideales y posibles ({resumen.ideal + resumen.posible})</button>
          </div>
          <p className="hb-ayuda">Ideal: 3 a 5 recargas al mes, de 2 a 4 por pedido y ritmo estable. El ahorro compara lo que paga hoy por recarga de 20 L con los {CLP(PRECIO_PLAN6)} del plan de 6 meses.</p>
          <div className="hb-lista">
            {listaPlan.map((r) => {
              const clave = "plan|" + r.codigo;
              const e = ESTADO[r.estado] || { t: r.estado, c: "mut" };
              return (
                <div key={r.codigo} className={"hb-item" + (avisadoHoy(clave) ? " hecho" : "")}>
                  <div className="hb-top">
                    <strong>{r.cliente}</strong>
                    <span className={"hb-chip " + (r.plan_prepago === "Ideal" ? "ok" : "warn")}>{r.plan_prepago}</span>
                  </div>
                  <div className="hb-det">
                    <span><b>{dec(r.recargas_mes)}</b> recargas al mes</span>
                    <span>{dec(r.rec_pedido)} por pedido</span>
                    <span>cada {r.ciclo_dias} días</span>
                    <span>paga {CLP(r.precio_r20)}</span>
                    {r.ahorro_mes_pp6 > 0 && <span className="hb-ahorro">ahorraría {CLP(r.ahorro_mes_pp6)} al mes</span>}
                    <span className={"hb-chip " + e.c}>{e.t}</span>
                  </div>
                  <div className="hb-acc" onClick={() => marcar(clave)}>
                    <BotonWA tel={r.telefono} texto={MSJ.plan(primerNombre(r))} />
                    {avisadoHoy(clave) && <span className="hb-ok">Ofrecido hoy</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

const css = `
.hb .hb-nota { font-size:12px; color:var(--muted); margin:-4px 0 12px; }
.hb .hb-ayuda { font-size:12px; color:var(--muted); margin:10px 0; line-height:1.45; }
.hb-kpis { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }
.hb-kpis button { border:1px solid var(--line); background:#fff; border-radius:14px; padding:10px 6px; cursor:pointer; font:inherit; color:var(--navy); display:flex; flex-direction:column; align-items:center; gap:2px; }
.hb-kpis button b { font-size:24px; line-height:1.1; }
.hb-kpis button span { font-size:12px; color:var(--muted); }
.hb-kpis button.on { background:#1468d8; border-color:#1468d8; color:#fff; }
.hb-kpis button.on span { color:#dbe9ff; }
.hb-dias, .hb-filtro { display:flex; gap:6px; flex-wrap:wrap; margin-top:10px; }
.hb-dias button, .hb-filtro button { border:1px solid var(--line); background:#fff; color:var(--navy); font:inherit; font-size:13px; font-weight:600; padding:7px 12px; border-radius:20px; cursor:pointer; }
.hb-dias button.on, .hb-filtro button.on { background:#1468d8; color:#fff; border-color:#1468d8; }
.hb-dias em { font-style:normal; font-size:11px; background:rgba(0,0,0,.08); border-radius:10px; padding:1px 6px; margin-left:4px; }
.hb-dias button.on em { background:rgba(255,255,255,.25); }
.hb-lista { display:flex; flex-direction:column; gap:8px; margin-top:6px; }
.hb-item { border:1px solid var(--line); border-radius:12px; padding:10px 12px; background:#fff; }
.hb-item.hecho { background:#f3f9f5; border-color:#cfe8d8; }
.hb-top { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }
.hb-top strong { font-size:14px; color:var(--ink); line-height:1.3; }
.hb-dir { font-size:12px; color:var(--muted); margin-top:2px; }
.hb-det { display:flex; flex-wrap:wrap; gap:4px 12px; font-size:12px; color:var(--ink); margin-top:6px; }
.hb-cerca { color:#1468d8; }
.hb-ahorro { color:var(--ok); font-weight:600; }
.hb-chip { font-size:11px; font-weight:700; padding:2px 8px; border-radius:20px; white-space:nowrap; }
.hb-chip.ok { background:#e3f5ec; color:#1f7a4d; }
.hb-chip.warn { background:#fff1d6; color:#9a5b00; }
.hb-chip.bad { background:#fde4e2; color:#b3261e; }
.hb-chip.mut { background:#eef1f5; color:#5b6474; }
.hb-acc { display:flex; align-items:center; gap:10px; margin-top:8px; }
.hb-wa { background:#16a34a; color:#fff; text-decoration:none; font-weight:700; font-size:13px; padding:7px 14px; border-radius:20px; }
.hb-wa:active { opacity:.8; }
.hb-sin { font-size:12px; color:var(--muted); }
.hb-ok { font-size:12px; color:#1f7a4d; font-weight:600; }
`;
