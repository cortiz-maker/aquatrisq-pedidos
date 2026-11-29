// ── Inicio "logo vivo en órbita" (nov-2026, perfil admin) ──────────────
// Al centro el logo de Trisq con agua en movimiento; alrededor las funciones principales
// girando lento (se detiene al tocar o si el teléfono pide menos animación). Debajo,
// "Lo de hoy" con los avisos y el resto de las secciones. El diseño clásico sigue
// disponible con un toque ("Diseño clásico").
import { useState } from "react";

const ORBITA = [
  { v: "nuevo", l: "Nuevo pedido", ic: "plus", c: "#185FA5" },
  { v: "carga", l: "Rutas", ic: "truck", c: "#0F6E56" },
  { v: "pedidos", l: "Pedidos", ic: "list", c: "#185FA5" },
  { v: "cobranzas", l: "Cobranzas", ic: "cash", c: "#854F0B" },
  { v: "facturas", l: "Facturas", ic: "doc", c: "#854F0B", badge: "facturas" },
  { v: "bidones", l: "Bidones", ic: "bottle", c: "#0F6E56", badge: "bidones" },
  { v: "compras", l: "Compras", ic: "cart", c: "#534AB7" },
  { v: "inicio", l: "Panel", ic: "chart", c: "#185FA5" },
];
const MAS = [
  { v: "mantenedor", l: "Mantenedores" },
  { v: "deudasprov", l: "Pagos proveedor" },
  { v: "cotizaciones", l: "Cotizaciones" },
  { v: "boletas", l: "Boletas", badge: "boletas" },
  { v: "sumup", l: "SumUp", badge: "sumup" },
];
const ICONOS = {
  plus: "M12 5v14M5 12h14",
  truck: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  cash: "M3 7h18v10H3zM12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6 10v4M18 10v4",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  bottle: "M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3zM8 13h8",
  cart: "M3 4h2l2.5 11h10L20 8H6.5M10 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};
function Icono({ n }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONOS[n]} /></svg>;
}

