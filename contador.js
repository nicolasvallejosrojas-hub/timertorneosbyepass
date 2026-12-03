/* ============================================================
   contador.js — la pestaña «Contador» de Probar mazo: contar cartas durante una partida de práctica
   ------------------------------------------------------------
   Como en el blackjack: lo que ya salió no puede salir. El jugador toca cada carta que ve (su mano, lo que roba, lo que busca)
   y cada premio que toma; con eso se sabe qué queda sin ver (el mazo y los premios boca abajo) y la probabilidad de robar cada
   carta. «Busqué en el mazo»: cuando una carta te hace mirar el mazo entero, tocas las que faltan y quedan como tus premios.
   Outs (como en el póker): las cartas que te sirven ahora; se ve cuántas quedan y la probabilidad de robar una en 1, 2 o 3 robos.
   La partida en curso se recuerda por mazo en localStorage «probar-contador:<mazo>». esc() es la global de config.js.
   ============================================================ */
import { algunaEntre } from "./probabilidad.js?v=48f7a87a43fa";
import { pct, leerLS, guardarLS, ayuda } from "./probar-ui.js?v=48f7a87a43fa";

const PREMIOS = 6;
const MODOS = [["sale", "Salió", "Toca cada carta que ves: tu mano inicial, lo que robas y lo que buscas del mazo."],
  ["vuelve", "Volvió al mazo", "Toca las cartas que se barajan de vuelta en el mazo (por ejemplo, con Judge)."],
  ["premio", "Tomé un premio", "Toca la carta del premio que tomaste."],
  ["revisar", "Busqué en el mazo", "Mira tu mazo y toca las cartas que faltan: esas están en tus premios."]];
const nuevo = () => ({ vistas: {}, tomados: 0, premios: null, marcados: {}, outs: [], modo: "sale" });

