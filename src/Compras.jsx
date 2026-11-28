// ── Menú Compras (nov-2026) ─────────────────────────────────────────────
// Consolida en Aquatrisq todas las compras (generales y a proveedores directos)
// que antes se cerraban en DispatchTrack. Nada de esto se envía a DT.
//
// - Cualquier perfil registra compras y puede inscribir un proveedor nuevo al vuelo.
// - Proveedores de agua (Fine, Aguas Altas): mismo menú fijo de 4 ítems y el mismo
//   precio (tabla precios_proveedor, fila general '*').
// - Demás proveedores: ítems libres, con histórico y "Repetir" compras anteriores.
// - Pago: pagado (con medio) o pendiente. Pendientes → Pagos proveedor; pagadas en
//   efectivo → descuentan de la caja del chofer que compró.
// - Clasificación general / proveedor directo: viene del proveedor y se puede
//   ajustar después (admin/operador).
// - Las compras que llegan por foto (atajo de iPhone) quedan "por revisar".
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabaseClient.js";
import { SUPABASE_URL } from "./config.js";

export const ITEMS_AGUA = [
  { codigo: "recarga_20", descripcion: "Recarga 20 L" },
  { codigo: "recarga_1012", descripcion: "Recarga 10/12 L" },
  { codigo: "bidon_nuevo_20", descripcion: "Bidón nuevo 20 L" },
  { codigo: "bidon_nuevo_12", descripcion: "Bidón nuevo 12 L" },
];
const PRECIO_BASE = { recarga_20: 600, recarga_1012: 300, bidon_nuevo_20: 2200, bidon_nuevo_12: 2000 };
export const MEDIOS_COMPRA = [
  { v: "efectivo_ruta", l: "Efectivo (caja del chofer)" },
  { v: "transferencia", l: "Transferencia" },
  { v: "tarjeta", l: "Tarjeta" },
  { v: "credito_fine", l: "Crédito Fine" },
  { v: "otro", l: "Otro" },
];
const CLASIF = { proveedor_directo: "Proveedor directo", general: "Compra general" };
const COMPRADORES = ["Italo Loiza", "César Ortiz", "Jorge Martínez", "Oficina"];

const hoyCL = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const fmtFecha = (f) => { if (!f) return "—"; const [y, m, d] = String(f).slice(0, 10).split("-"); return `${d}-${m}-${y}`; };
const lineaVacia = () => ({ key: crypto.randomUUID(), codigo: null, descripcion: "", cantidad: 1, precio_unit: 0 });
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

function formVacio(comprador) {
  return {
    fecha: hoyCL(), proveedor_id: "", clasificacion: "", comprador: comprador || "",
    lineas: [lineaVacia()], agua: { recarga_20: 0, recarga_1012: 0, bidon_nuevo_20: 0, bidon_nuevo_12: 0 },
    estado_pago: "pendiente", medio_pago: "efectivo_ruta", fecha_pago: hoyCL(),
    documento_tipo: "boleta", documento_numero: "", nota: "", foto: null, editId: null,
  };
}

