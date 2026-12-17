/* ============================================================
   coleccion.js — «Mi colección», la pestaña del muro: carpetas con tapa a gusto, el avance de cada set,
   lo que busco y lo que tengo para cambio.
   ------------------------------------------------------------
   Es privada: vive en colecciones/<uid> y solo la lee y escribe su dueño (reglas-firebase.json). En la base
   va lo mínimo para pintar cada carta (id, nombre, set, ruta de la foto, acabado); la foto, los acabados que
   existen y la lista de cada set se piden a TCGdex (api.tcgdex.net / assets.tcgdex.net) y no se guardan acá.
   El acabado se muestra como texto: nunca un brillo dibujado encima de la carta (no sería fiel al real).
   Lo carga muro.html la primera vez que se abre la pestaña: montar(db, uid, raiz).
   ============================================================ */
const API = "https://api.tcgdex.net/v2/en/", FOTO = "https://assets.tcgdex.net/en/";
export const TAPAS = { "#1D1F24":"Negro", "#1B2C49":"Navy", "#B4503B":"Coral", "#B88A27":"Mostaza", "#2F6F5F":"Menta", "#54498F":"Lila" };
export const TIRADORES = { "#7BD389":"Verde", "#F58D76":"Coral", "#F3CF64":"Mostaza", "#8EC9F0":"Celeste", "#E9ECF2":"Blanco" };
export const QUIERO = { exacta:"Solo esta (exacta)", acabado:"Cualquier acabado", impresion:"Cualquier impresión" };
const POR_HOJA = 18;

/* El nombre de un acabado de TCGdex (variants_detailed): «Reverse Poké Ball», «Holo con sello»… */
export const acabado = v => v.foil ? "Reverse " + ({ pokeball:"Poké Ball", masterball:"Master Ball", cosmos:"Cosmos" }[v.foil] || v.foil)
  : ({ normal:"Normal", reverse:"Reverse", holo:"Holo", firstEdition:"1.ª edición" }[v.type] || v.type || "Normal") + (v.stamp ? " con sello" : "");
/* «sv08.5-011» → «sv08.5» */
export const setDe = id => id.slice(0, id.lastIndexOf("-"));
/* La ruta de la foto («sv/sv08.5/011») sale de la dirección que da TCGdex. */
export const rutaFoto = url => (url || "").startsWith(FOTO) ? url.slice(FOTO.length) : "";
/* Solo el TCG físico: TCGdex mezcla las cartas de Pokémon TCG Pocket (la app), todas en la serie «tcgp». */
export const esPocket = ruta => ruta.startsWith("tcgp/");
const foto = (r, t = "low") => FOTO + r + "/" + t + ".webp";
/* Agregar la misma carta con el mismo acabado a la misma carpeta suma copias en vez de repetir la fila (las «me falta» no cuentan). */
export const mismaFila = (cartas, id, a, f) => Object.keys(cartas || {}).find(k => { const c = cartas[k]; return !c.m && c.id === id && c.a === a && (c.f || "") === (f || ""); });
/* Los bolsillos de una carpeta: cada carta va en su lugar «o» (si dos piden el mismo, gana la primera);
   las que no tienen lugar llenan los vacíos en orden de llegada. filas = [[clave, carta]] ordenadas por t. Devuelve [clave | null]. */
export function acomodar(filas){
  const s = [], puesta = new Set();
  for (const [k, c] of filas) if (Number.isInteger(c.o) && s[c.o] === undefined){ s[c.o] = k; puesta.add(k); }
  let i = 0;
  for (const [k] of filas) if (!puesta.has(k)){ while (s[i] !== undefined) i++; s[i] = k; }
  return Array.from(s, k => k ?? null);
}
/* Cambia de lugar lo que hay en los bolsillos «de» y «a» (vacío incluido). Devuelve el lugar de cada carta: { clave: o }. */
export function mover(bolsillos, de, a){
  const s = bolsillos.slice(); while (s.length <= Math.max(de, a)) s.push(null);
  [s[de], s[a]] = [s[a], s[de]];
  const r = {}; s.forEach((k, i) => { if (k) r[k] = i; }); return r;
}
/* Lo que tengo de cada set: copias por id. */
export function porSet(cartas){
  const S = {};
  for (const c of Object.values(cartas || {})){ if (c.m) continue; const s = setDe(c.id); (S[s] ??= { nombre: c.s || s, ids: {} }).ids[c.id] = (S[s].ids[c.id] || 0) + c.c; }
  return S;
}

/* TCGdex: la lista de sets (en orden de salida, para que las búsquedas muestren primero lo nuevo) y cada set con sus cartas.
   Un set se guarda 7 días en el teléfono: la lista de un set ya salido no cambia. */
let LISTA_SETS = null;
const sets = () => LISTA_SETS ??= fetch(API + "sets").then(r => r.ok ? r.json() : []).then(l => new Map(l.map((s, i) => [s.id, { orden: i, nombre: s.name }]))).catch(() => (LISTA_SETS = null, new Map()));
const SET_MEM = new Map();
function setTcg(id){
  if (SET_MEM.has(id)) return SET_MEM.get(id);
  const k = "tcgdexSet1:" + id;
  let g = null; try { g = JSON.parse(localStorage.getItem(k) || "null"); } catch(e){ /* sin almacenamiento: se pide igual */ }
  const p = g && Date.now() - g.t < 7 * 864e5 ? Promise.resolve(g.d)
    : fetch(API + "sets/" + encodeURIComponent(id)).then(r => r.ok ? r.json() : null).then(j => {
        if (!j) return null;
        const d = { nombre: j.name, cartas: (j.cards || []).map(c => ({ id: c.id, n: c.localId, nombre: c.name, img: rutaFoto(c.image) })) };
        try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch(e){ /* sin espacio: no pasa nada */ }
        return d;
      }).catch(() => null);
  p.then(d => { if (!d) SET_MEM.delete(id); });
  SET_MEM.set(id, p);
  return p;
}
const cartaTcg = id => fetch(API + "cards/" + encodeURIComponent(id)).then(r => r.ok ? r.json() : null).catch(() => null);

const ICO = {
  mas: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  ordenar: '<svg class="ico" viewBox="0 0 24 24"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/></svg>',
  ok: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  son: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path class="ondas" d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>',
  cerca: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  cerrar: '<svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  lupa: '<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>'
};