export function montarContador(caja, ctx){
  const { CARTAS } = ctx.a, LSC = "probar-contador:" + ctx.clave;
  let E = leerLS(LSC, null);
  if (!E || typeof E.vistas !== "object" || !Array.isArray(E.outs)) E = nuevo();
  const historia = [];
  const vistas = c => E.vistas[c.nombre] || 0, sinVer = c => c.cant - vistas(c), enPremio = c => (E.premios && E.premios[c.nombre]) || 0;
  const enMazo = c => sinVer(c) - enPremio(c);   // sin revisar, «en el mazo o en premios»

  function cambiar(f){ historia.push(JSON.stringify(E)); if (historia.length > 60) historia.shift(); f(); guardarLS(LSC, E); pintar(); }
  function tocar(c){
    const n = c.nombre, boca = PREMIOS - E.tomados, total = CARTAS.reduce((s, x) => s + sinVer(x), 0);
    if (E.modo === "sale"){ if (enMazo(c) > 0 && total - 1 >= boca) cambiar(() => { E.vistas[n] = vistas(c) + 1; }); }
    else if (E.modo === "vuelve"){ if (vistas(c) > 0) cambiar(() => { E.vistas[n] = vistas(c) - 1; }); }
    else if (E.modo === "premio"){
      if (boca > 0 && (E.premios ? enPremio(c) > 0 : sinVer(c) > 0)) cambiar(() => { E.vistas[n] = vistas(c) + 1; E.tomados++; if (E.premios) E.premios[n]--; E.modo = "sale"; });
    } else {
      const marcados = Object.values(E.marcados).reduce((s, x) => s + x, 0);
      if (sinVer(c) - (E.marcados[n] || 0) > 0 && marcados < boca) cambiar(() => {
        E.marcados[n] = (E.marcados[n] || 0) + 1;
        if (marcados + 1 === boca){ E.premios = E.marcados; E.marcados = {}; E.modo = "sale"; }
      });
    }
  }

  function pintar(){
    const boca = PREMIOS - E.tomados, total = CARTAS.reduce((s, c) => s + sinVer(c), 0), mazo = total - boca, conocidos = !!E.premios;
    /* de dónde se roba: si ya sabes tus premios, del mazo; si no, cualquiera de las que no has visto es igual de probable */
    const pozo = conocidos ? mazo : total, quedan = c => conocidos ? enMazo(c) : sinVer(c);
    const outs = CARTAS.filter(c => E.outs.includes(c.nombre)), tOuts = outs.reduce((s, c) => s + quedan(c), 0);
    const marcados = Object.values(E.marcados).reduce((s, x) => s + x, 0);
    const modo = MODOS.find(m => m[0] === E.modo);
    let sec = "";
    caja.innerHTML =
      '<div class="bloqueR"><div class="cont-cab"><span><b>' + mazo + "</b> en el mazo</span><span><b>" + boca + "</b> premios boca abajo</span><span><b>" + E.tomados + "</b> tomados</span></div>" +
        '<div class="seg cont-modos" role="group" aria-label="Qué pasó">' + MODOS.map(([m, t]) => '<button type="button" class="btn chico" data-modo="' + m + '" aria-pressed="' + (E.modo === m) + '"' +
          (m === "premio" && !boca ? " disabled" : "") + ">" + t + "</button>").join("") + "</div>" +
        '<p class="pista" role="status">' + modo[2] + (E.modo === "revisar" ? " <b>Faltan " + (boca - marcados) + " por ubicar.</b>" : "") + "</p>" +
        '<div class="acc"><button type="button" class="btn chico" data-deshacer' + (historia.length ? "" : " disabled") + '>Deshacer</button><button type="button" class="btn chico" data-reiniciar>Partida nueva</button></div></div>' +
      '<div class="bloqueR"><h3>Outs</h3>' + (outs.length
        ? "<p>Te quedan <b>" + tOuts + "</b> de " + pozo + ": " + outs.map(c => esc(c.nombre) + " ×" + quedan(c)).join(", ") + ".</p>" +
          '<div class="cont-outs">' + [1, 2, 3].filter(k => k <= mazo).map(k => "<span><small>" + (k === 1 ? "próximo robo" : "en " + k + " robos") + "</small><b>" + pct(algunaEntre(pozo, tOuts, k), 0) + "</b></span>").join("") + "</div>"
        : '<p class="pista">Marca con ☆ las cartas que te sirven ahora (por ejemplo, las que te dejan ganar este turno) para ver qué tan seguido llega una.</p>') + "</div>" +
      '<div class="cont-desliza"><table class="tabla cont-tabla"><thead><tr><th>Carta</th><th class="n" title="Copias que no has visto, de las que juegas">Quedan</th><th class="n" title="Probabilidad de robarla en el próximo robo">Robo</th><th class="n" title="' +
        (conocidos ? "Copias en tus premios" : "Probabilidad de que al menos una esté en tus premios") + '">Premios</th><th>Out</th></tr></thead><tbody>' +
        CARTAS.map(c => {
          const cab = c.sec !== sec ? (sec = c.sec, '<tr class="sec"><td colspan="5">' + sec + "</td></tr>") : "", q = quedan(c), mk = E.marcados[c.nombre] || 0;
          return cab + '<tr class="fila' + (sinVer(c) ? "" : " agotada") + '"><td><button type="button" class="cont-carta" data-carta="' + esc(c.nombre) + '"><b>' + esc(c.nombre) + "</b>" +
            (mk ? ' <span class="e amar">' + mk + " en premios</span>" : "") + '</button></td><td class="n">' + sinVer(c) + "/" + c.cant + '</td><td class="n">' + (pozo ? pct(q / pozo, 0) : "—") +
            '</td><td class="n">' + (conocidos ? (enPremio(c) ? "<b>" + enPremio(c) + "</b>" : "—") : pct(algunaEntre(total, sinVer(c), boca), 0)) + "</td>" +
            '<td><button type="button" class="x" data-out="' + esc(c.nombre) + '" aria-pressed="' + E.outs.includes(c.nombre) + '" aria-label="Out: ' + esc(c.nombre) + '">' + (E.outs.includes(c.nombre) ? "★" : "☆") + "</button></td></tr>";
        }).join("") + "</tbody></table></div>" +
      ayuda("<b>Para qué:</b> lo que ya salió no puede salir. Si de 4 Boss's Orders ya viste 3, queda 1 entre todas las cartas que no has visto, y la probabilidad de robarla es mucho menor que al empezar. " +
        "<b>Cómo:</b> al empezar, toca las 7 cartas de tu mano. Después, cada carta que robes o busques. Cuando tomes un premio, usa «Tomé un premio». " +
        "<b>Tus premios:</b> cuando una carta te haga mirar el mazo entero (Ultra Ball, Arven, Nest Ball…), usa «Busqué en el mazo» y toca las que faltan: esas son tus premios, " +
        "y desde ahí el próximo robo se calcula solo con el mazo. <b>Ojo:</b> si una carta pone tu mano abajo del mazo (Iono), no las vuelvas a meter: no vas a robarlas pronto. " +
        "<b>La tabla:</b> «Quedan» son las copias que no has visto; «Robo», la probabilidad de que sea tu próxima carta; «Premios», la de que al menos una esté en tus premios (o cuántas hay, si ya los revisaste). " +
        "<b>En torneos oficiales</b> no se permiten ayudas electrónicas durante la partida: esto es para practicar y para partidas casuales.", "¿Cómo se usa?");
  }

  caja.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.modo) cambiar(() => { E.modo = b.dataset.modo; E.marcados = {}; if (E.modo === "revisar") E.premios = null; });
    else if (b.dataset.carta){ const c = CARTAS.find(x => x.nombre === b.dataset.carta); if (c) tocar(c); }
    else if (b.dataset.out) cambiar(() => { const n = b.dataset.out; E.outs = E.outs.includes(n) ? E.outs.filter(x => x !== n) : [...E.outs, n]; });
    else if ("deshacer" in b.dataset){ if (historia.length){ E = JSON.parse(historia.pop()); guardarLS(LSC, E); pintar(); } }
    else if ("reiniciar" in b.dataset) cambiar(() => { E = nuevo(); });
  });
  return { pintar };
}
