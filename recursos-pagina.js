/* recursos-pagina.js — lo común de los artículos de Recursos (empezar.html, rotacion.html…): pagina("<nombre>")
   ▌1 · La puerta: como recursos.html, cerrada (sistema/recursosAbierto) salvo para admins; cerrada, se ve #enObra.
   ▌2 · Los textos editables: cada bloque con data-t lo puede cambiar un admin en la página misma («Editar textos»);
       lo guardado (recursos/textos/<nombre>/<data-t>) reemplaza al del archivo, y vacío vuelve el original.
   La página trae #principal, #enObra, #rcAviso, #aMuro y la caja #editar-caja con #editar y #editarEstado. */
import { ref, get, set, remove, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { db, auth, urlMuro } from "./sesion.js?v=b19cf795816d";
const $ = id => document.getElementById(id);
export function pagina(nombre){
  if (/(^|\.)byepass\.cl$/.test(location.hostname) && location.pathname.endsWith("/" + nombre + ".html"))
    history.replaceState(null, "", location.pathname.slice(0, -5) + location.search + location.hash);
  let ABIERTA = null, ADMIN = null, TEXTOS = null;
  function puerta(){
    if (ABIERTA === null || ADMIN === null || TEXTOS === null) return;
    $("editar-caja").classList.toggle("oculto", !ADMIN);
    $("principal").classList.toggle("oculto", !ABIERTA && !ADMIN);
    $("enObra").classList.toggle("oculto", ABIERTA || ADMIN);
    $("rcAviso").classList.toggle("oculto", ABIERTA || !ADMIN);
    alAncla();
  }
  /* Un enlace con #sección no alcanza a bajar: #principal se muestra recién acá, y en algunas páginas la sección la arma
     el script después. Se baja cuando aparece (una vez, y se deja de mirar a los 8 s). */
  let bajado = false;
  function alAncla(){
    let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch(e){}
    if (bajado || !id || $("principal").classList.contains("oculto")) return;
    const ir = () => { const e = document.getElementById(id); if (e){ bajado = true; e.scrollIntoView(); } return !!e; };
    if (ir()) return;
    const o = new MutationObserver(() => ir() && o.disconnect());
    o.observe($("principal"), { childList: true, subtree: true });
    setTimeout(() => o.disconnect(), 8000);
  }
  onValue(ref(db, "sistema/recursosAbierto"), s => { ABIERTA = s.val() === true; puerta(); }, () => { ABIERTA = false; puerta(); });
  onAuthStateChanged(auth, async u => {
    $("aMuro").href = u && !u.isAnonymous ? urlMuro() : "cuenta.html";
    ADMIN = false;
    if (u && !u.isAnonymous) try { ADMIN = (await get(ref(db, "admins/" + u.uid))).val() === true; } catch(e){ /* no es admin */ }
    puerta();
  });

  /* ▌BLOQUE 3 · Textos editables. Cada bloque con data-t puede cambiarlo un admin acá mismo; lo guardado reemplaza al del
     archivo. Solo quedan negrita, cursiva, subrayado, enlaces, span y saltos de línea, sin atributos (salvo el href de un
     enlace del sitio o https): lo demás se va y queda su texto. */
  const RUTA = "recursos/textos/" + nombre + "/";
  const bloques = [...document.querySelectorAll("[data-t]")], ORIGINAL = new Map(bloques.map(b => [b, b.innerHTML]));
  const ETIQUETAS = new Set(["B", "STRONG", "I", "EM", "U", "A", "SMALL", "SPAN", "BR"]);
  function limpio(html){
    const t = document.createElement("template"); t.innerHTML = html;
    (function pasar(nodo){
      for (const n of [...nodo.childNodes]){
        if (n.nodeType === 3) continue;
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|TEMPLATE)$/.test(n.nodeName)){ n.remove(); continue; }
        pasar(n);
        if (!ETIQUETAS.has(n.nodeName)){ n.replaceWith(...n.childNodes, ...(/^(DIV|P)$/.test(n.nodeName) ? [document.createElement("br")] : [])); continue; }
        const href = n.nodeName === "A" ? (n.getAttribute("href") || "").trim() : "";
        for (const a of [...n.attributes]) n.removeAttribute(a.name);
        if (/^(https?:\/\/|\/|#|[a-z0-9-]+\.html(?:[#?][\w=&-]*)?$)/i.test(href)) n.setAttribute("href", href);
      }
    })(t.content);
    while (t.content.lastChild?.nodeName === "BR") t.content.lastChild.remove();
    return t.innerHTML.trim();
  }
  get(ref(db, RUTA.slice(0, -1))).then(s => {
    const v = s.val() || {};
    bloques.forEach(b => { if (typeof v[b.dataset.t] === "string") b.innerHTML = limpio(v[b.dataset.t]); });
  }, () => {}).finally(() => { TEXTOS = true; puerta(); });

  let editando = false;
  $("editar").onclick = () => {
    editando = !editando;
    document.body.classList.toggle("editando", editando);
    bloques.forEach(b => editando ? b.setAttribute("contenteditable", "true") : b.removeAttribute("contenteditable"));
    $("editar").textContent = editando ? "Listo" : "Editar textos";
    $("editar").setAttribute("aria-pressed", String(editando));
    $("editarEstado").textContent = editando ? "Escribe sobre cualquier texto. Se guarda al salir de él; si lo dejas vacío, vuelve el original." : "";
  };
  /* mientras se edita, los enlaces no se abren */
  document.addEventListener("click", e => { if (editando && e.target.closest("[data-t] a")) e.preventDefault(); }, true);
  bloques.forEach(b => b.addEventListener("blur", async () => {
    if (!editando) return;
    const nuevo = limpio(b.innerHTML), vacio = !b.textContent.trim();
    const original = ORIGINAL.get(b);
    try {
      if (vacio || nuevo === limpio(original)){ await remove(ref(db, RUTA + b.dataset.t)); if (vacio) b.innerHTML = original; }
      else { await set(ref(db, RUTA + b.dataset.t), nuevo); b.innerHTML = nuevo; }
      $("editarEstado").textContent = "Guardado a las " + new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false }) + ".";
    } catch(e){ $("editarEstado").textContent = "No se pudo guardar: revisa la conexión o que las reglas estén publicadas."; }
  }));
}

/* Vista grande de una carta: un clic en cualquier imagen de TCGdex la abre en grande en la misma página
   (Esc, clic o × para cerrar). No se mete con las imágenes que son enlace a otra cosa. */
let vista;
document.addEventListener("click", e => {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const a = e.target.closest("a");
  const el = a ? (a.href.includes("assets.tcgdex.net") ? a : null) : e.target.closest('img[src*="assets.tcgdex.net"]');
  if (!el) return;
  const img = el.tagName === "IMG" ? el : el.querySelector("img");
  e.preventDefault();
  if (!vista){
    vista = document.createElement("dialog"); vista.className = "vista-carta";
    vista.innerHTML = '<img alt=""><button type="button" aria-label="Cerrar">×</button>';
    vista.addEventListener("click", () => vista.close());
    document.body.append(vista);
  }
  const g = vista.querySelector("img");
  g.removeAttribute("src");
  g.alt = img?.alt || "Carta en grande";
  g.src = (el.href || el.src).replace(/\/low\.webp$/, "/high.webp");
  vista.showModal();
});
