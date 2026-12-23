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
/* El idioma de la carta impresa (las fotos de TCGdex son siempre en inglés). Sin «l» = sin indicar / cualquier idioma. */
/* Los idiomas en que se imprimen cartas (de CitriCool). Para sumar uno: aquí, en SIGLA y en las reglas (los cuatro «l»). */
export const IDIOMAS = { es: "Español", en: "Inglés", pt: "Portugués", ja: "Japonés", de: "Alemán", fr: "Francés", it: "Italiano",
  ko: "Coreano", zhs: "Chino simplificado", zht: "Chino tradicional", id: "Indonesio", th: "Tailandés", otro: "Otro idioma" };
const SIGLA = { es: "ES", en: "EN", pt: "PT", ja: "JP", de: "DE", fr: "FR", it: "IT", ko: "KR", zhs: "ZH-S", zht: "ZH-T", id: "ID", th: "TH", otro: "Otro idioma" };
const conIdioma = (t, l) => l ? (t ? t + " · " : "") + SIGLA[l] : t;
export const QUIERO = { exacta:"Solo esta (exacta)", acabado:"Cualquier acabado", impresion:"Cualquier impresión" };
const POR_HOJA = 18;

/* El nombre de un acabado de TCGdex (variants_detailed): «Reverse Poké Ball», «Holo con sello»… */
export const acabado = v => v.foil ? "Reverse " + ({ pokeball:"Poké Ball", masterball:"Master Ball", cosmos:"Cosmos" }[v.foil] || v.foil)
  : ({ normal:"Normal", reverse:"Reverse", holo:"Holo", firstEdition:"1.ª edición" }[v.type] || v.type || "Normal") + (v.stamp ? " con sello" : "");
/* «sv08.5-011» → «sv08.5» */
export const setDe = id => id.slice(0, id.lastIndexOf("-"));
/* La ruta de la foto («sv/sv08.5/011») sale de la dirección que da TCGdex. Las cartas extra traen la suya («byepass/sv08.5/011»). */
export const rutaFoto = url => (url || "").startsWith(FOTO) ? url.slice(FOTO.length) : /^byepass\//.test(url || "") ? url : "";
/* Solo el TCG físico: TCGdex mezcla las cartas de Pokémon TCG Pocket (la app), todas en la serie «tcgp». */
export const esPocket = ruta => ruta.startsWith("tcgp/");
/* Las cartas extra viven en su propio repo de GitHub (byepass-cartas), servido por Cloudflare en cartas.byepass.cl:
   extras.json con la lista y <set>/<número>/low|high.webp con las fotos. Se suben con files/cartas-extra.py. */
const CARTAS = "https://cartas.byepass.cl/";
const foto = (r, t = "low") => (r.startsWith("byepass/") ? CARTAS + r.slice(8) : FOTO + r) + "/" + t + ".webp";
/* Agregar la misma carta con el mismo acabado (e idioma) a la misma carpeta suma copias en vez de repetir la fila (las «me falta» no cuentan). */
export const mismaFila = (cartas, id, a, f, l) => Object.keys(cartas || {}).find(k => { const c = cartas[k]; return !c.m && c.id === id && c.a === a && (c.f || "") === (f || "") && (c.l || "") === (l || ""); });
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
/* Los sets de TCG Pocket (la app): sus cartas no siempre traen foto, así que se reconocen por el set. */
/* Las dos listas casi no cambian: se guardan un día en el teléfono, para no esperar a TCGdex (~1 s) cada vez que se abre. */
function unDia(k, traer){
  let g = null; try { g = JSON.parse(localStorage.getItem(k) || "null"); } catch(e){ /* sin almacenamiento: se pide igual */ }
  if (g && Date.now() - g.t < 864e5) return Promise.resolve(g.d);
  return traer().then(d => { try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch(e){ /* sin espacio */ } return d; });
}
/* ═══ Cartas extra (cartas.byepass.cl/extras.json): lo que a TCGdex todavía le falta. Una carta que no tiene, o la foto de una que tiene sin foto.
   Cuando TCGdex la publica con foto, se usa la de TCGdex: la extra solo llena huecos. ═══ */
