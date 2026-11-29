// ── Asistente por voz (FASE 1, solo consultas) ─────────────────────────
// Botón flotante con micrófono. Dicta en español de Chile (reconocimiento del navegador;
// si no está disponible, se escribe), envía la conversación a la función "asistente" y
// lee la respuesta en voz alta. Por ahora solo se muestra en el ambiente de desarrollo
// y para admin/operador (César y Jorge).
import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient.js";
import { SUPABASE_URL } from "./config.js";

const DOMINIO_PRODUCCION = "aquatrisq-pedidos.vercel.app";
export const asistenteHabilitado = (rol) =>
  (rol === "admin" || rol === "operador") &&
  typeof window !== "undefined" && window.location.hostname !== DOMINIO_PRODUCCION;

const Reconocimiento = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function Asistente() {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState([]); // { role, content }
  const [texto, setTexto] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const [pensando, setPensando] = useState(false);
  const [voz, setVoz] = useState(() => { try { return localStorage.getItem("aq_asis_voz") !== "0"; } catch { return true; } });
  const recRef = useRef(null);
  const finRef = useRef(null);

  useEffect(() => { finRef.current?.scrollIntoView({ behavior: "smooth" }); }, [mensajes, pensando]);
  useEffect(() => { try { localStorage.setItem("aq_asis_voz", voz ? "1" : "0"); } catch { /* noop */ } }, [voz]);

  function hablar(t) {
    if (!voz || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t.replace(/[*_#`]/g, ""));
    u.lang = "es-CL";
    const v = window.speechSynthesis.getVoices().find((x) => /^es(-|_)(CL|419|MX|US)/i.test(x.lang)) || window.speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang));
    if (v) u.voice = v;
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  }

  async function enviar(pregunta) {
    const q = String(pregunta || "").trim();
    if (!q || pensando) return;
    const hist = [...mensajes, { role: "user", content: q }];
    setMensajes(hist); setTexto(""); setPensando(true);
    try {
      const { data } = await supabase.auth.getSession();
      const tok = data.session?.access_token;
      const r = await fetch(`${SUPABASE_URL}/functions/v1/asistente`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ mensajes: hist.slice(-12) }),
      });
      const j = await r.json().catch(() => ({}));
      const resp = j.ok ? j.respuesta : (j.error || "No pude responder ahora.");
      setMensajes((m) => [...m, { role: "assistant", content: resp }]);
      hablar(resp);
    } catch {
      setMensajes((m) => [...m, { role: "assistant", content: "Sin conexión con el asistente. Intenta de nuevo." }]);
    } finally { setPensando(false); }
  }

  function escuchar() {
    if (!Reconocimiento) return;
    if (escuchando) { recRef.current?.stop(); return; }
    window.speechSynthesis?.cancel();
    const rec = new Reconocimiento();
    rec.lang = "es-CL"; rec.interimResults = true; rec.continuous = false;
    let final = "";
    rec.onresult = (e) => {
      let parcial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript; else parcial += e.results[i][0].transcript;
      }
      setTexto((final + " " + parcial).trim());
    };
    rec.onend = () => { setEscuchando(false); if (final.trim()) enviar(final); };
    rec.onerror = () => setEscuchando(false);
    recRef.current = rec;
    setEscuchando(true);
    rec.start();
  }

  return (
    <>
      <style>{css}</style>
      {!abierto && (
        <button className="as-fab" aria-label="Abrir asistente" onClick={() => setAbierto(true)}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"/></svg>
        </button>
      )}
      {abierto && (
        <div className="as-panel" role="dialog" aria-label="Asistente Aquatrisq">
          <div className="as-head">
            <div><strong>Asistente Trisq</strong><span>Desarrollo · solo consultas</span></div>
            <div className="as-head-btns">
              <button onClick={() => { setVoz(!voz); window.speechSynthesis?.cancel(); }} aria-label={voz ? "Silenciar" : "Activar voz"}>{voz ? "🔊" : "🔇"}</button>
              <button onClick={() => { setMensajes([]); window.speechSynthesis?.cancel(); }} aria-label="Nueva conversación">↺</button>
              <button onClick={() => { setAbierto(false); recRef.current?.stop(); window.speechSynthesis?.cancel(); }} aria-label="Cerrar">✕</button>
            </div>
          </div>
          <div className="as-body">
            {mensajes.length === 0 && (
              <div className="as-ayuda">
                <p>Pregúntame por voz o escribe. Por ejemplo:</p>
                {["¿Cuánto debe Gabriela Benítez casa 72?", "¿Qué entregas tiene Ítalo mañana?", "¿Cuánto tenemos por cobrar?", "¿Qué pedidos faltan por entregar?"].map((e) => (
                  <button key={e} className="as-chip" onClick={() => enviar(e)}>{e}</button>
                ))}
              </div>
            )}
            {mensajes.map((m, i) => <div key={i} className={"as-msg " + (m.role === "user" ? "yo" : "ia")}>{m.content}</div>)}
            {pensando && <div className="as-msg ia as-puntos"><span /><span /><span /></div>}
            <div ref={finRef} />
          </div>
          <form className="as-pie" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={escuchando ? "Te escucho…" : "Escribe o toca el micrófono"} />
            {Reconocimiento && (
              <button type="button" className={"as-mic" + (escuchando ? " on" : "")} onClick={escuchar} aria-label={escuchando ? "Detener" : "Hablar"}>
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"/></svg>
              </button>
            )}
            <button type="submit" className="as-enviar" disabled={!texto.trim() || pensando} aria-label="Enviar">➤</button>
          </form>
        </div>
      )}
    </>
  );
}