export default function Compras({ rol, perfilNombre, distChofer, CLP }) {
  const puedeGestionar = rol === "admin" || rol === "operador";
  const compradorDef = distChofer || (perfilNombre && !/^(Administrador|Operador|Gerencia)$/i.test(perfilNombre) ? perfilNombre : "");
  const [tab, setTab] = useState("nueva");
  const [proveedores, setProveedores] = useState([]);
  const [compras, setCompras] = useState([]);
  const [itemsPorCompra, setItemsPorCompra] = useState({});
  const [pagosApp, setPagosApp] = useState({});
  const [precioAgua, setPrecioAgua] = useState(PRECIO_BASE);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [f, setF] = useState(() => formVacio(compradorDef));
  const [guardando, setGuardando] = useState(false);
  const [nuevoProv, setNuevoProv] = useState(null); // { nombre, rut }
  const [filtroProv, setFiltroProv] = useState("");
  const [filtroMes, setFiltroMes] = useState(hoyCL().slice(0, 7));
  const [filtroEstado, setFiltroEstado] = useState("");
  const [abierta, setAbierta] = useState(null);
  const [miClave, setMiClave] = useState(null); // clave del atajo de iPhone del usuario

  async function cargarClave() {
    const { data: u } = await supabase.auth.getUser();
    if (!u?.user) return;
    const { data } = await supabase.from("aq_atajos").select("clave, activo, ultimo_uso").eq("perfil_id", u.user.id).eq("activo", true).order("created_at", { ascending: false }).limit(1);
    setMiClave((data || [])[0] || false);
  }
  async function generarClave() {
    setError("");
    const { data: u } = await supabase.auth.getUser();
    if (!u?.user) return;
    if (miClave?.clave) await supabase.from("aq_atajos").update({ activo: false }).eq("clave", miClave.clave);
    const { data, error: e } = await supabase.from("aq_atajos").insert({ perfil_id: u.user.id, nombre: perfilNombre || null }).select().single();
    if (e) { setError("No se pudo generar la clave: " + e.message); return; }
    setMiClave(data); setOk("Clave del atajo generada.");
  }

  async function cargar() {
    setCargando(true); setError("");
    try {
      const desde = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
      const [rp, rc, rpr, rpg] = await Promise.all([
        supabase.from("proveedores").select("*").order("nombre"),
        supabase.from("compras").select("*").gte("fecha", desde).order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
        supabase.from("precios_proveedor").select("*").eq("proveedor", "*").order("vigente_desde", { ascending: false }).order("id", { ascending: false }).limit(1),
        supabase.from("pagos_proveedor").select("numero_guia, pagado, abonado, fecha_pago").like("numero_guia", "CP-%"),
      ]);
      if (rp.error) throw rp.error;
      if (rc.error) throw rc.error;
      setProveedores(rp.data || []);
      setCompras(rc.data || []);
      const pr = (rpr.data || [])[0];
      if (pr) setPrecioAgua({ ...PRECIO_BASE, ...Object.fromEntries(ITEMS_AGUA.map(({ codigo }) => [codigo, pr[codigo] ?? PRECIO_BASE[codigo]])) });
      const pm = {}; (rpg.data || []).forEach((p) => { pm[p.numero_guia] = p; });
      setPagosApp(pm);
      const ids = (rc.data || []).map((c) => c.id);
      const its = {};
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await supabase.from("compra_items").select("*").in("compra_id", ids.slice(i, i + 200));
        (data || []).forEach((it) => { (its[it.compra_id] = its[it.compra_id] || []).push(it); });
      }
      setItemsPorCompra(its);
    } catch (e) {
      setError("No se pudieron cargar las compras: " + (e?.message || e));
    } finally { setCargando(false); }
  }
  useEffect(() => { cargar(); }, []);
  useEffect(() => { if (!f.comprador && compradorDef) setF((x) => ({ ...x, comprador: compradorDef })); }, [compradorDef]);

  const provSel = proveedores.find((p) => p.id === f.proveedor_id) || null;
  const esAgua = provSel?.tipo_items === "agua";
  const provActivos = proveedores.filter((p) => p.activo || p.id === f.proveedor_id);

  const totalForm = useMemo(() => {
    if (esAgua) return ITEMS_AGUA.reduce((s, { codigo }) => s + (Number(f.agua[codigo]) || 0) * (precioAgua[codigo] || 0), 0);
    return f.lineas.reduce((s, l) => s + Math.round((Number(l.cantidad) || 0) * (Number(l.precio_unit) || 0)), 0);
  }, [f, esAgua, precioAgua]);

  // Histórico del proveedor elegido (para sugerencias y "Repetir").
  const histProv = useMemo(() => compras.filter((c) => c.proveedor_id && c.proveedor_id === f.proveedor_id && !c.anulada), [compras, f.proveedor_id]);
  const sugerencias = useMemo(() => {
    const m = new Map();
    histProv.forEach((c) => (itemsPorCompra[c.id] || []).forEach((it) => {
      if (!it.codigo && !m.has(norm(it.descripcion))) m.set(norm(it.descripcion), it);
    }));
    return [...m.values()];
  }, [histProv, itemsPorCompra]);

  const pagadaCompra = (c) => c.estado_pago === "pagado" || !!pagosApp[c.numero]?.pagado;

  function elegirProveedor(id) {
    if (id === "__nuevo") { setNuevoProv({ nombre: "", rut: "" }); return; }
    const p = proveedores.find((x) => x.id === id);
    setF((x) => ({ ...x, proveedor_id: id, clasificacion: p?.clasificacion || "", lineas: [lineaVacia()] }));
  }

  async function crearProveedor() {
    const nombre = String(nuevoProv?.nombre || "").trim();
    if (nombre.length < 2) { setError("Escribe el nombre del proveedor."); return; }
    const existe = proveedores.find((p) => norm(p.nombre) === norm(nombre));
    if (existe) { elegirProveedor(existe.id); setNuevoProv(null); return; }
    setError("");
    const { data, error: e } = await supabase.from("proveedores")
      .insert({ nombre, rut: String(nuevoProv.rut || "").trim() || null, tipo_items: "libre", creado_por: perfilNombre || null })
      .select().single();
    if (e) { setError("No se pudo crear el proveedor: " + e.message); return; }
    setProveedores((ps) => [...ps, data].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    setF((x) => ({ ...x, proveedor_id: data.id, clasificacion: "", lineas: [lineaVacia()] }));
    setNuevoProv(null);
    setOk(`Proveedor "${data.nombre}" inscrito.`);
  }

  // Precarga el formulario con una compra anterior (Repetir) o para editarla.
  function cargarEnForm(c, editar) {
    const its = itemsPorCompra[c.id] || [];
    const prov = proveedores.find((p) => p.id === c.proveedor_id);
    const agua = { recarga_20: 0, recarga_1012: 0, bidon_nuevo_20: 0, bidon_nuevo_12: 0 };
    its.forEach((it) => { if (it.codigo && agua[it.codigo] !== undefined) agua[it.codigo] += Number(it.cantidad) || 0; });
    const libres = its.filter((it) => !it.codigo).map((it) => ({ key: crypto.randomUUID(), codigo: null, descripcion: it.descripcion, cantidad: Number(it.cantidad) || 1, precio_unit: it.precio_unit }));
    setF({
      ...formVacio(editar ? c.comprador : (compradorDef || c.comprador)),
      proveedor_id: c.proveedor_id || "", clasificacion: c.clasificacion || prov?.clasificacion || "",
      agua, lineas: libres.length ? libres : [lineaVacia()],
      ...(editar ? {
        fecha: c.fecha, estado_pago: c.estado_pago, medio_pago: c.medio_pago || "efectivo_ruta", fecha_pago: c.fecha_pago || c.fecha,
        documento_tipo: c.documento_tipo || "boleta", documento_numero: c.documento_numero || "", nota: c.nota || "", editId: c.id,
      } : {}),
    });
    setTab("nueva"); setOk(editar ? `Editando ${c.numero}.` : `Compra ${c.numero} cargada para repetir: revisa cantidades y precios.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function validar() {
    if (!f.proveedor_id) return "Elige el proveedor (o inscribe uno nuevo).";
    if (!f.fecha) return "Indica la fecha de la compra.";
    if (!f.comprador) return "Indica quién hizo la compra.";
    if (esAgua) {
      if (!ITEMS_AGUA.some(({ codigo }) => Number(f.agua[codigo]) > 0)) return "Ingresa al menos una cantidad.";
    } else {
      const ls = f.lineas.filter((l) => String(l.descripcion).trim() || Number(l.precio_unit) > 0);
      if (!ls.length) return "Agrega al menos un ítem.";
      if (ls.some((l) => !String(l.descripcion).trim())) return "Cada ítem necesita una descripción.";
      if (ls.some((l) => !(Number(l.cantidad) > 0) || Number(l.precio_unit) < 0)) return "Revisa cantidades y precios.";
    }
    if (f.estado_pago === "pagado" && !f.medio_pago) return "Indica el medio de pago.";
    return "";
  }

  async function guardar() {
    const err = validar();
    if (err) { setError(err); return; }
    setGuardando(true); setError(""); setOk("");
    try {
      let respaldo_path = undefined;
      if (f.foto) {
        const ext = (f.foto.name.split(".").pop() || "jpg").toLowerCase();
        const ruta = `${f.fecha.slice(0, 7)}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error: eUp } = await supabase.storage.from("respaldos-compras").upload(ruta, f.foto, { contentType: f.foto.type || "image/jpeg" });
        if (eUp) throw new Error("No se pudo subir la foto: " + eUp.message);
        respaldo_path = ruta;
      }
      const lineas = esAgua
        ? ITEMS_AGUA.filter(({ codigo }) => Number(f.agua[codigo]) > 0).map(({ codigo, descripcion }) => ({ codigo, descripcion, cantidad: Number(f.agua[codigo]), precio_unit: precioAgua[codigo] || 0 }))
        : f.lineas.filter((l) => String(l.descripcion).trim()).map((l) => ({ codigo: null, descripcion: String(l.descripcion).trim(), cantidad: Number(l.cantidad), precio_unit: Math.round(Number(l.precio_unit) || 0) }));
      const cab = {
        fecha: f.fecha, proveedor_id: provSel.id, proveedor_nombre: provSel.nombre,
        clasificacion: f.clasificacion || provSel.clasificacion || null, comprador: f.comprador,
        total: totalForm, estado_pago: f.estado_pago,
        medio_pago: f.estado_pago === "pagado" ? f.medio_pago : null,
        fecha_pago: f.estado_pago === "pagado" ? (f.fecha_pago || f.fecha) : null,
        documento_tipo: f.documento_tipo || null, documento_numero: String(f.documento_numero || "").trim() || null,
        nota: String(f.nota || "").trim() || null, updated_at: new Date().toISOString(),
        ...(respaldo_path ? { respaldo_path } : {}),
      };
      let compra;
      if (f.editId) {
        const { data, error: e } = await supabase.from("compras").update({ ...cab, por_revisar: false }).eq("id", f.editId).select().single();
        if (e) throw e;
        compra = data;
        const { error: eDel } = await supabase.from("compra_items").delete().eq("compra_id", compra.id);
        if (eDel) throw eDel;
      } else {
        const { data, error: e } = await supabase.from("compras").insert({ ...cab, registrado_por: perfilNombre || null, origen: "app" }).select().single();
        if (e) throw e;
        compra = data;
      }
      const { error: eIt } = await supabase.from("compra_items").insert(lineas.map((l) => ({ ...l, compra_id: compra.id })));
      if (eIt) throw eIt;
      setOk(`${f.editId ? "Compra actualizada" : "Compra registrada"}: ${compra.numero} · ${provSel.nombre} · ${CLP(compra.total)} · ${compra.estado_pago === "pagado" ? "pagada" : "pendiente de pago"}.`);
      setF(formVacio(compradorDef));
      await cargar();
    } catch (e) {
      setError("No se pudo guardar la compra: " + (e?.message || e));
    } finally { setGuardando(false); }
  }

  async function actualizar(c, cambios, msg) {
    setError("");
    const { error: e } = await supabase.from("compras").update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", c.id);
    if (e) { setError("No se pudo actualizar: " + e.message); return; }
    setCompras((cs) => cs.map((x) => x.id === c.id ? { ...x, ...cambios } : x));
    if (msg) setOk(msg);
  }
  async function verFoto(c) {
    const { data, error: e } = await supabase.storage.from("respaldos-compras").createSignedUrl(c.respaldo_path, 600);
    if (e) { setError("No se pudo abrir la foto: " + e.message); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }
  async function actualizarProveedor(p, cambios) {
    const { error: e } = await supabase.from("proveedores").update(cambios).eq("id", p.id);
    if (e) { setError("No se pudo actualizar el proveedor: " + e.message); return; }
    setProveedores((ps) => ps.map((x) => x.id === p.id ? { ...x, ...cambios } : x));
  }

  const lista = compras.filter((c) =>
    (!filtroProv || c.proveedor_id === filtroProv) &&
    (!filtroMes || String(c.fecha).slice(0, 7) === filtroMes) &&
    (!filtroEstado || (filtroEstado === "pendiente" ? !pagadaCompra(c) && !c.anulada
      : filtroEstado === "pagada" ? pagadaCompra(c) && !c.anulada
      : filtroEstado === "revisar" ? c.por_revisar && !c.anulada
      : filtroEstado === "anulada" ? c.anulada : true)));
  const vigentes = lista.filter((c) => !c.anulada);
  const totLista = vigentes.reduce((s, c) => s + (c.total || 0), 0);
  const pendLista = vigentes.filter((c) => !pagadaCompra(c)).reduce((s, c) => s + Math.max(0, (c.total || 0) - (Number(pagosApp[c.numero]?.abonado) || 0)), 0);
  const porRevisar = compras.filter((c) => c.por_revisar && !c.anulada).length;
  const meses = [...new Set(compras.map((c) => String(c.fecha).slice(0, 7)))].sort().reverse();

  return (
    <>
      <style>{cssCompras}</style>
      <section className="aq-card">
        <div className="aq-row-head">
          <h2>Compras</h2>
          <div className="cp-tabs">
            <button className={tab === "nueva" ? "on" : ""} onClick={() => setTab("nueva")}>{f.editId ? "Editando" : "Nueva compra"}</button>
            <button className={tab === "historial" ? "on" : ""} onClick={() => setTab("historial")}>
              Historial{porRevisar > 0 && <span className="cp-dot">{porRevisar}</span>}
            </button>
            {puedeGestionar && <button className={tab === "proveedores" ? "on" : ""} onClick={() => setTab("proveedores")}>Proveedores</button>}
            <button className={tab === "atajo" ? "on" : ""} onClick={() => { setTab("atajo"); if (miClave === null) cargarClave(); }}>Atajo iPhone</button>
          </div>
        </div>
        <p className="aq-muted" style={{ marginTop: -6 }}>
          Compras generales y a proveedores directos, todo dentro de Aquatrisq (ya no se registran en DispatchTrack).
        </p>
        {error && <div className="aq-result bad">{error}</div>}
        {ok && <div className="aq-result ok">{ok}</div>}
      </section>

      {tab === "nueva" && (
        <section className="aq-card">
          <div className="aq-grid">
            <label>Fecha de la compra
              <input type="date" value={f.fecha} max={hoyCL()} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
            </label>
            <label>Quién compró
              <input list="cp-compradores" value={f.comprador} onChange={(e) => setF({ ...f, comprador: e.target.value })} placeholder="Nombre" />
              <datalist id="cp-compradores">{COMPRADORES.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="cp-span2">Proveedor
              <select value={f.proveedor_id} onChange={(e) => elegirProveedor(e.target.value)}>
                <option value="">— Elige proveedor —</option>
                {provActivos.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.tipo_items === "agua" ? " · agua" : ""}</option>)}
                <option value="__nuevo">+ Inscribir proveedor nuevo…</option>
              </select>
            </label>
          </div>

          {nuevoProv && (
            <div className="cp-box">
              <strong>Proveedor nuevo</strong>
              <div className="aq-grid" style={{ marginTop: 8 }}>
                <label>Nombre
                  <input value={nuevoProv.nombre} autoFocus onChange={(e) => setNuevoProv({ ...nuevoProv, nombre: e.target.value })} placeholder="Ej.: Ferretería El Sol" />
                </label>
                <label>RUT (opcional)
                  <input value={nuevoProv.rut} onChange={(e) => setNuevoProv({ ...nuevoProv, rut: e.target.value })} placeholder="76.123.456-7" />
                </label>
              </div>
              <div className="cp-actions">
                <button className="aq-btn-sec" onClick={crearProveedor}>Inscribir y usar</button>
                <button className="aq-link" onClick={() => setNuevoProv(null)}>Cancelar</button>
              </div>
            </div>
          )}

          {provSel && esAgua && (
            <div className="cp-box">
              <strong>Ítems de agua</strong>
              <span className="aq-mini" style={{ display: "block" }}>Mismo menú y precio para Fine y Aguas Altas (precio general vigente).</span>
              <div className="cp-agua">
                {ITEMS_AGUA.map(({ codigo, descripcion }) => (
                  <label key={codigo}>
                    <span>{descripcion} <em>{CLP(precioAgua[codigo])} c/u</em></span>
                    <input className="aq-num" type="number" min="0" step="1" inputMode="numeric" value={f.agua[codigo] || ""}
                      placeholder="0"
                      onChange={(e) => setF({ ...f, agua: { ...f.agua, [codigo]: Math.max(0, Math.round(Number(e.target.value) || 0)) } })} />
                  </label>
                ))}
              </div>
            </div>
          )}

          {provSel && !esAgua && (
            <div className="cp-box">
              <div className="cp-head">
                <strong>Ítems</strong>
                {histProv.length > 0 && (
                  <button className="aq-link" onClick={() => cargarEnForm(histProv[0], false)}>↻ Repetir última compra ({fmtFecha(histProv[0].fecha)})</button>
                )}
              </div>
              {sugerencias.length > 0 && (
                <div className="cp-sug">
                  <span className="aq-mini">Comprados antes:</span>
                  {sugerencias.slice(0, 12).map((s) => (
                    <button key={s.id} className="aq-chip" onClick={() => setF({ ...f, lineas: [...f.lineas.filter((l) => String(l.descripcion).trim()), { ...lineaVacia(), descripcion: s.descripcion, precio_unit: s.precio_unit }] })}>
                      {s.descripcion} · {CLP(s.precio_unit)}
                    </button>
                  ))}
                </div>
              )}
              {f.lineas.map((l, i) => (
                <div key={l.key} className="cp-linea">
                  <input placeholder="Descripción" value={l.descripcion} list="cp-sug-desc"
                    onChange={(e) => { const ls = [...f.lineas]; ls[i] = { ...l, descripcion: e.target.value }; setF({ ...f, lineas: ls }); }} />
                  <input className="aq-num" type="number" min="0" step="any" inputMode="decimal" value={l.cantidad} title="Cantidad"
                    onChange={(e) => { const ls = [...f.lineas]; ls[i] = { ...l, cantidad: e.target.value }; setF({ ...f, lineas: ls }); }} />
                  <input className="aq-num" type="number" min="0" step="1" inputMode="numeric" value={l.precio_unit || ""} placeholder="Precio unit." title="Precio unitario"
                    onChange={(e) => { const ls = [...f.lineas]; ls[i] = { ...l, precio_unit: e.target.value }; setF({ ...f, lineas: ls }); }} />
                  <button className="aq-link" aria-label="Quitar ítem" onClick={() => setF({ ...f, lineas: f.lineas.length > 1 ? f.lineas.filter((x) => x.key !== l.key) : [lineaVacia()] })}>✕</button>
                </div>
              ))}
              <datalist id="cp-sug-desc">{sugerencias.map((s) => <option key={s.id} value={s.descripcion} />)}</datalist>
              <button className="aq-btn-sec" style={{ marginTop: 6 }} onClick={() => setF({ ...f, lineas: [...f.lineas, lineaVacia()] })}>+ Agregar ítem</button>
            </div>
          )}

          {provSel && (
            <>
              <div className="cp-total"><span>Total</span><strong>{CLP(totalForm)}</strong></div>
              <div className="aq-grid">
                <label>Pago
                  <select value={f.estado_pago} onChange={(e) => setF({ ...f, estado_pago: e.target.value })}>
                    <option value="pagado">Pagado</option>
                    <option value="pendiente">Pendiente (queda en Pagos proveedor)</option>
                  </select>
                </label>
                {f.estado_pago === "pagado" ? (
                  <label>Medio de pago
                    <select value={f.medio_pago} onChange={(e) => setF({ ...f, medio_pago: e.target.value })}>
                      {MEDIOS_COMPRA.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                    </select>
                  </label>
                ) : <span />}
                {f.estado_pago === "pagado" && (
                  <label>Fecha de pago
                    <input type="date" value={f.fecha_pago} max={hoyCL()} onChange={(e) => setF({ ...f, fecha_pago: e.target.value })} />
                  </label>
                )}
                <label>Documento
                  <select value={f.documento_tipo} onChange={(e) => setF({ ...f, documento_tipo: e.target.value })}>
                    <option value="boleta">Boleta</option>
                    <option value="factura">Factura</option>
                    <option value="sin_documento">Sin documento</option>
                  </select>
                </label>
                {f.documento_tipo !== "sin_documento" && (
                  <label>N° documento
                    <input value={f.documento_numero} onChange={(e) => setF({ ...f, documento_numero: e.target.value })} placeholder="Folio" />
                  </label>
                )}
                <label>Foto de la boleta o factura
                  <input type="file" accept="image/*" capture="environment" onChange={(e) => setF({ ...f, foto: e.target.files?.[0] || null })} />
                </label>
                {puedeGestionar && (
                  <label>Clasificación
                    <select value={f.clasificacion} onChange={(e) => setF({ ...f, clasificacion: e.target.value })}>
                      <option value="">Por clasificar</option>
                      <option value="proveedor_directo">Proveedor directo</option>
                      <option value="general">Compra general</option>
                    </select>
                  </label>
                )}
                <label className="cp-span2">Nota (opcional)
                  <input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej.: para ruta de Ítalo, pedido SUD…" />
                </label>
              </div>
              {f.estado_pago === "pagado" && f.medio_pago === "efectivo_ruta" && (
                <p className="aq-mini" style={{ marginTop: 8 }}>Se descuenta del efectivo a rendir de {f.comprador || "quien compró"}.</p>
              )}
              <button className="aq-btn" onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : f.editId ? "Guardar cambios" : "Registrar compra"}</button>
              {f.editId && <button className="aq-link" style={{ marginTop: 8 }} onClick={() => { setF(formVacio(compradorDef)); setOk(""); }}>Cancelar edición</button>}
            </>
          )}
        </section>
      )}

      {tab === "historial" && (
        <section className="aq-card">
          <div className="cp-filtros">
            <select value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)}>
              <option value="">Todos los meses</option>
              {meses.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={filtroProv} onChange={(e) => setFiltroProv(e.target.value)}>
              <option value="">Todos los proveedores</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todas</option>
              <option value="pendiente">Pendientes de pago</option>
              <option value="pagada">Pagadas</option>
              <option value="revisar">Por revisar (foto)</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>
          <div className="cp-resumen">
            <div><span>Compras</span><strong>{vigentes.length}</strong></div>
            <div><span>Total</span><strong>{CLP(totLista)}</strong></div>
            <div><span>Pendiente de pago</span><strong className={pendLista > 0 ? "bad" : ""}>{CLP(pendLista)}</strong></div>
          </div>
          {cargando && <p className="aq-muted">Cargando…</p>}
          {!cargando && lista.length === 0 && <p className="aq-muted">No hay compras con estos filtros.</p>}
          <div className="cp-lista">
            {lista.map((c) => {
              const its = itemsPorCompra[c.id] || [];
              const pagada = pagadaCompra(c);
              const abierto = abierta === c.id;
              const propia = c.user_id && (Date.now() - new Date(c.created_at).getTime()) < 86400000;
              return (
                <div key={c.id} className={"cp-fila" + (c.anulada ? " anulada" : "")}>
                  <button className="cp-fila-head" onClick={() => setAbierta(abierto ? null : c.id)}>
                    <span className="cp-f1">
                      <strong>{c.proveedor_nombre}</strong>
                      <em>{c.numero} · {fmtFecha(c.fecha)} · {c.comprador || "—"}{c.clasificacion ? " · " + CLASIF[c.clasificacion] : ""}</em>
                    </span>
                    <span className="cp-f2">
                      <strong>{CLP(c.total)}</strong>
                      {c.anulada ? <span className="aq-badge">Anulada</span>
                        : c.por_revisar ? <span className="aq-badge warn">Por revisar</span>
                        : pagada ? <span className="aq-badge ok">Pagada</span>
                        : <span className="aq-badge warn">Pendiente</span>}
                    </span>
                  </button>
                  {abierto && (
                    <div className="cp-det">
                      {its.length === 0 && <p className="aq-mini">Sin ítems registrados.</p>}
                      {its.map((it) => (
                        <div key={it.id} className="cp-det-it">
                          <span>{Number(it.cantidad).toLocaleString("es-CL")} × {it.descripcion}</span>
                          <span>{CLP(it.precio_unit)} · <strong>{CLP(it.subtotal)}</strong></span>
                        </div>
                      ))}
                      <p className="aq-mini">
                        {pagada ? `Pagada${c.medio_pago ? " · " + (MEDIOS_COMPRA.find((m) => m.v === c.medio_pago)?.l || c.medio_pago) : ""}${c.fecha_pago ? " · " + fmtFecha(c.fecha_pago) : ""}${pagosApp[c.numero]?.pagado ? " (registrada en Pagos proveedor)" : ""}`
                          : `Pendiente de pago${Number(pagosApp[c.numero]?.abonado) > 0 ? " · abonado " + CLP(pagosApp[c.numero].abonado) : ""}`}
                        {c.documento_tipo && c.documento_tipo !== "sin_documento" ? ` · ${c.documento_tipo === "factura" ? "Factura" : "Boleta"} ${c.documento_numero || "s/n"}` : ""}
                        {c.registrado_por ? ` · registró ${c.registrado_por}` : ""}{c.origen === "atajo" ? " · vía foto (atajo)" : ""}
                      </p>
                      {c.nota && <p className="aq-mini">Nota: {c.nota}</p>}
                      <div className="cp-actions">
                        {c.respaldo_path && <button className="aq-btn-sec" onClick={() => verFoto(c)}>Ver foto</button>}
                        {!c.anulada && c.proveedor_id && <button className="aq-btn-sec" onClick={() => cargarEnForm(c, false)}>↻ Repetir</button>}
                        {!c.anulada && (puedeGestionar || propia) && <button className="aq-btn-sec" onClick={() => cargarEnForm(c, true)}>Editar</button>}
                        {!c.anulada && puedeGestionar && (
                          <select className="cp-mini-sel" value={c.clasificacion || ""} onChange={(e) => actualizar(c, { clasificacion: e.target.value || null }, `${c.numero} clasificada.`)}>
                            <option value="">Por clasificar</option>
                            <option value="proveedor_directo">Proveedor directo</option>
                            <option value="general">Compra general</option>
                          </select>
                        )}
                        {!c.anulada && puedeGestionar && !pagada && (
                          <span className="aq-mini">Para pagarla o abonar, usa Pagos proveedor.</span>
                        )}
                        {puedeGestionar && (
                          <button className="aq-link" onClick={() => actualizar(c, { anulada: !c.anulada }, c.anulada ? `${c.numero} reactivada.` : `${c.numero} anulada.`)}>
                            {c.anulada ? "Reactivar" : "Anular"}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === "atajo" && (
        <section className="aq-card">
          <h2>Compras por foto (atajo de iPhone)</h2>
          <p className="aq-muted" style={{ marginTop: 0 }}>
            Saca una foto a la boleta o factura y compártela al atajo "Compra Aquatrisq". La compra queda registrada a tu nombre con la foto,
            y si falta algún dato aparece en Historial como "Por revisar" para completarla aquí.
          </p>
          {miClave === null && <p className="aq-muted">Cargando…</p>}
          {miClave === false && <button className="aq-btn-sec" onClick={generarClave}>Generar mi clave</button>}
          {miClave && miClave.clave && (
            <div className="cp-box">
              <div className="aq-mini">Dirección (URL) del atajo</div>
              <code className="cp-code">{SUPABASE_URL}/functions/v1/compra-foto</code>
              <div className="aq-mini" style={{ marginTop: 8 }}>Cabecera <strong>x-aq-atajo</strong> (tu clave personal, no la compartas)</div>
              <code className="cp-code">{miClave.clave}</code>
              <div className="cp-actions">
                <button className="aq-btn-sec" onClick={() => navigator.clipboard?.writeText(miClave.clave).then(() => setOk("Clave copiada."))}>Copiar clave</button>
                <button className="aq-link" onClick={generarClave}>Generar una nueva (desactiva la anterior)</button>
              </div>
              <p className="aq-mini" style={{ marginTop: 8 }}>
                El atajo envía por POST un JSON con <code>imagenes</code> (foto en base64), <code>texto</code> opcional y <code>pago</code>:
                pagado_efectivo, pagado_transferencia, pagado_tarjeta o pendiente.
                {miClave.ultimo_uso ? ` Último uso: ${new Date(miClave.ultimo_uso).toLocaleString("es-CL")}.` : ""}
              </p>
            </div>
          )}
        </section>
      )}

      {tab === "proveedores" && puedeGestionar && (
        <section className="aq-card">
          <p className="aq-muted" style={{ marginTop: 0 }}>
            "Agua" usa el menú fijo de 4 ítems con el precio general; "Libre" permite ítems y precios libres.
            La clasificación es la que toma por defecto cada compra nueva.
          </p>
          <div className="cp-lista">
            {proveedores.map((p) => (
              <div key={p.id} className="cp-prov">
                <span className="cp-f1">
                  <strong>{p.nombre}</strong>
                  <em>{p.rut || "sin RUT"}{p.creado_por ? " · inscrito por " + p.creado_por : ""}</em>
                </span>
                <select className="cp-mini-sel" value={p.tipo_items} onChange={(e) => actualizarProveedor(p, { tipo_items: e.target.value })}>
                  <option value="agua">Agua</option>
                  <option value="libre">Libre</option>
                </select>
                <select className="cp-mini-sel" value={p.clasificacion || ""} onChange={(e) => actualizarProveedor(p, { clasificacion: e.target.value || null })}>
                  <option value="">Por clasificar</option>
                  <option value="proveedor_directo">Proveedor directo</option>
                  <option value="general">Compra general</option>
                </select>
                <label className="cp-check"><input type="checkbox" checked={p.activo} onChange={(e) => actualizarProveedor(p, { activo: e.target.checked })} /> Activo</label>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

const cssCompras = `
.cp-tabs { display:flex; gap:6px; flex-wrap:wrap; }
.cp-tabs button { border:1px solid var(--line); background:#fff; color:var(--navy); font:inherit; font-size:13px; font-weight:600; padding:7px 12px; border-radius:20px; cursor:pointer; position:relative; }
.cp-tabs button.on { background:var(--navy); color:#fff; border-color:var(--navy); }
.cp-dot { background:#e0a400; color:#fff; font-size:11px; border-radius:10px; padding:1px 6px; margin-left:6px; }
.cp-span2 { grid-column:1 / -1; }
.cp-box { border:1px solid var(--line); border-radius:12px; padding:12px; margin-top:12px; background:#f8fbff; }
.cp-head { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
.cp-agua { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; }
.cp-agua label { display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--navy); font-weight:600; }
.cp-agua em { font-style:normal; color:var(--muted); font-weight:500; font-size:12px; }
.cp-sug { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:8px 0; }
.cp-linea { display:grid; grid-template-columns:1fr 70px 110px 24px; gap:6px; align-items:center; margin-top:6px; }
.cp-total { display:flex; justify-content:space-between; align-items:baseline; margin:14px 0 10px; padding:10px 12px; border-radius:10px; background:#eef6ff; }
.cp-total strong { font-family:'Fraunces',serif; font-size:24px; color:var(--navy); }
.cp-actions { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px; }
.cp-actions .aq-btn-sec { width:auto; }
.cp-filtros { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }
.cp-resumen { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin:12px 0; }
.cp-resumen div { background:#f6f9fd; border:1px solid var(--line); border-radius:10px; padding:8px 10px; display:flex; flex-direction:column; }
.cp-resumen span { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:.05em; }
.cp-resumen strong { font-size:17px; color:var(--navy); }
.cp-resumen strong.bad { color:var(--bad); }
.cp-lista { display:flex; flex-direction:column; gap:6px; }
.cp-fila { border:1px solid var(--line); border-radius:10px; background:#fff; }
.cp-fila.anulada { opacity:.55; }
.cp-fila-head { width:100%; display:flex; justify-content:space-between; gap:10px; align-items:center; padding:10px 12px; background:none; border:none; font:inherit; cursor:pointer; text-align:left; }
.cp-f1 { display:flex; flex-direction:column; min-width:0; }
.cp-f1 strong { color:var(--navy); font-size:14px; }
.cp-f1 em { font-style:normal; font-size:12px; color:var(--muted); }
.cp-f2 { display:flex; flex-direction:column; align-items:flex-end; gap:3px; white-space:nowrap; }
.cp-det { padding:0 12px 12px; border-top:1px dashed var(--line); }
.cp-det-it { display:flex; justify-content:space-between; gap:10px; font-size:13px; padding:6px 0; border-bottom:1px solid #f0f3f8; }
.cp-mini-sel { width:auto; padding:6px 8px; font-size:13px; }
.cp-prov { display:grid; grid-template-columns:1fr auto auto auto; gap:8px; align-items:center; border:1px solid var(--line); border-radius:10px; padding:8px 10px; }
.cp-check { display:flex; gap:4px; align-items:center; font-size:13px; white-space:nowrap; }
.cp-check input { width:auto; }
.cp-code { display:block; word-break:break-all; margin-top:4px; padding:6px 8px; }
@media (max-width: 640px) {
  .cp-filtros, .cp-resumen { grid-template-columns:1fr 1fr; }
  .cp-agua { grid-template-columns:1fr; }
  .cp-linea { grid-template-columns:1fr 56px 90px 20px; }
  .cp-prov { grid-template-columns:1fr 1fr; }
}
`;
