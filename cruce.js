/* ============================================================
   cruce.js — «Mi QR de cambio» y el cruce que se abre al escanearlo (Mi colección → Busco y cambio).
   ------------------------------------------------------------
   «El pase»: quien activa «Compartir mi colección» publica en qrCambio/<código> su colección para mostrar:
     { u: uid, n: nombre corto («Nicolás V.»), t, b: su busco, c: sus cartas (copias c, para cambio x, valor v, carpeta f),
       p: nombres de sus carpetas }. Las «me falta» no van.
   Lo lee cualquiera con el código, sin sesión (no se puede listar: reglas-firebase.json). El QR es permanente y lleva a
   coleccion.html?c=<código> (la vista pública); con sesión, desde ahí se abre el cruce en muro.html?cruce=<código>.
   El QR también puede ir en la imagen y el PDF del busco o de venta (coleccion.js → buscoimg.js).
   «Cambiar código» borra el pase viejo y publica uno nuevo (los QR ya compartidos dejan de servir); «Dejar de compartir» lo borra.
   El código vigente se guarda en colecciones/<uid>/qr. El pase se pone al día cuando la persona abre Mi colección.
   El cruce: lo que el otro tiene para cambio y está en mi busco, y lo mío para cambio que está en su busco.
   Se mide en plata con el valor que cada uno le puso a sus cartas. Anotarlo es opcional y solo toca MI colección.
   cruzar(busco, cartas) es pura y se prueba en node (pruebas/probar-cruce.mjs).
   ============================================================ */
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/* Las cartas (con x > 0) que sirven para un busco. Cada carta una vez, con la coincidencia más cercana.
   busco: { k: { id, n, a, q, l } }   cartas: { k: { id, n, a, l, x } } → [{ k, bk, tipo }] */
export function cruzar(busco, cartas){
  const r = new Map();
  for (const [k, c] of Object.entries(cartas || {})){
    if (!(c.x > 0)) continue;
    for (const [bk, b] of Object.entries(busco || {})){
      if (b.l && c.l !== b.l) continue;
      const mismo = c.id === b.id, igual = mismo && (!b.a || c.a === b.a);
      const sirve = b.q === "impresion" ? norm(c.n) === norm(b.n) : b.q === "acabado" ? mismo : igual;
      if (!sirve) continue;
      const tipo = igual ? "Exacta" : mismo ? "Otro acabado" : "Otra impresión";
      if (!r.has(k) || (tipo === "Exacta" && r.get(k).tipo !== "Exacta")) r.set(k, { k, bk, tipo });
    }
  }
  return [...r.values()];
}
/* «Nicolás Vallejos» → «Nicolás V.»: en el pase va el nombre corto, no el completo. */
export const corto = n => { const p = String(n || "").trim().split(/\s+/).filter(Boolean); return !p.length ? "Jugador" : (p[0] + (p.length > 1 ? " " + p[p.length - 1][0].toUpperCase() + "." : "")).slice(0, 40); };
/* El código del QR: 20 letras al azar (no se puede adivinar ni listar). */
const nuevoCodigo = () => { const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"; return [...crypto.getRandomValues(new Uint8Array(20))].map(b => L[b & 63]).join(""); };
/* Solo lo que necesita el cruce, sin campos de más (las reglas rechazan cualquier otro). */
const solo = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined && o[k] !== null && o[k] !== "").map(k => [k, o[k]]));

