/* ============================================================
   proxies.js — imprimir proxies de cartas (para probar en casa; no sirven en torneos oficiales)
   ------------------------------------------------------------
   Misma medida que la plantilla de proxies de justinbasil: hoja carta (o A4), 3×3 cartas de 63×88 mm pegadas,
   centradas. Se imprime desde la misma página (con «Guardar como PDF» también sirve): mientras se imprime, el
   <body> lleva la clase px-imp y solo se ve #proxiesHojas.
   abrirProxies(cartas, titulo): cartas = [{ foto, nombre, cant, basica }]; foto = dirección de la foto grande o "".
   ============================================================ */
const POR_HOJA = 9;
const PAPEL = { carta: "letter", a4: "A4" };
const MEDIDA = { carta: [215.9, 279.4], a4: [210, 297] };   // mm, para la vista previa
const CSS = `
#proxiesHojas{display:none}
@media print{
  body.px-imp>*:not(#proxiesHojas){display:none!important}
  body.px-imp>#proxiesHojas{display:block!important}
  html,body.px-imp{background:#fff!important;margin:0!important}
}
.pxHoja{display:grid;grid-template-columns:repeat(3,63mm);grid-auto-rows:88mm;justify-content:center;align-content:center;break-after:page;page-break-after:always;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pxHoja:last-child{break-after:auto;page-break-after:auto}
.pxC{width:63mm;height:88mm;overflow:hidden;background:#fff}
.pxC img{display:block;width:100%;height:100%;object-fit:cover}
.pxC.txt{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:2mm;border:.3mm solid #000;font:700 11pt/1.2 Arial,Helvetica,sans-serif;color:#000;text-align:center;padding:4mm;box-sizing:border-box}
.pxC.txt small{font-weight:400;font-size:8pt}
dialog.pxDlg{width:min(640px,94vw);max-width:none;padding:22px 24px}
.pxVista{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 10px;margin:6px 0 2px;scroll-snap-type:x mandatory}
.pxVista figure{margin:0;flex:none;scroll-snap-align:start;text-align:center;font-size:12px;opacity:.85}
.pxVista figure>div{zoom:.27;background:#fff;box-shadow:0 6px 24px #0005;border-radius:4mm;overflow:hidden;margin-bottom:6px}
.pxVista .pxHoja{break-after:auto}
@media (max-width:520px){.pxVista figure>div{zoom:.22}}
dialog.pxDlg h2{font-size:20px;margin:0 0 6px}
dialog.pxDlg p{margin:0 0 12px;font-size:14px}
dialog.pxDlg label{display:flex;gap:8px;align-items:center;margin:10px 0;font-size:14px}
dialog.pxDlg .pxAcc{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}
dialog.pxDlg .pxNota{font-size:12.5px;opacity:.75;margin-top:10px}`;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Las cartas, una por copia, en hojas de 9. */
export function hojas(cartas, conBasicas){
  const todas = cartas.filter(c => conBasicas || !c.basica).flatMap(c => Array(Math.max(0, c.cant | 0)).fill(c));
  const r = []; for (let i = 0; i < todas.length; i += POR_HOJA) r.push(todas.slice(i, i + POR_HOJA));
  return r;
}

function preparar(){
  let caja = document.getElementById("proxiesHojas");
  if (caja) return caja;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const pag = document.createElement("style"); pag.id = "proxiesPagina"; document.head.appendChild(pag);
  caja = document.createElement("div"); caja.id = "proxiesHojas"; document.body.appendChild(caja);
  const d = document.createElement("dialog"); d.className = "pxDlg"; d.id = "proxiesDlg"; d.setAttribute("aria-labelledby", "pxTit"); document.body.appendChild(d);
  addEventListener("afterprint", () => document.body.classList.remove("px-imp"));
  return caja;
}

/* El HTML de una hoja (el mismo para imprimir y para la vista previa). */
const hojaHtml = h => '<div class="pxHoja">' + h.map(c => c.foto
  ? `<div class="pxC"><img src="${esc(c.foto)}" alt="${esc(c.nombre)}" loading="lazy"></div>`
  : `<div class="pxC txt">${esc(c.nombre)}<small>Sin foto</small></div>`).join("") + "</div>";

export function abrirProxies(cartas, titulo = "Proxies"){
  const caja = preparar(), d = document.getElementById("proxiesDlg");
  const hayBasicas = cartas.some(c => c.basica);
  const resumen = con => { const h = hojas(cartas, con), n = h.reduce((s, x) => s + x.length, 0); return `${n} ${n === 1 ? "carta" : "cartas"} en ${h.length} ${h.length === 1 ? "hoja" : "hojas"} (9 por hoja).`; };
  d.innerHTML = `<h2 id="pxTit">Imprimir proxies</h2><p><b>${esc(titulo)}</b> · <span id="pxRes">${resumen(false)}</span></p>
    ${hayBasicas ? '<label><input type="checkbox" id="pxBas"> Incluir las Energías básicas</label>' : ""}
    <label>Papel <select id="pxPapel"><option value="carta">Carta</option><option value="a4">A4</option></select></label>
    <div class="pxVista" id="pxVista" aria-label="Vista previa de las hojas"></div>
    <p class="pxNota">Cartas de 63×88 mm, como la plantilla de justinbasil. Imprime al 100 % («Tamaño real»), sin ajustar a la página. Para probar en casa: los proxies no se permiten en torneos oficiales.</p>
    <div class="pxAcc"><button class="btn" type="button" id="pxNo">Cancelar</button><button class="btn primario" type="button" id="pxSi">Imprimir</button></div>`;
  const bas = () => !!d.querySelector("#pxBas")?.checked;
  /* Vista previa: cada hoja en su papel, a escala; las cartas, en el mismo lugar que al imprimir. */
  const vista = () => { const hs = hojas(cartas, bas()), [w, h] = MEDIDA[d.querySelector("#pxPapel").value];
    d.querySelector("#pxVista").innerHTML = hs.map((x, i) => `<figure><div style="width:${w}mm;height:${h}mm">${hojaHtml(x)}</div><figcaption>Hoja ${i + 1} de ${hs.length}</figcaption></figure>`).join("")
      || '<p class="pxNota">No hay cartas para imprimir.</p>'; };
  d.querySelector("#pxBas")?.addEventListener("change", () => { d.querySelector("#pxRes").textContent = resumen(bas()); vista(); });
  d.querySelector("#pxPapel").onchange = vista; vista();
  d.querySelector("#pxNo").onclick = () => d.close();
  d.querySelector("#pxSi").onclick = async () => {
    const hs = hojas(cartas, bas());
    if (!hs.length) return d.close();
    document.getElementById("proxiesPagina").textContent = `@media print{@page{size:${PAPEL[d.querySelector("#pxPapel").value]};margin:0}}`;
    caja.innerHTML = hs.map(hojaHtml).join("").replace(/ loading="lazy"/g, "");
    const boton = d.querySelector("#pxSi"); boton.disabled = true; boton.textContent = "Cargando las fotos…";
    /* Que estén todas las fotos antes de imprimir (máximo 20 s; la que no cargue queda en blanco). */
    await Promise.race([Promise.all([...caja.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok; }))), new Promise(ok => setTimeout(ok, 20000))]);
    d.close(); document.body.classList.add("px-imp"); window.print();
  };
  d.showModal();
}
