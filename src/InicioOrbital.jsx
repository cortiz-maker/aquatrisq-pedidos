// ── Inicio "logo vivo en órbita" (nov-2026, perfil admin) ──────────────
// Al centro el logo de Trisq con agua en movimiento (nivel = avance de la meta del mes);
// alrededor todas las funciones en órbita, con sus avisos. En el menú ⋮ quedan solo
// Mantenedores, los colores, el diseño clásico y salir.
import { useEffect, useRef, useState } from "react";

const ORBITA = [
  { v: "carga", l: "Rutas", ic: "truck", c: "#0F6E56", g: ["#2fe3b4", "#0a9a78"], t: ["#3ee0c6", "#0aa192"] },
  { v: "pedidos", l: "Pedidos", ic: "list", c: "#185FA5", g: ["#7c95ff", "#3d4fe0"], t: ["#3fb6ff", "#1468d8"] },
  { v: "bidones", l: "Bidones", ic: "bottle", c: "#0F6E56", badge: "bidones", g: ["#3fd8f7", "#0a8fd6"], t: ["#40e6f0", "#08a8c9"] },
  { v: "cobranzas", l: "Cobranzas", ic: "cash", badge: "cobranzas", c: "#854F0B", g: ["#ffc94d", "#f28a00"], t: ["#ffb35c", "#ff6f3c"] },
  { v: "facturas", l: "Facturas", ic: "doc", c: "#854F0B", badge: "facturas", g: ["#ff8f6e", "#e6422a"], t: ["#ff8a8a", "#e8436a"] },
  { v: "boletas", l: "Boletas", ic: "receipt", c: "#993556", badge: "boletas", g: ["#fb7185", "#e11d48"], t: ["#ff9db0", "#f0507a"] },
  { v: "sumup", l: "SumUp", ic: "card", c: "#3B6D11", badge: "sumup", g: ["#a3e635", "#4d9a0f"], t: ["#7cf0b0", "#14b88a"] },
  { v: "cotizaciones", l: "Cotizaciones", ic: "quote", c: "#0e7490", g: ["#22d3ee", "#0e7490"], t: ["#5ae8f5", "#0b8fb0"] },
  { v: "compras", l: "Compras", ic: "cart", c: "#993556", g: ["#f472b6", "#db2777"], t: ["#5ad1ff", "#2a8ce8"] },
  { v: "planes", l: "Planes", ic: "plan", c: "#1d4fb8", g: ["#60a5fa", "#1d4ed8"], t: ["#5ad1ff", "#1d6fd8"] },
  { v: "habitos", l: "Oportunidades", ic: "pin", c: "#0b5fc2", g: ["#38bdf8", "#1468d8"], t: ["#4fc3ff", "#1468d8"] },
  { v: "deudasprov", l: "Proveedores", ic: "store", c: "#534AB7", g: ["#a78bfa", "#6d28d9"], t: ["#6fb8ff", "#3a6fe0"] },
  { v: "inicio", l: "Panel", ic: "chart", c: "#185FA5", g: ["#55c8ff", "#1a6ce0"], t: ["#2fe0d0", "#0798b8"] },
];
// En el menú ⋮ solo queda lo de mantención.
const MAS = [
  { v: "mantenedor", l: "Mantenedores" },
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
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  card: "M3 6h18v12H3zM3 10h18M7 15h4",
  quote: "M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h4M10 9h2",
  store: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6",
  plan: "M5 4h14v16H5zM9 9l2 2 4-4M9 15h6",
  pin: "M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11zM12 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
};
const fmtCLP = (v) => "$" + Math.round(v).toLocaleString("es-CL");
function Icono({ n }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONOS[n]} /></svg>;
}