export default function InicioOrbital({ nombre, avisos, onIr, onClasico, onSalir }) {
  const [pausa, setPausa] = useState(false);
  const n = ORBITA.length;
  const hoy = [
    avisos.facturas > 0 && { v: "facturas", t: "Facturas por emitir", n: avisos.facturas, c: "rojo" },
    avisos.boletas > 0 && { v: "boletas", t: "Boletas por emitir", n: avisos.boletas, c: "rojo" },
    avisos.sumup > 0 && { v: "sumup", t: "Pedidos SumUp por validar", n: avisos.sumup, c: "ambar" },
    avisos.bidones > 0 && { v: "bidones", t: "Bidones por retirar", n: avisos.bidones, c: "ambar" },
  ].filter(Boolean);
  const saludo = (() => { const h = new Date().getHours(); return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches"; })();

  return (
    <section className="or-wrap">
      <style>{css}</style>
      <div className="or-top">
        <div><span className="or-hola">{saludo},</span> <strong>{nombre}</strong></div>
        <div className="or-top-btns">
          <button onClick={onClasico}>Diseño clásico</button>
          <button onClick={onSalir}>Salir</button>
        </div>
      </div>

      <div className="or-orbita" onPointerDown={() => setPausa(true)} onPointerLeave={() => setPausa(false)}>
        <div className="or-aro" />
        <div className={"or-giro" + (pausa ? " pausa" : "")}>
          {ORBITA.map((o, i) => {
            const ang = (i / n) * 2 * Math.PI - Math.PI / 2;
            const b = o.badge ? avisos[o.badge] : 0;
            return (
              <button key={o.v} className="or-item" style={{ left: `${50 + 41 * Math.cos(ang)}%`, top: `${50 + 41 * Math.sin(ang)}%` }}
                onClick={() => onIr(o.v)} aria-label={o.l + (b ? `, ${b} pendientes` : "")}>
                <span className="or-burbuja" style={{ color: o.c }}><Icono n={o.ic} />{b > 0 && <span className="or-badge">{b}</span>}</span>
                <span className="or-txt">{o.l}</span>
              </button>
            );
          })}
        </div>
        <div className="or-centro" aria-hidden="true">
          <svg viewBox="0 0 140 140" className="or-agua">
            <path fill="#B5D4F4">
              <animate attributeName="d" dur="5s" repeatCount="indefinite"
                values="M0 92 Q35 80 70 92 T140 92 V140 H0Z;M0 92 Q35 104 70 92 T140 92 V140 H0Z;M0 92 Q35 80 70 92 T140 92 V140 H0Z" />
            </path>
            <path fill="#85B7EB">
              <animate attributeName="d" dur="3.6s" repeatCount="indefinite"
                values="M0 100 Q35 110 70 100 T140 100 V140 H0Z;M0 100 Q35 90 70 100 T140 100 V140 H0Z;M0 100 Q35 110 70 100 T140 100 V140 H0Z" />
            </path>
            <circle r="2.6" fill="#fff"><animate attributeName="cy" values="138;96" dur="3.2s" repeatCount="indefinite" /><animate attributeName="cx" values="44;48;42" dur="3.2s" repeatCount="indefinite" /></circle>
            <circle r="2" fill="#fff"><animate attributeName="cy" values="140;100" dur="2.6s" begin="1.1s" repeatCount="indefinite" /><animate attributeName="cx" values="96;92;98" dur="2.6s" repeatCount="indefinite" /></circle>
          </svg>
          <img src="/logo-aquatrisq.png" alt="" className="or-logo" />
        </div>
      </div>

      {hoy.length > 0 && (
        <div className="or-card">
          <div className="or-card-tit">Lo de hoy</div>
          {hoy.map((h) => (
            <button key={h.v} className="or-fila" onClick={() => onIr(h.v)}>
              <span>{h.t}</span><span className={"or-pill " + h.c}>{h.n}</span>
            </button>
          ))}
        </div>
      )}

      <div className="or-card">
        <div className="or-card-tit">Más</div>
        <div className="or-mas">
          {MAS.map((m) => (
            <button key={m.v} onClick={() => onIr(m.v)}>
              {m.l}{m.badge && avisos[m.badge] > 0 && <span className="or-pill rojo">{avisos[m.badge]}</span>}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Botón fijo de "Nuevo pedido" (esquina inferior izquierda; el micrófono va a la derecha).
export function BotonNuevoPedido({ onClick }) {
  return (
    <button className="or-fab" onClick={onClick} aria-label="Nuevo pedido">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      <style>{cssFab}</style>
    </button>
  );
}

// Barra compacta para las secciones cuando se usa el diseño nuevo.
export function BarraCompacta({ titulo, onInicio }) {
  return (
    <div className="or-barra">
      <style>{cssBarra}</style>
      <button onClick={onInicio} aria-label="Volver al inicio">
        <img src="/logo-aquatrisq.png" alt="" width="28" height="28" /> <span>Inicio</span>
      </button>
      <strong>{titulo}</strong>
    </div>
  );
}

const css = `
.or-wrap { max-width:460px; margin:0 auto; padding:4px 4px 90px; }
.or-top { display:flex; justify-content:space-between; align-items:center; gap:8px; margin:4px 2px 6px; color:#1f2d6b; font-size:17px; }
.or-hola { color:#6b7a90; font-weight:400; }
.or-top-btns { display:flex; gap:6px; }
.or-top-btns button { background:#fff; border:1px solid #dbe6f3; color:#1f2d6b; border-radius:16px; padding:5px 10px; font:inherit; font-size:12px; cursor:pointer; }
.or-orbita { position:relative; width:min(92vw, 400px); aspect-ratio:1; margin:0 auto; touch-action:manipulation; }
.or-aro { position:absolute; inset:9%; border-radius:50%; border:1.5px dashed #b5d4f4; }
.or-giro { position:absolute; inset:0; animation:or-gira 110s linear infinite; }
.or-giro.pausa, .or-giro.pausa .or-item > span { animation-play-state:paused; }
.or-item { position:absolute; transform:translate(-50%,-50%); background:none; border:none; padding:0; font:inherit; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:4px; width:76px; }
.or-item > span { animation:or-contra 110s linear infinite; }
.or-burbuja { position:relative; width:52px; height:52px; border-radius:50%; background:#fff; border:1px solid #dbe6f3; display:flex; align-items:center; justify-content:center; box-shadow:0 3px 10px rgba(24,95,165,.10); }
.or-badge { position:absolute; top:-4px; right:-6px; background:#E24B4A; color:#fff; font-size:11px; font-weight:600; border-radius:10px; padding:0 5px; line-height:18px; min-width:18px; }
.or-txt { font-size:12px; color:#1f2d6b; font-weight:600; white-space:nowrap; }
.or-centro { position:absolute; left:50%; top:50%; width:40%; aspect-ratio:1; transform:translate(-50%,-50%); border-radius:50%; overflow:hidden; background:#eef6ff; border:2px solid #185FA5; }
.or-agua { position:absolute; inset:0; width:100%; height:100%; }
.or-logo { position:absolute; left:50%; top:44%; width:62%; transform:translate(-50%,-50%); animation:or-flota 4s ease-in-out infinite; border-radius:16px; }
@keyframes or-gira { to { transform:rotate(360deg); } }
@keyframes or-contra { to { transform:rotate(-360deg); } }
@keyframes or-flota { 0%,100% { transform:translate(-50%,-50%); } 50% { transform:translate(-50%,-54%); } }
@media (prefers-reduced-motion: reduce) { .or-giro, .or-item > span, .or-logo { animation:none; } }
.or-card { background:#fff; border:1px solid #e3ecf7; border-radius:16px; padding:10px 12px; margin-top:12px; }
.or-card-tit { font-size:12px; color:#6b7a90; text-transform:uppercase; letter-spacing:.06em; margin-bottom:4px; }
.or-fila { width:100%; display:flex; justify-content:space-between; align-items:center; padding:10px 2px; background:none; border:none; border-bottom:1px solid #f0f3f8; font:inherit; font-size:14px; color:#1c2a3a; cursor:pointer; text-align:left; }
.or-fila:last-child { border-bottom:none; }
.or-pill { font-size:12px; font-weight:600; border-radius:10px; padding:1px 8px; margin-left:6px; }
.or-pill.rojo { background:#fcebeb; color:#a32d2d; }
.or-pill.ambar { background:#faeeda; color:#854f0b; }
.or-mas { display:flex; flex-wrap:wrap; gap:8px; }
.or-mas button { background:#f3f8fe; border:1px solid #dbe6f3; color:#1f2d6b; border-radius:18px; padding:7px 12px; font:inherit; font-size:13px; cursor:pointer; display:flex; align-items:center; }
`;
const cssFab = `
.or-fab { position:fixed; left:18px; bottom:calc(18px + env(safe-area-inset-bottom)); width:58px; height:58px; border-radius:50%; border:none; background:#0F6E56; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:60; box-shadow:0 6px 18px rgba(15,110,86,.35); }
`;
const cssBarra = `
.or-barra { display:flex; align-items:center; gap:12px; padding:10px 14px; background:#fff; border-bottom:1px solid #e3ecf7; position:sticky; top:0; z-index:40; }
.or-barra button { display:flex; align-items:center; gap:6px; background:#f3f8fe; border:1px solid #dbe6f3; border-radius:18px; padding:4px 10px 4px 4px; font:inherit; font-size:13px; color:#1f2d6b; cursor:pointer; }
.or-barra img { border-radius:50%; }
.or-barra strong { color:#1f2d6b; font-size:16px; }
`;