export async function montar(db, uid, raiz){
  /* Firebase se importa acá y no arriba: así las cuentas de este módulo se prueban en node (pruebas/probar-coleccion.mjs). */
  const { ref, onValue, update, push } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
  const base = ref(db, "colecciones/" + uid);
  const $ = id => raiz.querySelector("#" + id);
  const e = s => esc(String(s ?? ""));
  let D = { cartas: {}, carpetas: {}, busco: {} }, listo = false;
  let vista = "carpetas", sel = null, hojaC = 0, ordenando = false, arr = null, moviendo = false, tomada = null, arrC = null;
  let setSel = null, sVista = "num", sFiltro = "todas", sHoja = 0, elegida = null, SET = null;

  raiz.innerHTML = `
  <div class="co-cab">
    <div><h1>Mi <em>colección</em></h1><p class="co-baj">Tus carpetas, el avance de cada set, lo que buscas y lo que puedes cambiar. Solo tú la ves.</p></div>
    <div class="co-acc"><button class="btn" type="button" data-abrir="busco">Agregar a mi busco</button><button class="btn primario" type="button" data-abrir="coleccion">${ICO.mas}Agregar carta</button></div>
  </div>
  <div class="co-cifras" id="coCif"></div>
  <div class="seg co-sub" role="tablist" aria-label="Partes de la colección">
    <button role="tab" type="button" data-v="carpetas">Carpetas</button><button role="tab" type="button" data-v="sets">Sets</button><button role="tab" type="button" data-v="busco">Busco y cambio</button></div>
  <p class="co-cargando" id="coCarg">Cargando tu colección…</p>

  <section data-vista="carpetas" id="coCarp" hidden aria-label="Carpetas">
    <div class="tit"><p class="co-nota0">Toca una carpeta para abrirla y agregarle cartas. Arrástralas para ordenarlas.</p>
      <button class="btn chico" type="button" id="coOrd" aria-pressed="false">${ICO.ordenar}<span>Ordenar</span></button></div>
    <div class="estante" id="coEst" aria-label="Tus carpetas"></div>
    <div class="zona" id="coZona">
      <section class="mesa-c" aria-labelledby="coAbTit">
        <div class="tit"><button class="btn chico co-volver" type="button" id="coVolver">‹ Mis carpetas</button><h2 id="coAbTit"></h2>
          <span class="acc-c"><button class="btn chico" type="button" id="coCerca" title="También con doble clic o doble toque en la carpeta">${ICO.cerca}Ver de cerca</button><button class="btn chico" type="button" id="coMov" aria-pressed="false">${ICO.ordenar}<span>Ordenar cartas</span></button><button class="btn chico" type="button" id="coTapaBtn">Editar tapa</button><button class="btn chico solo-ico" type="button" id="coSon" aria-label="Sonido al pasar las hojas">${ICO.son}</button></span></div>
        <div class="mesa-vista"><div class="abierto" id="coAb"><div class="pag" id="coIzq"></div><div class="lomoC"></div><div class="pag" id="coDer"></div><span class="tiradorC"></span></div></div>
        <div class="paginar"><button class="btn chico" type="button" id="coAnt">‹ Anterior</button><span id="coPag"></span><button class="btn chico" type="button" id="coSig">Siguiente ›</button></div>
        <p class="nota" id="coAbNota"></p>
      </section>
      <aside class="card panel-c" aria-labelledby="coPTit">
        <h3 id="coPTit">${ICO.lupa}Agregar cartas</h3>
        <p class="co-dest" id="coDest"></p>
        <form class="buscar" id="coPF" role="search"><input id="coPQ" type="search" placeholder="Busca una carta: Eevee, Pikachu ex…" aria-label="Nombre de la carta" autocomplete="off"><button class="btn primario" type="submit" aria-label="Buscar">${ICO.lupa}</button></form>
        <div class="resultados anchos" id="coPRes"><p class="nota">Escribe el nombre como sale en la carta (en inglés). Tocas una, eliges el acabado y si la tienes o te falta, y queda en esta carpeta.</p></div>
        <div class="det-panel" id="coPDet" hidden></div>
      </aside>
    </div>
  </section>

  <section data-vista="sets" hidden aria-label="Sets">
    <div class="s-wrap">
      <div class="card">
        <div class="vacio" id="coSVacio" hidden><p>Cuando agregues cartas aparecen acá sus sets, con lo que tienes y lo que te falta.</p><button class="btn primario chico" type="button" data-abrir="coleccion">${ICO.mas}Agregar carta</button></div>
        <div id="coSCont">
        <div class="chips" id="coSChips"></div>
        <div class="s-barra"><h2 id="coSTit"></h2><div class="seg" id="coSVista"><button type="button" data-v="num">Números</button><button type="button" data-v="carp">Carpeta</button></div></div>
        <div class="bar"><i id="coSBar"></i></div>
        <div class="chips" id="coSFil"><button type="button" data-f="todas">Todas</button><button type="button" data-f="faltan">Me faltan</button><button type="button" data-f="rep">Repetidas</button><button type="button" data-f="busco">En mi busco</button></div>
        <div class="numeros" id="coNums"></div>
        <div id="coSCarp" hidden>
          <div class="abierto" id="coSAb"><div class="pag" id="coSIzq"></div><div class="lomoC"></div><div class="pag" id="coSDer"></div><span class="tiradorC"></span></div>
          <div class="paginar"><button class="btn chico" type="button" id="coSAnt">‹ Anterior</button><span id="coSPag"></span><button class="btn chico" type="button" id="coSSig">Siguiente ›</button></div>
        </div>
        <div class="leyb"><span><i class="si"></i>La tienes</span><span><i></i>Te falta</span><span><i class="si rep"></i>Repetida</span><span><i class="bus"></i>En tu busco</span></div>
        </div>
      </div>
      <aside class="card ver" id="coVer" aria-live="polite"></aside>
    </div>
  </section>

  <section data-vista="busco" hidden aria-label="Busco y cambio">
    <div class="b-dos">
      <div class="card"><div class="tit"><h2>Busco <span id="coBN"></span></h2><button class="btn chico" type="button" data-abrir="busco">${ICO.mas}Agregar</button></div>
        <div class="tabla-mov"><table class="tabla"><thead><tr><th>Carta</th><th>Me sirve</th><th><span class="solo-lector">Acciones</span></th></tr></thead><tbody id="coBusco"></tbody></table></div>
        <p class="nota">«Me sirve» dice qué tan exacta tiene que ser: solo esta impresión con ese acabado, cualquier acabado de esta impresión, o cualquier impresión de la carta.</p></div>
      <div class="card"><div class="tit"><h2>Para cambio <span id="coCN"></span></h2></div><div id="coCambio"></div>
        <p class="nota">Toca una carta de tus carpetas y marca cuántas copias cambias.</p></div>
    </div>
  </section>

  <dialog class="co-dlg" id="coAg" aria-labelledby="coAgTit">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button>
    <div class="dlg">
      <div class="dlg-izq">
        <h2 id="coAgTit">Agregar carta</h2><p class="co-baj">Busca por nombre, como sale en la carta. Las fotos y los acabados vienen de TCGdex.</p>
        <form class="buscar" id="coAgF" role="search"><input id="coAgQ" type="search" placeholder="Ej: Eevee, Dragapult ex…" aria-label="Nombre de la carta" autocomplete="off"><button class="btn primario" type="submit">${ICO.lupa}Buscar</button></form>
        <div class="resultados" id="coAgRes" aria-live="polite"></div>
      </div>
      <div class="dlg-der" id="coAgDet"><div class="vacio">Elige una carta de la lista.</div></div>
    </div>
  </dialog>

  <dialog class="co-dlg tapa-dlg" id="coTd" aria-labelledby="coTdTit">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button>
    <div class="dlg">
      <div class="dlg-izq td-izq">
        <h2 id="coTdTit">Tapa de la carpeta</h2><p class="co-baj" id="coTdAy"></p>
        <div id="coVista" tabindex="0" aria-label="Vista de la tapa. Con portada impresa, las flechas mueven la ilustración"></div>
        <div id="coZmB"><label for="coZm">Tamaño de la ilustración</label><input type="range" id="coZm" min="100" max="400" step="5"></div>
      </div>
      <div class="dlg-der editor" id="coEdit">
        <label for="coNom">Nombre</label><input type="text" id="coNom" maxlength="40" autocomplete="off">
        <label>Color de la tapa</label><div class="muestras" id="coTapa"></div>
        <label>Color del tirador</label><div class="muestras cierre" id="coTir"></div>
        <label>Portada</label><div class="seg" id="coModo"><button type="button" data-m="">Lisa</button><button type="button" data-m="ventana">Ventana</button><button type="button" data-m="impresa">Impresa</button></div>
        <label>Carta de la portada</label><div class="portadas" id="coPort"></div>
        <button class="btn primario" type="button" data-cerrar>Listo</button>
        <button class="btn peligro chico" type="button" id="coBorrar">Borrar carpeta</button>
      </div>
    </div>
  </dialog>

  <dialog class="co-dlg zoom-dlg" id="coZ" aria-labelledby="coZTit">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button>
    <h2 id="coZTit" class="solo-lector">Carpeta de cerca</h2>
    <div class="z-mesa"><div class="abierto" id="coZAb"></div></div>
    <div class="paginar"><button class="btn chico" type="button" id="coZAnt">‹ Anterior</button><span id="coZPag"></span><button class="btn chico" type="button" id="coZSig">Siguiente ›</button></div>
  </dialog>

  <dialog class="co-dlg chico" id="coEd" aria-labelledby="coEdN">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button><div class="dlg-der" id="coEdC"></div>
  </dialog>

  <datalist id="coAcabados">${["Normal", "Holo", "Reverse", "Cosmos Holo", "Cosmos Holo promo", "Holo con sello", "Promo con sello", "Reverse Poké Ball", "Reverse Master Ball", "Reverse Energía", "Full Art", "Arte alternativo", "1.ª edición"].map(x => `<option value="${x}">`).join("")}</datalist>
  <div class="aviso-flot co-toast" id="coToast" role="status"><span class="ic">${ICO.ok}</span><span><b id="coTB"></b><small id="coTS"></small></span></div>`;

  /* ── utilidades ── */
  let tId;
  const avisar = (b, s = "") => { $("coTB").textContent = b; $("coTS").textContent = s; $("coToast").classList.add("on"); clearTimeout(tId); tId = setTimeout(() => $("coToast").classList.remove("on"), 2600); };
  const guardar = (rutas, ok) => update(base, rutas).then(() => ok && avisar(...[].concat(ok))).catch(err => { console.warn("Mi colección: no se pudo guardar", err); avisar("No se pudo guardar", "Revisa la conexión e inténtalo de nuevo."); });
  const nuevaClave = () => push(base).key;
  const img = (r, alt, t) => `<div class="carta"><img src="${e(foto(r, t))}" alt="${e(alt)}" loading="lazy"></div>`;
  const carpetas = () => Object.entries(D.carpetas || {}).sort((a, b) => (a[1].o ?? 0) - (b[1].o ?? 0));
  const deCarpeta = f => Object.entries(D.cartas || {}).filter(([, c]) => (c.f || "") === (f || "")).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  const total = f => deCarpeta(f).reduce((s, [, c]) => s + (c.m ? 0 : c.c), 0);
  const SIN = { n: "Sin carpeta", d: "#3A3F48", z: "#E9ECF2" };
  const carpeta = k => k ? D.carpetas?.[k] : SIN;
  const tapa = k => {
    const m = k.p ? k.m || "" : "";
    return `<div class="tapa ${m}" style="--c:${e(k.d)};--z:${e(k.z)}"><div class="cuerpo">${m === "impresa" ? `<div class="arte" style="background-image:url('${e(foto(k.p, "high"))}');background-position:${+(k.h ?? 50)}% ${+(k.y ?? 16)}%;background-size:${+(k.zm ?? 310)}% auto"></div>` : ""}`
      + `${m === "ventana" ? `<div class="ventana"><i style="background-image:url('${e(foto(k.p))}')"></i></div>` : ""}<div class="lomo"></div><div class="grabado">${e(k.n || "Sin nombre")}</div></div><span class="tirador"></span></div>`;
  };

  /* ── pestañas internas ── */
  function ir(v){
    vista = v;
    raiz.querySelectorAll(".co-sub [role=tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.v === v));
    raiz.querySelectorAll("[data-vista]").forEach(s => s.hidden = !listo || s.dataset.vista !== v);
    if (v === "sets") pintarSets();
  }
  raiz.querySelector(".co-sub").onclick = ev => { const b = ev.target.closest("[data-v]"); if (b) ir(b.dataset.v); };

  function pintarCifras(){
    const cs = Object.values(D.cartas || {}).filter(c => !c.m);
    const n = [[cs.reduce((s, c) => s + c.c, 0), "cartas"], [new Set(cs.map(c => c.id)).size, "distintas"], [carpetas().length, "carpetas"], [Object.keys(D.busco || {}).length, "en busco"]];
    $("coCif").innerHTML = n.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join("");
  }

  /* ═══ Carpetas ═══ */
  function pintarEstante(){
    const cs = carpetas(), sin = total("");
    if (sel === "" ? !sin && cs.length : !D.carpetas?.[sel]) sel = cs[0]?.[0] ?? "";   // la carpeta borrada, o «Sin carpeta» que quedó vacía
    $("coEst").classList.toggle("ordenando", ordenando);
    $("coEst").innerHTML = cs.map(([k, c], i) => `<div class="item ${k === sel ? "sel" : ""}" draggable="${!ordenando}" data-k="${k}" tabindex="0" role="button" aria-label="Carpeta ${e(c.n)}">${tapa(c)}
      <div class="pie"><span><b>${e(c.n)}</b>${total(k)} cartas</span><span class="mover"><button type="button" data-m="-1" ${i ? "" : "disabled"} aria-label="Mover antes">‹</button><button type="button" data-m="1" ${i < cs.length - 1 ? "" : "disabled"} aria-label="Mover después">›</button></span></div></div>`).join("")
      + (sin || !cs.length ? `<div class="item ${sel === "" ? "sel" : ""}" data-k="" tabindex="0" role="button" aria-label="Cartas sin carpeta">${tapa(SIN)}<div class="pie"><span><b>Sin carpeta</b>${sin} cartas</span></div></div>` : "")
      + `<button class="nueva" type="button" id="coNueva">${ICO.mas}Nueva carpeta</button>`;
    $("coOrd").hidden = cs.length < 2;
  }
  const pk = b => `<div class="pk ${b.bus ? "bus" : ""} ${b.cls || ""}" ${b.i !== undefined ? `data-i="${b.i}"` : ""} ${b.k ? `data-c="${b.k}" draggable="true" tabindex="0" role="button" aria-label="${e(b.alt)}"` : b.n ? `data-n="${e(b.id)}" tabindex="0" role="button" aria-label="${e(b.alt || "Carta " + b.n)}"` : b.lugar ? `tabindex="0" role="button" aria-label="${e(b.lugar)}"` : ""}><div class="funda">`
    + (b.img ? `<div class="carta"><img src="${e(foto(b.img))}" alt="" loading="lazy"></div>${b.a ? `<span class="acab">${e(b.a)}</span>` : ""}${b.x > 1 ? `<span class="copias">×${b.x}</span>` : ""}`
      : b.n ? `<div class="num"><b>${e(b.n)}</b><small>${b.bus ? "busco" : "falta"}</small></div>` : "") + "</div></div>";
  function pintarAbierta(){
    const k = carpeta(sel) || SIN, filas = deCarpeta(sel), por = Object.fromEntries(filas), bols = acomodar(filas);
    const hojas = Math.max(1, Math.ceil(bols.length / POR_HOJA) + (moviendo ? 1 : 0));   // ordenando: una hoja vacía más para repartir
    hojaC = Math.max(0, Math.min(hojaC, hojas - 1));
    const d = [];
    for (let i = hojaC * POR_HOJA; i < (hojaC + 1) * POR_HOJA; i++){
      const key = bols[i], c = key && por[key], t = i === tomada ? " tomada" : "";
      d.push(c ? { k: key, i, img: c.img, a: c.m ? "Me falta · " + c.a : c.a, x: c.m ? 0 : c.c, cls: (c.m ? "falta" : "") + t,
          alt: `${c.n}, ${c.m ? "te falta" : c.a + (c.c > 1 ? ", " + c.c + " copias" : "")}${moviendo && tomada === null ? ". Tócala para moverla" : ""}` }
        : { i, cls: t, lugar: moviendo && tomada !== null ? `Bolsillo vacío ${i + 1}: dejar la carta aquí` : "" });
    }
    const izq = d.slice(0, 9).map(pk).join(""), der = d.slice(9).map(pk).join(""), pag = `Hoja ${hojaC + 1} de ${hojas}`;
    $("coAb").style.cssText = `--c:${k.d};--z:${k.z}`;
    $("coAb").classList.toggle("moviendo", moviendo);
    $("coIzq").innerHTML = izq; $("coDer").innerHTML = der;
    $("coPag").textContent = $("coZPag").textContent = pag;
    $("coAnt").disabled = $("coZAnt").disabled = !hojaC; $("coSig").disabled = $("coZSig").disabled = hojaC >= hojas - 1;
    if ($("coZ").open){ $("coZAb").style.cssText = $("coAb").style.cssText;
      $("coZAb").innerHTML = `<div class="pag">${izq}</div><div class="lomoC"></div><div class="pag">${der}</div><span class="tiradorC"></span>`; }
    const faltan = filas.filter(([, c]) => c.m).length;
    $("coAbTit").innerHTML = `${e(k.n || "Sin nombre")}<span>${total(sel)} cartas${faltan ? ` · ${faltan} te faltan` : ""}</span>`;
    $("coMov").hidden = !filas.length; $("coTapaBtn").hidden = !D.carpetas?.[sel];
    $("coAbNota").textContent = moviendo ? (tomada === null ? "Toca la carta que quieres mover." : "Ahora toca el bolsillo donde la quieres (si tiene una carta, se cambian de lugar).")
      : "Toca una carta para cambiar la cantidad, moverla de carpeta o marcarla para cambio. Doble clic (o doble toque) para verla de cerca; en el computador también puedes arrastrar las cartas.";
  }
  function pintarEditor(){
    const k = D.carpetas?.[sel];
    $("coDest").innerHTML = `Lo que agregues queda en <b>«${e((carpeta(sel) || SIN).n)}»</b>`;
    if (!k){ if ($("coTd").open) $("coTd").close(); return; }
    $("coVista").innerHTML = tapa(k);
    if (document.activeElement !== $("coNom")) $("coNom").value = k.n;
    $("coTapa").innerHTML = Object.entries(TAPAS).map(([d, t]) => `<button type="button" style="background:${d}" data-d="${d}" aria-pressed="${k.d === d}" aria-label="Tapa ${t}" title="${t}"></button>`).join("");
    $("coTir").innerHTML = Object.entries(TIRADORES).map(([z, t]) => `<button type="button" style="background:${z}" data-z="${z}" aria-pressed="${k.z === z}" aria-label="Tirador ${t}" title="${t}"></button>`).join("");
    $("coModo").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === (k.p ? k.m || "" : "")));
    const fotos = [...new Set([k.p, ...deCarpeta(sel).map(([, c]) => c.img)].filter(Boolean))].slice(0, 9);
    $("coPort").innerHTML = `<button type="button" data-p="" aria-pressed="${!k.p}"><span class="sin">Sin carta</span></button>` + fotos.map(r => `<button type="button" data-p="${e(r)}" aria-pressed="${k.p === r}">${img(r, "Carta de la portada")}</button>`).join("");
    const imp = !!(k.p && k.m === "impresa");
    $("coZm").value = k.zm ?? 310; $("coZmB").hidden = !imp; $("coVista").classList.toggle("mueve", imp);
    $("coTdAy").textContent = imp ? "Arrastra la ilustración para encuadrarla y ajusta su tamaño." : "Elige los colores y, si quieres, una carta de la carpeta para la portada.";
  }
  /* Abrir una carpeta: queda sobre la mesa, a la izquierda, con el buscador al lado. */
  const elegir = (k, abrir) => { sel = k; hojaC = 0; moviendo = false; tomada = null; pintarEstante(); pintarAbierta(); pintarEditor();
    if (!abrir) return;
    $("coCarp").classList.add("mesa");
    $("coAb").classList.remove("abre"); void $("coAb").offsetWidth; $("coAb").classList.add("abre");
    $("coZona").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    if (matchMedia("(min-width: 981px)").matches) $("coPQ").focus({ preventScroll: true }); };
  const abrirTapa = () => { pintarEditor(); $("coTd").showModal(); };
  $("coTapaBtn").onclick = abrirTapa;
  $("coVolver").onclick = () => { $("coCarp").classList.remove("mesa"); dejarDeMover(); $("coEst").querySelector(".item.sel")?.focus(); };
  /* Cambia la carpeta en pantalla al tiro y la guarda; el onValue repinta igual cuando vuelve. */
  const cambiar = (cambios, aviso) => { Object.assign(D.carpetas[sel], cambios); pintarEstante(); pintarAbierta(); pintarEditor();
    guardar(Object.fromEntries(Object.entries(cambios).map(([c, v]) => [`carpetas/${sel}/${c}`, v ?? null])), aviso); };

  /* Pasar la hoja: la hoja nueva gira desde el lomo y suena el papel (sonido hecho en el navegador; se puede apagar). */
  const conSonido = () => { try { return localStorage.getItem("coleccion.sonido") !== "0"; } catch(e){ return true; } };
  const pintarSon = () => $("coSon").setAttribute("aria-pressed", conSonido());
  $("coSon").onclick = () => { try { localStorage.setItem("coleccion.sonido", conSonido() ? "0" : "1"); } catch(e){ /* sin almacenamiento */ } pintarSon(); };
  pintarSon();
  let AC = null;
  function sonar(){
    if (!conSonido()) return;
    try {
      AC ??= new (window.AudioContext || window.webkitAudioContext)();
      const t = AC.currentTime, n = Math.floor(AC.sampleRate * .34), buf = AC.createBuffer(1, n, AC.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
      src.buffer = buf; f.type = "bandpass"; f.Q.value = .7;
      f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3400, t + .2); f.frequency.exponentialRampToValueAtTime(1200, t + .34);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.28, t + .05); g.gain.setValueAtTime(.22, t + .16); g.gain.exponentialRampToValueAtTime(.001, t + .34);
      src.connect(f).connect(g).connect(AC.destination); src.start(t);
    } catch(e){ /* sin audio: la hoja pasa igual */ }
  }
  const hojear = (ab, dir) => { ab.classList.remove("pasa-sig", "pasa-ant"); void ab.offsetWidth; ab.classList.add(dir > 0 ? "pasa-sig" : "pasa-ant"); };
  function pasar(dir){ hojaC += dir; pintarAbierta(); hojear($("coAb"), dir); if ($("coZ").open) hojear($("coZAb"), dir); sonar(); }
  $("coAnt").onclick = $("coZAnt").onclick = () => pasar(-1); $("coSig").onclick = $("coZSig").onclick = () => pasar(1);
  /* La carpeta de cerca: encima de todo, lo más grande que quepa. */
  function abrirZoom(){ dejarDeMover(); $("coZ").showModal(); pintarAbierta(); hojear($("coZAb"), 1); }
  $("coCerca").onclick = abrirZoom;
  $("coZ").addEventListener("keydown", ev => { const b = { ArrowLeft: $("coZAnt"), ArrowRight: $("coZSig") }[ev.key]; if (b && !b.disabled){ ev.preventDefault(); b.click(); } });
  $("coZAb").onclick = ev => { const p = ev.target.closest(".pk[data-c]"); if (p) editarCarta(p.dataset.c); };
  $("coZAb").onkeydown = ev => { const p = ev.target.closest(".pk[data-c]"); if (p && (ev.key === "Enter" || ev.key === " ")){ ev.preventDefault(); editarCarta(p.dataset.c); } };
  const reordenar = lista => guardar(Object.fromEntries(lista.map((k, i) => [`carpetas/${k}/o`, i])));
  $("coEst").addEventListener("click", ev => {
    if (ev.target.closest("#coNueva")){
      const k = nuevaClave(), o = carpetas().reduce((m, [, c]) => Math.max(m, c.o ?? 0), -1) + 1;
      D.carpetas = { ...D.carpetas, [k]: { n: "Carpeta nueva", d: "#1D1F24", z: "#7BD389", o } };
      elegir(k, true); abrirTapa(); $("coNom").focus(); $("coNom").select();
      guardar({ ["carpetas/" + k]: D.carpetas[k] }); return;
    }
    const m = ev.target.closest("[data-m]"), it = ev.target.closest(".item");
    if (m){ const l = carpetas().map(([k]) => k), i = l.indexOf(it.dataset.k), j = i + +m.dataset.m; [l[i], l[j]] = [l[j], l[i]];
      l.forEach((k, n) => D.carpetas[k].o = n); pintarEstante(); reordenar(l); return; }
    if (it && !ordenando) elegir(it.dataset.k, true);
  });
  $("coEst").addEventListener("keydown", ev => { const it = ev.target.closest(".item"); if (it && (ev.key === "Enter" || ev.key === " ")){ ev.preventDefault(); elegir(it.dataset.k, true); } });
  /* arrastrar para reordenar; en el celular, el botón Ordenar */
  $("coEst").addEventListener("dragstart", ev => { const it = ev.target.closest(".item[data-k]"); if (!it || !it.dataset.k) return ev.preventDefault(); arr = it.dataset.k; it.classList.add("arrastrando"); ev.dataTransfer.effectAllowed = "move"; });
  $("coEst").addEventListener("dragover", ev => { const it = ev.target.closest(".item"); if (!arr || !it || !it.dataset.k) return; ev.preventDefault(); raiz.querySelectorAll(".destino").forEach(x => x.classList.remove("destino")); it.classList.add("destino"); });
  $("coEst").addEventListener("drop", ev => { const it = ev.target.closest(".item"); if (!arr || !it || !it.dataset.k) return; ev.preventDefault();
    const l = carpetas().map(([k]) => k).filter(k => k !== arr); l.splice(l.indexOf(it.dataset.k), 0, arr); arr = null;
    l.forEach((k, n) => D.carpetas[k].o = n); pintarEstante(); reordenar(l); });
  $("coEst").addEventListener("dragend", () => { arr = null; pintarEstante(); });
  $("coOrd").onclick = () => { ordenando = !ordenando; $("coOrd").setAttribute("aria-pressed", ordenando); $("coOrd").querySelector("span").textContent = ordenando ? "Listo" : "Ordenar"; pintarEstante(); };
  let tNom;
  $("coNom").oninput = ev => { const n = ev.target.value.trim(); if (!n) return; D.carpetas[sel].n = n; pintarEstante(); pintarAbierta(); $("coVista").innerHTML = tapa(D.carpetas[sel]);
    clearTimeout(tNom); const k = sel; tNom = setTimeout(() => guardar({ [`carpetas/${k}/n`]: n }), 600); };
  $("coTapa").onclick = ev => { const b = ev.target.closest("button"); if (b) cambiar({ d: b.dataset.d }); };
  $("coTir").onclick = ev => { const b = ev.target.closest("button"); if (b) cambiar({ z: b.dataset.z }); };
  /* Encuadre de la portada impresa: se arrastra la ilustración (o flechas del teclado) y el control cambia su tamaño. */
  const arte = () => $("coVista").querySelector(".arte");
  const pintarArte = k => { const a = arte(); if (a){ a.style.backgroundPosition = `${k.h ?? 50}% ${k.y ?? 16}%`; a.style.backgroundSize = `${k.zm ?? 310}% auto`; } };
  $("coZm").oninput = ev => { D.carpetas[sel].zm = +ev.target.value; pintarArte(D.carpetas[sel]); };
  $("coZm").onchange = ev => cambiar({ zm: +ev.target.value });
  let toma = null;
  $("coVista").addEventListener("pointerdown", ev => { const a = ev.target.closest(".arte"); if (!a) return;
    const k = D.carpetas[sel], r = a.getBoundingClientRect(), w = r.width * (k.zm ?? 310) / 100, h = w * 88 / 63;   // la foto es una carta: 63×88
    toma = { x: ev.clientX, y: ev.clientY, h0: k.h ?? 50, y0: k.y ?? 16, sx: w - r.width, sy: h - r.height };
    a.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  $("coVista").addEventListener("pointermove", ev => { if (!toma) return; const k = D.carpetas[sel], lim = v => Math.round(Math.min(100, Math.max(0, v)));
    if (toma.sx > 0) k.h = lim(toma.h0 - (ev.clientX - toma.x) * 100 / toma.sx);
    if (toma.sy > 0) k.y = lim(toma.y0 - (ev.clientY - toma.y) * 100 / toma.sy);
    pintarArte(k); });
  const soltar = () => { if (!toma) return; toma = null; const k = D.carpetas[sel]; cambiar({ h: k.h ?? 50, y: k.y ?? 16 }); };
  $("coVista").addEventListener("pointerup", soltar); $("coVista").addEventListener("pointercancel", soltar);
  $("coVista").addEventListener("keydown", ev => { const k = D.carpetas[sel], dx = { ArrowLeft: 3, ArrowRight: -3 }[ev.key], dy = { ArrowUp: 3, ArrowDown: -3 }[ev.key];
    if (!arte() || (dx === undefined && dy === undefined)) return; ev.preventDefault();
    const lim = v => Math.min(100, Math.max(0, v)); cambiar({ h: lim((k.h ?? 50) + (dx || 0)), y: lim((k.y ?? 16) + (dy || 0)) }); });
  $("coModo").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; const k = D.carpetas[sel], m = b.dataset.m || null;
    const p = m ? k.p || deCarpeta(sel)[0]?.[1].img || null : k.p;
    if (m && !p) return avisar("Primero agrega una carta", "La portada usa una carta de esta carpeta.");
    cambiar({ m, p }); };
  $("coPort").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; const k = D.carpetas[sel], p = b.dataset.p || null;
    cambiar({ p, m: p ? k.m || "ventana" : null }); };
  $("coBorrar").onclick = () => {
    const k = D.carpetas[sel], cs = deCarpeta(sel);
    if (!confirm(`¿Borrar la carpeta «${k.n}»?` + (cs.length ? ` Sus ${total(sel)} cartas quedan en «Sin carpeta».` : ""))) return;
    const r = { ["carpetas/" + sel]: null };
    cs.forEach(([c, x]) => { if (x.m) r["cartas/" + c] = null; else { r[`cartas/${c}/f`] = null; r[`cartas/${c}/o`] = null; } });
    const n = k.n; sel = ""; $("coTd").close(); $("coCarp").classList.remove("mesa"); guardar(r, ["Carpeta borrada", `«${n}». Sus cartas siguen en tu colección.`]);
  };
  /* Ordenar las cartas: con «Ordenar cartas» se toca la carta y luego el bolsillo (sirve en el celular y con teclado);
     en el computador también se arrastra. Se guarda el lugar «o» de todas las cartas de la carpeta. */
  function dejarDeMover(){ moviendo = false; tomada = null; $("coMov").setAttribute("aria-pressed", false); $("coMov").querySelector("span").textContent = "Ordenar cartas"; }
  $("coMov").onclick = () => { const v = !moviendo; dejarDeMover(); moviendo = v; $("coMov").setAttribute("aria-pressed", v); $("coMov").querySelector("span").textContent = v ? "Listo" : "Ordenar cartas"; pintarAbierta(); };
  function moverA(de, a){
    if (de === a || a > 998) return;
    const r = mover(acomodar(deCarpeta(sel)), de, a);
    for (const [k, o] of Object.entries(r)) D.cartas[k].o = o;
    pintarAbierta(); guardar(Object.fromEntries(Object.entries(r).map(([k, o]) => [`cartas/${k}/o`, o])));
  }
  /* Un toque abre la carta; dos toques seguidos (doble clic o doble toque) abren la carpeta de cerca. */
  let ultimo = -1e9, tUno;
  const tocarPk = ev => {
    const p = ev.target.closest(".pk[data-i]");
    if (!moviendo){
      if (ev.timeStamp - ultimo < 330){ ultimo = -1e9; clearTimeout(tUno); return abrirZoom(); }
      ultimo = ev.timeStamp; clearTimeout(tUno);
      const c = p?.dataset.c; if (c) tUno = setTimeout(() => editarCarta(c), 330);
      return;
    }
    if (!p) return;
    const i = +p.dataset.i;
    if (tomada === null){ if (p.dataset.c){ tomada = i; pintarAbierta(); $("coAb").querySelector(`.pk[data-i="${i}"]`)?.focus(); } return; }
    const de = tomada; tomada = null;
    if (de === i) pintarAbierta(); else moverA(de, i);
    $("coAb").querySelector(`.pk[data-i="${i}"]`)?.focus();
  };
  $("coAb").onclick = tocarPk;
  $("coAb").onkeydown = ev => { if (ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); ultimo = -1e9; tocarPk(ev); } };
  $("coAb").addEventListener("dragstart", ev => { const p = ev.target.closest(".pk[data-c]"); if (!p) return; arrC = +p.dataset.i; p.classList.add("arrastrando"); ev.dataTransfer.effectAllowed = "move"; });
  $("coAb").addEventListener("dragover", ev => { const p = ev.target.closest(".pk[data-i]"); if (arrC === null || !p) return; ev.preventDefault();
    raiz.querySelectorAll("#coAb .destino").forEach(x => x.classList.remove("destino")); p.classList.add("destino"); });
  $("coAb").addEventListener("drop", ev => { const p = ev.target.closest(".pk[data-i]"); if (arrC === null || !p) return; ev.preventDefault(); const de = arrC; arrC = null; moverA(de, +p.dataset.i); });
  $("coAb").addEventListener("dragend", () => { arrC = null; pintarAbierta(); });

  /* Una carta de la colección: cantidad, cuántas para cambio, carpeta, o quitarla. */
  function editarCarta(k){
    const c = D.cartas?.[k]; if (!c) return;
    if (c.m){
      $("coEdC").innerHTML = `<div class="falta-img">${img(c.img, c.n, "high")}</div><h4 id="coEdN">${e(c.n)}</h4><p class="meta">${e(c.s || setDe(c.id))} · ${e(c.id.slice(c.id.lastIndexOf("-") + 1))} · ${e(c.a)}</p>
        <p class="nota">Te falta. Su bolsillo queda reservado en «${e((carpeta(c.f || "") || SIN).n)}».</p>
        <button class="btn primario" type="button" id="coEdOk">Ya la tengo</button><button class="btn peligro" type="button" id="coEdQ">Quitar de la carpeta</button>`;
      $("coEdOk").onclick = () => { $("coEd").close(); const b = Object.entries(D.busco || {}).find(([, x]) => x.id === c.id);
        guardar({ [`cartas/${k}/m`]: null, ...(b ? { ["busco/" + b[0]]: null } : {}) }, ["¡Conseguida!", c.n + (b ? " · salió de tu busco" : "")]); };
      $("coEdQ").onclick = () => { $("coEd").close(); guardar({ ["cartas/" + k]: null }, ["Quitada de la carpeta", c.n]); };
      return $("coEd").showModal();
    }
    $("coEdC").innerHTML = `${img(c.img, c.n, "high")}<h4 id="coEdN">${e(c.n)}</h4><p class="meta">${e(c.s || setDe(c.id))} · ${e(c.id.slice(c.id.lastIndexOf("-") + 1))} · ${e(c.a)}</p>
      <div class="dos"><div><label for="coEdCa">Cantidad</label><input id="coEdCa" type="number" min="1" max="999" value="${c.c}"></div>
        <div><label for="coEdX">Para cambio</label><input id="coEdX" type="number" min="0" max="999" value="${c.x || 0}"></div></div>
      <label for="coEdF">Carpeta</label><select id="coEdF">${carpetas().map(([f, x]) => `<option value="${f}" ${c.f === f ? "selected" : ""}>${e(x.n)}</option>`).join("")}<option value="" ${!c.f ? "selected" : ""}>Sin carpeta</option></select>
      <button class="btn primario" type="button" id="coEdOk">Guardar</button><button class="btn peligro" type="button" id="coEdQ">Ya no la tengo</button>`;
    $("coEdOk").onclick = () => {
      const n = Math.min(999, Math.max(1, Math.round(+$("coEdCa").value) || 1)), x = Math.min(n, Math.max(0, Math.round(+$("coEdX").value) || 0)), f = $("coEdF").value;
      const r = { [`cartas/${k}/c`]: n, [`cartas/${k}/x`]: x || null, [`cartas/${k}/f`]: f || null, ...(f !== (c.f || "") ? { [`cartas/${k}/o`]: null } : {}) };
      const otra = mismaFila(D.cartas, c.id, c.a, f);   // si ya hay una fila igual en la carpeta de destino, se juntan
      if (otra && otra !== k){ const o = D.cartas[otra]; Object.assign(r, { [`cartas/${k}`]: null, [`cartas/${otra}/c`]: Math.min(999, o.c + n), [`cartas/${otra}/x`]: Math.min(999, (o.x || 0) + x) || null }); }
      $("coEd").close(); guardar(r, ["Guardado", c.n]);
    };
    $("coEdQ").onclick = () => { $("coEd").close(); guardar({ ["cartas/" + k]: null }, ["Quitada de tu colección", c.n]); };
    $("coEd").showModal();
  }

  /* ═══ Sets ═══ */
  async function pintarSets(){
    const S = porSet(D.cartas);
    for (const b of Object.values(D.busco || {})) S[setDe(b.id)] ??= { nombre: b.s || setDe(b.id), ids: {} };
    const ids = Object.keys(S);
    $("coSVacio").hidden = !!ids.length; $("coSCont").hidden = $("coVer").hidden = !ids.length;
    if (!ids.length) return;
    if (!S[setSel]) setSel = ids[0];
    $("coSChips").innerHTML = ids.map(s => `<button type="button" data-s="${e(s)}" aria-pressed="${s === setSel}">${e(S[s].nombre)}</button>`).join("");
    const pedido = setSel, d = await setTcg(setSel);
    if (pedido !== setSel) return;
    SET = d;
    if (!d){ $("coSTit").textContent = S[setSel].nombre; $("coNums").innerHTML = '<p class="nota">No se pudo cargar el set desde TCGdex. Revisa la conexión.</p>'; return; }
    const tiene = S[setSel].ids, busco = new Set(Object.values(D.busco || {}).map(b => b.id)), t = d.cartas.filter(c => tiene[c.id]).length;
    if (!d.cartas.some(c => c.id === elegida)) elegida = d.cartas[0]?.id;
    const oculto = c => sFiltro === "faltan" ? !!tiene[c.id] : sFiltro === "rep" ? !(tiene[c.id] > 1) : sFiltro === "busco" ? !busco.has(c.id) : false;
    $("coSTit").innerHTML = `${e(d.nombre)} <span>${t} de ${d.cartas.length}${t === d.cartas.length ? " · completo" : ""}</span>`;
    $("coSBar").style.width = (d.cartas.length ? t / d.cartas.length * 100 : 0) + "%";
    $("coSVista").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === sVista));
    $("coSFil").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === sFiltro));
    $("coNums").hidden = sVista !== "num"; $("coSCarp").hidden = sVista !== "carp";
    if (sVista === "num") $("coNums").innerHTML = d.cartas.map(c => `<button type="button" data-n="${e(c.id)}" aria-pressed="${c.id === elegida}" class="${tiene[c.id] ? "si" : ""} ${tiene[c.id] > 1 ? "rep" : ""} ${busco.has(c.id) ? "bus" : ""} ${oculto(c) ? "oc" : ""}" aria-label="${e(c.nombre)} ${e(c.n)}">${e(c.n)}</button>`).join("");
    else {
      const hojas = Math.max(1, Math.ceil(d.cartas.length / POR_HOJA)); sHoja = Math.min(sHoja, hojas - 1);
      const b = d.cartas.slice(sHoja * POR_HOJA, sHoja * POR_HOJA + POR_HOJA).map(c => ({ id: c.id, n: c.n, img: tiene[c.id] ? c.img : "", x: tiene[c.id], alt: c.nombre,
        bus: busco.has(c.id), cls: (oculto(c) ? "oc " : "") + (c.id === elegida ? "elegida" : "") }));
      while (b.length < POR_HOJA) b.push({});
      const h = b.map(pk);
      $("coSIzq").innerHTML = h.slice(0, 9).join(""); $("coSDer").innerHTML = h.slice(9).join("");
      $("coSAb").style.cssText = "--c:#54498F;--z:#F3CF64";
      $("coSPag").textContent = `Hoja ${sHoja + 1} de ${hojas}`; $("coSAnt").disabled = !sHoja; $("coSSig").disabled = sHoja >= hojas - 1;
    }
    verCarta(elegida);
  }
  async function verCarta(id){
    elegida = id; const c = SET?.cartas.find(x => x.id === id); if (!c) return;
    raiz.querySelectorAll("#coNums button").forEach(b => b.setAttribute("aria-pressed", b.dataset.n === id));
    raiz.querySelectorAll("#coSCarp .pk").forEach(b => b.classList.toggle("elegida", b.dataset.n === id));
    const mias = Object.entries(D.cartas || {}).filter(([, x]) => x.id === id && !x.m), bus = Object.entries(D.busco || {}).find(([, b]) => b.id === id);
    const n = mias.reduce((s, [, x]) => s + x.c, 0);
    $("coVer").innerHTML = `${c.img ? img(c.img, c.nombre, "high") : '<div class="carta"></div>'}<h4>${e(c.nombre)}</h4>
      <p class="meta">${e(SET.nombre)} · ${e(c.n)} · ${n ? `La tienes${n > 1 ? " ×" + n : ""}` : bus ? "En tu busco" : "Te falta"}</p>
      ${mias.length ? `<div class="mias">${mias.map(([k, x]) => `<button type="button" class="pill" data-c="${k}">${e(x.a)} ×${x.c} · ${e(carpeta(x.f || "")?.n || "Sin carpeta")}</button>`).join("")}</div>` : ""}
      <div class="acciones"><button class="btn primario chico" type="button" data-tengo="${e(id)}">${n ? "Agregar otra" : "La tengo"}</button>
        ${bus ? `<button class="btn chico" type="button" data-nobusco="${bus[0]}">Quitar de mi busco</button>` : `<button class="btn chico" type="button" data-abusco="${e(id)}">A mi busco</button>`}</div>`;
  }
  $("coSChips").onclick = ev => { const b = ev.target.closest("[data-s]"); if (b){ setSel = b.dataset.s; sHoja = 0; elegida = null; pintarSets(); } };
  $("coSVista").onclick = ev => { const b = ev.target.closest("[data-v]"); if (!b) return; sVista = b.dataset.v; const i = SET?.cartas.findIndex(c => c.id === elegida) ?? 0; sHoja = Math.max(0, Math.floor(i / POR_HOJA)); pintarSets(); };
  $("coSFil").onclick = ev => { const b = ev.target.closest("[data-f]"); if (b){ sFiltro = b.dataset.f; pintarSets(); } };
  $("coSAnt").onclick = () => { sHoja--; pintarSets(); hojear($("coSAb"), -1); sonar(); }; $("coSSig").onclick = () => { sHoja++; pintarSets(); hojear($("coSAb"), 1); sonar(); };
  $("coNums").onclick = ev => { const b = ev.target.closest("[data-n]"); if (b) verCarta(b.dataset.n); };
  $("coSCarp").onclick = ev => { const b = ev.target.closest("[data-n]"); if (b) verCarta(b.dataset.n); };
  $("coVer").onclick = ev => {
    const c = ev.target.closest("[data-c]"); if (c) return editarCarta(c.dataset.c);
    const t = ev.target.closest("[data-tengo]"); if (t) return abrirAgregar("coleccion", t.dataset.tengo);
    const a = ev.target.closest("[data-abusco]"); if (a) return abrirAgregar("busco", a.dataset.abusco);
    const q = ev.target.closest("[data-nobusco]"); if (q) guardar({ ["busco/" + q.dataset.nobusco]: null }, "Quitada de tu busco");
  };

  /* ═══ Busco y cambio ═══ */
  function pintarBusco(){
    const bs = Object.entries(D.busco || {}).sort((a, b) => (b[1].u ? 1 : 0) - (a[1].u ? 1 : 0) || (a[1].t || 0) - (b[1].t || 0));
    $("coBN").textContent = bs.length;
    $("coBusco").innerHTML = bs.map(([k, b]) => `<tr><td class="c">${img(b.img, b.n)}<span><b>${e(b.n)}${b.u ? ' <span class="pill ce">Urgente</span>' : ""}</b><small>${e(b.s || setDe(b.id))} · ${e(b.id.slice(b.id.lastIndexOf("-") + 1))}${b.a ? " · " + e(b.a) : ""}</small></span></td>
      <td><select data-q="${k}" aria-label="Qué te sirve de ${e(b.n)}">${Object.entries(QUIERO).map(([v, t]) => `<option value="${v}" ${b.q === v ? "selected" : ""}>${t}</option>`).join("")}</select></td>
      <td class="acc"><button class="btn chico" type="button" data-u="${k}" aria-pressed="${!!b.u}">Urgente</button><button class="btn chico" type="button" data-quitar="${k}" aria-label="Quitar ${e(b.n)} de tu busco">${ICO.cerrar}</button></td></tr>`).join("")
      || '<tr><td colspan="3" class="vacia">Todavía no buscas ninguna carta. Agrega las que te faltan y quedan anotadas acá.</td></tr>';
    const cs = Object.entries(D.cartas || {}).filter(([, c]) => c.x > 0);
    $("coCN").textContent = cs.length;
    $("coCambio").innerHTML = cs.map(([k, c]) => `<button type="button" class="fila-b" data-c="${k}">${img(c.img, c.n)}<span><b>${e(c.n)}</b><span>${e(c.s || setDe(c.id))} · ${e(c.a)}</span></span><span class="pill">×${c.x}</span></button>`).join("")
      || '<p class="vacia">Nada marcado para cambio.</p>';
  }
  $("coBusco").addEventListener("change", ev => { const s = ev.target.closest("[data-q]"); if (s) guardar({ [`busco/${s.dataset.q}/q`]: s.value }, ["Busco actualizado", QUIERO[s.value]]); });
  $("coBusco").addEventListener("click", ev => {
    const u = ev.target.closest("[data-u]"); if (u) return guardar({ [`busco/${u.dataset.u}/u`]: D.busco[u.dataset.u].u ? null : true });
    const q = ev.target.closest("[data-quitar]"); if (q) guardar({ ["busco/" + q.dataset.quitar]: null }, ["Quitada de tu busco", D.busco[q.dataset.quitar]?.n]);
  });
  $("coCambio").onclick = ev => { const b = ev.target.closest("[data-c]"); if (b) editarCarta(b.dataset.c); };

  /* ═══ Agregar carta (búsqueda en TCGdex) ═══
     El mismo buscador sirve en dos lugares: el diálogo «Agregar carta» (elige carpeta o va al busco) y el panel al lado de
     la carpeta abierta (todo queda en esa carpeta, y el buscador sigue abierto para agregar la siguiente). */
  function agregar(J, a, n, f, falta){
    const fila = { id: J.id, n: String(J.name).slice(0, 80), s: String(J.set?.name || setDe(J.id)).slice(0, 80), img: rutaFoto(J.image), a, t: Date.now() };
    const aqui = Object.entries(D.cartas || {}).filter(([, c]) => c.id === J.id && (c.f || "") === (f || ""));
    const donde = f ? `En «${D.carpetas[f]?.n}»` : "Sin carpeta";
    let r, aviso, clave;
    if (falta){
      if (aqui.some(([, c]) => c.a === a)) return avisar("Ya está en esta carpeta", `${J.name} · ${a}`);
      clave = nuevaClave(); r = { ["cartas/" + clave]: { ...fila, c: 1, m: true, ...(f ? { f } : {}) } };
      aviso = [`Bolsillo reservado: ${J.name}`, `${donde} · ${a} · te falta`];
    } else {
      /* Si tenía su bolsillo reservado («me falta»), la carta llega a ese bolsillo. */
      const ya = mismaFila(D.cartas, J.id, a, f), hueco = aqui.find(([, c]) => c.m && c.a === a) || (!ya && aqui.find(([, c]) => c.m));
      clave = hueco?.[0] || ya || nuevaClave();
      r = hueco ? { [`cartas/${clave}/m`]: null, [`cartas/${clave}/a`]: a, [`cartas/${clave}/c`]: n }
        : ya ? { [`cartas/${ya}/c`]: Math.min(999, D.cartas[ya].c + n) } : { ["cartas/" + clave]: { ...fila, c: n, ...(f ? { f } : {}) } };
      /* Si estaba en el busco con esa exigencia, sale del busco. */
      const b = Object.entries(D.busco || {}).find(([, x]) => x.id === J.id && (x.q !== "exacta" || !x.a || x.a === a));
      if (b) r["busco/" + b[0]] = null;
      aviso = [`${J.name} ${hueco ? "llegó a su bolsillo" : "agregada"}${n > 1 ? " ×" + n : ""}`, `${donde} · ${a}` + (b ? " · salió de tu busco" : "")];
    }
    /* Que se vea la hoja donde quedó. */
    if (f !== sel) sel = f;
    const bols = acomodar(deCarpeta(f)); let i = bols.indexOf(clave); if (i < 0){ i = bols.indexOf(null); if (i < 0) i = bols.length; }
    hojaC = Math.floor(i / POR_HOJA);
    guardar(r, aviso);
  }
  function aBusco(J, a, q){
    if (Object.values(D.busco || {}).some(b => b.id === J.id)) return avisar("Ya está en tu busco", J.name);
    guardar({ ["busco/" + nuevaClave()]: { id: J.id, n: String(J.name).slice(0, 80), s: String(J.set?.name || setDe(J.id)).slice(0, 80), img: rutaFoto(J.image), a, q, t: Date.now() } },
      [`${J.name} está en tu busco`, QUIERO[q]]);
  }
  /* cajas: form, q (input), res (resultados), det (detalle). modo(): "coleccion" | "busco". fija(): la carpeta fija o undefined. */
  function buscador({ form, q, res, det, modo, fija, listo: alListo, volver }){
    let busca = null, J = null, pausa;
    form.onsubmit = ev => { ev.preventDefault(); buscar(q.value.trim()); };
    q.oninput = () => { clearTimeout(pausa); const t = q.value.trim(); if (t.length >= 3) pausa = setTimeout(() => buscar(t), 400); };
    async function buscar(t){
      if (t.length < 2) return;
      busca?.abort(); busca = new AbortController();
      volver?.(); res.innerHTML = '<p class="nota">Buscando…</p>';
      let l, S;
      try { [l, S] = await Promise.all([fetch(API + "cards?name=" + encodeURIComponent(t), { signal: busca.signal }).then(r => r.ok ? r.json() : []), sets()]); }
      catch(err){ if (err.name !== "AbortError") res.innerHTML = '<p class="nota">No se pudo buscar en TCGdex. Revisa la conexión.</p>'; return; }
      const orden = c => (S.get(setDe(c.id)) || { orden: -1 }).orden;
      const r = l.filter(c => rutaFoto(c.image) && !esPocket(rutaFoto(c.image))).sort((a, b) => orden(b) - orden(a) || String(a.localId).localeCompare(String(b.localId), "es", { numeric: true }));
      res.innerHTML = r.slice(0, 40).map(c => `<button type="button" data-id="${e(c.id)}" aria-pressed="false">${img(rutaFoto(c.image), "")}<span><b>${e(c.name)}</b>${e((S.get(setDe(c.id)) || {}).nombre || setDe(c.id))} · ${e(c.localId)}</span></button>`).join("")
        + (r.length > 40 ? `<p class="nota">Hay ${r.length} resultados: escribe más para afinar (por ejemplo «charizard ex»).</p>` : "")
        || '<p class="nota">No encontramos cartas con ese nombre. Prueba en inglés, como sale en la carta, o solo una parte («charizard»).</p>';
    }
    res.onclick = ev => { const b = ev.target.closest("[data-id]"); if (!b) return; res.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); detalle(b.dataset.id); };
    async function detalle(id){
      J = null; det.hidden = false; det.innerHTML = '<div class="vacio">Cargando la carta…</div>';
      const j = await cartaTcg(id);
      if (!j || !rutaFoto(j.image) || esPocket(rutaFoto(j.image))){ det.innerHTML = '<div class="vacio">No se pudo cargar la carta desde TCGdex.</div>'; return; }
      J = j;
      const fs = [...new Set((j.variants_detailed || []).map(acabado))], bus = modo() === "busco", f = fija();
      det.innerHTML = `${volver ? '<button class="btn chico b-volver" type="button">‹ Resultados</button>' : ""}
        <div class="b-cab">${img(rutaFoto(j.image), j.name, "high")}<div><h4>${e(j.name)}</h4><p class="meta">${e(j.set?.name || setDe(j.id))} · ${e(j.localId)}${j.rarity ? " · " + e(j.rarity) : ""}</p></div></div>
        <label>Acabado</label><div class="chips b-ac">${(fs.length ? fs : ["Normal"]).map((x, i) => `<button type="button" aria-pressed="${i === 0}">${e(x)}</button>`).join("")}<button type="button" class="b-otro" aria-pressed="false">Otro…</button></div>
        <input class="b-otroin" type="text" list="coAcabados" maxlength="40" placeholder="Ej: Cosmos Holo promo" aria-label="Escribe el acabado" hidden>
        ${bus ? `<label>Me sirve<select class="b-qui">${Object.entries(QUIERO).map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`
          : `${f === undefined ? "" : '<label>¿La tienes?</label><div class="seg b-est" role="group" aria-label="¿La tienes?"><button type="button" data-e="tengo" aria-pressed="true">La tengo</button><button type="button" data-e="falta" aria-pressed="false">Me falta</button></div>'}
            <div class="dos"><label>Cantidad<input class="b-ca" type="number" min="1" max="999" value="1"></label>
            ${f === undefined ? `<label>Carpeta<select class="b-cp">${carpetas().map(([k, c]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${e(c.n)}</option>`).join("")}<option value="" ${sel === "" ? "selected" : ""}>Sin carpeta</option></select></label>` : ""}</div>`}
        <button class="btn primario b-ok" type="button" data-falta="Reservar su bolsillo en «${e((carpeta(f) || SIN).n)}»">${bus ? "Agregar a mi busco" : f === undefined ? "Agregar a mi colección" : `Agregar a «${e((carpeta(f) || SIN).n)}»`}</button>`;
    }
    det.addEventListener("click", ev => {
      if (ev.target.closest(".b-volver")) return volver();
      /* «Otro…»: TCGdex no tiene todas las versiones (por ejemplo un Cosmos Holo promo); el acabado se elige de la lista o se escribe. */
      const c = ev.target.closest(".b-ac button"); if (c){ det.querySelectorAll(".b-ac button").forEach(x => x.setAttribute("aria-pressed", x === c));
        const otro = c.classList.contains("b-otro"), inp = det.querySelector(".b-otroin"); inp.hidden = !otro; if (otro) inp.focus(); return; }
      const t = ev.target.closest(".b-est button");
      if (t){ det.querySelectorAll(".b-est button").forEach(x => x.setAttribute("aria-pressed", x === t)); const ok = det.querySelector(".b-ok"), fa = t.dataset.e === "falta";
        det.querySelector(".b-ca").closest("label").hidden = fa; ok.dataset.tengo ??= ok.textContent; ok.textContent = fa ? ok.dataset.falta : ok.dataset.tengo; return; }
      if (!ev.target.closest(".b-ok") || !J) return;
      const pul = det.querySelector(".b-ac [aria-pressed=true]"), a = (pul.classList.contains("b-otro") ? det.querySelector(".b-otroin").value.trim() : pul.textContent).slice(0, 40);
      if (!a) return avisar("Escribe el acabado", "Por ejemplo «Cosmos Holo promo».");
      if (modo() === "busco") aBusco(J, a, det.querySelector(".b-qui").value);
      else { const f = fija(); agregar(J, a, Math.min(999, Math.max(1, Math.round(+det.querySelector(".b-ca").value) || 1)), f === undefined ? det.querySelector(".b-cp").value : f,
        det.querySelector(".b-est [aria-pressed=true]")?.dataset.e === "falta"); }
      alListo();
    });
    return { detalle, limpiar(){ J = null; det.innerHTML = '<div class="vacio">Elige una carta de la lista.</div>'; res.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", false)); } };
  }
  let destino = "coleccion";
  const enDialogo = buscador({ form: $("coAgF"), q: $("coAgQ"), res: $("coAgRes"), det: $("coAgDet"), modo: () => destino, fija: () => undefined, listo: () => $("coAg").close() });
  const verResultados = () => { $("coPDet").hidden = true; $("coPRes").hidden = false; };
  const enPanel = buscador({ form: $("coPF"), q: $("coPQ"), res: $("coPRes"), det: $("coPDet"), modo: () => "coleccion", fija: () => sel, volver: verResultados,
    listo: () => { verResultados(); $("coPQ").focus({ preventScroll: true }); } });
  $("coPRes").addEventListener("click", ev => { if (ev.target.closest("[data-id]")) $("coPRes").hidden = true; });
  function abrirAgregar(modo, id){
    destino = modo;
    $("coAgTit").textContent = modo === "busco" ? "Agregar a tu busco" : "Agregar carta";
    enDialogo.limpiar(); $("coAg").showModal();
    if (id) enDialogo.detalle(id); else $("coAgQ").focus();
  }
  raiz.addEventListener("click", ev => { const a = ev.target.closest("[data-abrir]"); if (a) abrirAgregar(a.dataset.abrir); });
  raiz.querySelectorAll("dialog").forEach(d => d.addEventListener("click", ev => { if (ev.target === d || ev.target.closest("[data-cerrar]")) d.close(); }));

  /* ── datos ── */
  function pintar(){
    listo = true; $("coCarg").hidden = true;
    if (sel === null) sel = carpetas()[0]?.[0] ?? "";
    pintarCifras(); pintarEstante(); pintarAbierta(); pintarEditor(); pintarBusco();
    ir(vista);
  }
  onValue(base, s => { const v = s.val() || {}; D = { cartas: v.cartas || {}, carpetas: v.carpetas || {}, busco: v.busco || {} }; pintar(); },
    err => { console.warn("Mi colección: no se pudo leer", err); $("coCarg").textContent = "No se pudo cargar tu colección. Revisa la conexión y vuelve a abrir la pestaña."; });
  ir("carpetas");
}

/* ponytail: sin tope de cartas ni carpetas por cuenta (las reglas validan cada fila, no cuentan); poner uno si alguien abusa. */