const css = `
.as-fab { position:fixed; right:18px; bottom:calc(18px + env(safe-area-inset-bottom)); width:58px; height:58px; border-radius:50%; border:none; background:#185FA5; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:60; box-shadow:0 6px 18px rgba(24,95,165,.35); }
.as-panel { position:fixed; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); width:min(380px, calc(100vw - 24px)); height:min(560px, calc(100vh - 90px)); background:#fff; border:1px solid #dbe6f3; border-radius:18px; display:flex; flex-direction:column; z-index:61; box-shadow:0 12px 36px rgba(15,40,80,.18); overflow:hidden; }
.as-head { display:flex; justify-content:space-between; align-items:center; padding:12px 14px; background:#f3f8fe; border-bottom:1px solid #e3ecf7; }
.as-head strong { display:block; color:#1f2d6b; font-size:15px; }
.as-head span { font-size:11px; color:#6b7a90; }
.as-head-btns { display:flex; gap:4px; }
.as-head-btns button { background:none; border:none; font-size:17px; width:34px; height:34px; border-radius:8px; cursor:pointer; color:#1f2d6b; }
.as-body { flex:1; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:8px; }
.as-ayuda p { margin:0 0 8px; color:#6b7a90; font-size:13px; }
.as-chip { display:block; width:100%; text-align:left; background:#f3f8fe; border:1px solid #dbe6f3; color:#1f2d6b; border-radius:10px; padding:9px 11px; margin-bottom:6px; font:inherit; font-size:13px; cursor:pointer; }
.as-msg { max-width:86%; padding:9px 12px; border-radius:14px; font-size:14px; line-height:1.45; white-space:pre-wrap; }
.as-msg.yo { align-self:flex-end; background:#185FA5; color:#fff; border-bottom-right-radius:4px; }
.as-msg.ia { align-self:flex-start; background:#f1f4f8; color:#1c2a3a; border-bottom-left-radius:4px; }
.as-puntos { display:flex; gap:4px; }
.as-puntos span { width:7px; height:7px; border-radius:50%; background:#8aa0b8; animation:asp 1s infinite ease-in-out; }
.as-puntos span:nth-child(2) { animation-delay:.15s; } .as-puntos span:nth-child(3) { animation-delay:.3s; }
@keyframes asp { 0%,80%,100% { opacity:.3; transform:translateY(0) } 40% { opacity:1; transform:translateY(-3px) } }
.as-pie { display:flex; gap:6px; padding:10px; border-top:1px solid #e3ecf7; }
.as-pie input { flex:1; min-width:0; font-size:16px; padding:9px 11px; border:1px solid #d5dfeb; border-radius:10px; }
.as-mic, .as-enviar { width:42px; height:42px; border-radius:50%; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:16px; flex:none; }
.as-mic { background:#e6f1fb; color:#185FA5; }
.as-mic.on { background:#E24B4A; color:#fff; animation:asl 1.2s infinite; }
.as-enviar { background:#185FA5; color:#fff; }
.as-enviar:disabled { opacity:.4; cursor:default; }
@keyframes asl { 0%,100% { box-shadow:0 0 0 0 rgba(226,75,74,.45) } 50% { box-shadow:0 0 0 8px rgba(226,75,74,0) } }
`;