let EXTRAS = null;
const leerExtras = () => fetch(CARTAS + "extras.json", { signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : []);
/* ponytail: se baja la lista entera de una vez (~150 bytes por carta: 2.000 cartas ≈ 300 KB). Si crece a decenas de miles, una por set. */
const extras = () => EXTRAS ??= leerExtras().catch(() => []);   // si no responde, sin extras hasta recargar: nunca frena TCGdex
export function juntarSet(id, d, xs){
  const mias = xs.filter(x => setDe(x.id) === id); if (!mias.length) return d;
  const r = d ? { ...d, cartas: d.cartas.map(c => ({ ...c })) } : { nombre: mias[0].s, cartas: [] };
  let nuevas = false;
  for (const x of mias){ const c = r.cartas.find(c => c.id === x.id);
    if (!c){ r.cartas.push({ id: x.id, n: x.num, nombre: x.n, img: x.img || "" }); nuevas = true; } else if (!c.img && x.img) c.img = x.img; }
  if (nuevas) r.cartas.sort((a, b) => String(a.n).localeCompare(String(b.n), "es", { numeric: true }));
  return r;
}
export function juntarCarta(id, j, xs){
  const x = xs.find(x => x.id === id); if (!x) return j;
  if (j) return j.image || !x.img ? j : { ...j, image: x.img };
  return { id, name: x.n, localId: x.num, set: { id: setDe(id), name: x.s }, image: x.img, acabados: x.a ? x.a.split(",").map(t => t.trim()).filter(Boolean) : null };
}
export function juntarNombre(t, l, xs){
  const q = t.toLowerCase(), por = new Map(l.map(c => [c.id, c]));
  for (const x of xs){ const c = por.get(x.id);
    if (c){ if (!c.image && x.img) por.set(x.id, { ...c, image: x.img }); }
    else if (x.n.toLowerCase().includes(q)) por.set(x.id, { id: x.id, localId: x.num, name: x.n, image: x.img }); }
  return [...por.values()];
}
const buscarNombre = (t, signal) => Promise.all([fetch(API + "cards?name=" + encodeURIComponent(t), { signal }).then(r => r.ok ? r.json() : []), extras()]).then(([l, xs]) => juntarNombre(t, l, xs));
const pedir = u => fetch(API + u).then(r => r.ok ? r.json() : Promise.reject(new Error("TCGdex " + r.status)));
let POCKET = null;
const pocket = () => POCKET ??= unDia("tcgdexPocket1", () => pedir("series/tcgp").then(j => (j.sets || []).map(x => x.id))).then(l => new Set(l)).catch(() => (POCKET = null, new Set()));
let LISTA_SETS = null;
const sets = () => LISTA_SETS ??= unDia("tcgdexSets1", () => pedir("sets").then(l => l.map(s => [s.id, s.name])))
  .then(l => new Map(l.map(([id, nombre], orden) => [id, { orden, nombre }])))
  .then(m => extras().then(xs => { for (const x of xs) if (!m.has(setDe(x.id))) m.set(setDe(x.id), { orden: m.size, nombre: x.s }); return m; }))   // un set que TCGdex aún no tiene va como el más nuevo
  .catch(() => (LISTA_SETS = null, new Map()));
const SET_MEM = new Map();
const setTcg = id => Promise.all([setTcgdex(id), extras()]).then(([d, xs]) => juntarSet(id, d, xs));
function setTcgdex(id){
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
const cartaTcg = id => Promise.all([fetch(API + "cards/" + encodeURIComponent(id)).then(r => r.ok ? r.json() : null).catch(() => null), extras()]).then(([j, xs]) => juntarCarta(id, j, xs));

const ICO = {
  mas: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  ordenar: '<svg class="ico" viewBox="0 0 24 24"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/></svg>',
  ok: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  son: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path class="ondas" d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>',
  cerca: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  cerrar: '<svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  lupa: '<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
  menos: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  atras: '<svg class="ico" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  adelante: '<svg class="ico" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  lapiz: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  ojo: '<svg class="ico" viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  cambio: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>',
  mover: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>',
  carpeta: '<svg class="ico" viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 015.5 5H9l2 2h7.5A2.5 2.5 0 0121 9.5v7a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 16.5z"/></svg>',
  imagen: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  basura: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>',
  paleta: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.9 0-1.2-1-1.6-1-2.6s.8-1.5 1.8-1.5H17a4 4 0 004-4C21 6.5 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>',
  venta: '<svg class="ico" viewBox="0 0 24 24"><path d="M3.5 12.5V4.5a1 1 0 011-1h8l8 8a1.5 1.5 0 010 2.1l-6.9 6.9a1.5 1.5 0 01-2.1 0z"/><circle cx="8" cy="8" r="1.6"/></svg>',
  bandera: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  qr: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/></svg>',
  imprimir: '<svg class="ico" viewBox="0 0 24 24"><path d="M7 9V3.5h10V9M7 17H4.5v-7.5h15V17H17M7 14h10v6.5H7z"/></svg>'
};

export async function montar(db, uid, raiz){
  /* Firebase se importa acá y no arriba: así las cuentas de este módulo se prueban en node (pruebas/probar-coleccion.mjs). */
  const F = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js"), { ref, onValue, update, push } = F;
  const base = ref(db, "colecciones/" + uid);
  const $ = id => raiz.querySelector("#" + id);
  const e = s => esc(String(s ?? ""));
  let D = { cartas: {}, carpetas: {}, busco: {} }, listo = false;
  let vista = "carpetas", sel = null, hojaC = 0, ordenando = false, arr = null, moviendo = false, tomada = null, arrC = null;
  let setSel = null, sVista = "num", sFiltro = "todas", sHoja = 0, elegida = null, SET = null;
  /* Celular vertical: la carpeta muestra una página (lado 0 = izquierda, 1 = derecha) y se voltea; en horizontal, las dos. */
  const UNA = matchMedia("(max-width:640px) and (orientation:portrait)"), ANGOSTO = matchMedia("(max-width:980px)"), FINO = matchMedia("(pointer:fine)");
  let ladoC = 0, ladoS = 0;
  const unaPag = (ab, lado) => { ab.classList.toggle("una", UNA.matches); ab.dataset.lado = lado; };
  /* «Hoja 2 de 5» o, de a una página, «Página 3 de 10»; y si se puede ir atrás o adelante */
  const paginas = (hoja, lado, hojas) => UNA.matches ? { t: `Página ${hoja * 2 + lado + 1} de ${hojas * 2}`, ant: hoja > 0 || lado > 0, sig: hoja < hojas - 1 || lado < 1 }
    : { t: `Hoja ${hoja + 1} de ${hojas}`, ant: hoja > 0, sig: hoja < hojas - 1 };
  /* da vuelta una página (o una hoja entera si se ven las dos) */
  const avanzar = (hoja, lado, dir) => !UNA.matches ? [hoja + dir, 0] : lado + dir > 1 ? [hoja + 1, 0] : lado + dir < 0 ? [hoja - 1, 1] : [hoja, lado + dir];

  raiz.innerHTML = `
  <div class="co-cab">
    <div><h1>Mi <em>colección</em></h1><p class="co-baj"><span class="co-desc">Tus carpetas, el avance de cada set, lo que buscas, cambias y vendes. </span><span id="coQuien">Solo tú la ves.</span></p></div>
    <div class="co-acc"><button class="btn primario" type="button" data-abrir="coleccion">${ICO.mas}Agregar carta</button></div>
  </div>
  <div class="co-cifras" id="coCif"></div>
  <div class="co-subw"><div class="seg co-sub" role="tablist" aria-label="Partes de la colección">
    <button role="tab" type="button" data-v="carpetas">Carpetas</button><button role="tab" type="button" data-v="busco">Busco</button><button role="tab" type="button" data-v="vendo">Vendo</button></div></div>
  <div class="seg co-modo" id="coVerPor" role="group" aria-label="Ver tu colección" hidden><button type="button" data-v="carpetas">Mis carpetas</button><button type="button" data-v="sets">Por set</button></div>
  <p class="co-cargando" id="coCarg">Cargando tu colección…</p>

  <section data-vista="carpetas" id="coCarp" hidden aria-label="Carpetas">
    <div class="tit est-tit"><div><h2>Tus carpetas</h2><p class="co-nota0" id="coEstNota"></p></div>
      <button class="btn chico" type="button" id="coOrd" aria-pressed="false">${ICO.ordenar}<span>Ordenar</span></button></div>
    <div class="estante" id="coEst" aria-label="Tus carpetas"></div>
    <div class="zona" id="coZona">
      <div class="ab-cab"><button class="btn chico co-volver" type="button" id="coVolver">${ICO.atras}Carpetas</button><h2 id="coAbTit"></h2></div>
      <div class="ab-acc" role="toolbar" aria-label="Opciones de la carpeta">
        <button class="ab-b primario" type="button" id="coAbAg">${ICO.mas}<span>Agregar cartas</span></button>
        <button class="ab-b" type="button" id="coMov" aria-pressed="false">${ICO.mover}<span>Mover cartas</span></button>
        <button class="ab-b" type="button" id="coTapaBtn">${ICO.paleta}<span>Editar tapa</span></button>
        <button class="ab-b" type="button" id="coCPdf" title="Imagen o PDF de venta con las cartas de esta carpeta">${ICO.venta}<span>PDF de venta</span></button>
        <button class="ab-b" type="button" id="coCerca" title="También con doble clic o doble toque en la carpeta">${ICO.cerca}<span>Ver de cerca</span></button>
        <button class="ab-b" type="button" id="coPx" title="Imprimir proxies de las cartas que te faltan">${ICO.imprimir}<span>Proxies</span></button>
        <button class="ab-b" type="button" id="coSon" aria-pressed="true" title="Sonido al pasar las hojas">${ICO.son}<span>Sonido</span></button>
      </div>
      <section class="mesa-c" aria-labelledby="coAbTit">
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
        <div class="s-otro"><label for="coSOtro">Ver cualquier set</label><select id="coSOtro"><option value="">Elige un set…</option></select></div>
        <div class="vacio" id="coSVacio" hidden><p>Cuando agregues cartas aparecen acá sus sets, con lo que tienes y lo que te falta. También puedes elegir cualquier set arriba.</p><button class="btn primario chico" type="button" data-abrir="coleccion">${ICO.mas}Agregar carta</button></div>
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

  <section data-vista="busco" hidden aria-label="Busco">
    <div class="b-dos">
      <div class="card"><div class="tit"><h2>Busco <span id="coBN"></span></h2></div>
        <div class="ab-acc" role="toolbar" aria-label="Opciones del busco">
          <button class="ab-b primario" type="button" data-abrir="busco">${ICO.mas}<span>Agregar carta</span></button>
          <button class="ab-b solo-angosto" type="button" data-ir="coXT">${ICO.carpeta}<span>Sumar de un set</span></button>
          <button class="ab-b" type="button" id="coBImg" title="Imagen con tu busco para compartir">${ICO.imagen}<span>Imagen para compartir</span></button>
          <button class="ab-b" type="button" id="coBPx" title="Imprimir proxies de tu busco">${ICO.imprimir}<span>Proxies</span></button></div>
        <ul class="co-gr" id="coBusco"></ul>
        <p class="nota" id="coBNota"></p></div>
      <aside class="card sumar" aria-labelledby="coXT">
        <h2 id="coXT">Sumar a tu busco</h2>
        <div class="seg" id="coXF" role="group" aria-label="Desde dónde"><button type="button" data-f="set" aria-pressed="true">Un set</button><button type="button" data-f="carp" aria-pressed="false">Mis carpetas</button><button type="button" data-f="nom" aria-pressed="false">Otra carta</button></div>
        <div class="x-ctl" id="coXCtl"></div>
        <label class="x-id">Idioma de las que sumes<select id="coXL"></select></label>
        <div class="x-res"><span id="coXN"></span><button class="btn primario chico" type="button" id="coXTodas" hidden></button></div>
        <div class="x-vista"><div class="seg" id="coXV" role="group" aria-label="Ver como"><button type="button" data-v="grilla">Grilla</button><button type="button" data-v="lista">Lista</button></div>
          <label class="x-tam" id="coXTamL">Tamaño<input type="range" id="coXTam" min="60" max="200" step="10" aria-label="Tamaño de las cartas"></label></div>
        <div class="x-grid" id="coXG" aria-live="polite"></div>
        <p class="nota">Toca una carta para sumarla a tu busco; tócala de nuevo para sacarla.</p>
      </aside>
    </div>
    <div class="b-dos co-cambio">
      <div class="card"><div class="tit"><h2>Cambio <span id="coCN"></span></h2></div>
        <div class="ab-acc" role="toolbar" aria-label="Opciones de cambio">
          <button class="ab-b primario solo-angosto" type="button" data-ir="coKT">${ICO.mas}<span>Sumar cartas</span></button>
          <button class="ab-b" type="button" data-ir="coQR">${ICO.qr}<span>Mi QR</span></button></div>
        <div class="co-gr" id="coCambio"></div>
        <p class="nota" id="coCNota"></p></div>
      <aside class="card sumar" aria-labelledby="coKT">
        <h2 id="coKT">Sumar a cambio</h2>
        <select id="coKF" aria-label="De qué carpeta"></select>
        <div class="x-grid" id="coKG"></div>
        <p class="nota">Toca una carta para dejarla para cambio con todas sus copias; tócala de nuevo para sacarla.</p>
      </aside>
    </div>
    <div class="card qr-c" id="coQR"></div>
  </section>

  <section data-vista="vendo" hidden aria-label="Vendo">
    <div class="b-dos">
      <div class="card"><div class="tit"><h2>Vendo <span id="coWN"></span></h2></div>
        <div class="ab-acc" role="toolbar" aria-label="Opciones de venta">
          <button class="ab-b primario solo-angosto" type="button" data-ir="coWT">${ICO.mas}<span>Sumar cartas</span></button>
          <button class="ab-b" type="button" id="coVPdf" hidden title="Imagen o PDF con tus cartas a la venta">${ICO.venta}<span>PDF de venta</span></button></div>
        <div class="co-gr" id="coVendo"></div>
        <p class="nota" id="coWNota"></p></div>
      <aside class="card sumar" aria-labelledby="coWT">
        <h2 id="coWT">Sumar a la venta</h2>
        <select id="coWF" aria-label="De qué carpeta"></select>
        <div class="x-grid" id="coWG"></div>
        <p class="nota">Toca una carta para ponerla a la venta con todas sus copias; tócala de nuevo para sacarla. El precio lo pones tocándola en «Vendo».</p>
      </aside>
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

  <dialog class="co-dlg img-dlg" id="coImgD" aria-labelledby="coImgT">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button>
    <div class="img-cuerpo">
      <h2 id="coImgT">Imagen de tu busco</h2><p class="co-baj" id="coImgB">Para compartir en los grupos de la comunidad: las cartas que buscas y qué te sirve de cada una.</p>
      <div class="img-grid">
        <div class="img-vista" id="coImgV" aria-live="polite"></div>
        <div class="img-ctrl">
          <p class="rot">Plantilla</p><div class="chips" id="coImgP"></div>
          <p class="rot">Formato</p><div class="seg" id="coImgF"><button type="button" data-f="post" aria-pressed="true">Publicación</button><button type="button" data-f="historia" aria-pressed="false">Historia</button></div>
          <p class="rot">Cartas</p><div class="img-orden"><div class="seg" id="coImgO"><button type="button" data-o="grilla" aria-pressed="true">En grilla</button><button type="button" data-o="libre" aria-pressed="false">Libre</button></div><button class="btn chico" type="button" id="coImgRe" hidden>Volver a la grilla</button></div>
          <p class="nota" id="coImgONota" hidden>Arrastra las cartas en la vista previa para dejarlas donde quieras. Toca una para cambiarle el tamaño (en computador, también con la rueda del mouse).</p>
          <label class="img-tam">Tamaño de las cartas <output id="coImgTamV">100%</output><input type="range" id="coImgTam" min="40" max="200" step="5" value="100"></label>
          <label class="img-tam" id="coImgUnaL" hidden>Tamaño de la carta que tocaste <output id="coImgUnaV">100%</output><input type="range" id="coImgUna" min="30" max="300" step="5" value="100"></label>
          <label>Título<input id="coImgTit" maxlength="40" autocomplete="off"></label>
          <label>Bajada<textarea id="coImgBaj" maxlength="200" rows="2"></textarea></label>
          <label>Pie<input id="coImgPie" maxlength="80" autocomplete="off"></label>
          <label id="coImgRecL" hidden>«Recibes» si no tienes cartas para cambio<input id="coImgRec" maxlength="80" autocomplete="off"></label>
          <p class="nota">Vacío usa el texto de la plantilla; un espacio lo quita.</p>
          <label class="img-qr"><input type="checkbox" id="coImgQR"> Poner mi QR (lleva a tu colección)</label>
          <p class="nota" id="coImgQRN" hidden>Para ponerlo, activa «Compartir mi colección» en «Mi QR», en la pestaña Cambio.</p>
          <p class="rot">Fondo</p>
          <div class="img-fondo"><label class="btn chico">Elegir imagen<input type="file" id="coImgFondo" accept="image/*" hidden></label><button class="btn chico" type="button" id="coImgSinF" hidden>Quitar</button></div>
          <p class="nota">Tu imagen de fondo no se sube a ningún lado: se usa solo en este dispositivo.</p>
          <div class="img-acc"><button class="btn primario" type="button" id="coImgDesc">Descargar PNG</button><button class="btn" type="button" id="coImgPdf">Descargar PDF</button><button class="btn" type="button" id="coImgComp" hidden>Compartir</button></div>
          <p class="nota" id="coImgPdfN"></p>
        </div>
      </div>
    </div>
  </dialog>

  <dialog class="co-menu" id="coMenu" aria-label="Opciones"><div id="coMenuC"></div></dialog>
  <dialog class="co-dlg vista-c" id="coVC" aria-label="Carta en grande"><button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button><img alt="" data-cerrar></dialog>

  <dialog class="co-dlg chico" id="coEd" aria-labelledby="coEdN">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button><div class="dlg-der" id="coEdC"></div>
  </dialog>

  <dialog class="co-dlg cr-dlg" id="coCr" aria-labelledby="coCrT">
    <button class="cerrar" type="button" data-cerrar aria-label="Cerrar">${ICO.cerrar}</button>
    <div class="cr-cuerpo"><h2 id="coCrT">Cruce</h2><p class="co-baj">Toca las cartas que se cambian. La cuenta usa el valor que cada uno le puso a sus cartas.</p>
      <div class="cr-dos" id="coCrC"></div><div class="cr-pie" id="coCrS"></div></div>
  </dialog>

  <datalist id="coAcabados">${["Normal", "Holo", "Reverse", "Cosmos Holo", "Cosmos Holo promo", "Holo con sello", "Promo con sello", "Reverse Poké Ball", "Reverse Master Ball", "Reverse Energía", "Full Art", "Arte alternativo", "1.ª edición"].map(x => `<option value="${x}">`).join("")}</datalist>
  <div class="aviso-flot co-toast" id="coToast" role="status"><span class="ic">${ICO.ok}</span><span><b id="coTB"></b><small id="coTS"></small></span><button type="button" class="co-desh" id="coTD" hidden>Deshacer</button></div>`;

  /* ── utilidades ── */
  let tId;
  /* deshacer: si viene, el aviso trae «Deshacer» y dura más */
  /* con una ventana modal abierta el aviso va dentro de ella: si no, queda detrás del fondo oscuro */
  const avisar = (b, s = "", deshacer) => { (raiz.querySelector("dialog.co-dlg:modal") || raiz).append($("coToast")); $("coTB").textContent = b; $("coTS").textContent = s; $("coToast").classList.add("on"); $("coToast").classList.toggle("accion", !!deshacer);
    $("coTD").hidden = !deshacer; $("coTD").onclick = deshacer ? () => { $("coToast").classList.remove("on"); deshacer(); } : null;
    clearTimeout(tId); tId = setTimeout(() => $("coToast").classList.remove("on", "accion"), deshacer ? 6000 : 2600); };
  const guardar = (rutas, ok, deshacer) => update(base, rutas).then(() => { if (ok){ const [b, s] = [].concat(ok); avisar(b, s, deshacer); } }).catch(err => { console.warn("Mi colección: no se pudo guardar", err); avisar("No se pudo guardar", "Revisa la conexión e inténtalo de nuevo."); });
  const nuevaClave = () => push(base).key;
  /* Algunas cartas (promos, mazos de entrenador…) no tienen foto en TCGdex: se muestra una tarjeta con su nombre. */
  const sinFoto = (nom, num) => `<div class="carta sin-foto">${nom ? `<b>${e(nom)}</b>` : ""}${num ? `<small>${e(num)}</small>` : ""}<i>Sin foto en TCGdex</i></div>`;
  const img = (r, alt, t, num) => r ? `<div class="carta"><img src="${e(foto(r, t))}" alt="${e(alt)}" loading="lazy"></div>` : sinFoto(alt, num);
  const carpetas = () => Object.entries(D.carpetas || {}).sort((a, b) => (a[1].o ?? 0) - (b[1].o ?? 0));
  const deCarpeta = f => Object.entries(D.cartas || {}).filter(([, c]) => (c.f || "") === (f || "")).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  const total = f => deCarpeta(f).reduce((s, [, c]) => s + (c.m ? 0 : c.c), 0);
  const SIN = { n: "Sin carpeta", d: "#3A3F48", z: "#E9ECF2" };
  const opIdioma = (l, nada) => `<option value="">${nada}</option>` + Object.entries(IDIOMAS).map(([v, t]) => `<option value="${v}" ${l === v ? "selected" : ""}>${t}</option>`).join("");
  const idiomaUlt = () => { try { return localStorage.getItem("coleccion.idioma") || ""; } catch(e){ return ""; } };
  const carpeta = k => k ? D.carpetas?.[k] : SIN;
  const tapa = k => {
    const m = k.p ? k.m || "" : "";
    return `<div class="tapa ${m}" style="--c:${e(k.d)};--z:${e(k.z)}"><div class="cuerpo">${m === "impresa" ? `<div class="arte" style="background-image:url('${e(foto(k.p, "high"))}');background-position:${+(k.h ?? 50)}% ${+(k.y ?? 16)}%;background-size:${+(k.zm ?? 310)}% auto"></div>` : ""}`
      + `${m === "ventana" ? `<div class="ventana"><i style="background-image:url('${e(foto(k.p))}')"></i></div>` : ""}<div class="lomo"></div><div class="grabado">${e(k.n || "Sin nombre")}</div></div><span class="tirador"></span></div>`;
  };

  /* ── pestañas internas ── */
  function ir(v){
    vista = v;
    raiz.querySelectorAll(".co-sub [role=tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.v === (v === "sets" ? "carpetas" : v)));
    $("coVerPor").hidden = !listo || (v !== "carpetas" && v !== "sets"); $("coVerPor").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
    raiz.querySelectorAll("[data-vista]").forEach(s => s.hidden = !listo || s.dataset.vista !== v);
    $("coVer").classList.remove("on");
    if (v === "sets") pintarSets();
    if (v === "busco" && listo) sumarX();
    if (v === "busco" && listo) pintarK();
    if (v === "vendo" && listo) pintarW();
  }
  raiz.querySelector(".co-sub").onclick = ev => { const b = ev.target.closest("[data-v]"); if (b) ir(b.dataset.v); };
  $("coVerPor").onclick = ev => { const b = ev.target.closest("[data-v]"); if (b) ir(b.dataset.v); };

  /* 12345 → «$12.345» */
  const pesos = v => "$" + Math.round(v).toLocaleString("es-CL");
  function pintarCifras(){
    const cs = Object.values(D.cartas || {}).filter(c => !c.m);
    const n = [[cs.reduce((s, c) => s + c.c, 0), "cartas"], [new Set(cs.map(c => c.id)).size, "distintas"], [carpetas().length, "carpetas"], [Object.keys(D.busco || {}).length, "en busco"]];
    const val = cs.reduce((s, c) => s + (c.v || 0) * c.c, 0); if (val) n.push([pesos(val), "valorizada"]);
    $("coCif").innerHTML = n.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join("");
  }

  /* ═══ Carpetas ═══ */
  function pintarEstante(){
    const cs = carpetas(), sin = total("");
    if (sel === "" ? !sin && cs.length : !D.carpetas?.[sel]) sel = cs[0]?.[0] ?? "";   // la carpeta borrada, o «Sin carpeta» que quedó vacía
    $("coEst").classList.toggle("ordenando", ordenando);
    $("coEst").innerHTML = cs.map(([k, c], i) => `<div class="item ${k === sel ? "sel" : ""}" draggable="${!ordenando && FINO.matches}" data-k="${k}" tabindex="0" role="button" aria-label="Carpeta ${e(c.n)}">${tapa(c)}
      <div class="pie"><span><b>${e(c.n)}</b>${total(k)} cartas</span><span class="mover"><button type="button" data-m="-1" ${i ? "" : "disabled"} aria-label="Mover antes">‹</button><button type="button" data-m="1" ${i < cs.length - 1 ? "" : "disabled"} aria-label="Mover después">›</button></span></div></div>`).join("")
      + (sin || !cs.length ? `<div class="item ${sel === "" ? "sel" : ""}" data-k="" tabindex="0" role="button" aria-label="Cartas sin carpeta">${tapa(SIN)}<div class="pie"><span><b>Sin carpeta</b>${sin} cartas</span></div></div>` : "")
      + `<button class="nueva" type="button" id="coNueva">${ICO.mas}Nueva carpeta</button>`;
    $("coOrd").hidden = cs.length < 2;
    $("coEstNota").textContent = ordenando ? "Usa las flechas de cada carpeta para cambiarla de lugar." : FINO.matches ? "Clic para abrirla, clic derecho para sus opciones. Arrástralas para ordenarlas." : "Tócala para abrirla; mantenla presionada para ver sus opciones.";
  }
  const pk = b => `<div class="pk ${b.bus ? "bus" : ""} ${b.cls || ""}" ${b.i !== undefined ? `data-i="${b.i}"` : ""} ${b.k ? `data-c="${b.k}" draggable="${FINO.matches}" tabindex="0" role="button" aria-label="${e(b.alt)}"` : b.n ? `data-n="${e(b.id)}" tabindex="0" role="button" aria-label="${e(b.alt || "Carta " + b.n)}"` : b.lugar ? `tabindex="0" role="button" aria-label="${e(b.lugar)}"` : ""}><div class="funda">`
    + (b.img || b.nom ? `${b.img ? `<div class="carta"><img src="${e(foto(b.img))}" alt="" loading="lazy"></div>` : sinFoto(b.nom, b.num)}${b.a ? `<span class="acab">${e(b.a)}</span>` : ""}${b.x > 1 ? `<span class="copias">×${b.x}</span>` : ""}`
      : b.n ? `<div class="num"><b>${e(b.n)}</b><small>${b.bus ? "busco" : "falta"}</small></div>` : "") + "</div></div>";
  function pintarAbierta(){
    const k = carpeta(sel) || SIN, filas = deCarpeta(sel), por = Object.fromEntries(filas), bols = acomodar(filas);
    const hojas = Math.max(1, Math.ceil(bols.length / POR_HOJA) + (moviendo ? 1 : 0));   // ordenando: una hoja vacía más para repartir
    hojaC = Math.max(0, Math.min(hojaC, hojas - 1));
    const d = [];
    for (let i = hojaC * POR_HOJA; i < (hojaC + 1) * POR_HOJA; i++){
      const key = bols[i], c = key && por[key], t = i === tomada ? " tomada" : "";
      d.push(c ? { k: key, i, img: c.img, nom: c.n, num: c.id.slice(c.id.lastIndexOf("-") + 1), a: conIdioma(c.m ? "Me falta · " + c.a : c.a, c.l), x: c.m ? 0 : c.c, cls: (c.m ? "falta" : "") + t,
          alt: `${c.n}, ${c.m ? "te falta" : c.a + (c.c > 1 ? ", " + c.c + " copias" : "")}${moviendo && tomada === null ? ". Tócala para moverla" : ""}` }
        : { i, cls: t, lugar: moviendo && tomada !== null ? `Bolsillo vacío ${i + 1}: dejar la carta aquí` : "" });
    }
    const izq = d.slice(0, 9).map(pk).join(""), der = d.slice(9).map(pk).join(""), P = paginas(hojaC, ladoC, hojas), pag = P.t;
    /* la hoja siguiente se pide de antemano: al pasar la hoja, las fotos ya están (TCGdex tarda cerca de 1 s por foto nueva) */
    bols.slice((hojaC + 1) * POR_HOJA, (hojaC + 2) * POR_HOJA).forEach(key => { const c = key && por[key]; if (c?.img) new Image().src = foto(c.img); });
    $("coAb").style.cssText = `--c:${k.d};--z:${k.z}`;
    $("coAb").classList.toggle("moviendo", moviendo);
    $("coIzq").innerHTML = izq; $("coDer").innerHTML = der;
    $("coPag").textContent = $("coZPag").textContent = pag;
    $("coAnt").disabled = $("coZAnt").disabled = !P.ant; $("coSig").disabled = $("coZSig").disabled = !P.sig;
    unaPag($("coAb"), ladoC);
    if ($("coZ").open){ $("coZAb").style.cssText = $("coAb").style.cssText;
      $("coZAb").innerHTML = `<div class="pag">${izq}</div><div class="lomoC"></div><div class="pag">${der}</div><span class="tiradorC"></span>`; unaPag($("coZAb"), ladoC); }
    const faltan = filas.filter(([, c]) => c.m).length;
    $("coAbTit").innerHTML = `${e(k.n || "Sin nombre")}<span>${total(sel)} cartas${faltan ? ` · ${faltan} te faltan` : ""}</span>`;
    $("coMov").hidden = !filas.length; $("coTapaBtn").hidden = !D.carpetas?.[sel]; $("coPx").hidden = !faltan; $("coCPdf").hidden = !filas.some(([, c]) => !c.m);
    $("coAbNota").textContent = moviendo ? (tomada === null ? "Toca la carta que quieres mover." : "Ahora toca el bolsillo donde la quieres (si tiene una carta, se cambian de lugar).")
      : FINO.matches ? "Clic en una carta para editarla y clic derecho para los atajos (copias, cambio, sacarla…). Doble clic: la carpeta de cerca."
      : "Toca una carta para editarla; mantenla presionada para los atajos (copias, cambio, sacarla…).";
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
  /* Abrir una carpeta es entrar a su pantalla (como en una app): el «atrás» del teléfono vuelve a las carpetas. */
  let volverA = 0;
  const elegir = (k, abrir) => { sel = k; hojaC = 0; ladoC = 0; moviendo = false; tomada = null; pintarEstante(); pintarAbierta(); pintarEditor();
    if (!abrir) return;
    if (!$("coCarp").classList.contains("mesa")){ volverA = scrollY; $("coCarp").classList.add("mesa"); raiz.classList.add("en-carpeta");
      if (!history.state?.coCarpeta) history.pushState({ ...history.state, coCarpeta: 1 }, ""); }
    $("coAb").classList.remove("abre"); void $("coAb").offsetWidth; $("coAb").classList.add("abre");
    raiz.scrollIntoView({ block: "start" }); };
  const cerrarCarpeta = () => { dejarDeMover(); $("coCarp").classList.remove("mesa"); raiz.classList.remove("en-carpeta"); scrollTo(0, volverA); $("coEst").querySelector(".item.sel")?.focus({ preventScroll: true }); };
  const salirCarpeta = () => history.state?.coCarpeta ? history.back() : cerrarCarpeta();
  addEventListener("popstate", () => { if (!history.state?.coCarpeta && $("coCarp").classList.contains("mesa")) cerrarCarpeta(); });
  $("coAbAg").onclick = () => { if (ANGOSTO.matches) return abrirAgregar("coleccion"); $("coPQ").focus({ preventScroll: true }); $("coPF").scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  const abrirTapa = () => { pintarEditor(); $("coTd").showModal(); };
  $("coTapaBtn").onclick = abrirTapa;
  $("coVolver").onclick = salirCarpeta;
  /* Cambia la carpeta en pantalla al tiro y la guarda; el onValue repinta igual cuando vuelve. */
  const cambiar = (cambios, aviso) => { Object.assign(D.carpetas[sel], cambios); pintarEstante(); pintarAbierta(); pintarEditor();
    guardar(Object.fromEntries(Object.entries(cambios).map(([c, v]) => [`carpetas/${sel}/${c}`, v ?? null])), aviso); };

  /* Pasar la hoja: la hoja nueva gira desde el lomo y suena el papel (se puede apagar). */
  const conSonido = () => { try { return localStorage.getItem("coleccion.sonido") !== "0"; } catch(e){ return true; } };
  const pintarSon = () => $("coSon").setAttribute("aria-pressed", conSonido());
  $("coSon").onclick = () => { try { localStorage.setItem("coleccion.sonido", conSonido() ? "0" : "1"); } catch(e){ /* sin almacenamiento */ } pintarSon(); };
  pintarSon();
  /* El sonido de la hoja: «Turn a page» (sonidos/hoja.mp3), se pide la primera vez que se pasa una hoja. */
  let HOJA = null;
  function sonar(){
    if (!conSonido()) return;
    try { HOJA ??= new Audio("/sonidos/hoja.mp3"); HOJA.currentTime = 0; HOJA.play().catch(() => {}); } catch(e){ /* sin audio: la hoja pasa igual */ }
  }
  const hojear = (ab, dir) => { ab.classList.remove("pasa-sig", "pasa-ant"); void ab.offsetWidth; ab.classList.add(dir > 0 ? "pasa-sig" : "pasa-ant"); };
  function pasar(dir){ [hojaC, ladoC] = avanzar(hojaC, ladoC, dir); pintarAbierta(); hojear($("coAb"), dir); if ($("coZ").open) hojear($("coZAb"), dir); sonar(); }
  $("coAnt").onclick = $("coZAnt").onclick = () => pasar(-1); $("coSig").onclick = $("coZSig").onclick = () => pasar(1);
  /* La carpeta de cerca: encima de todo, lo más grande que quepa. */
  function abrirZoom(){ dejarDeMover(); $("coZ").showModal(); pintarAbierta(); hojear($("coZAb"), 1); }
  $("coCerca").onclick = abrirZoom;
  $("coZ").addEventListener("keydown", ev => { const b = { ArrowLeft: $("coZAnt"), ArrowRight: $("coZSig") }[ev.key]; if (b && !b.disabled){ ev.preventDefault(); b.click(); } });
  $("coZAb").onclick = ev => { const p = ev.target.closest(".pk[data-c]"); if (p) editarCarta(p.dataset.c); };
  $("coZAb").onkeydown = ev => { const p = ev.target.closest(".pk[data-c]"); if (p && (ev.key === "Enter" || ev.key === " ")){ ev.preventDefault(); editarCarta(p.dataset.c); } };
  const reordenar = lista => guardar(Object.fromEntries(lista.map((k, i) => [`carpetas/${k}/o`, i])));
  const moverCarpeta = (k, d) => { const l = carpetas().map(([f]) => f), i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; l.forEach((f, n) => D.carpetas[f].o = n); pintarEstante(); reordenar(l); };
  $("coEst").addEventListener("click", ev => {
    if (ev.target.closest("#coNueva")){
      const k = nuevaClave(), o = carpetas().reduce((m, [, c]) => Math.max(m, c.o ?? 0), -1) + 1;
      D.carpetas = { ...D.carpetas, [k]: { n: "Carpeta nueva", d: "#1D1F24", z: "#7BD389", o } };
      elegir(k, true); abrirTapa(); $("coNom").focus(); $("coNom").select();
      guardar({ ["carpetas/" + k]: D.carpetas[k] }); return;
    }
    const m = ev.target.closest("[data-m]"), it = ev.target.closest(".item");
    if (m) return moverCarpeta(it.dataset.k, +m.dataset.m);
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
    const p = m ? k.p || deCarpeta(sel).find(([, c]) => c.img)?.[1].img || null : k.p;
    if (m && !p) return avisar("Primero agrega una carta", "La portada usa una carta de esta carpeta.");
    cambiar({ m, p }); };
  $("coPort").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; const k = D.carpetas[sel], p = b.dataset.p || null;
    cambiar({ p, m: p ? k.m || "ventana" : null }); };
  $("coBorrar").onclick = () => {
    const k = D.carpetas[sel], cs = deCarpeta(sel);
    if (!confirm(`¿Borrar la carpeta «${k.n}»?` + (cs.length ? ` Sus ${total(sel)} cartas quedan en «Sin carpeta».` : ""))) return;
    const r = { ["carpetas/" + sel]: null };
    cs.forEach(([c, x]) => { if (x.m) r["cartas/" + c] = null; else { r[`cartas/${c}/f`] = null; r[`cartas/${c}/o`] = null; } });
    const n = k.n; sel = ""; $("coTd").close(); if ($("coCarp").classList.contains("mesa")) salirCarpeta(); guardar(r, ["Carpeta borrada", `«${n}». Sus cartas siguen en tu colección.`]);
  };
  /* Ordenar las cartas: con «Ordenar cartas» se toca la carta y luego el bolsillo (sirve en el celular y con teclado);
     en el computador también se arrastra. Se guarda el lugar «o» de todas las cartas de la carpeta. */
  const marcaMover = () => { $("coMov").setAttribute("aria-pressed", moviendo); $("coMov").querySelector("span").textContent = moviendo ? "Listo" : "Mover cartas"; };
  function dejarDeMover(){ moviendo = false; tomada = null; marcaMover(); }
  $("coMov").onclick = () => { const v = !moviendo; dejarDeMover(); moviendo = v; marcaMover(); pintarAbierta(); };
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
      $("coEdC").innerHTML = `<div class="falta-img">${img(c.img, c.n, "high")}</div><h4 id="coEdN">${e(c.n)}</h4><p class="meta">${e(c.s || setDe(c.id))} · ${e(c.id.slice(c.id.lastIndexOf("-") + 1))} · ${e(conIdioma(c.a, c.l))}</p>
        <p class="nota">Te falta. Su bolsillo queda reservado en «${e((carpeta(c.f || "") || SIN).n)}».</p>
        <button class="btn primario" type="button" id="coEdOk">Ya la tengo</button><button class="btn peligro" type="button" id="coEdQ">Quitar de la carpeta</button>`;
      $("coEdOk").onclick = () => { $("coEd").close(); tengo(k); };
      $("coEdQ").onclick = () => { $("coEd").close();
        const b = enBusco(c.id), otra = Object.entries(D.cartas).some(([o, x]) => o !== k && x.m && x.id === c.id);
        guardar({ ["cartas/" + k]: null, ...(b && !otra ? { ["busco/" + b[0]]: null } : {}) }, ["Quitada de la carpeta", c.n + (b && !otra ? " · salió de tu busco" : "")]); };
      return $("coEd").showModal();
    }
    $("coEdC").innerHTML = `${img(c.img, c.n, "high")}<h4 id="coEdN">${e(c.n)}</h4><p class="meta">${e(c.s || setDe(c.id))} · ${e(c.id.slice(c.id.lastIndexOf("-") + 1))} · ${e(c.a)}</p>
      <div class="dos"><div><label for="coEdCa">Cantidad</label><input id="coEdCa" type="number" min="1" max="999" value="${c.c}"></div>
        <div><label for="coEdX">Para cambio</label><input id="coEdX" type="number" min="0" max="999" value="${c.x || 0}"></div>
        <div><label for="coEdY">A la venta</label><input id="coEdY" type="number" min="0" max="999" value="${c.y || 0}"></div></div>
      <div class="dos"><div><label for="coEdL">Idioma</label><select id="coEdL">${opIdioma(c.l, "Sin indicar")}</select></div>
        <div><label for="coEdV">Valor por copia</label><input id="coEdV" type="text" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="$ (opcional)" value="${c.v ? pesos(c.v) : ""}"></div></div>
      <label for="coEdF">Carpeta</label><select id="coEdF">${carpetas().map(([f, x]) => `<option value="${f}" ${c.f === f ? "selected" : ""}>${e(x.n)}</option>`).join("")}<option value="" ${!c.f ? "selected" : ""}>Sin carpeta</option></select>
      <button class="btn primario" type="button" id="coEdOk">Guardar</button><button class="btn peligro" type="button" id="coEdQ">Ya no la tengo</button>`;
    $("coEdOk").onclick = () => {
      const n = Math.min(999, Math.max(1, Math.round(+$("coEdCa").value) || 1)), x = Math.min(n, Math.max(0, Math.round(+$("coEdX").value) || 0)), y = Math.min(n, Math.max(0, Math.round(+$("coEdY").value) || 0)), f = $("coEdF").value, l = $("coEdL").value, v = Math.min(99999999, +$("coEdV").value.replace(/\D/g, "") || 0);   // «$12.500» o «12500» → 12500
      const r = { [`cartas/${k}/c`]: n, [`cartas/${k}/x`]: x || null, [`cartas/${k}/y`]: y || null, [`cartas/${k}/f`]: f || null, [`cartas/${k}/l`]: l || null, [`cartas/${k}/v`]: v || null, ...(f !== (c.f || "") ? { [`cartas/${k}/o`]: null } : {}) };
      const otra = mismaFila(D.cartas, c.id, c.a, f, l);   // si ya hay una fila igual en la carpeta de destino, se juntan
      if (otra && otra !== k){ const o = D.cartas[otra]; for (const p in r) if (p.startsWith(`cartas/${k}/`)) delete r[p];   // Firebase no acepta una ruta y su padre en el mismo update
        Object.assign(r, { [`cartas/${k}`]: null, [`cartas/${otra}/c`]: Math.min(999, o.c + n), [`cartas/${otra}/x`]: Math.min(999, (o.x || 0) + x) || null, [`cartas/${otra}/y`]: Math.min(999, (o.y || 0) + y) || null, [`cartas/${otra}/v`]: v || o.v || null }); }
      $("coEd").close(); guardar(r, ["Guardado", c.n]);
    };
    $("coEdQ").onclick = () => { $("coEd").close(); guardar({ ["cartas/" + k]: null }, ["Quitada de tu colección", c.n]); };
    $("coEd").showModal();
  }

  const tengo = k => { const c = D.cartas[k], b = Object.entries(D.busco || {}).find(([, x]) => x.id === c.id);
    guardar({ [`cartas/${k}/m`]: null, ...(b ? { ["busco/" + b[0]]: null } : {}) }, ["¡Conseguida!", c.n + (b ? " · salió de tu busco" : "")]); };

  /* ═══ Atajos: clic derecho o mantener presionado. En el computador el menú sale junto al puntero; en el celular sube desde abajo. ═══ */
  const opc = (a, ico, t, cls = "") => `<button type="button" role="menuitem" data-a="${a}" class="${cls}">${ICO[ico]}<span>${t}</span></button>`;
  const lomito = (x, cls = "") => `<span class="mn-tapa ${cls}" style="--c:${e(x.d)};--z:${e(x.z)}"></span>`;
  let alElegir = null, soltando = false, bolsilloDestino = null;
  function abrirMenu(cab, items, ev, fn){
    const m = $("coMenu"), hoja = ANGOSTO.matches || ev?.pointerType === "touch" || !ev?.clientX;
    $("coMenuC").innerHTML = (cab ? `<div class="mn-cab">${cab}</div>` : "") + `<div class="mn-l" role="menu">${items}</div>`;
    alElegir = fn; m.classList.toggle("co-hoja", hoja); m.style.left = m.style.top = "";
    if (!m.open) m.showModal();
    if (!hoja){ const r = m.getBoundingClientRect();
      m.style.left = Math.max(8, Math.min(ev.clientX, innerWidth - r.width - 8)) + "px"; m.style.top = Math.max(8, Math.min(ev.clientY, innerHeight - r.height - 8)) + "px"; }
    if (!hoja || !ev?.pointerType) m.querySelector("[data-a]:not(:disabled)")?.focus({ preventScroll: true });
  }
  $("coMenu").addEventListener("click", ev => {
    if (soltando) return;   // el dedo que lo abrió se levanta encima del menú: ese no cuenta
    if (ev.target === $("coMenu")) return $("coMenu").close();
    const b = ev.target.closest("[data-a]"); if (b && !b.disabled) alElegir?.(b.dataset.a);
  });
  document.addEventListener("pointerup", () => { if (soltando) setTimeout(() => soltando = false, 80); }, true);
  /* mantener presionado con el dedo hace lo mismo que el clic derecho */
  function conMenu(el, cual, abrir){
    let t = null, x0 = 0, y0 = 0;
    el.addEventListener("contextmenu", ev => { const o = ev.target.closest(cual); if (!o || moviendo || ordenando) return; ev.preventDefault(); if (!$("coMenu").open) abrir(o, ev); });
    el.addEventListener("pointerdown", ev => { if (ev.pointerType !== "touch" || moviendo || ordenando) return; const o = ev.target.closest(cual); if (!o) return;
      x0 = ev.clientX; y0 = ev.clientY; clearTimeout(t);
      t = setTimeout(() => { t = null; soltando = true; navigator.vibrate?.(10); abrir(o, ev); }, 450); });
    el.addEventListener("pointermove", ev => { if (t && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10){ clearTimeout(t); t = null; } });
    ["pointerup", "pointercancel"].forEach(n => el.addEventListener(n, () => { clearTimeout(t); t = null; }));
  }
  /* una carta de la carpeta abierta */
  function menuCarta(k, i, ev){
    const c = D.cartas?.[k]; if (!c) return;
    const num = c.id.slice(c.id.lastIndexOf("-") + 1);
    const cab = `${img(c.img, c.n, "low", num)}<div><b>${e(c.n)}</b><small>${e(c.s || setDe(c.id))} · ${e(num)} · ${e(conIdioma(c.a, c.l))}</small>${c.m ? '<small class="mn-falta">Te falta: el bolsillo está reservado</small>' : ""}</div>`;
    abrirMenu(cab, (c.m ? opc("tengo", "ok", "Ya la tengo")
        : `<div class="mn-cant"><span>Copias</span><button type="button" data-a="menos" aria-label="Una copia menos" ${c.c > 1 ? "" : "disabled"}>${ICO.menos}</button><output aria-live="polite">${c.c}</output><button type="button" data-a="mas" aria-label="Una copia más" ${c.c < 999 ? "" : "disabled"}>${ICO.mas}</button></div>`
          + opc("editar", "lapiz", "Editar todo…"))
      + (c.img ? opc("ver", "ojo", "Ver en grande") : "")
      + (c.m ? "" : opc("cambio", "cambio", c.x ? "Ya no está para cambio" : "Dejar para cambio") + opc("venta", "venta", c.y ? "Quitar de la venta" : "Poner a la venta"))
      + opc("bolsillo", "mover", "Cambiar de bolsillo")
      + opc("carpeta", "carpeta", "Pasar a otra carpeta…")
      + (D.carpetas?.[sel] && c.img ? opc("portada", "imagen", "Usar de portada") : "")
      + opc("quitar", "basura", c.m ? "Quitar la reserva" : "Sacar de la carpeta", "peligro"), ev, a => {
      if (a === "menos" || a === "mas"){ const n = c.c + (a === "mas" ? 1 : -1); if (n < 1 || n > 999) return;
        c.c = n; if (c.x > n) c.x = n; if (c.y > n) c.y = n; pintarAbierta(); pintarCifras(); menuCarta(k, i, ev);   // queda abierto para seguir sumando
        return guardar({ [`cartas/${k}/c`]: n, [`cartas/${k}/x`]: c.x || null, [`cartas/${k}/y`]: c.y || null }); }
      if (a === "carpeta") return menuPasar(k, i, ev);
      $("coMenu").close();
      if (a === "editar") return editarCarta(k);
      if (a === "ver") return verGrande(c);
      if (a === "tengo") return tengo(k);
      if (a === "cambio") return guardar({ [`cartas/${k}/x`]: c.x ? null : c.c }, [c.x ? "Ya no está para cambio" : "Lista para cambio", c.n + (!c.x && c.c > 1 ? ` · sus ${c.c} copias` : "")]);
      if (a === "venta") return guardar({ [`cartas/${k}/y`]: c.y ? null : c.c }, [c.y ? "Ya no está a la venta" : "A la venta", c.n + (c.y ? "" : " · ponle precio en «Vendo»")]);
      if (a === "bolsillo"){ dejarDeMover(); moviendo = true; tomada = i; marcaMover(); return pintarAbierta(); }
      if (a === "portada") return cambiar({ p: c.img, m: D.carpetas[sel].m || "ventana" }, ["Nueva portada", c.n]);
      if (a === "quitar") quitarDeCarpeta(k, i);
    });
  }
  function menuPasar(k, i, ev){
    const c = D.cartas[k], destinos = [...carpetas().filter(([f]) => f !== sel), ...(sel ? [["", SIN]] : [])];
    abrirMenu(`<div><b>Pasar a otra carpeta</b><small>${e(c.n)}</small></div>`, opc("volver", "atras", "Volver")
      + destinos.map(([f, x]) => `<button type="button" role="menuitem" data-a="f:${f}">${lomito(x)}<span>${e(x.n)}</span></button>`).join(""), ev, a => {
      if (a === "volver") return menuCarta(k, i, ev);
      $("coMenu").close(); pasarA(k, a.slice(2)); });
  }
  /* Al sacar una carta, las demás se quedan fijas en su bolsillo: el suyo queda vacío (si no, se correrían a llenarlo). */
  const fijar = sin => { const r = {}; acomodar(deCarpeta(sel)).forEach((x, o) => { if (x && x !== sin && D.cartas[x].o !== o) r[`cartas/${x}/o`] = o; }); return r; };
  function pasarA(k, f){
    const c = D.cartas[k], otra = !c.m && mismaFila(D.cartas, c.id, c.a, f, c.l), r = fijar(k);
    if (otra){ const o = D.cartas[otra]; Object.assign(r, { [`cartas/${k}`]: null, [`cartas/${otra}/c`]: Math.min(999, o.c + c.c), [`cartas/${otra}/x`]: Math.min(999, (o.x || 0) + (c.x || 0)) || null, [`cartas/${otra}/y`]: Math.min(999, (o.y || 0) + (c.y || 0)) || null, [`cartas/${otra}/v`]: c.v || o.v || null }); }
    else Object.assign(r, { [`cartas/${k}/f`]: f || null, [`cartas/${k}/o`]: null });
    guardar(r, [`Pasada a «${(carpeta(f) || SIN).n}»`, c.n + (otra ? " · se juntó con la que ya tenías" : "")]);
  }
  function quitarDeCarpeta(k, i){
    const c = D.cartas[k], b = c.m && enBusco(c.id), otra = c.m && Object.entries(D.cartas).some(([o, x]) => o !== k && x.m && x.id === c.id), bus = b && !otra;
    guardar({ ...fijar(k), ["cartas/" + k]: null, ...(bus ? { ["busco/" + b[0]]: null } : {}) }, [c.m ? "Reserva quitada" : "Sacada de la carpeta", `${c.n} · el bolsillo quedó vacío`],
      () => guardar({ ["cartas/" + k]: { ...c, o: i }, ...(bus ? { ["busco/" + b[0]]: b[1] } : {}) }, ["Volvió a su bolsillo", c.n]));
  }
  /* un bolsillo vacío: agregar una carta justo ahí */
  const menuVacio = (i, ev) => abrirMenu("", opc("aqui", "mas", "Agregar una carta en este bolsillo"), ev, () => { $("coMenu").close(); bolsilloDestino = i; abrirAgregar("coleccion"); });
  /* una carpeta del estante */
  function menuFolder(k, ev){
    const x = carpeta(k) || SIN, real = !!D.carpetas?.[k], l = carpetas().map(([f]) => f), i = l.indexOf(k);
    abrirMenu(`${lomito(x, "grande")}<div><b>${e(x.n || "Sin nombre")}</b><small>${total(k)} cartas</small></div>`,
      opc("abrir", "carpeta", "Abrir") + opc("agregar", "mas", "Agregar cartas") + (real ? opc("tapa", "paleta", "Editar tapa y nombre") : "")
      + (total(k) ? opc("venta", "venta", "Venta: PDF o imagen") : "") + opc("cerca", "cerca", "Ver de cerca")
      + (real && i > 0 ? opc("antes", "atras", "Mover antes") : "") + (real && i < l.length - 1 ? opc("despues", "adelante", "Mover después") : "")
      + (real ? opc("borrar", "basura", "Borrar carpeta", "peligro") : ""), ev, a => {
      $("coMenu").close();
      if (a === "antes" || a === "despues") return moverCarpeta(k, a === "antes" ? -1 : 1);
      if (a === "venta") return abrirImagen("venta", k);
      elegir(k, a === "abrir" || a === "cerca" || a === "agregar");
      if (a === "tapa") abrirTapa();
      if (a === "cerca") abrirZoom();
      if (a === "agregar") $("coAbAg").click();
      if (a === "borrar") $("coBorrar").click();
    });
  }
  const enBolsillo = (p, ev) => p.dataset.c ? menuCarta(p.dataset.c, +p.dataset.i, ev) : menuVacio(+p.dataset.i, ev);
  conMenu($("coAb"), ".pk[data-i]", enBolsillo); conMenu($("coZAb"), ".pk[data-c]", enBolsillo);
  conMenu($("coEst"), ".item[data-k]", (it, ev) => menuFolder(it.dataset.k, ev));

  /* ═══ Sets ═══ */
  async function pintarSets(){
    llenarOtros();
    const S = porSet(D.cartas);
    for (const b of Object.values(D.busco || {})) S[setDe(b.id)] ??= { nombre: b.s || setDe(b.id), ids: {} };
    if (otroSet) S[otroSet] ??= { nombre: (await sets()).get(otroSet)?.nombre || otroSet, ids: {} };   // el set elegido en «Ver cualquier set»
    const ids = Object.keys(S);
    $("coSVacio").hidden = !!ids.length; $("coSCont").hidden = $("coVer").hidden = !ids.length;
    if (!ids.length) return;
    if (!S[setSel]) setSel = ids[0];
    $("coSChips").innerHTML = ids.map(s => `<button type="button" data-s="${e(s)}" aria-pressed="${s === setSel}">${e(S[s].nombre)}</button>`).join("");
    $("coSOtro").value = setSel === otroSet ? otroSet : "";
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
      const b = d.cartas.slice(sHoja * POR_HOJA, sHoja * POR_HOJA + POR_HOJA).map(c => ({ id: c.id, n: c.n, img: tiene[c.id] ? c.img : "", nom: tiene[c.id] && !c.img ? c.nombre : "", num: c.n, x: tiene[c.id], alt: c.nombre,
        bus: busco.has(c.id), cls: (oculto(c) ? "oc " : "") + (c.id === elegida ? "elegida" : "") }));
      while (b.length < POR_HOJA) b.push({});
      const h = b.map(pk);
      $("coSIzq").innerHTML = h.slice(0, 9).join(""); $("coSDer").innerHTML = h.slice(9).join("");
      $("coSAb").style.cssText = "--c:#54498F;--z:#F3CF64";
      const P = paginas(sHoja, ladoS, hojas); $("coSPag").textContent = P.t; $("coSAnt").disabled = !P.ant; $("coSSig").disabled = !P.sig; unaPag($("coSAb"), ladoS);
    }
    verCarta(elegida);
  }
  async function verCarta(id){
    elegida = id; const c = SET?.cartas.find(x => x.id === id); if (!c) return;
    raiz.querySelectorAll("#coNums button").forEach(b => b.setAttribute("aria-pressed", b.dataset.n === id));
    raiz.querySelectorAll("#coSCarp .pk").forEach(b => b.classList.toggle("elegida", b.dataset.n === id));
    const mias = Object.entries(D.cartas || {}).filter(([, x]) => x.id === id && !x.m), bus = Object.entries(D.busco || {}).find(([, b]) => b.id === id);
    const n = mias.reduce((s, [, x]) => s + x.c, 0);
    $("coVer").innerHTML = `<button class="cerrar co-ver-x" type="button" data-vercerrar aria-label="Cerrar">${ICO.cerrar}</button>${c.img ? img(c.img, c.nombre, "high") : '<div class="carta"></div>'}<h4>${e(c.nombre)}</h4>
      <p class="meta">${e(SET.nombre)} · ${e(c.n)} · ${n ? `La tienes${n > 1 ? " ×" + n : ""}` : bus ? "En tu busco" : "Te falta"}</p>
      ${mias.length ? `<div class="mias">${mias.map(([k, x]) => `<button type="button" class="pill" data-c="${k}">${e(conIdioma(x.a, x.l))} ×${x.c} · ${e(carpeta(x.f || "")?.n || "Sin carpeta")}</button>`).join("")}</div>` : ""}
      <div class="acciones"><button class="btn primario chico" type="button" data-tengo="${e(id)}">${n ? "Agregar otra" : "La tengo"}</button>
        ${bus ? `<button class="btn chico" type="button" data-nobusco="${bus[0]}">Quitar de mi busco</button>` : `<button class="btn chico" type="button" data-abusco="${e(id)}">A mi busco</button>`}</div>`;
  }
  /* Todos los sets físicos de TCGdex, lo más nuevo primero (sin los de TCG Pocket). */
  let otroSet = null, otrosListos = false;
  async function llenarOtros(){
    if (otrosListos) return; otrosListos = true;
    const [L, P] = await Promise.all([sets(), pocket()]);
    if (!L.size){ otrosListos = false; return; }
    $("coSOtro").insertAdjacentHTML("beforeend", [...L].filter(([id]) => !P.has(id)).sort((a, b) => b[1].orden - a[1].orden)
      .map(([id, x]) => `<option value="${e(id)}">${e(x.nombre)}</option>`).join(""));
  }
  $("coSOtro").onchange = ev => { if (!ev.target.value) return; otroSet = setSel = ev.target.value; sHoja = 0; ladoS = 0; elegida = null; pintarSets(); };
  $("coSChips").onclick = ev => { const b = ev.target.closest("[data-s]"); if (b){ setSel = b.dataset.s; sHoja = 0; ladoS = 0; elegida = null; pintarSets(); } };
  $("coSVista").onclick = ev => { const b = ev.target.closest("[data-v]"); if (!b) return; sVista = b.dataset.v; const i = Math.max(0, SET?.cartas.findIndex(c => c.id === elegida) ?? 0); sHoja = Math.floor(i / POR_HOJA); ladoS = Math.floor(i % POR_HOJA / 9); pintarSets(); };
  $("coSFil").onclick = ev => { const b = ev.target.closest("[data-f]"); if (b){ sFiltro = b.dataset.f; pintarSets(); } };
  const pasarS = dir => { [sHoja, ladoS] = avanzar(sHoja, ladoS, dir); pintarSets(); hojear($("coSAb"), dir); sonar(); };
  $("coSAnt").onclick = () => pasarS(-1); $("coSSig").onclick = () => pasarS(1);
  /* de a una página también se voltea deslizando el dedo */
  const deslizar = (ab, ant, sig) => { let x0 = null, y0 = 0;
    ab.addEventListener("touchstart", ev => { if (!UNA.matches || ev.touches.length > 1) return; x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
    ab.addEventListener("touchend", ev => { if (x0 === null) return; const dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dy) < 50){ const b = dx < 0 ? sig() : ant(); if (!b.disabled) b.click(); } }); };
  deslizar($("coAb"), () => $("coAnt"), () => $("coSig")); deslizar($("coSAb"), () => $("coSAnt"), () => $("coSSig")); deslizar($("coZAb"), () => $("coZAnt"), () => $("coZSig"));
  /* al girar el teléfono: de una página a dos o al revés, quedando en la misma hoja */
  UNA.addEventListener("change", () => { if (!listo) return; pintarAbierta(); if (SET) pintarSets(); });
  /* en el celular la carta tocada sube desde abajo (al lado de la lista quedaba al final de la página) */
  const verTocada = id => { verCarta(id); if (ANGOSTO.matches) $("coVer").classList.add("on"); };
  $("coNums").onclick = ev => { const b = ev.target.closest("[data-n]"); if (b) verTocada(b.dataset.n); };
  $("coSCarp").onclick = ev => { const b = ev.target.closest("[data-n]"); if (b) verTocada(b.dataset.n); };
  $("coVer").onclick = ev => {
    if (ev.target.closest("[data-vercerrar]")) return $("coVer").classList.remove("on");
    const c = ev.target.closest("[data-c]"); if (c) return editarCarta(c.dataset.c);
    const t = ev.target.closest("[data-tengo]"); if (t) return abrirAgregar("coleccion", t.dataset.tengo);
    const a = ev.target.closest("[data-abusco]"); if (a) return abrirAgregar("busco", a.dataset.abusco);
    const q = ev.target.closest("[data-nobusco]"); if (q) guardar({ ["busco/" + q.dataset.nobusco]: null }, "Quitada de tu busco");
  };

  /* ═══ Busco y cambio ═══ */
  function pintarBusco(){
    const bs = Object.entries(D.busco || {}).sort((a, b) => (b[1].u ? 1 : 0) - (a[1].u ? 1 : 0) || (a[1].t || 0) - (b[1].t || 0));
    $("coBN").textContent = bs.length;
    $("coBusco").innerHTML = bs.map(([k, b]) => `<li><button type="button" class="gc" data-ed="${k}" title="${e(b.s || setDe(b.id))} · ${e(numDe(b.id))}">${b.u ? '<i class="st urg">Urgente</i>' : ""}${img(b.img, b.n, "low", numDe(b.id))}<b>${e(b.n)}</b><small>${e(b.s || setDe(b.id))} · ${e(numDe(b.id))}</small><small class="q">${e(sirve(b))}</small></button></li>`).join("")
      || '<li class="vacia">Todavía no buscas ninguna carta. Agrega las que te faltan y quedan anotadas acá.</li>';
    const cs = Object.entries(D.cartas || {}).filter(([, c]) => c.x > 0), ws = Object.entries(D.cartas || {}).filter(([, c]) => c.y > 0);
    const vw = ws.reduce((s, [, c]) => s + (c.v || 0) * c.y, 0);
    $("coCN").textContent = cs.length; $("coWN").textContent = ws.length + (vw ? " · " + pesos(vw) : "");
    if (vista === "busco") sumarX();
    $("coBImg").hidden = $("coBPx").hidden = !bs.length;
    $("coBNota").textContent = bs.length ? `Toca una carta para cambiar qué te sirve, el idioma o si es urgente. ${FINO.matches ? "Clic derecho" : "Mantenla presionada"}: atajos (ya la conseguí, urgente, quitar…).` : "";
    $("coCNota").textContent = cs.length ? `Toca una carta para cuántas copias cambias, verla en grande o sacarla de cambio.` : "";
    $("coWNota").textContent = ws.length ? `Toca una carta para ponerle precio, cuántas copias vendes o sacarla de la venta.` : "";
    if (vista === "busco") pintarK();
    if (vista === "vendo") pintarW();
    $("coVPdf").hidden = !ws.length;
    $("coCambio").innerHTML = cs.map(([k, c]) => `<button type="button" class="gc" data-c="${k}" title="${e(c.s || setDe(c.id))} · ${e(numDe(c.id))}">${c.x > 1 ? `<i class="st">×${c.x}</i>` : ""}${img(c.img, c.n, "low", numDe(c.id))}<b>${e(c.n)}</b><small>${e(c.s || setDe(c.id))}</small></button>`).join("")
      || '<p class="vacia">Nada para cambio todavía. Súmalas desde «Sumar a cambio» o desde el menú de una carta en tu carpeta.</p>';
    $("coVendo").innerHTML = ws.map(([k, c]) => `<button type="button" class="gc" data-c="${k}" title="${e(c.s || setDe(c.id))} · ${e(numDe(c.id))}">${c.y > 1 ? `<i class="st">×${c.y}</i>` : ""}${img(c.img, c.n, "low", numDe(c.id))}<b>${e(c.n)}</b><small class="q">${e(conIdioma(c.a, c.l))}</small>${c.v ? `<span class="valor">${pesos(c.v)}</span>` : '<span class="sin-precio">Ponle precio</span>'}</button>`).join("")
      || '<p class="vacia">Nada a la venta todavía. Súmalas desde «Sumar a la venta» o desde el menú de una carta en tu carpeta.</p>';
  }
  $("coBusco").addEventListener("click", ev => { const b = ev.target.closest("[data-ed]"); if (b) editarBusco(b.dataset.ed); });
  /* Una carta del busco: qué te sirve, idioma, urgente, o sacarla. */
  function editarBusco(k){
    const b = D.busco?.[k]; if (!b) return;
    $("coEdC").innerHTML = `${img(b.img, b.n, "high")}<h4 id="coEdN">${e(b.n)}</h4><p class="meta">${e(b.s || setDe(b.id))} · ${e(b.id.slice(b.id.lastIndexOf("-") + 1))}${b.a ? " · " + e(b.a) : ""}</p>
      <label for="coEdQ_">Me sirve</label><select id="coEdQ_">${Object.entries(QUIERO).map(([v, t]) => `<option value="${v}" ${b.q === v ? "selected" : ""}>${t}</option>`).join("")}</select>
      <label for="coEdL">Idioma</label><select id="coEdL">${opIdioma(b.l, "Cualquier idioma")}</select>
      <label class="b-urg"><input type="checkbox" id="coEdU" ${b.u ? "checked" : ""}> Urgente (sale primero en tu busco y en la imagen)</label>
      <button class="btn primario" type="button" id="coEdOk">Guardar</button><button class="btn peligro" type="button" id="coEdQ">Quitar de mi busco</button>`;
    $("coEdOk").onclick = () => { $("coEd").close();
      guardar({ [`busco/${k}/q`]: $("coEdQ_").value, [`busco/${k}/l`]: $("coEdL").value || null, [`busco/${k}/u`]: $("coEdU").checked || null }, ["Busco actualizado", b.n]); };
    $("coEdQ").onclick = () => { $("coEd").close(); quitarBusco(k); };
    $("coEd").showModal();
  }
  $("coCambio").onclick = ev => { const b = ev.target.closest("[data-c]"); if (b) menuCambio(b.dataset.c, ev); };
  $("coVendo").onclick = ev => { const b = ev.target.closest("[data-c]"); if (b) menuVenta(b.dataset.c, ev); };
  const numDe = id => id.slice(id.lastIndexOf("-") + 1);
  const sirve = b => [b.q === "exacta" ? (b.a ? b.a + ", solo esta" : "Solo esta") : b.q === "impresion" ? "Cualquier impresión" : "Cualquier acabado", IDIOMAS[b.l]].filter(Boolean).join(" · ");
  const verGrande = c => { const g = $("coVC").querySelector("img"); g.removeAttribute("src"); g.alt = c.n; g.src = foto(c.img, "high"); $("coVC").showModal(); };
  const quitarBusco = k => { const b = D.busco[k]; guardar({ ["busco/" + k]: null }, ["Quitada de tu busco", b.n], () => guardar({ ["busco/" + k]: b }, ["Volvió a tu busco", b.n])); };
  /* los botones «Sumar de un set», «Sumar cartas» y «Mi QR» llevan a su parte (en el celular queda más abajo) */
  raiz.addEventListener("click", ev => { const b = ev.target.closest("[data-ir]"); if (b) $(b.dataset.ir).scrollIntoView({ block: "start", behavior: "smooth" }); });
  /* atajos de una carta del busco */
  function menuBusco(k, ev){
    const b = D.busco?.[k]; if (!b) return;
    const r = Object.entries(D.cartas || {}).find(([, c]) => c.m && c.id === b.id);   // su bolsillo reservado, si tiene
    abrirMenu(`${img(b.img, b.n, "low", numDe(b.id))}<div><b>${e(b.n)}</b><small>${e(b.s || setDe(b.id))} · ${e(numDe(b.id))} · ${e(sirve(b))}</small>${r ? `<small class="mn-falta">Te falta en «${e((carpeta(r[1].f) || SIN).n)}»</small>` : ""}</div>`,
      opc("tengo", "ok", "Ya la conseguí") + opc("urg", "bandera", b.u ? "Ya no es urgente" : "Marcar urgente") + (b.img ? opc("ver", "ojo", "Ver en grande") : "")
      + opc("editar", "lapiz", "Qué me sirve e idioma…") + opc("quitar", "basura", "Quitar de mi busco", "peligro"), ev, a => {
      $("coMenu").close();
      if (a === "tengo") return r ? tengo(r[0]) : abrirAgregar("coleccion", b.id);   // con bolsillo reservado, llega ahí; si no, eliges dónde
      if (a === "urg") return guardar({ [`busco/${k}/u`]: b.u ? null : true }, [b.u ? "Ya no es urgente" : "Marcada urgente", b.n]);
      if (a === "ver") return verGrande(b);
      if (a === "editar") return editarBusco(k);
      quitarBusco(k);
    });
  }
  /* atajos de una carta para cambio */
  function menuCambio(k, ev){
    const c = D.cartas?.[k]; if (!c) return;
    abrirMenu(`${img(c.img, c.n, "low", numDe(c.id))}<div><b>${e(c.n)}</b><small>${e(c.s || setDe(c.id))} · ${e(numDe(c.id))} · ${e(conIdioma(c.a, c.l))}</small><small>Tienes ${c.c}</small></div>`,
      `<div class="mn-cant"><span>Para cambio</span><button type="button" data-a="menos" aria-label="Una menos para cambio" ${c.x > 1 ? "" : "disabled"}>${ICO.menos}</button><output aria-live="polite">${c.x}</output><button type="button" data-a="mas" aria-label="Una más para cambio" ${c.x < c.c ? "" : "disabled"}>${ICO.mas}</button></div>`
      + (c.img ? opc("ver", "ojo", "Ver en grande") : "") + opc("carpeta", "carpeta", `Ver en «${e((carpeta(c.f) || SIN).n)}»`) + opc("editar", "lapiz", "Editar todo…")
      + opc("quitar", "cambio", "Ya no está para cambio", "peligro"), ev, a => {
      if (a === "menos" || a === "mas"){ const n = c.x + (a === "mas" ? 1 : -1); if (n < 1 || n > c.c) return;
        c.x = n; pintarBusco(); menuCambio(k, ev); return guardar({ [`cartas/${k}/x`]: n }); }   // queda abierto para seguir ajustando
      $("coMenu").close();
      if (a === "editar") return editarCarta(k);
      if (a === "ver") return verGrande(c);
      if (a === "carpeta"){ ir("carpetas"); return elegir(c.f || "", true); }
      const x = c.x; guardar({ [`cartas/${k}/x`]: null }, ["Ya no está para cambio", c.n], () => guardar({ [`cartas/${k}/x`]: x }, ["Volvió a cambio", c.n]));
    });
  }
  /* atajos de una carta a la venta: lo principal es el precio */
  function menuVenta(k, ev){
    const c = D.cartas?.[k]; if (!c) return;
    abrirMenu(`${img(c.img, c.n, "low", numDe(c.id))}<div><b>${e(c.n)}</b><small>${e(c.s || setDe(c.id))} · ${e(numDe(c.id))} · ${e(conIdioma(c.a, c.l))}</small><small>Tienes ${c.c}</small></div>`,
      `<form class="mn-precio" data-precio><label for="coMnV">Precio c/u</label><input id="coMnV" type="text" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="$" value="${c.v ? pesos(c.v) : ""}"><button class="btn primario chico" type="submit">Guardar</button></form>`
      + `<div class="mn-cant"><span>A la venta</span><button type="button" data-a="menos" aria-label="Una menos a la venta" ${c.y > 1 ? "" : "disabled"}>${ICO.menos}</button><output aria-live="polite">${c.y}</output><button type="button" data-a="mas" aria-label="Una más a la venta" ${c.y < c.c ? "" : "disabled"}>${ICO.mas}</button></div>`
      + (c.img ? opc("ver", "ojo", "Ver en grande") : "") + opc("carpeta", "carpeta", `Ver en «${e((carpeta(c.f) || SIN).n)}»`) + opc("editar", "lapiz", "Editar todo…")
      + opc("quitar", "venta", "Quitar de la venta", "peligro"), ev, a => {
      if (a === "menos" || a === "mas"){ const n = c.y + (a === "mas" ? 1 : -1); if (n < 1 || n > c.c) return;
        c.y = n; pintarBusco(); menuVenta(k, ev); return guardar({ [`cartas/${k}/y`]: n }); }
      $("coMenu").close();
      if (a === "editar") return editarCarta(k);
      if (a === "ver") return verGrande(c);
      if (a === "carpeta"){ ir("carpetas"); return elegir(c.f || "", true); }
      const y = c.y; guardar({ [`cartas/${k}/y`]: null }, ["Ya no está a la venta", c.n], () => guardar({ [`cartas/${k}/y`]: y }, ["Volvió a la venta", c.n]));
    });
    $("coMenuC").querySelector("[data-precio]").onsubmit = ev2 => { ev2.preventDefault();
      const v = Math.min(99999999, +$("coMnV").value.replace(/\D/g, "") || 0);   // «$12.500» o «12500» → 12500
      $("coMenu").close(); guardar({ [`cartas/${k}/v`]: v || null }, [v ? `${pesos(v)} c/u` : "Sin precio", c.n]); };
  }
  conMenu($("coVendo"), ".gc[data-c]", (b, ev) => menuVenta(b.dataset.c, ev));
  conMenu($("coBusco"), ".gc[data-ed]", (b, ev) => menuBusco(b.dataset.ed, ev));
  conMenu($("coCambio"), ".gc[data-c]", (b, ev) => menuCambio(b.dataset.c, ev));
  /* «Sumar a cambio» y «Sumar a la venta»: tus cartas de una carpeta; un toque las deja (todas sus copias) o las saca */
  function selector(campo, sId, gId, [si, no]){
    let f = null;
    const pintar = () => {
      if (f !== "*" && f !== "" && !D.carpetas?.[f]) f = sel ?? carpetas()[0]?.[0] ?? "*";   // al entrar: la carpeta abierta o la primera
      $(sId).innerHTML = `<option value="*" ${f === "*" ? "selected" : ""}>Todas tus cartas</option>` + carpetas().map(([k, c]) => `<option value="${k}" ${k === f ? "selected" : ""}>${e(c.n)}</option>`).join("")
        + `<option value="" ${f === "" ? "selected" : ""}>Sin carpeta</option>`;
      const ls = (f === "*" ? Object.keys(D.cartas || {}) : acomodar(deCarpeta(f)).filter(Boolean)).map(k => [k, D.cartas[k]]).filter(([, c]) => !c.m);
      $(gId).innerHTML = ls.map(([k, c]) => `<button type="button" data-k="${k}" aria-pressed="${c[campo] > 0}" title="${e(c.n)}">${img(c.img, c.n, "low", numDe(c.id))}<span>${e(c.n)}</span></button>`).join("")
        || '<p class="nota">No tienes cartas en esta carpeta.</p>';
    };
    $(sId).onchange = () => { f = $(sId).value; pintar(); };
    $(gId).onclick = ev => { const b = ev.target.closest("[data-k]"), c = b && D.cartas[b.dataset.k]; if (!c) return;
      guardar({ [`cartas/${b.dataset.k}/${campo}`]: c[campo] ? null : c.c }, [c[campo] ? no : si, c.n + (!c[campo] && c.c > 1 ? ` · sus ${c.c} copias` : "")]); };
    return pintar;
  }
  const pintarK = selector("x", "coKF", "coKG", ["Lista para cambio", "Ya no está para cambio"]), pintarW = selector("y", "coWF", "coWG", ["A la venta", "Ya no está a la venta"]);

  /* Sumar al busco, al lado de la lista (como el armador de mazos de Limitless): desde un set, desde una carpeta o buscando
     cualquier otra carta. Un toque suma o saca; «Sumar las que faltan» agrega de una vez lo que no tienes. */
  const X = { f: "set", set: null, carp: null, faltan: true, q: "", nom: [], items: [], vez: 0 };
  $("coXL").innerHTML = opIdioma(idiomaUlt(), "Cualquier idioma");
  const enBuscoId = () => new Set(Object.values(D.busco || {}).map(b => b.id));
  /* la grilla para sumar se arma solo con la pestaña Busco abierta: escondida igual pedía las fotos de un set entero */
  const sumarX = () => $("coXCtl").childElementCount ? pintarX() : ctlX();
  function ctlX(){
    $("coXF").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === X.f));
    if (X.f === "carp" && (X.carp === null || (X.carp && !carpeta(X.carp)))) X.carp = sel ?? "";
    const fal = `<label class="x-fal"><input type="checkbox" id="coXFal" ${X.faltan ? "checked" : ""}> Solo las que me faltan</label>`;
    $("coXCtl").innerHTML = X.f === "set" ? `<select id="coXSet" aria-label="Set"><option value="">Cargando sets…</option></select>${fal}`
      : X.f === "carp" ? `<select id="coXCarp" aria-label="Carpeta">${carpetas().map(([k, c]) => `<option value="${k}" ${k === X.carp ? "selected" : ""}>${e(c.n)}</option>`).join("")}<option value="" ${X.carp === "" ? "selected" : ""}>Sin carpeta</option></select>${fal}`
      : `<form class="buscar" id="coXForm" role="search"><input id="coXQ" type="search" value="${e(X.q)}" placeholder="Ej: Eevee, Dragapult ex…" aria-label="Nombre de la carta" autocomplete="off"><button class="btn chico" type="submit">${ICO.lupa}Buscar</button></form>`;
    if (X.f === "set") Promise.all([sets(), pocket()]).then(([L, P]) => {
      const tuyos = new Set(Object.keys(porSet(D.cartas))), l = [...L].filter(([id]) => !P.has(id)).sort((a, b) => b[1].orden - a[1].orden);
      X.set ??= (setSel && L.has(setSel) ? setSel : l.find(([id]) => tuyos.has(id))?.[0] || l[0]?.[0]);
      const op = ([id, x]) => `<option value="${e(id)}" ${id === X.set ? "selected" : ""}>${e(x.nombre)}</option>`;
      const sel_ = $("coXSet"); if (sel_) sel_.innerHTML = (tuyos.size ? `<optgroup label="Tus sets">${l.filter(([id]) => tuyos.has(id)).map(op).join("")}</optgroup><optgroup label="Todos">` : "") + l.map(op).join("") + (tuyos.size ? "</optgroup>" : "");
      pintarX();
    });
    else pintarX();
  }
  async function pintarX(){
    const vez = ++X.vez, bus = enBuscoId(); let ls = [], faltan = [];
    if (X.f === "set"){
      if (!X.set) return;
      $("coXG").innerHTML = '<p class="nota">Cargando el set…</p>';
      const d = await setTcg(X.set); if (vez !== X.vez) return;
      if (!d){ $("coXG").innerHTML = '<p class="nota">No se pudo cargar el set desde TCGdex. Revisa la conexión.</p>'; $("coXN").textContent = ""; $("coXTodas").hidden = true; return; }
      const tiene = porSet(D.cartas)[X.set]?.ids || {};
      ls = d.cartas.map(c => ({ id: c.id, n: c.nombre, s: d.nombre, num: c.n, img: c.img, tiene: !!tiene[c.id] }));
    } else if (X.f === "carp"){
      ls = acomodar(deCarpeta(X.carp)).filter(Boolean).map(k => D.cartas[k]).map(c => ({ id: c.id, n: c.n, s: c.s || setDe(c.id), num: c.id.slice(c.id.lastIndexOf("-") + 1), img: c.img, a: c.a, l: c.l, tiene: !c.m }));
    } else ls = X.nom;
    faltan = ls.filter(c => !c.tiene && !bus.has(c.id));
    X.items = X.f !== "nom" && X.faltan ? ls.filter(c => !c.tiene) : ls;
    $("coXN").textContent = X.f === "nom" ? (X.q ? `${ls.length} resultados` : "") : `${ls.filter(c => c.tiene).length} de ${ls.length} las tienes`;
    $("coXTodas").hidden = X.f === "nom" || !faltan.length; $("coXTodas").textContent = `Sumar las ${faltan.length} que faltan`;
    $("coXG").innerHTML = X.items.map((c, i) => `<button type="button" data-x="${i}" aria-pressed="${bus.has(c.id)}" class="${c.tiene ? "tiene" : ""}" title="${e(c.n)}">${img(c.img, c.n, "low", c.num)}<span>${e(c.num)} · ${e(c.n)}</span><small>${e(c.s)}${c.a ? " · " + e(c.a) : ""} · ${bus.has(c.id) ? "En tu busco" : c.tiene ? "La tienes" : "Te falta"}</small></button>`).join("")
      || `<p class="nota">${X.f === "nom" ? (X.q ? "No encontramos cartas con ese nombre. Prueba en inglés, como sale en la carta." : "Escribe el nombre como sale en la carta (en inglés).") : X.f === "carp" ? "Esta carpeta no tiene cartas que te falten." : "Ya tienes todas las cartas de este set."}</p>`;
  }
  const filaBusco = c => ({ ["busco/" + nuevaClave()]: { id: c.id, n: String(c.n).slice(0, 80), s: String(c.s).slice(0, 80), img: c.img || "", q: c.a ? "exacta" : "acabado",
    ...(c.a ? { a: c.a } : {}), ...((c.l || $("coXL").value) ? { l: c.l || $("coXL").value } : {}), t: Date.now() } });
  /* cómo se ven: grilla (con su tamaño) o lista; se recuerda en el teléfono */
  const XV = (() => { try { return JSON.parse(localStorage.getItem("coleccion.sumarVista")) || {}; } catch(e){ return {}; } })();
  function vistaX(){
    const lista = XV.v === "lista";
    $("coXV").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", (b.dataset.v === "lista") === lista));
    $("coXG").classList.toggle("lista", lista); $("coXTamL").hidden = lista;
    $("coXTam").value = XV.t || 90; $("coXG").style.setProperty("--x-min", (XV.t || 90) + "px");
    try { localStorage.setItem("coleccion.sumarVista", JSON.stringify(XV)); } catch(e){ /* sin almacenamiento: no se recuerda */ }
  }
  vistaX();
  $("coXV").onclick = ev => { const b = ev.target.closest("[data-v]"); if (b){ XV.v = b.dataset.v; vistaX(); } };
  $("coXTam").oninput = () => { XV.t = +$("coXTam").value; vistaX(); };
  $("coXF").onclick = ev => { const b = ev.target.closest("[data-f]"); if (b && b.dataset.f !== X.f){ X.f = b.dataset.f; ctlX(); } };
  $("coXCtl").addEventListener("change", ev => {
    if (ev.target.id === "coXSet") X.set = ev.target.value; else if (ev.target.id === "coXCarp") X.carp = ev.target.value; else if (ev.target.id === "coXFal") X.faltan = ev.target.checked; else return;
    pintarX();
  });
  $("coXCtl").addEventListener("submit", async ev => {
    ev.preventDefault(); const t = $("coXQ").value.trim(); if (t.length < 2) return;
    X.q = t; $("coXG").innerHTML = '<p class="nota">Buscando…</p>';
    let l, S, P;
    try { [l, S, P] = await Promise.all([buscarNombre(t), sets(), pocket()]); }
    catch(err){ $("coXG").innerHTML = '<p class="nota">No se pudo buscar en TCGdex. Revisa la conexión.</p>'; return; }
    const orden = c => (S.get(setDe(c.id)) || { orden: -1 }).orden;
    X.nom = l.filter(c => !P.has(setDe(c.id)) && !esPocket(rutaFoto(c.image))).sort((a, b) => orden(b) - orden(a)).slice(0, 60)
      .map(c => ({ id: c.id, n: c.name, s: (S.get(setDe(c.id)) || {}).nombre || setDe(c.id), num: c.localId, img: rutaFoto(c.image) }));
    pintarX();
  });
  $("coXL").onchange = () => { try { localStorage.setItem("coleccion.idioma", $("coXL").value); } catch(e){ /* sin almacenamiento: no se recuerda */ } };
  $("coXG").onclick = ev => {
    const b = ev.target.closest("[data-x]"), c = b && X.items[+b.dataset.x]; if (!c) return;
    const ya = enBusco(c.id);
    guardar(ya ? { ["busco/" + ya[0]]: null } : filaBusco(c), ya ? ["Salió de tu busco", c.n] : [`${c.n} está en tu busco`, conIdioma(c.a || QUIERO.acabado, c.l || $("coXL").value)]);
  };
  $("coXTodas").onclick = () => {
    const bus = enBuscoId(), r = {};
    for (const c of X.items) if (!c.tiene && !bus.has(c.id)){ bus.add(c.id); Object.assign(r, filaBusco(c)); }
    const n = Object.keys(r).length;
    if (n > 30 && !confirm(`¿Sumar ${n} cartas a tu busco? Después las puedes sacar una por una.`)) return;
    if (n) guardar(r, [`${n} ${n === 1 ? "carta sumada" : "cartas sumadas"} a tu busco`, X.f === "set" ? (SET_NOMBRE() || "") : (carpeta(X.carp) || SIN).n]);
  };
  const SET_NOMBRE = () => $("coXSet")?.selectedOptions[0]?.textContent;

  /* ═══ Proxies e imagen del busco ═══ */
  const proxies = (cartas, titulo) => import("./proxies.js?v=89f6d54feb7c").then(m => m.abrirProxies(cartas, titulo)).catch(() => avisar("No se pudo abrir la impresión", "Revisa la conexión."));
  const aProxy = c => ({ foto: c.img ? foto(c.img, "high") : "", nombre: c.n, cant: 1 });
  $("coBPx").onclick = () => proxies(Object.values(D.busco || {}).map(aProxy), "Mi busco");
  $("coPx").onclick = () => proxies(deCarpeta(sel).filter(([, c]) => c.m).map(([, c]) => aProxy(c)), `Lo que falta en «${(carpeta(sel) || SIN).n}»`);

  /* La imagen del busco (buscoimg.js): plantilla, formato, textos, fondo propio y cartas en grilla o donde la persona las
     arrastre (mov: clave → [x, y] en pixeles de la imagen). Se vuelve a dibujar al cambiar algo; mientras arrastra, a cada cuadro. */
  const NOTA_Q = { acabado: "Cualquier acabado", impresion: "Cualquier impresión" };
  const img_ = { p: (() => { try { return localStorage.getItem("coleccion.plantilla"); } catch(e){ return null; } })() || "byepass", fmt: "post", modo: "busco", fondo: null, libre: false, mov: {}, esc: {}, tam: 1, toca: null, cajas: [], lienzo: null, arr: null, espera: 0,
    qr: (() => { try { return localStorage.getItem("coleccion.qrImg") !== "0"; } catch(e){ return true; } })(), qrm: null };
  const BI = () => import("./buscoimg.js?v=89f6d54feb7c");
  async function verImagen(){
    const m = await BI().catch(() => null);
    if (!m){ $("coImgV").innerHTML = '<p class="nota">No se pudo cargar. Revisa la conexión.</p>'; return; }
    const venta = img_.modo === "venta", PL = Object.entries(m.PLANTILLAS).filter(([, P]) => !venta || !P.soloBusco);
    if (!PL.some(([k]) => k === img_.p)) img_.p = "byepass";
    $("coImgP").innerHTML = PL.map(([k, P]) => `<button type="button" data-p="${k}" aria-pressed="${k === img_.p}">${e(venta && P.nombreVenta || P.nombre)}</button>`).join("");
    $("coImgF").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === img_.fmt));
    $("coImgO").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", (b.dataset.o === "libre") === img_.libre));
    $("coImgONota").hidden = !img_.libre; $("coImgUnaL").hidden = !img_.libre || !img_.toca; $("coImgRe").hidden = !img_.libre || !Object.keys(img_.mov).length;
    const busco = Object.entries(D.busco || {}).sort(([, a], [, b]) => (b.u ? 1 : 0) - (a.u ? 1 : 0) || (a.t || 0) - (b.t || 0))
      .map(([k, b]) => ({ k: "b:" + k, n: b.n, s: b.s || setDe(b.id), num: b.id.slice(b.id.lastIndexOf("-") + 1), img: b.img, nota: conIdioma(b.q === "exacta" ? b.a || "Esta versión" : NOTA_Q[b.q] || "", b.l) }));
    const cambio = Object.entries(D.cartas || {}).filter(([, c]) => c.x > 0).map(([k, c]) => ({ k: "c:" + k, n: c.n, img: c.img, x: c.x, nota: c.l ? SIGLA[c.l] : "" }));
    const lista = venta ? listaVenta() : busco, def = m.PLANTILLAS[img_.p].def(lista.length, img_.modo);
    $("coImgTit").placeholder = def.titulo; $("coImgBaj").placeholder = def.bajada || "(sin bajada)"; $("coImgPie").placeholder = def.pie || "(sin pie)";
    $("coImgRecL").hidden = !("recibes" in def) || cambio.length > 0; $("coImgRec").placeholder = def.recibes || "";
    if (!img_.lienzo) $("coImgV").innerHTML = '<p class="nota">Armando la imagen…</p>';
    if (!img_.arr) $("coImgV").classList.add("cargando");
    const max = m.PLANTILLAS[img_.p].max, hojas = max && lista.length > max ? Math.ceil(lista.length / max) : 1;
    $("coImgPdfN").textContent = hojas > 1 ? `La imagen muestra ${max - 1} y «+${lista.length - max + 1} más»; el PDF lleva todas en ${hojas} hojas.` : "";
    img_.op = { m, max, lista, cambio: venta ? [] : cambio };
    const conQR = !!(img_.qr && D.qr && CR);   // el QR (permanente) a la colección, si la persona lo comparte
    $("coImgQR").checked = conQR; $("coImgQR").disabled = !D.qr || !CR; $("coImgQRN").hidden = !!D.qr;
    img_.qrm = conQR ? await import("./qr.js?v=89f6d54feb7c").then(q => q.qrMatriz(CR.url(D.qr))).catch(() => null) : null;
    bajado = null;   // cambió algo: «Compartir» manda la imagen nueva
    const r = await m.dibujar(opImagen(lista)).catch(() => null);
    $("coImgV").classList.remove("cargando");
    if (!r){ $("coImgV").innerHTML = '<p class="nota">No se pudo armar la imagen.</p>'; img_.lienzo = null; return; }
    let v = $("coImgV").querySelector("canvas");
    if (!v){ $("coImgV").innerHTML = ""; v = document.createElement("canvas"); v.setAttribute("role", "img"); v.setAttribute("aria-label", "Vista previa de la imagen de tu busco"); $("coImgV").append(v); }
    v.width = r.canvas.width; v.height = r.canvas.height; v.getContext("2d").drawImage(r.canvas, 0, 0); v.classList.toggle("libre", img_.libre);
    img_.lienzo = r.canvas; img_.cajas = r.cajas;
  }
  /* lo que necesita buscoimg.dibujar para una lista de cartas (la imagen o una hoja del PDF) */
  const opImagen = lista => ({ plantilla: img_.p, fmt: img_.fmt, busco: lista, cambio: img_.op.cambio, modo: img_.modo, fondo: img_.fondo,
    mov: img_.libre ? img_.mov : null, esc: img_.libre ? img_.esc : null, tam: img_.tam, foto, qr: img_.qrm,
    textos: { titulo: $("coImgTit").value, bajada: $("coImgBaj").value, pie: $("coImgPie").value, recibes: $("coImgRec").value } });
  /* venta: las cartas para cambio con cantidad y precio (el valor que les puso la persona) */
  /* desde una carpeta (img_.carp): todas las cartas que tienes en ella, con su cantidad; si no, las marcadas para cambio */
  const listaVenta = () => Object.entries(D.cartas || {}).filter(([, c]) => img_.carp == null ? c.y > 0 : (c.f || "") === img_.carp && !c.m).sort(([, a], [, b]) => a.n.localeCompare(b.n, "es"))
    .map(([k, c]) => { const n = img_.carp == null ? c.y : c.c; return { k: "c:" + k, n: c.n, s: c.s || setDe(c.id), num: c.id.slice(c.id.lastIndexOf("-") + 1), img: c.img, l: c.l,
      precio: c.v ? pesos(c.v) : "", nota: [n > 1 && "×" + n, c.a, c.l && SIGLA[c.l]].filter(Boolean).join(" · ") }; });   // el precio va sobre la carta
  /* un dibujo a la vez: si llega otro cambio mientras dibuja, se dibuja una vez más al terminar */
  let enCurso = false, otra = false;
  async function armarImagen(){ if (enCurso){ otra = true; return; } enCurso = true; try { do { otra = false; await verImagen(); } while (otra); } finally { enCurso = false; } }
  const deNuevo = () => { img_.mov = {}; img_.esc = {}; img_.toca = null; armarImagen(); };   // otra plantilla u otro formato: las posiciones ya no calzan
  const otraVez = () => { clearTimeout(img_.espera); img_.espera = setTimeout(armarImagen, 350); };
  const abrirImagen = (modo, carp = null) => {
    if (img_.modo !== modo || img_.carp !== carp){ img_.modo = modo; img_.carp = carp; ["coImgTit", "coImgBaj", "coImgPie"].forEach(id => $(id).value = ""); img_.mov = {}; img_.esc = {}; img_.toca = null; img_.lienzo = null; }
    const venta = modo === "venta";
    $("coImgT").textContent = venta ? (carp == null ? "Imagen o PDF de venta" : `Venta de «${(carpeta(carp) || SIN).n}»`) : "Imagen de tu busco";
    $("coImgB").textContent = venta ? `Para publicar en los grupos de compra y venta: ${carp == null ? "tus cartas a la venta" : "las cartas de esta carpeta"}, con la cantidad y el valor que les pusiste. Pon tu contacto en el pie.`
      : "Para compartir en los grupos de la comunidad: las cartas que buscas y qué te sirve de cada una.";
    $("coImgD").showModal(); armarImagen();
    $("coImgComp").hidden = !navigator.canShare?.({ files: [new File([""], "busco.png", { type: "image/png" })] });
  };
  $("coBImg").onclick = () => abrirImagen("busco");
  $("coVPdf").onclick = () => abrirImagen("venta");
  $("coCPdf").onclick = () => abrirImagen("venta", sel);
  $("coImgF").onclick = ev => { const b = ev.target.closest("[data-f]"); if (b && b.dataset.f !== img_.fmt){ img_.fmt = b.dataset.f; deNuevo(); } };
  $("coImgP").onclick = ev => { const b = ev.target.closest("[data-p]"); if (b && b.dataset.p !== img_.p){ img_.p = b.dataset.p; try { localStorage.setItem("coleccion.plantilla", img_.p); } catch(e){ /* sin almacenamiento: no se recuerda */ } deNuevo(); } };
  $("coImgO").onclick = ev => { const b = ev.target.closest("[data-o]"); if (b){ img_.libre = b.dataset.o === "libre"; armarImagen(); } };
  $("coImgRe").onclick = deNuevo;
  ["coImgTit", "coImgBaj", "coImgPie", "coImgRec"].forEach(id => $(id).addEventListener("input", otraVez));
  $("coImgQR").onchange = ev => { img_.qr = ev.target.checked; try { localStorage.setItem("coleccion.qrImg", img_.qr ? "1" : "0"); } catch(e){ /* no se recuerda */ } armarImagen(); };
  /* arrastrar en «Libre»: el punto del dedo pasado a pixeles de la imagen; se toma la carta de más arriba bajo el dedo */
  const punto = (ev, v) => { const r = v.getBoundingClientRect(); return [(ev.clientX - r.left) * v.width / r.width, (ev.clientY - r.top) * v.height / r.height]; };
  $("coImgV").addEventListener("pointerdown", ev => {
    const v = ev.target.closest("canvas"); if (!v || !img_.libre) return;
    const [px, py] = punto(ev, v), c = [...img_.cajas].reverse().find(c => px >= c.X && px <= c.X + c.w && py >= c.Y && py <= c.Y + c.h);
    if (!c) return;
    ev.preventDefault(); v.setPointerCapture(ev.pointerId);
    img_.arr = { k: c.k, dx: px - c.X, dy: py - c.Y, w: c.w, h: c.h, v }; tocar(c.k);
  });
  /* el tamaño: de todas (también en grilla) o de la última que se tocó en «Libre», que crece desde su centro */
  const pct = (id, s) => { $(id).value = Math.round(s * 100); $(id + "V").textContent = Math.round(s * 100) + "%"; };
  const tocar = k => { img_.toca = k; $("coImgUnaL").hidden = false; pct("coImgUna", img_.esc[k] || 1); };
  function escalar(k, s){
    const c = img_.cajas.find(c => c.k === k), antes = img_.esc[k] || 1; s = Math.min(3, Math.max(.3, s));
    if (!c || s === antes) return;
    const w = c.w * s / antes, h = c.h * s / antes;
    delete img_.mov[k]; img_.mov[k] = [c.X + (c.w - w) / 2, c.Y + (c.h - h) / 2];   // arriba de las demás, mismo centro
    img_.esc[k] = s; pct("coImgUna", s); $("coImgRe").hidden = false; armarImagen();
  }
  $("coImgTam").oninput = () => { img_.tam = $("coImgTam").value / 100; pct("coImgTam", img_.tam); armarImagen(); };
  $("coImgUna").oninput = () => { if (img_.toca) escalar(img_.toca, $("coImgUna").value / 100); };
  $("coImgV").addEventListener("wheel", ev => {
    const v = ev.target.closest("canvas"); if (!v || !img_.libre) return;
    const [px, py] = punto(ev, v), c = [...img_.cajas].reverse().find(c => px >= c.X && px <= c.X + c.w && py >= c.Y && py <= c.Y + c.h);
    if (!c) return;
    ev.preventDefault(); tocar(c.k); escalar(c.k, (img_.esc[c.k] || 1) * (ev.deltaY < 0 ? 1.08 : 1 / 1.08));
  }, { passive: false });
  $("coImgV").addEventListener("pointermove", ev => {
    const a = img_.arr; if (!a) return;
    const [px, py] = punto(ev, a.v);
    delete img_.mov[a.k];   // al final de la lista: se dibuja encima de las demás
    img_.mov[a.k] = [Math.max(-a.w / 2, Math.min(a.v.width - a.w / 2, px - a.dx)), Math.max(-a.h / 2, Math.min(a.v.height - a.h / 2, py - a.dy))];
    armarImagen();
  });
  const dejarCarta = () => { if (img_.arr){ img_.arr = null; $("coImgRe").hidden = false; } };
  $("coImgV").addEventListener("pointerup", dejarCarta); $("coImgV").addEventListener("pointercancel", dejarCarta);
  $("coImgFondo").onchange = ev => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    const u = URL.createObjectURL(f), i = new Image();
    i.onload = () => { img_.fondo = i; $("coImgSinF").hidden = false; armarImagen(); };
    i.onerror = () => { URL.revokeObjectURL(u); avisar("No se pudo usar esa imagen", "Prueba con una foto JPG o PNG."); };
    i.src = u;
  };
  $("coImgSinF").onclick = () => { if (img_.fondo) URL.revokeObjectURL(img_.fondo.src); img_.fondo = null; $("coImgSinF").hidden = true; armarImagen(); };
  const png = () => new Promise(ok => img_.lienzo ? img_.lienzo.toBlob(ok, "image/png") : ok(null));
  const nombreImg = ext => (img_.modo === "venta" ? "venta" : "busco") + "-byepass." + ext;
  const bajar = (b, nombre) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  let bajado = null;   // lo último que se descargó, para «Compartir»
  $("coImgDesc").onclick = async () => { const b = await png(); if (!b) return; bajado = new File([b], nombreImg("png"), { type: "image/png" }); bajar(b, bajado.name); };
  /* PDF: una hoja por imagen. Si las cartas no caben en una (max de la plantilla), van repartidas en varias hojas con el
     mismo diseño; con una sola hoja, es justo la imagen de la vista previa (también si se movieron a mano). */
  $("coImgPdf").onclick = async () => {
    const o = img_.op; if (!o || !img_.lienzo) return;
    $("coImgPdf").disabled = true;
    try {
      const { armarPdf } = await import("./ventapdf.js?v=89f6d54feb7c");
      const grupos = o.max && o.lista.length > o.max ? Array.from({ length: Math.ceil(o.lista.length / o.max) }, (_, i) => o.lista.slice(i * o.max, (i + 1) * o.max)) : [null];
      const hojas = [];
      for (const [i, g] of grupos.entries()){
        $("coImgPdf").textContent = grupos.length > 1 ? `Armando hoja ${i + 1} de ${grupos.length}…` : "Armando el PDF…";
        const c = g ? (await o.m.dibujar(opImagen(g))).canvas : img_.lienzo;
        /* JPEG sobre blanco: el PDF no lleva transparencia */
        const j = document.createElement("canvas"); j.width = c.width; j.height = c.height; const x = j.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, j.width, j.height); x.drawImage(c, 0, 0);
        const b = await new Promise(ok => j.toBlob(ok, "image/jpeg", .9));
        hojas.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
      }
      bajado = new File([armarPdf(hojas, $("coImgTit").value.trim() || $("coImgTit").placeholder)], nombreImg("pdf"), { type: "application/pdf" });
      bajar(bajado, bajado.name);
    } catch(err){ console.warn("PDF", err); avisar("No se pudo armar el PDF", "Revisa la conexión (las fotos vienen de TCGdex)."); }
    finally { $("coImgPdf").disabled = false; $("coImgPdf").textContent = "Descargar PDF"; }
  };
  $("coImgComp").onclick = async () => { if (!bajado){ const b = await png(); if (b) bajado = new File([b], nombreImg("png"), { type: "image/png" }); }
    if (bajado) navigator.share({ files: [bajado], title: $("coImgT").textContent }).catch(() => {}); };

  /* ═══ Agregar carta (búsqueda en TCGdex) ═══
     El mismo buscador sirve en dos lugares: el diálogo «Agregar carta» (elige carpeta o va al busco) y el panel al lado de
     la carpeta abierta (todo queda en esa carpeta, y el buscador sigue abierto para agregar la siguiente). */
  function agregar(J, a, n, f, falta, l){
    const lugar = bolsilloDestino !== null && (f || "") === (sel || "") ? { o: bolsilloDestino } : {}; bolsilloDestino = null;   // «Agregar una carta en este bolsillo»
    const fila = { id: J.id, n: String(J.name).slice(0, 80), s: String(J.set?.name || setDe(J.id)).slice(0, 80), img: rutaFoto(J.image), a, ...(l ? { l } : {}), t: Date.now() };
    const aqui = Object.entries(D.cartas || {}).filter(([, c]) => c.id === J.id && (c.f || "") === (f || ""));
    const donde = f ? `En «${D.carpetas[f]?.n}»` : "Sin carpeta";
    let r, aviso, clave;
    if (falta){
      if (aqui.some(([, c]) => c.a === a && (c.l || "") === (l || ""))) return avisar("Ya está en esta carpeta", `${J.name} · ${conIdioma(a, l)}`);
      clave = nuevaClave(); r = { ["cartas/" + clave]: { ...fila, c: 1, m: true, ...lugar, ...(f ? { f } : {}) }, ...(enBusco(J.id) ? {} : aBuscoDe(fila)) };
      aviso = [`Bolsillo reservado: ${J.name}`, `${donde} · ${conIdioma(a, l)} · te falta` + (enBusco(J.id) ? "" : " · quedó en tu busco")];
    } else {
      /* Si tenía su bolsillo reservado («me falta»), la carta llega a ese bolsillo. */
      /* el bolsillo que espera esa carta: mismo acabado, y mismo idioma si los dos lo dicen */
      const calza = c => c.m && (!c.l || !l || c.l === l);
      const ya = mismaFila(D.cartas, J.id, a, f, l), hueco = aqui.find(([, c]) => calza(c) && c.a === a) || (!ya && aqui.find(([, c]) => calza(c)));
      clave = hueco?.[0] || ya || nuevaClave();
      r = hueco ? { [`cartas/${clave}/m`]: null, [`cartas/${clave}/a`]: a, [`cartas/${clave}/c`]: n, [`cartas/${clave}/l`]: l || hueco[1].l || null }
        : ya ? { [`cartas/${ya}/c`]: Math.min(999, D.cartas[ya].c + n) } : { ["cartas/" + clave]: { ...fila, c: n, ...lugar, ...(f ? { f } : {}) } };
      /* Si estaba en el busco con esa exigencia, sale del busco. */
      const b = Object.entries(D.busco || {}).find(([, x]) => x.id === J.id && (x.q !== "exacta" || !x.a || x.a === a) && (!x.l || x.l === l));
      if (b) r["busco/" + b[0]] = null;
      aviso = [`${J.name} ${hueco ? "llegó a su bolsillo" : "agregada"}${n > 1 ? " ×" + n : ""}`, `${donde} · ${conIdioma(a, l)}` + (b ? " · salió de tu busco" : "")];
    }
    /* Que se vea la hoja donde quedó. */
    if (f !== sel) sel = f;
    const bols = acomodar(deCarpeta(f)); let i = lugar.o ?? bols.indexOf(clave); if (i < 0){ i = bols.indexOf(null); if (i < 0) i = bols.length; }
    hojaC = Math.floor(i / POR_HOJA); ladoC = Math.floor(i % POR_HOJA / 9);
    guardar(r, aviso);
  }
  /* Lo que falta en una carpeta va solo al busco (con ese acabado); al conseguirla sale de los dos lados. */
  const aBuscoDe = c => ({ ["busco/" + nuevaClave()]: { id: c.id, n: c.n, ...(c.s ? { s: c.s } : {}), img: c.img, a: c.a, q: "exacta", ...(c.l ? { l: c.l } : {}), t: Date.now() } });
  const enBusco = id => Object.entries(D.busco || {}).find(([, b]) => b.id === id);
  function aBusco(J, a, q, l){
    if (Object.values(D.busco || {}).some(b => b.id === J.id)) return avisar("Ya está en tu busco", J.name);
    guardar({ ["busco/" + nuevaClave()]: { id: J.id, n: String(J.name).slice(0, 80), s: String(J.set?.name || setDe(J.id)).slice(0, 80), img: rutaFoto(J.image), a, q, ...(l ? { l } : {}), t: Date.now() } },
      [`${J.name} está en tu busco`, conIdioma(QUIERO[q], l)]);
  }
  /* cajas: form, q (input), res (resultados), det (detalle). modo(): "coleccion" | "busco". fija(): la carpeta fija o undefined. */
  function buscador({ form, q, res, det, modo, fija, listo: alListo, volver }){
    let busca = null, J = null, pausa, ult = null;
    form.onsubmit = ev => { ev.preventDefault(); buscar(q.value.trim()); };
    q.oninput = () => { clearTimeout(pausa); const t = q.value.trim(); if (t.length >= 3) pausa = setTimeout(() => buscar(t), 400); };
    async function buscar(t){
      if (t.length < 2) return;
      busca?.abort(); busca = new AbortController();
      volver?.(); res.innerHTML = '<p class="nota">Buscando…</p>';
      let l, S, P;
      try { [l, S, P] = await Promise.all([buscarNombre(t, busca.signal), sets(), pocket()]); }
      catch(err){ if (err.name !== "AbortError") res.innerHTML = '<p class="nota">No se pudo buscar en TCGdex. Revisa la conexión.</p>'; return; }
      const orden = c => (S.get(setDe(c.id)) || { orden: -1 }).orden;
      const r = l.filter(c => !P.has(setDe(c.id)) && !esPocket(rutaFoto(c.image))).sort((a, b) => !a.image - !b.image || orden(b) - orden(a) || String(a.localId).localeCompare(String(b.localId), "es", { numeric: true }));
      ult = { r, S }; pintar();
    }
    /* el sticker amarillo ×N es el mismo de los bolsillos: las copias que ya tienes (en cualquier carpeta) */
    function pintar(){
      if (!ult) return; const { r, S } = ult, ya = {};
      for (const x of Object.values(D.cartas || {})) if (!x.m) ya[x.id] = (ya[x.id] || 0) + x.c;
      res.innerHTML = r.slice(0, 40).map(c => `<button type="button" data-id="${e(c.id)}" aria-pressed="${c.id === J?.id}"${ya[c.id] ? ` title="Ya tienes ${ya[c.id]}"` : ""}>${ya[c.id] ? `<i class="r-ya">×${ya[c.id]}</i>` : ""}${img(rutaFoto(c.image), "", "low", c.localId)}<span><b>${e(c.name)}</b>${e((S.get(setDe(c.id)) || {}).nombre || setDe(c.id))} · ${e(c.localId)}</span></button>`).join("")
        + (r.length > 40 ? `<p class="nota">Hay ${r.length} resultados: escribe más para afinar (por ejemplo «charizard ex»).</p>` : "")
        || '<p class="nota">No encontramos cartas con ese nombre. Prueba en inglés, como sale en la carta, o solo una parte («charizard»).</p>';
    }
    res.onclick = ev => { const b = ev.target.closest("[data-id]"); if (!b) return; res.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); detalle(b.dataset.id); };
    async function detalle(id){
      J = null; det.hidden = false; det.innerHTML = '<div class="vacio">Cargando la carta…</div>';
      const j = await cartaTcg(id);
      if (!j || esPocket(rutaFoto(j.image)) || (await pocket()).has(j.set?.id)){ det.innerHTML = '<div class="vacio">No se pudo cargar la carta desde TCGdex.</div>'; return; }
      J = j;
      const fs = j.acabados || [...new Set((j.variants_detailed || []).map(acabado))], bus = modo() === "busco", f = fija();
      det.innerHTML = `${volver ? '<button class="btn chico b-volver" type="button">‹ Resultados</button>' : ""}
        <div class="b-cab">${img(rutaFoto(j.image), j.name, "high")}<div><h4>${e(j.name)}</h4><p class="meta">${e(j.set?.name || setDe(j.id))} · ${e(j.localId)}${j.rarity && j.rarity !== "None" ? " · " + e(j.rarity) : ""}</p></div></div>
        <label>Acabado</label><div class="chips b-ac">${(fs.length ? fs : ["Normal"]).map((x, i) => `<button type="button" aria-pressed="${i === 0}">${e(x)}</button>`).join("")}<button type="button" class="b-otro" aria-pressed="false">Otro…</button></div>
        <input class="b-otroin" type="text" list="coAcabados" maxlength="40" placeholder="Ej: Cosmos Holo promo" aria-label="Escribe el acabado" hidden>
        <label>Idioma<select class="b-id">${opIdioma(idiomaUlt(), bus ? "Cualquier idioma" : "Sin indicar")}</select></label>
        ${bus ? `<label>Me sirve<select class="b-qui">${Object.entries(QUIERO).map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`
          : `${f === undefined ? "" : '<label>¿La tienes?</label><div class="seg b-est" role="group" aria-label="¿La tienes?"><button type="button" data-e="tengo" aria-pressed="true">La tengo</button><button type="button" data-e="falta" aria-pressed="false">Me falta</button></div>'}
            <div class="dos"><div class="b-can"><span class="b-lab">Cantidad</span><div class="mn-cant b-paso"><button type="button" class="b-menos" aria-label="Una menos">${ICO.menos}</button><input class="b-ca" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="Cantidad"><button type="button" class="b-mas" aria-label="Una más">${ICO.mas}</button></div></div>
            ${f === undefined ? `<label>Carpeta<select class="b-cp">${carpetas().map(([k, c]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${e(c.n)}</option>`).join("")}<option value="" ${sel === "" ? "selected" : ""}>Sin carpeta</option></select></label>` : ""}</div>`}
        <button class="btn primario b-ok" type="button" data-falta="Reservar su bolsillo en «${e((carpeta(f) || SIN).n)}»">${bus ? "Agregar a mi busco" : f === undefined ? "Agregar a mi colección" : `Agregar a «${e((carpeta(f) || SIN).n)}»`}</button>`;
    }
    det.addEventListener("click", ev => {
      if (ev.target.closest(".b-volver")) return volver();
      /* «Otro…»: TCGdex no tiene todas las versiones (por ejemplo un Cosmos Holo promo); el acabado se elige de la lista o se escribe. */
      const c = ev.target.closest(".b-ac button"); if (c){ det.querySelectorAll(".b-ac button").forEach(x => x.setAttribute("aria-pressed", x === c));
        const otro = c.classList.contains("b-otro"), inp = det.querySelector(".b-otroin"); inp.hidden = !otro; if (otro) inp.focus(); return; }
      const p = ev.target.closest(".b-paso button");
      if (p){ const i = det.querySelector(".b-ca"); i.value = Math.min(999, Math.max(1, (Math.round(+i.value) || 1) + (p.classList.contains("b-mas") ? 1 : -1))); return; }
      const t = ev.target.closest(".b-est button");
      if (t){ det.querySelectorAll(".b-est button").forEach(x => x.setAttribute("aria-pressed", x === t)); const ok = det.querySelector(".b-ok"), fa = t.dataset.e === "falta";
        det.querySelector(".b-can").hidden = fa; ok.dataset.tengo ??= ok.textContent; ok.textContent = fa ? ok.dataset.falta : ok.dataset.tengo; return; }
      if (!ev.target.closest(".b-ok") || !J) return;
      const pul = det.querySelector(".b-ac [aria-pressed=true]"), a = (pul.classList.contains("b-otro") ? det.querySelector(".b-otroin").value.trim() : pul.textContent).slice(0, 40);
      if (!a) return avisar("Escribe el acabado", "Por ejemplo «Cosmos Holo promo».");
      const l = det.querySelector(".b-id").value; try { localStorage.setItem("coleccion.idioma", l); } catch(e){ /* sin almacenamiento: no se recuerda */ }
      if (modo() === "busco") aBusco(J, a, det.querySelector(".b-qui").value, l);
      else { const f = fija(); agregar(J, a, Math.min(999, Math.max(1, Math.round(+det.querySelector(".b-ca").value) || 1)), f === undefined ? det.querySelector(".b-cp").value : f,
        det.querySelector(".b-est [aria-pressed=true]")?.dataset.e === "falta", l); }
      alListo(); setTimeout(pintar);
    });
    return { detalle, limpiar(){ J = null; det.innerHTML = '<div class="vacio">Elige una carta de la lista.</div>'; res.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", false)); } };
  }
  /* la ventana sigue abierta para sumar varias seguidas; se cierra sola si se abrió para una carta o un bolsillo puntual */
  let destino = "coleccion", unaSola = false;
  const enDialogo = buscador({ form: $("coAgF"), q: $("coAgQ"), res: $("coAgRes"), det: $("coAgDet"), modo: () => destino, fija: () => undefined,
    volver: () => $("coAg").classList.remove("en-det"), listo: () => unaSola ? $("coAg").close() : $("coAg").classList.remove("en-det") });
  $("coAgRes").addEventListener("click", ev => { if (ev.target.closest("[data-id]")) $("coAg").classList.add("en-det"); });
  const verResultados = () => { $("coPDet").hidden = true; $("coPRes").hidden = false; };
  const enPanel = buscador({ form: $("coPF"), q: $("coPQ"), res: $("coPRes"), det: $("coPDet"), modo: () => "coleccion", fija: () => sel, volver: verResultados,
    listo: () => { verResultados(); $("coPQ").focus({ preventScroll: true }); } });
  $("coPRes").addEventListener("click", ev => { if (ev.target.closest("[data-id]")) $("coPRes").hidden = true; });
  $("coAg").addEventListener("close", () => { bolsilloDestino = null; raiz.append($("coToast")); });
  function abrirAgregar(modo, id){
    destino = modo; unaSola = !!id || bolsilloDestino !== null; $("coAg").classList.toggle("en-det", !!id);
    $("coAgTit").textContent = modo === "busco" ? "Agregar a tu busco" : "Agregar carta";
    enDialogo.limpiar(); $("coAg").showModal();
    if (id) enDialogo.detalle(id); else $("coAgQ").focus();
  }
  raiz.addEventListener("click", ev => { const a = ev.target.closest("[data-abrir]"); if (a) abrirAgregar(a.dataset.abrir); });
  raiz.querySelectorAll("dialog:not(.co-menu)").forEach(d => d.addEventListener("click", ev => { if (ev.target === d || ev.target.closest("[data-cerrar]")) d.close(); }));
  /* «Más»: se cierra al elegir algo o al tocar fuera */
  document.addEventListener("click", ev => raiz.querySelectorAll("details.mas[open]").forEach(m => { if (!m.contains(ev.target) || ev.target.closest(".mas-menu button")) m.open = false; }));
  /* las fotos aparecen suaves cuando llegan (mientras tanto, la carta late); el load no sube, por eso se escucha en captura */
  const llego = ev => { if (ev.target.tagName === "IMG") ev.target.classList.add("ok"); };
  raiz.addEventListener("load", llego, true); raiz.addEventListener("error", llego, true);

  /* ── datos ── */
  function pintar(){
    listo = true; $("coCarg").hidden = true;
    if (sel === null) sel = carpetas()[0]?.[0] ?? "";
    pintarCifras(); pintarEstante(); pintarAbierta(); pintarEditor(); pintarBusco(); CR?.pintar();
    $("coQuien").textContent = D.qr ? "La ve quien tenga tu QR (en Cambio)." : "Solo tú la ves.";
    ir(vista);
  }
  /* ponytail: se trae una sola vez por dispositivo (localStorage); en otro dispositivo podría volver una que sacaste a mano del busco. */
  const TRAJO = "coleccion.faltaBusco." + uid;
  function traerFaltas(){
    try { if (localStorage.getItem(TRAJO)) return; localStorage.setItem(TRAJO, "1"); } catch(e){ return; }
    const r = {}, ya = new Set(Object.values(D.busco).map(b => b.id));
    for (const c of Object.values(D.cartas)) if (c.m && !ya.has(c.id)){ ya.add(c.id); Object.assign(r, aBuscoDe(c)); }
    if (Object.keys(r).length) guardar(r, ["Lo que te falta está en tu busco", Object.keys(r).length + " de tus carpetas"]);
  }
  /* Mi QR y el cruce (cruce.js). Si se llegó escaneando un QR (?cruce=), se abre una vez y se saca de la dirección. */
  let CR = null;
  const PEDIDO = new URLSearchParams(location.search).get("cruce");
  const cruce = import("./cruce.js?v=89f6d54feb7c").then(m => CR = m.montarCruce({ db, uid, F, datos: () => D, guardar, nuevaClave, avisar, img, e, pesos, ICO, mismaFila, setDe }))
    .catch(err => console.warn("Mi colección: no se pudo cargar el QR de cambio", err));
  onValue(base, s => { const v = s.val() || {}; D = { cartas: v.cartas || {}, carpetas: v.carpetas || {}, busco: v.busco || {}, qr: v.qr || null }; pintar(); traerFaltas();
    /* las que guardaste sin foto toman la de su carta extra (solo en pantalla) */
    extras().then(xs => { const m = new Map(xs.filter(x => x.img).map(x => [x.id, x.img])); let o = false;
      for (const c of [...Object.values(D.cartas), ...Object.values(D.busco)]) if (!c.img && m.has(c.id)){ c.img = m.get(c.id); o = true; }
      if (o) pintar(); });
    if (PEDIDO && /^[A-Za-z0-9_-]{20}$/.test(PEDIDO) && !cruce.hecho){ cruce.hecho = true; ir("busco");
      history.replaceState(null, "", location.pathname + (new URLSearchParams(location.search).get("emu") ? "?emu=1" : "") + "#coleccion");
      cruce.then(() => CR?.abrir(PEDIDO)); } },
    err => { console.warn("Mi colección: no se pudo leer", err); $("coCarg").textContent = "No se pudo cargar tu colección. Revisa la conexión y vuelve a abrir la pestaña."; });
  ir("carpetas");
}

/* ponytail: sin tope de cartas ni carpetas por cuenta (las reglas validan cada fila, no cuentan); poner uno si alguien abusa. */