export function montarCruce({ db, uid, F, datos, guardar, nuevaClave, avisar, img, e, pesos, ICO, mismaFila, setDe }){
  const { ref, get, set, remove } = F;
  const caja = document.getElementById("coQR"), dlg = document.getElementById("coCr");
  const url = c => new URL("coleccion.html?" + (new URLSearchParams(location.search).get("emu") ? "emu=1&" : "") + "c=" + c, location.href).href;
  let nombre = null, ultimo = "";
  const miNombre = async () => nombre ??= corto((await get(ref(db, "usuarios/" + uid + "/nombre")).catch(() => null))?.val());

  /* el pase con lo de ahora; se escribe solo si cambió algo */
  async function publicar(c, fuerza){
    const D = datos();
    const pase = { u: uid, n: await miNombre(),
      b: Object.fromEntries(Object.entries(D.busco || {}).map(([k, b]) => [k, { ...solo(b, ["id", "n", "s", "a", "l", "q"]), img: b.img || "" }])),
      c: Object.fromEntries(Object.entries(D.cartas || {}).filter(([, x]) => !x.m).map(([k, x]) => [k, { ...solo(x, ["id", "n", "s", "a", "l", "c", "v"]), ...(x.x > 0 && { x: x.x }), ...(D.carpetas?.[x.f] && { f: x.f }), img: x.img || "" }])),
      p: Object.fromEntries(Object.entries(D.carpetas || {}).map(([k, f]) => [k, { n: f.n }])) };
    const firma = c + JSON.stringify(pase);
    if (!fuerza && firma === ultimo) return;
    ultimo = firma;
    // ponytail: reescribe el pase entero en cada cambio; con colecciones de miles de cartas, mandar solo lo que cambió (update).
    await set(ref(db, "qrCambio/" + c), { ...pase, t: Date.now() });
  }
  async function activar(){
    const c = nuevoCodigo();
    try { await publicar(c, true); await guardar({ qr: c }); }
    catch(err){ console.warn("QR de cambio", err); avisar("No se pudo activar", "Revisa la conexión e inténtalo de nuevo."); }
  }
  async function apagar(otro){
    const c = datos().qr; if (!c) return;
    try { await remove(ref(db, "qrCambio/" + c)); ultimo = ""; if (otro) await activar(); else await guardar({ qr: null }, ["Dejaste de compartir", "Tu QR anterior ya no sirve."]); }
    catch(err){ console.warn("QR de cambio", err); avisar("No se pudo cambiar", "Revisa la conexión e inténtalo de nuevo."); }
  }

  function pintar(){
    const c = datos().qr;
    if (!c){
      caja.innerHTML = `<div class="tit"><h2>Mi QR</h2></div>
        <p class="co-baj">Un QR fijo que lleva a tu colección: tus carpetas con sus cartas, lo que buscas y lo que tienes para cambio, con el valor que les pusiste.
        Lo puede abrir cualquiera que lo escanee, aunque no tenga cuenta; con su sesión iniciada además ve qué cartas pueden cambiar. Puedes ponerlo en tus imágenes y PDF.
        Se muestra tu nombre corto, nunca tu correo ni tus datos de contacto.</p>
        <button class="btn primario" type="button" data-qr="on">Compartir mi colección</button>`;
      return;
    }
    publicar(c).catch(err => console.warn("QR de cambio: no se pudo poner al día", err));
    const cs = Object.values(datos().cartas || {}).filter(x => !x.m);
    const n = cs.reduce((a, x) => a + (x.c || 1), 0);
    caja.innerHTML = `<div class="tit"><h2>Mi QR</h2><span class="pill ok">Compartiendo</span></div>
      <div class="qr-pase"><img src="${e(qrImgDe(url(c)))}" alt="QR que lleva a tu colección" width="180" height="180">
        <div><p class="co-baj">Te ven como <b>${e(nombre || "…")}</b>: ${n} ${n === 1 ? "carta" : "cartas"}, tu busco (${Object.keys(datos().busco || {}).length}) y para cambio (${cs.filter(x => x.x > 0).length}). Se pone al día cuando abres Mi colección; el QR no cambia.</p>
        <div class="acc-c"><a class="btn chico" href="${e(url(c))}" target="_blank" rel="noopener">Ver como la ven</a><button class="btn chico" type="button" data-qr="copiar">Copiar enlace</button><button class="btn chico" type="button" data-qr="bajar">Descargar QR</button></div>
        <div class="acc-c"><button class="btn chico" type="button" data-qr="nuevo">Cambiar código</button><button class="btn chico" type="button" data-qr="off">Dejar de compartir</button></div></div></div>`;
    if (nombre === null) miNombre().then(pintar);
  }
  let qrImgDe = () => "", QR = null;
  import("./qr.js?v=13a7fe981037").then(m => { QR = m; qrImgDe = m.qrImg; pintar(); });
  const AVISO = "Las imágenes, PDF y QR que ya compartiste van a dejar de funcionar.";
  caja.onclick = ev => {
    const b = ev.target.closest("[data-qr]"); if (!b) return;
    const q = b.dataset.qr;
    if (q === "on") activar();
    else if (q === "off"){ if (confirm("¿Dejar de compartir tu colección? " + AVISO)) apagar(false); }
    else if (q === "nuevo"){ if (confirm("¿Cambiar el código de tu QR? " + AVISO)) apagar(true); }
    else if (q === "copiar") navigator.clipboard?.writeText(url(datos().qr)).then(() => avisar("Enlace copiado", "Pégalo en un chat: lleva a tu colección."), () => {});
    else if (q === "bajar" && QR) QR.qrPng(url(datos().qr)).then(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "mi-qr-byepass.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  };

  /* ── el cruce, al llegar con ?cruce=<código> ── */
  let O = null, elegidas = new Set();
  async function abrir(c){
    let s; try { s = (await get(ref(db, "qrCambio/" + c))).val(); } catch(err){ s = undefined; }
    if (s === undefined) return avisar("No se pudo abrir el cruce", "Revisa la conexión.");
    if (!s) return avisar("Ese QR ya no sirve", "La otra persona dejó de compartir o cambió su código.");
    if (s.u === uid) return avisar("Ese es tu propio QR", "Muéstraselo a la otra persona para que lo escanee.");
    O = s; elegidas = new Set(); pintarCruce(); dlg.showModal();
  }
  const fila = (lado, m, c) => `<button type="button" class="cr-c" data-sel="${lado}:${e(m.k)}" aria-pressed="${elegidas.has(lado + ":" + m.k)}">
      ${img(c.img, c.n, "low", c.id.slice(c.id.lastIndexOf("-") + 1))}<span><b>${e(c.n)}</b><small>${e(c.s || setDe(c.id))} · ${e(c.a)}${c.l ? " · " + e(c.l.toUpperCase()) : ""}</small>
      <small class="${m.tipo === "Exacta" ? "ex" : "ce"}">${e(m.tipo)}${c.x > 1 ? " · tiene " + c.x : ""}</small><b class="valor">${c.v ? pesos(c.v) : "Sin valor"}</b></span></button>`;
  function pintarCruce(){
    const D = datos(), mias = Object.fromEntries(Object.entries(D.cartas || {}).filter(([, x]) => x.x > 0));
    const recibo = cruzar(D.busco, O.c), doy = cruzar(O.b, mias);
    const suma = (lista, de, lado) => lista.filter(m => elegidas.has(lado + ":" + m.k)).reduce((a, m) => ({ v: a.v + (de[m.k].v || 0), sin: a.sin + (de[m.k].v ? 0 : 1), n: a.n + 1 }), { v: 0, sin: 0, n: 0 });
    const R = suma(recibo, O.c, "r"), G = suma(doy, mias, "d"), dif = R.v - G.v;
    document.getElementById("coCrT").textContent = "Cruce con " + O.n;
    document.getElementById("coCrC").innerHTML = `
      <div class="cr-lado"><h3>${e(O.n)} te puede dar <span>${recibo.length}</span></h3>${recibo.map(m => fila("r", m, O.c[m.k])).join("") || `<p class="vacia">Nada de lo que tiene para cambio está en tu busco.</p>`}</div>
      <div class="cr-lado"><h3>Tú le puedes dar <span>${doy.length}</span></h3>${doy.map(m => fila("d", m, mias[m.k])).join("") || `<p class="vacia">Nada de lo que marcaste para cambio está en su busco.</p>`}</div>`;
    const sin = R.sin + G.sin;
    document.getElementById("coCrS").innerHTML = !R.n && !G.n ? `<p class="nota">Toca las cartas que se van a cambiar.</p>`
      : `<div class="cr-tot"><span>Te llevas <b>${pesos(R.v)}</b></span><span>Das <b>${pesos(G.v)}</b></span>
          <span class="parejo">${dif === 0 ? "Queda parejo" : dif > 0 ? `Para quedar parejo pones <b>${pesos(dif)}</b>` : `Para quedar parejo ${e(O.n)} pone <b>${pesos(-dif)}</b>`}</span></div>
        ${sin ? `<p class="nota">${sin} ${sin === 1 ? "carta no tiene" : "cartas no tienen"} valor: no ${sin === 1 ? "suma" : "suman"} en la cuenta.</p>` : ""}
        <button class="btn primario" type="button" id="coCrA">Anotar en mi colección</button><p class="nota">Opcional. Solo cambia tu colección y tu busco, no la de ${e(O.n)}${O.n.endsWith(".") ? "" : "."}</p>`;
  }
  dlg.addEventListener("click", ev => {
    const b = ev.target.closest("[data-sel]"); if (b){ const k = b.dataset.sel; elegidas.has(k) ? elegidas.delete(k) : elegidas.add(k); return pintarCruce(); }
    if (ev.target.closest("#coCrA")) anotar();
  });
  /* lo que recibo entra sin carpeta (y sale de mi busco); lo que doy baja una copia y una de «para cambio» */
  function anotar(){
    const D = datos(), r = {}, t = Date.now();
    for (const k of elegidas){
      const [lado, ck] = [k[0], k.slice(2)];
      if (lado === "r"){
        const c = O.c[ck], m = cruzar(D.busco, { [ck]: c })[0];
        const ya = mismaFila(D.cartas, c.id, c.a, "", c.l);
        if (ya) r[`cartas/${ya}/c`] = Math.min(999, D.cartas[ya].c + 1);
        else r["cartas/" + nuevaClave()] = { ...solo(c, ["id", "n", "s", "a", "l", "v"]), img: c.img || "", c: 1, t };
        if (m) r["busco/" + m.bk] = null;
      } else {
        const c = D.cartas[ck]; if (!c) continue;
        if (c.c <= 1) r["cartas/" + ck] = null;
        else { r[`cartas/${ck}/c`] = c.c - 1; r[`cartas/${ck}/x`] = c.x > 1 ? Math.min(c.x - 1, c.c - 1) : null; }
      }
    }
    guardar(r, ["Cambio anotado", "Tu colección y tu busco quedaron al día."]).then(() => dlg.close());
  }
  return { pintar, abrir, url };
}