export default function InicioOrbital({ nombre, avisos, meta, onIr, onClasico, onSalir }) {
  const [rayo, setRayo] = useState(null);      // { d, x, y, len, color, key }
  const [activo, setActivo] = useState(null);  // vista elegida (para el efecto de llenado)
  const [ondas, setOndas] = useState([]);      // ondas al tocar el logo
  const orbitaRef = useRef(null);
  const itemsRef = useRef([]);
  const rayoRef = useRef(null);
  // Motor de la órbita: giro automático lento + arrastre con el dedo con inercia, y
  // entrada animada (las funciones "brotan" del logo). Posiciones calculadas por cuadro.
  const mov = useRef({ rot: 0, vel: 0, auto: (2 * Math.PI) / 110, arrastre: null, movido: false, t0: 0, quieto: false });
  // Órbita ovalada (más alta que ancha) para que quepan las 12 funciones con aire.
  // Unidades: ancho = 100; alto = ALTO. Radio horizontal RX, vertical RY.
  const ALTO = 124, RX = 40, RY = 51, CY = ALTO / 2;
  const [listo, setListo] = useState(false);
  // Paleta elegida (se guarda en el equipo): océano (colores vivos por función), turquesa o vidrio.
  const TEMAS = ["oceano", "turquesa", "vidrio"];
  const [tema, setTema] = useState(() => { try { return localStorage.getItem("aq_tema") || "oceano"; } catch { return "oceano"; } });
  // La zona de la barra de estado y los bordes de la página toman el color del tema.
  useEffect(() => {
    const h = document.documentElement, b = document.body;
    const prev = [h.style.background, b.style.background];
    const c = { oceano: "#1aa8ff", turquesa: "#12d4d0", vidrio: "#b9ecff" }[tema] || "#1aa8ff";
    h.style.background = c; b.style.background = c;
    return () => { h.style.background = prev[0]; b.style.background = prev[1]; };
  }, [tema]);
  useEffect(() => { try { localStorage.setItem("aq_tema", tema); } catch { /* noop */ } }, [tema]);
  useEffect(() => { const t = setTimeout(() => setListo(true), 1700); return () => clearTimeout(t); }, []);
  // Las gotas usan SMIL (funciona en Safari): se disparan al montar cada chorro.
  useEffect(() => {
    const svg = rayoRef.current; if (!svg) return;
    svg.querySelectorAll("[data-gota]").forEach((a) => { try { a.beginElementAt(Number(a.dataset.gota) || 0); } catch { /* noop */ } });
  }, [rayo]);
  const n = ORBITA.length;
  const reducido = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const m = mov.current;
    m.t0 = performance.now();
    let raf, prev = performance.now();
    const paso = (ahora) => {
      const dt = Math.min(0.05, (ahora - prev) / 1000); prev = ahora;
      if (!m.arrastre && !m.quieto) {
        if (Math.abs(m.vel) > 0.02) { m.rot += m.vel * dt; m.vel *= Math.pow(0.08, dt); }
        else if (!reducido) { m.vel = 0; m.rot += m.auto * dt; }
      }
      const tEntrada = (ahora - m.t0) / 1000;
      for (let i = 0; i < n; i++) {
        const el = itemsRef.current[i]; if (!el) continue;
        const k = reducido ? 1 : Math.max(0, Math.min(1, (tEntrada - 0.25 - i * 0.05) / 0.75));
        const e = 1 - Math.pow(1 - k, 3) * (1 - 1.7 * k * (1 - k)); // sale y se pasa un poco (rebote)
        const ang = (i / n) * 2 * Math.PI - Math.PI / 2 + m.rot;
        el.style.left = `${50 + RX * e * Math.cos(ang)}%`;
        el.style.top = `${((CY + RY * e * Math.sin(ang)) / ALTO) * 100}%`;
        el.style.opacity = k >= 1 ? "" : String(Math.min(1, k * 1.6)); // terminada la entrada manda el CSS (clase "listo")
        el.style.setProperty("--esc", String(0.35 + 0.65 * Math.min(1, k * 1.3)));
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Arrastre: el ángulo del dedo respecto al centro mueve la órbita; al soltar sigue con inercia.
  function anguloDedo(e) {
    const r = orbitaRef.current.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  }
  function bajar(e) {
    if (activo) return;
    const m = mov.current;
    m.arrastre = { a: anguloDedo(e), x: e.clientX, y: e.clientY, t: performance.now() };
    m.movido = false; m.vel = 0;
    const mover = (ev) => {
      const d = m.arrastre; if (!d) return;
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) m.movido = true;
      const a = anguloDedo(ev);
      let da = a - d.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      const ahora = performance.now();
      m.rot += da;
      m.vel = da / Math.max(0.016, (ahora - d.t) / 1000);
      d.a = a; d.t = ahora;
    };
    const soltar = () => {
      m.arrastre = null;
      if (!m.movido) m.vel = 0;
      m.vel = Math.max(-9, Math.min(9, m.vel));
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      setTimeout(() => { m.movido = false; }, 0);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
  }

  // Nivel del agua = avance del mes hacia la meta (récord anterior). Sube al abrir.
  const progreso = meta && meta.meta > 0 ? meta.actual / meta.meta : null;
  const superada = progreso != null && progreso >= 1;
  const [nivel, setNivel] = useState(140);
  useEffect(() => {
    const p = progreso == null ? 0.45 : Math.min(1.05, progreso);
    const t = setTimeout(() => setNivel(128 - 60 * p), reducido ? 0 : 120);
    return () => clearTimeout(t);
  }, [progreso]);

  const [menu, setMenu] = useState(false);
  const saludo = (() => { const h = new Date().getHours(); return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches"; })();


  // Chorro de agua desde el logo hasta la función; al llegar, la burbuja se llena y se abre.
  function elegir(o, i) {
    if (activo || mov.current.movido) return;
    if (reducido) { onIr(o.v); return; }
    mov.current.quieto = true; mov.current.vel = 0;
    const ang = (i / n) * 2 * Math.PI - Math.PI / 2 + mov.current.rot;
    const x = 50 + RX * Math.cos(ang), y = CY + RY * Math.sin(ang);
    const sx = 50 + 15 * Math.cos(ang), sy = CY + 15 * Math.sin(ang); // borde del logo
    const mx = (sx + x) / 2, my = (sy + y) / 2;
    const px = -(y - sy), py = x - sx; const pl = Math.hypot(px, py) || 1;
    const curva = 7 * (i % 2 ? 1 : -1);
    const cx = mx + (px / pl) * curva, cy = my + (py / pl) * curva;
    const d = `M${sx.toFixed(2)} ${sy.toFixed(2)} Q${cx.toFixed(2)} ${cy.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
    setRayo({ d, x, y, color: o.c, key: Date.now() });
    setActivo(o.v);
    setTimeout(() => onIr(o.v), 820);
  }

  function tocarLogo(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setOndas((w) => [...w, { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
    setTimeout(() => setOndas((w) => w.filter((o) => o.id !== id)), 1200);
  }

  return (
    <section className={"or-wrap tema-" + tema}>
      <style>{css}</style>
      <div className="or-bg" aria-hidden="true">
        {[8, 22, 37, 55, 68, 83, 93].map((x, k) => <span key={k} className="or-burb" style={{ left: `${x}%`, animationDelay: `${k * 1.7}s`, animationDuration: `${9 + (k % 3) * 3}s`, width: 8 + (k % 3) * 6, height: 8 + (k % 3) * 6 }} />)}
      </div>
      <div className="or-top">
        <div className="or-saludo"><span className="or-hola">{saludo},</span> <strong>{nombre}</strong></div>
        <button className="or-menu-btn" onClick={() => setMenu(true)} aria-label="Menú">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="19" r="2" fill="currentColor" /></svg>
        </button>
      </div>

      {menu && (
        <div className="or-menu-velo" onClick={() => setMenu(false)}>
          <div className="or-menu" onClick={(e) => e.stopPropagation()} role="menu">
            <div className="or-card-tit">Mantención</div>
            <div className="or-mas">
              {MAS.map((m) => (
                <button key={m.v} onClick={() => { setMenu(false); onIr(m.v); }}>
                  {m.l}{m.badge && avisos[m.badge] > 0 && <span className="or-pill rojo">{avisos[m.badge]}</span>}
                </button>
              ))}
            </div>
            <div className="or-card-tit" style={{ marginTop: 12 }}>Colores</div>
            <div className="or-paletas">
              {TEMAS.map((t) => (
                <button key={t} className={"or-paleta p-" + t + (tema === t ? " on" : "")} onClick={() => setTema(t)}>
                  <span /> {t === "oceano" ? "Océano" : t === "turquesa" ? "Turquesa" : "Vidrio"}
                </button>
              ))}
            </div>
            <div className="or-menu-pie">
              <button onClick={() => { setMenu(false); onClasico(); }}>Diseño clásico</button>
              <button onClick={() => { setMenu(false); onSalir(); }}>Salir</button>
            </div>
          </div>
        </div>
      )}

      <div className="or-orbita" ref={orbitaRef} onPointerDown={bajar}>
        <div className="or-fondo" />
        <div className="or-halo" />
        <div className="or-aro" />
        <div className="or-aro or-aro2" />

        <div className="or-giro">
          {ORBITA.map((o, i) => {
            const b = o.badge ? avisos[o.badge] : 0;
            return (
              <button key={o.v} ref={(el) => { itemsRef.current[i] = el; }} className={"or-item" + (listo ? " listo" : "") + (b > 0 ? " alerta" : " calmo") + (activo === o.v ? " elegido" : activo ? " apagado" : "")}
                style={{ left: "50%", top: "50%", "--c": o.c, "--g1": (tema === "turquesa" ? o.t : o.g)[0], "--g2": (tema === "turquesa" ? o.t : o.g)[1] }}
                onClick={() => elegir(o, i)} aria-label={o.l + (b ? `, ${b} pendientes` : "")}>
                <span className="or-burbuja">
                  <span className="or-mascara"><span className="or-llenado" /></span>
                  <span className="or-ico"><Icono n={o.ic} /></span>
                  {b > 0 && <span className="or-badge">{b}</span>}
                </span>
                <span className="or-txt">{o.l}</span>
              </button>
            );
          })}
        </div>

        {rayo && (
          <svg key={rayo.key} ref={rayoRef} className="or-rayo" viewBox={`0 0 100 ${ALTO}`} aria-hidden="true">
            <defs>
              <linearGradient id="or-grad" gradientUnits="userSpaceOnUse" x1="50" y1={CY} x2={rayo.x} y2={rayo.y}>
                <stop offset="0" stopColor="#e6f4ff" />
                <stop offset="0.5" stopColor="#5fb2f5" />
                <stop offset="1" stopColor="#185FA5" />
              </linearGradient>
              <filter id="or-brillo" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="1.2" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <path d={rayo.d} className="or-chorro-ancho" pathLength="100" />
            <path d={rayo.d} className="or-chorro" pathLength="100" stroke="url(#or-grad)" filter="url(#or-brillo)" />
            <path d={rayo.d} className="or-chorro-luz" pathLength="100" />
            {[0, 1, 2, 3, 4].map((k) => (
              <circle key={k} r={0.95 - k * 0.12} fill="#e6f4ff" opacity="0">
                <animateMotion data-gota={k * 0.07} begin="indefinite" dur="0.5s" fill="freeze" path={rayo.d} />
                <animate data-gota={k * 0.07} attributeName="opacity" values="1;1;0.15" dur="0.5s" begin="indefinite" fill="freeze" />
              </circle>
            ))}
            <circle cx={rayo.x} cy={rayo.y} r="6" className="or-salpica" />
            <circle cx={rayo.x} cy={rayo.y} r="6" className="or-salpica s2" />
          </svg>
        )}

        <button className={"or-centro" + (activo ? " lanza" : "")} onClick={tocarLogo} aria-label="Aquatrisq">
          <span className="or-orbe" />
          <img src="/logo-aquatrisq.png" alt="" className="or-logo" />
          <svg viewBox="0 0 140 140" className="or-agua" aria-hidden="true">
            <defs>
              <linearGradient id="or-ag1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7cc0f7" stopOpacity=".42" /><stop offset="1" stopColor="#185FA5" stopOpacity=".7" /></linearGradient>
              <linearGradient id="or-ag2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe2ff" stopOpacity=".35" /><stop offset="1" stopColor="#378ADD" stopOpacity=".55" /></linearGradient>
            </defs>
            <g className="or-nivel" style={{ transform: `translateY(${nivel}px)` }}>
              <path fill="url(#or-ag2)">
                <animate attributeName="d" dur="5s" repeatCount="indefinite"
                  values="M0 0 Q35 -12 70 0 T140 0 V160 H0Z;M0 0 Q35 12 70 0 T140 0 V160 H0Z;M0 0 Q35 -12 70 0 T140 0 V160 H0Z" />
              </path>
              <path fill="url(#or-ag1)">
                <animate attributeName="d" dur="3.6s" repeatCount="indefinite"
                  values="M0 10 Q35 20 70 10 T140 10 V160 H0Z;M0 10 Q35 0 70 10 T140 10 V160 H0Z;M0 10 Q35 20 70 10 T140 10 V160 H0Z" />
              </path>
            </g>
            {[[40, 3.2, 0, 2.4], [100, 2.6, 1.1, 1.8], [72, 2.2, 0.5, 1.4]].map(([cx, dur, beg, r], k) => (
              <circle key={k} r={r} fill={superada ? "#ffd76a" : "#fff"} opacity=".85">
                <animate attributeName="cy" values={`142;${Math.max(20, nivel + 4)}`} dur={`${dur}s`} begin={`${beg}s`} repeatCount="indefinite" />
                <animate attributeName="cx" values={`${cx};${cx + 4};${cx - 2}`} dur={`${dur}s`} repeatCount="indefinite" />
              </circle>
            ))}
            {superada && [[28, 2.8, 0.3], [56, 3.4, 1.6], [88, 2.4, 0.9], [114, 3.0, 2.1]].map(([cx, dur, beg], k) => (
              <circle key={"o" + k} r="1.6" fill="#f5c344">
                <animate attributeName="cy" values={`142;${Math.max(14, nivel - 6)}`} dur={`${dur}s`} begin={`${beg}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="0;1;0" dur={`${dur}s`} begin={`${beg}s`} repeatCount="indefinite" />
              </circle>
            ))}
          </svg>
          <span className="or-reflejo" />
          {ondas.map((o) => <span key={o.id} className="or-onda" style={{ left: o.x, top: o.y }} />)}
        </button>
      </div>

      {meta && meta.meta > 0 && (
        <button className={"or-meta" + (superada ? " oro" : "")} onClick={() => onIr("inicio")}>
          {superada
            ? <>Récord del año · <strong>{Math.round(progreso * 100)}%</strong> de la meta anterior ({meta.label})</>
            : <>Meta del mes · <strong>{Math.round(progreso * 100)}%</strong> · faltan {fmtCLP(meta.meta - meta.actual)}</>}
        </button>
      )}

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
// Además del botón Inicio, muestra el menú de secciones (mismo orden que la órbita)
// para saltar de una a otra sin volver al inicio. Se desplaza hacia el lado si no cabe.
export function BarraCompacta({ titulo, onInicio, vista, onIr, avisos = {} }) {
  const items = [...ORBITA, ...MAS];
  const activo = useRef(null);
  useEffect(() => { activo.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }, [vista]);
  return (
    <div className="or-barra">
      <style>{cssBarra}</style>
      <button className="or-barra-ini" onClick={onInicio} aria-label="Volver al inicio">
        <img src="/logo-aquatrisq.png" alt="" width="28" height="28" /> <span>Inicio</span>
      </button>
      {onIr ? (
        <nav className="or-barra-nav" aria-label="Secciones">
          {items.map((o) => {
            const n = o.badge ? avisos[o.badge] || 0 : 0;
            const on = o.v === vista;
            return (
              <button key={o.v} ref={on ? activo : null} className={"or-barra-it" + (on ? " on" : "")} aria-current={on ? "page" : undefined} onClick={() => onIr(o.v)}>
                {o.l}
                {n > 0 && <span className="or-barra-badge">{n}</span>}
              </button>
            );
          })}
        </nav>
      ) : (
        <strong>{titulo}</strong>
      )}
    </div>
  );
}

const css = `
.or-wrap { max-width:460px; margin:0 auto; padding:4px 4px 96px; }
.or-top { display:flex; justify-content:space-between; align-items:center; gap:8px; margin:4px 2px 2px; color:#1f2d6b; font-size:17px; }
.or-hola { color:#6b7a90; font-weight:400; }
.or-top-btns { display:flex; gap:6px; }
.or-top-btns button { background:rgba(255,255,255,.8); border:1px solid #dbe6f3; color:#1f2d6b; border-radius:16px; padding:5px 10px; font:inherit; font-size:12px; cursor:pointer; }
.or-orbita { position:relative; width:min(94vw, 410px); aspect-ratio:1; margin:0 auto; touch-action:pan-y; user-select:none; -webkit-user-select:none; }
.or-halo { position:absolute; inset:-4%; border-radius:50%; background:radial-gradient(circle at 50% 50%, rgba(95,178,245,.28) 0%, rgba(95,178,245,.10) 38%, rgba(255,255,255,0) 66%); animation:or-respira 6s ease-in-out infinite; }
.or-aro { position:absolute; inset:9% 8%; border-radius:50%; border:1.5px dashed rgba(55,138,221,.45); animation:or-gira 160s linear infinite reverse; }
.or-aro2 { inset:auto; left:20%; width:60%; top:25.8%; height:48.4%; border:1px solid rgba(55,138,221,.18); animation:none; box-shadow:0 0 30px rgba(95,178,245,.25) inset; }
.or-giro { position:absolute; inset:0; z-index:2; }
.or-item { position:absolute; opacity:0; transform:translate(-50%,-50%) scale(var(--esc,1)); background:none; border:none; padding:0; font:inherit; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px; width:78px; transition:opacity .3s; -webkit-tap-highlight-color:transparent; }
.or-item img, .or-item svg { pointer-events:none; }
.or-burbuja { position:relative; width:54px; height:54px; border-radius:50%; display:flex; align-items:center; justify-content:center; color:var(--c);
  background:radial-gradient(circle at 32% 28%, #ffffff 0%, #f4f9ff 45%, #dcebfa 100%);
  box-shadow:0 8px 18px rgba(24,95,165,.18), 0 2px 4px rgba(24,95,165,.10), inset 0 -4px 8px rgba(24,95,165,.10), inset 0 2px 3px rgba(255,255,255,.9);
  transition:transform .25s cubic-bezier(.3,1.6,.5,1); }
.or-item:active .or-burbuja { transform:scale(.92); }
.or-ico { position:relative; z-index:2; display:flex; transition:color .3s; }
.or-mascara { position:absolute; inset:0; border-radius:50%; overflow:hidden; z-index:1; }
.or-llenado { position:absolute; left:-20%; right:-20%; bottom:-120%; height:120%; background:linear-gradient(180deg, #7cc0f7, #185FA5); border-radius:42%; z-index:1; }
.or-item.elegido .or-llenado { animation:or-llena .55s .38s cubic-bezier(.4,0,.2,1) forwards; }
.or-item.elegido .or-ico { color:#fff; transition-delay:.6s; }
.or-item.elegido .or-burbuja { transform:scale(1.18); box-shadow:0 0 0 6px rgba(95,178,245,.25), 0 10px 26px rgba(24,95,165,.35); }
.or-item.listo { opacity:1; }
.or-item.apagado { opacity:.35 !important; }
.or-badge { position:absolute; top:-5px; right:-7px; z-index:3; background:linear-gradient(180deg,#f06362,#d63b3a); color:#fff; font-size:11px; font-weight:700; border-radius:10px; padding:0 5px; line-height:18px; min-width:18px; box-shadow:0 2px 6px rgba(214,59,58,.4); }
.or-txt { font-size:11px; color:#1f2d6b; font-weight:700; white-space:nowrap; text-shadow:0 1px 0 #fff; }
.or-centro { position:absolute; left:50%; top:50%; width:42%; aspect-ratio:1; transform:translate(-50%,-50%); border-radius:50%; overflow:hidden; border:none; padding:0; cursor:pointer; z-index:1;
  background:radial-gradient(circle at 50% 45%, #ffffff 0%, #eef6ff 60%, #d7e9fb 100%);
  box-shadow:0 18px 40px rgba(24,95,165,.28), 0 0 0 3px rgba(255,255,255,.9), 0 0 0 5px rgba(55,138,221,.55), inset 0 -10px 24px rgba(24,95,165,.18);
  animation:or-flota 5s ease-in-out infinite; -webkit-tap-highlight-color:transparent; }
.or-centro.lanza { animation:or-late .5s ease-out; }
.or-logo { position:absolute; left:50%; top:50%; width:74%; aspect-ratio:1; object-fit:contain; transform:translate(-50%,-50%); border-radius:50%; z-index:1; }
.or-agua { position:absolute; inset:0; width:100%; height:100%; z-index:2; pointer-events:none; }
.or-reflejo { position:absolute; left:14%; top:8%; width:44%; height:26%; border-radius:50%; z-index:3; pointer-events:none;
  background:radial-gradient(ellipse at 50% 40%, rgba(255,255,255,.85), rgba(255,255,255,0) 70%); transform:rotate(-20deg); }
.or-onda { position:absolute; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; border:2px solid rgba(255,255,255,.9); z-index:4; pointer-events:none; animation:or-onda 1.1s ease-out forwards; }
.or-rayo { position:absolute; inset:0; width:100%; height:100%; z-index:3; pointer-events:none; overflow:visible; }
.or-chorro-ancho { fill:none; stroke:rgba(95,178,245,.25); stroke-width:4.2; stroke-linecap:round; stroke-dasharray:100; stroke-dashoffset:100; animation:or-traza .42s cubic-bezier(.5,0,.3,1) forwards, or-seca .5s .55s ease-in forwards; }
.or-chorro { fill:none; stroke-width:2.1; stroke-linecap:round; stroke-dasharray:100; stroke-dashoffset:100; animation:or-traza .42s cubic-bezier(.5,0,.3,1) forwards, or-seca .5s .55s ease-in forwards; }
.or-chorro-luz { fill:none; stroke:rgba(255,255,255,.9); stroke-width:.6; stroke-linecap:round; stroke-dasharray:6 94; stroke-dashoffset:100; animation:or-luz .7s .05s linear forwards; }
.or-salpica { fill:none; stroke:rgba(55,138,221,.6); stroke-width:.8; transform-box:fill-box; transform-origin:center; transform:scale(.3); opacity:0; animation:or-salpica .6s .38s ease-out forwards; }
.or-salpica.s2 { animation-delay:.5s; stroke:rgba(95,178,245,.45); }
@keyframes or-gira { to { transform:rotate(360deg); } }
@keyframes or-contra { to { transform:rotate(-360deg); } }
@keyframes or-flota { 0%,100% { transform:translate(-50%,-50%); } 50% { transform:translate(-50%,-52.5%); } }
@keyframes or-late { 0% { transform:translate(-50%,-50%) scale(1); } 35% { transform:translate(-50%,-50%) scale(.94); } 100% { transform:translate(-50%,-50%) scale(1); } }
@keyframes or-respira { 0%,100% { transform:scale(1); opacity:.9; } 50% { transform:scale(1.04); opacity:1; } }
@keyframes or-traza { to { stroke-dashoffset:0; } }
@keyframes or-seca { to { opacity:0; } }
@keyframes or-luz { to { stroke-dashoffset:-6; } }
@keyframes or-salpica { 0% { opacity:1; transform:scale(.3); } 100% { opacity:0; transform:scale(1.6); } }
@keyframes or-llena { to { bottom:-10%; } }
@keyframes or-onda { to { width:140px; height:140px; margin:-70px 0 0 -70px; opacity:0; } }
.or-nivel { transition:transform 1.8s cubic-bezier(.22,.9,.3,1); }
.or-meta { display:block; margin:14px auto 0; background:rgba(255,255,255,.9); border:1px solid #cfe2f6; color:#1f2d6b; border-radius:16px; padding:6px 12px; font:inherit; font-size:13px; cursor:pointer; }
.or-meta.oro { background:linear-gradient(180deg,#fff9e6,#fff1c7); border-color:#f1d58a; color:#7a5300; }
/* ── Paletas vivas ───────────────────────────────────── */
.or-fondo { position:absolute; inset:-12% -10%; border-radius:50%; pointer-events:none; filter:blur(6px);
  background:radial-gradient(circle at 22% 25%, rgba(65,168,255,.30), transparent 42%), radial-gradient(circle at 80% 30%, rgba(47,227,180,.26), transparent 40%),
             radial-gradient(circle at 25% 80%, rgba(181,131,255,.24), transparent 42%), radial-gradient(circle at 78% 78%, rgba(255,201,77,.24), transparent 40%); }
.tema-oceano .or-burbuja, .tema-turquesa .or-burbuja { background:linear-gradient(145deg, var(--g1), var(--g2)); color:#fff;
  box-shadow:0 10px 22px color-mix(in srgb, var(--g2) 45%, transparent), 0 2px 4px rgba(0,0,0,.08), inset 0 2px 5px rgba(255,255,255,.55), inset 0 -6px 10px rgba(0,0,0,.12); }
.tema-oceano .or-burbuja::after, .tema-turquesa .or-burbuja::after { content:""; position:absolute; left:16%; top:9%; width:46%; height:30%; border-radius:50%; background:radial-gradient(ellipse, rgba(255,255,255,.75), rgba(255,255,255,0) 70%); pointer-events:none; z-index:2; }
.tema-oceano .or-ico, .tema-turquesa .or-ico { filter:drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
.tema-oceano .or-llenado, .tema-turquesa .or-llenado { background:linear-gradient(180deg, rgba(255,255,255,.55), rgba(255,255,255,.15)); }
.tema-oceano .or-txt, .tema-turquesa .or-txt { color:#13235e; }
.tema-oceano .or-aro { border:2px dashed rgba(26,140,255,.55); }
.tema-oceano .or-halo { background:radial-gradient(circle, rgba(26,160,255,.38) 0%, rgba(26,160,255,.12) 40%, transparent 66%); }
.tema-oceano .or-centro, .tema-turquesa .or-centro { box-shadow:0 18px 44px rgba(10,95,224,.35), 0 0 0 4px #fff, 0 0 0 8px var(--anillo, #1a8cff), 0 0 34px 8px color-mix(in srgb, var(--anillo, #1a8cff) 40%, transparent), inset 0 -12px 26px rgba(10,95,224,.25); }
.tema-oceano .or-agua stop:first-child, .tema-turquesa .or-agua stop:first-child { stop-color:#38c6ff; }
.tema-oceano .or-agua stop:last-child { stop-color:#0a4fd0; }
/* Turquesa: todo en la gama del agua, con coral para lo urgente */
.tema-turquesa .or-fondo { background:radial-gradient(circle at 25% 25%, rgba(37,208,224,.32), transparent 45%), radial-gradient(circle at 78% 75%, rgba(8,168,201,.28), transparent 45%), radial-gradient(circle at 80% 20%, rgba(255,138,138,.18), transparent 40%); }
.tema-turquesa .or-aro { border:2px dashed rgba(8,180,200,.6); }
.tema-turquesa .or-halo { background:radial-gradient(circle, rgba(37,208,224,.42) 0%, rgba(37,208,224,.12) 40%, transparent 66%); }
.tema-turquesa .or-centro { --anillo:#10bfd0; }
.tema-turquesa .or-agua stop:last-child { stop-color:#0278a8; }
/* Vidrio: burbujas blancas con aro y brillo de color */
.tema-vidrio .or-burbuja { background:radial-gradient(circle at 32% 26%, #fff, #f3f8ff 60%, #e6f0fc); color:var(--g2);
  box-shadow:0 0 0 3px var(--g1), 0 0 18px 2px color-mix(in srgb, var(--g1) 55%, transparent), 0 10px 20px rgba(20,60,140,.15); }
.tema-vidrio .or-llenado { background:linear-gradient(180deg, var(--g1), var(--g2)); }
.tema-vidrio .or-txt { color:var(--g2); filter:saturate(1.2) brightness(.8); }
.tema-vidrio .or-aro { border:2px solid rgba(26,140,255,.25); box-shadow:0 0 22px rgba(26,140,255,.25); }
.tema-vidrio .or-centro { box-shadow:0 18px 44px rgba(10,95,224,.30), 0 0 0 3px #fff, 0 0 0 6px #7cc4ff, 0 0 40px 10px rgba(124,196,255,.45); }
.tema-vidrio .or-fondo { opacity:.7; }
/* ── Fondo vivo a pantalla completa + acabado "HD" ─────────────── */
.or-wrap { position:relative; z-index:1; min-height:calc(100svh - 24px); display:flex; flex-direction:column; }
.or-wrap .or-orbita { margin-top:auto; width:min(100%, 430px, calc((100svh - 190px) / 1.24)); aspect-ratio:100 / 124; }
.or-wrap { margin:-14px -10px 0; overflow-x:clip; max-width:none; width:auto; }
.or-item.calmo .or-burbuja { filter:saturate(.3) brightness(1.05); opacity:.7; box-shadow:0 4px 10px rgba(0,30,90,.15) !important; transform:scale(.9); }
.or-item.calmo .or-txt { opacity:.7; }
.or-item.calmo.elegido .or-burbuja { filter:none; opacity:1; }
.or-item.alerta .or-burbuja { animation:or-alerta 2.4s ease-in-out infinite; }
.or-item.alerta .or-txt { color:#fff; text-shadow:0 1px 3px rgba(0,20,70,.55); }
.tema-vidrio .or-item.alerta .or-txt { color:var(--g2); text-shadow:none; }
@keyframes or-alerta { 0%,100% { box-shadow:0 10px 22px color-mix(in srgb, var(--g2) 45%, transparent), 0 0 0 0 color-mix(in srgb, var(--g1) 55%, transparent); } 50% { box-shadow:0 10px 22px color-mix(in srgb, var(--g2) 45%, transparent), 0 0 0 9px color-mix(in srgb, var(--g1) 0%, transparent); } }
.or-wrap .or-meta { margin-bottom:auto; }
.or-bg { position:fixed; inset:0; z-index:-1; overflow:hidden; pointer-events:none; }
.tema-oceano .or-bg { background:radial-gradient(120% 70% at 50% 0%, #7fd3ff 0%, rgba(127,211,255,0) 60%), linear-gradient(165deg, #1fb6ff 0%, #0a7cff 42%, #2f4cff 78%, #5a2df0 100%); }
.tema-turquesa .or-bg { background:radial-gradient(120% 70% at 50% 0%, #8ff5ff 0%, rgba(143,245,255,0) 60%), linear-gradient(165deg, #12e0d4 0%, #00b8d4 40%, #0088c8 75%, #0060b0 100%); }
.tema-vidrio .or-bg { background:radial-gradient(120% 70% at 50% 0%, #ffffff 0%, rgba(255,255,255,0) 55%), linear-gradient(165deg, #b9ecff 0%, #8fd8ff 45%, #a9b8ff 100%); }
.or-burb { position:absolute; bottom:-30px; border-radius:50%; background:radial-gradient(circle at 30% 30%, rgba(255,255,255,.9), rgba(255,255,255,.15) 70%); box-shadow:0 0 10px rgba(255,255,255,.35); animation:or-sube 12s linear infinite; }
@keyframes or-sube { 0% { transform:translateY(0) translateX(0); opacity:0; } 10% { opacity:.8; } 50% { transform:translateY(-55vh) translateX(10px); } 100% { transform:translateY(-110vh) translateX(-8px); opacity:0; } }
.or-top { margin:6px 12px 4px; }
.or-saludo { font-size:19px; }
.tema-oceano .or-saludo, .tema-turquesa .or-saludo { color:#fff; text-shadow:0 2px 8px rgba(0,30,90,.35); }
.tema-oceano .or-hola, .tema-turquesa .or-hola { color:rgba(255,255,255,.85); }
.or-menu-btn { position:relative; width:42px; height:42px; border-radius:50%; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center;
  background:rgba(255,255,255,.22); color:#fff; box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55), 0 6px 16px rgba(0,30,90,.25); backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); }
.tema-vidrio .or-menu-btn { background:rgba(255,255,255,.7); color:#1f2d6b; }
.or-menu-punto { position:absolute; top:-2px; right:-2px; width:10px; height:10px; border-radius:50%; background:#ff3b5c; box-shadow:0 0 0 2px #fff; }
.or-menu-velo { position:fixed; inset:0; z-index:80; background:rgba(5,20,60,.25); backdrop-filter:blur(3px); -webkit-backdrop-filter:blur(3px); animation:or-aparece .18s ease-out; }
.or-menu { position:absolute; top:calc(12px + env(safe-area-inset-top)); right:12px; width:min(330px, calc(100vw - 24px)); max-height:calc(100vh - 40px); overflow-y:auto;
  background:#fff; border-radius:20px; padding:14px; box-shadow:0 20px 50px rgba(5,20,60,.35); transform-origin:top right; animation:or-despliega .22s cubic-bezier(.2,1.2,.4,1); }
@keyframes or-aparece { from { opacity:0; } }
@keyframes or-despliega { from { opacity:0; transform:scale(.85); } }
.or-paletas { display:flex; gap:8px; flex-wrap:wrap; }
.or-paleta { display:flex; align-items:center; gap:6px; border:1px solid #dbe6f3; background:#fff; border-radius:18px; padding:6px 10px 6px 6px; font:inherit; font-size:13px; color:#1f2d6b; cursor:pointer; }
.or-paleta span { width:20px; height:20px; border-radius:50%; }
.or-paleta.on { border-color:#1a8cff; box-shadow:0 0 0 2px rgba(26,140,255,.25); }
.p-oceano span { background:linear-gradient(135deg,#1fb6ff,#2f4cff); } .p-turquesa span { background:linear-gradient(135deg,#12e0d4,#0088c8); } .p-vidrio span { background:linear-gradient(135deg,#e8f8ff,#8fd8ff); box-shadow:inset 0 0 0 2px #7cc4ff; }
.or-menu-pie { display:flex; gap:8px; margin-top:14px; padding-top:12px; border-top:1px solid #eef2f7; }
.or-menu-pie button { flex:1; border:1px solid #dbe6f3; background:#f6f9fd; color:#1f2d6b; border-radius:12px; padding:9px; font:inherit; font-size:13px; cursor:pointer; }
/* Burbujas "HD": más saturadas, brillo especular y halo de color */
.tema-oceano .or-burbuja, .tema-turquesa .or-burbuja { width:50px; height:50px;
  background:radial-gradient(circle at 30% 25%, color-mix(in srgb, var(--g1) 55%, #fff) 0%, var(--g1) 38%, var(--g2) 100%);
  box-shadow:0 0 0 2.5px rgba(255,255,255,.85), 0 0 22px 3px color-mix(in srgb, var(--g1) 70%, transparent), 0 12px 24px rgba(0,20,80,.35), inset 0 -8px 12px rgba(0,0,0,.18), inset 0 3px 6px rgba(255,255,255,.6); }
.tema-oceano .or-txt, .tema-turquesa .or-txt { color:#fff; text-shadow:0 1px 2px rgba(0,20,70,.55), 0 0 10px rgba(0,30,90,.35); }
.tema-oceano .or-aro, .tema-turquesa .or-aro { border:2px dashed rgba(255,255,255,.6); }
.tema-oceano .or-aro2, .tema-turquesa .or-aro2 { border:1.5px solid rgba(255,255,255,.35); box-shadow:0 0 40px rgba(255,255,255,.25) inset; }
.tema-oceano .or-halo, .tema-turquesa .or-halo { background:radial-gradient(circle, rgba(255,255,255,.55) 0%, rgba(255,255,255,.16) 36%, transparent 64%); }
.tema-oceano .or-fondo, .tema-turquesa .or-fondo { opacity:.55; mix-blend-mode:screen; }
.tema-oceano .or-centro, .tema-turquesa .or-centro { box-shadow:0 20px 50px rgba(0,20,90,.45), 0 0 0 4px #fff, 0 0 0 9px rgba(255,255,255,.35), 0 0 60px 14px rgba(255,255,255,.45), inset 0 -12px 26px rgba(10,95,224,.25); }
.tema-oceano .or-meta, .tema-turquesa .or-meta { background:rgba(255,255,255,.2); color:#fff; border:1.5px solid rgba(255,255,255,.6); backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); text-shadow:0 1px 2px rgba(0,20,70,.4); }
.tema-oceano .or-meta.oro, .tema-turquesa .or-meta.oro { background:linear-gradient(180deg, rgba(255,226,120,.95), rgba(255,190,40,.95)); color:#5a3a00; border-color:#fff3c4; text-shadow:none; box-shadow:0 6px 20px rgba(255,180,0,.45); }
.tema-vidrio .or-burbuja { width:48px; height:48px; box-shadow:0 0 0 3.5px var(--g1), 0 0 24px 4px color-mix(in srgb, var(--g1) 70%, transparent), 0 12px 22px rgba(20,60,140,.22); }
@media (prefers-reduced-motion: reduce) { .or-centro, .or-halo, .or-aro { animation:none; } .or-nivel { transition:none; } }
.or-card { background:rgba(255,255,255,.92); border:1px solid #e3ecf7; border-radius:18px; padding:10px 12px; margin-top:12px; box-shadow:0 6px 18px rgba(24,95,165,.06); }
.or-card-tit { font-size:12px; color:#6b7a90; text-transform:uppercase; letter-spacing:.06em; margin-bottom:4px; }
.or-fila { width:100%; display:flex; justify-content:space-between; align-items:center; padding:10px 2px; background:none; border:none; border-bottom:1px solid #f0f3f8; font:inherit; font-size:14px; color:#1c2a3a; cursor:pointer; text-align:left; }
.or-fila:last-child { border-bottom:none; }
.or-pill { font-size:12px; font-weight:600; border-radius:10px; padding:1px 8px; margin-left:6px; }
.or-pill.rojo { background:#fcebeb; color:#a32d2d; }
.or-pill.ambar { background:#faeeda; color:#854f0b; }
.or-mas { display:flex; flex-wrap:wrap; gap:8px; }
.or-mas button { background:linear-gradient(180deg,#fafdff,#eef5fd); border:1px solid #dbe6f3; color:#1f2d6b; border-radius:18px; padding:7px 12px; font:inherit; font-size:13px; cursor:pointer; display:flex; align-items:center; }
`;
const cssFab = `
.or-fab { position:fixed; left:18px; bottom:calc(18px + env(safe-area-inset-bottom)); width:58px; height:58px; border-radius:50%; border:none; background:#0F6E56; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:60; box-shadow:0 6px 18px rgba(15,110,86,.35); }
`;
const cssBarra = `
.or-barra { display:flex; align-items:center; gap:12px; padding:10px 14px; background:#fff; border-bottom:1px solid #e3ecf7; position:sticky; top:0; z-index:40; }
.or-barra button { font:inherit; cursor:pointer; }
.or-barra-ini { flex:0 0 auto; display:flex; align-items:center; gap:6px; background:#f3f8fe; border:1px solid #dbe6f3; border-radius:18px; padding:4px 10px 4px 4px; font-size:13px; color:#1f2d6b; }
.or-barra img { border-radius:50%; }
.or-barra strong { color:#1f2d6b; font-size:16px; }
.or-barra-nav { flex:1 1 auto; min-width:0; display:flex; gap:4px; overflow-x:auto; scrollbar-width:none; -webkit-overflow-scrolling:touch; }
.or-barra-nav::-webkit-scrollbar { display:none; }
.or-barra-it { position:relative; flex:0 0 auto; display:flex; align-items:center; gap:5px; background:none; border:1px solid transparent; border-radius:16px; padding:6px 12px; font-size:13px; font-weight:600; color:#4a5878; white-space:nowrap; transition:background .15s, color .15s; }
.or-barra-it:hover { background:#f3f8fe; color:#1f2d6b; }
.or-barra-it.on { background:#185FA5; border-color:#185FA5; color:#fff; font-weight:700; }
.or-barra-badge { background:#e0453f; color:#fff; font-size:10px; font-weight:700; border-radius:9px; padding:0 5px; line-height:16px; min-width:16px; text-align:center; }
.or-barra-it.on .or-barra-badge { background:#fff; color:#185FA5; }
`;
