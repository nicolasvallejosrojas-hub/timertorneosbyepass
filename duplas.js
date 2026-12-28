/* ============================================================
   duplas.js — la Liga de Duplas: equipos de 2 que juegan 2 mesas por ronda
   ------------------------------------------------------------
   Lo usa duplas.html. Solo cuentas, nada de Firebase ni del navegador: se prueba con
   node (pruebas/probar-duplas.mjs).

   La base (reglas en reglas-firebase.json):
     ligas/<tienda>/<liga>/info      nombre, costo, meta, comodines, maxMiembros, minFechas, reparto, abierta, fechas
     ligas/<tienda>/<liga>/equipos/<eq>   { nombre, foto, color, capitan, creado, miembros: { <uid>: { n, rol, desde, inv } } }
     ligas/<tienda>/<liga>/fechas/<f>     { pozo, torneo (el de torneo.js, con los equipos de jugadores), cerrada }
     ligas/<tienda>/<liga>/finales        { top: { s1, s2, f }, anti: { s1, s2, f } }
     ligaDe/<uid>/<tienda>/<liga> = eq    en qué equipo estoy (uno por liga)
     ligaInv/<tienda>/<liga>/<código>     invitación a un equipo, de un solo uso
     ligaSinDupla/<tienda>/<liga>/<uid>   los que buscan dupla
     ligaListas/<tienda>/<liga>/<f>/<eq>  { m1: { lista, j }, m2: { lista, j }, com, por, ts }   solo el equipo y la tienda
     ligaRevision/<tienda>/<liga>/<f>/<eq> { estado: "ok"|"corregir", nota, por, ts }        la escribe la tienda

   Una ronda de una fecha es el torneo de torneo.js con un equipo por «jugador»: la mesa
   { a, b, m1, m2, r } lleva el resultado de cada una de las dos partidas (m1: Mazo 1 de a contra
   Mazo 1 de b; 1 gana a, 2 gana b, 0 empate) y r, el del enfrentamiento, sale de ahí con
   resultado(). Así torneo.js empareja (suizo, sin repetir rival, bye al azar) y suma 3/1/0.
   ============================================================ */
import { GANA_A, GANA_B, EMPATE, resumen, rondasDe } from "./torneo.js?v=e79adfaaaf06";
import { leerLista, norm } from "./listamazo.js?v=e79adfaaaf06";

export const COLORES = { "#1B2C49": "Navy", "#B4503B": "Coral", "#B88A27": "Mostaza", "#2F6F5F": "Menta", "#54498F": "Lila", "#1D1F24": "Negro" };
/* % del pozo: campeón, segundo y cada semifinalista (28 + 18 + 12 + 12 = 70 y 10 + 8 + 6 + 6 = 30). */
export const REPARTO = { top: [28, 18, 12], anti: [10, 8, 6] };
export const DEF = { costo: 6000, meta: 768000, comodines: 3, maxMiembros: 4, minFechas: 4 };
export const ROL = { titular: "Titular", reserva: "Reserva" };

/* ---------------- las dos listas del equipo ---------------- */
/* El nombre de un Pokémon para comparar entre mazos: sin tildes, mayúsculas ni guiones («Mega-Lucario ex» = «Mega Lucario ex»).
   ponytail: compara el nombre escrito; un nombre en otro idioma que no sea el mismo (casi nunca en Pokémon) no se cruza. */
export const clave = n => norm(n).replace(/[^a-z0-9]+/g, " ").trim();

/* Revisa las dos listas: cada una como en una inscripción (leerLista, con la base de Estándar si se da) y entre ellas que
   ningún Pokémon esté en los dos mazos salvo los comodines marcados, que no pueden ser más de `max`.
   com: { clave: "Nombre" } (lo que marcó el equipo). */
export function revisarListas(t1, t2, { base = null, com = {}, max = DEF.comodines } = {}){
  const r1 = leerLista(t1, base), r2 = leerLista(t2, base);
  const n1 = new Map(r1.pokemon.map(c => [clave(c.nombre), c.nombre]));
  const repetidos = [...new Map(r2.pokemon.map(c => [clave(c.nombre), c.nombre]))].filter(([k]) => n1.has(k)).map(([k, nombre]) => ({ k, nombre }));
  const marcados = repetidos.filter(x => com && com[x.k]);
  const sinMarcar = repetidos.filter(x => !(com && com[x.k]));
  const errores = [...r1.errores.map(e => "Mazo 1: " + e), ...r2.errores.map(e => "Mazo 2: " + e)];
  if (sinMarcar.length) errores.push("En los dos mazos y sin marcar como comodín: " + sinMarcar.map(x => x.nombre).join(", ") + ".");
  if (marcados.length > max) errores.push("Marcaron " + marcados.length + " comodines y el máximo es " + max + ".");
  const avisos = [...r1.avisos.map(e => "Mazo 1: " + e), ...r2.avisos.map(e => "Mazo 2: " + e)];
  return { r1, r2, repetidos, marcados, sinMarcar, errores, avisos, ok: !errores.length };
}

/* ---------------- una ronda entre dos equipos ---------------- */
/* El enfrentamiento: gana el equipo que ganó más partidas (2-0, o 1-0 con la otra empatada); si quedan iguales, empate.
   null mientras falte una de las dos partidas. */
export function resultado(m){
  if (!m || m.m1 == null || m.m2 == null) return null;
  const a = [m.m1, m.m2].filter(x => x === GANA_A).length, b = [m.m1, m.m2].filter(x => x === GANA_B).length;
  return a > b ? GANA_A : b > a ? GANA_B : EMPATE;
}
/* Partidas individuales que ganó cada lado en una mesa (el bye vale 2-0). */
export function partidasDe(m){
  if (!m.b) return m.perd ? [0, 2] : [2, 0];
  return [[m.m1, m.m2].filter(x => x === GANA_A).length, [m.m1, m.m2].filter(x => x === GANA_B).length];
}

/* ---------------- la tabla de la temporada ---------------- */
const enOrden = o => Object.keys(o || {}).sort((x, y) => x - y).map(k => [k, o[k]]).filter(([, v]) => v);
/* liga: { equipos, fechas, info }. Suma las fechas: puntos (3/1/0), partidas individuales ganadas, fechas jugadas y el % de
   victorias de los rivales (con piso de 25 %, sin contar byes). Orden: puntos, partidas ganadas, % de rivales, cara a cara si son
   exactamente dos, nombre. zona: «top» del 1 al 4 y «anti» del 5 al 8 entre los que ya cumplen las fechas mínimas. */
export function tablaLiga(liga){
  const E = (liga && liga.equipos) || {}, F = enOrden(liga && liga.fechas), minF = +((liga && liga.info && liga.info.minFechas) ?? DEF.minFechas);
  const s = {};
  const fila = id => s[id] ??= { id, nombre: (E[id] && E[id].nombre) || "Equipo retirado", pts: 0, w: 0, e: 0, l: 0,
    pg: 0, pp: 0, byes: 0, jugadas: 0, fechas: 0, rivales: [] };
  Object.keys(E).forEach(fila);
  F.forEach(([, f]) => {
    const t = f && f.torneo;
    if (!t || !rondasDe(t).length) return;
    const r = resumen(t);
    Object.values(r).forEach(p => {
      if (!p.jugadas) return;
      const x = fila(p.id);
      if (!E[p.id]) x.nombre = p.nombre;
      x.pts += p.pts; x.w += p.w; x.e += p.e; x.l += p.l; x.byes += p.byes; x.jugadas += p.jugadas; x.fechas++; x.rivales.push(...p.rivales);
    });
    rondasDe(t).forEach(({ mesas }) => mesas.forEach(m => {
      if (m.b && m.r == null) return;
      const [ga, gb] = partidasDe(m);
      if (s[m.a]){ s[m.a].pg += ga; s[m.a].pp += gb; }
      if (m.b && s[m.b]){ s[m.b].pg += gb; s[m.b].pp += ga; }
    }));
  });
  const lista = Object.values(s);
  const pv = p => !p.jugadas ? .25 : Math.min(1, Math.max(.25, (p.w - p.byes) / p.jugadas));
  lista.forEach(p => p.owp = p.rivales.length ? p.rivales.reduce((a, id) => a + (s[id] ? pv(s[id]) : .25), 0) / p.rivales.length : 0);
  const igual = (a, b) => a.pts === b.pts && a.pg === b.pg && Math.abs(a.owp - b.owp) < 1e-9;
  lista.sort((a, b) => b.pts - a.pts || b.pg - a.pg || b.owp - a.owp || a.nombre.localeCompare(b.nombre));
  for (let i = 0; i < lista.length - 1; i++){
    const a = lista[i], b = lista[i + 1];
    if (!igual(a, b) || (lista[i + 2] && igual(b, lista[i + 2])) || (lista[i - 1] && igual(lista[i - 1], a))) continue;
    if (caraACara(F, a.id, b.id) < 0){ lista[i] = b; lista[i + 1] = a; }
  }
  let aptos = 0;
  return lista.map((p, i) => {
    const apto = p.fechas >= minF, zona = apto ? (++aptos <= 4 ? "top" : aptos <= 8 ? "anti" : "") : "";
    return { ...p, puesto: i + 1, apto, zona };
  });
}
function caraACara(F, a, b){
  let d = 0;
  F.forEach(([, f]) => rondasDe(f && f.torneo).forEach(({ mesas }) => mesas.forEach(m => {
    if (m.a === a && m.b === b) d += m.r === GANA_A ? 1 : m.r === GANA_B ? -1 : 0;
    if (m.a === b && m.b === a) d += m.r === GANA_B ? 1 : m.r === GANA_A ? -1 : 0;
  })));
  return Math.sign(d);
}

/* ---------------- finales ---------------- */
/* Las llaves: 1° vs 4° y 2° vs 3° (Top 4), 5° vs 8° y 6° vs 7° (Anti Top 4), entre los que cumplen las fechas mínimas.
   null si todavía no hay 8 equipos aptos para armar las dos (con 4 a 7 se arma solo la Top 4). */
export function armarFinales(tabla){
  const ap = tabla.filter(p => p.apto).map(p => p.id);
  if (ap.length < 4) return null;
  const llave = (x, y, z, w) => ({ s1: { a: ap[x], b: ap[w] }, s2: { a: ap[y], b: ap[z] } });
  return { top: llave(0, 1, 2, 3), ...(ap.length >= 8 ? { anti: llave(4, 5, 6, 7) } : {}) };
}
/* Una serie de la final: dos mesas al mejor de 3 (m1, m2 = [juegos de a, juegos de b]). Gana quien ganó más mesas; si quedan
   1-1, quien ganó más juegos; si siguen iguales, a (el que terminó más arriba). null mientras falte una mesa. */
export function ganadorSerie(s){
  if (!s || !s.a || !s.b || !Array.isArray(s.m1) || !Array.isArray(s.m2)) return null;
  const mesa = ([x, y]) => x > y ? 1 : y > x ? -1 : 0, d = mesa(s.m1) + mesa(s.m2);
  if (d) return d > 0 ? s.a : s.b;
  const ja = s.m1[0] + s.m2[0], jb = s.m1[1] + s.m2[1];
  return jb > ja ? s.b : s.a;
}
/* Lo que sigue de una llave: la final cuando las dos semis tienen ganador. */
export function avanzar(llave){
  if (!llave) return llave;
  const g1 = ganadorSerie(llave.s1), g2 = ganadorSerie(llave.s2);
  if (g1 && g2 && (!llave.f || llave.f.a !== g1 || llave.f.b !== g2)) return { ...llave, f: { a: g1, b: g2 } };
  if ((!g1 || !g2) && llave.f) { const { f, ...resto } = llave; return resto; }
  return llave;
}
/* Campeón, segundo y semifinalistas de una llave (los que haya). */
export function podio(llave){
  if (!llave) return {};
  const c = ganadorSerie(llave.f), semi = [llave.s1, llave.s2].map(s => { const g = ganadorSerie(s); return g ? (g === s.a ? s.b : s.a) : null; }).filter(Boolean);
  return c ? { campeon: c, segundo: c === llave.f.a ? llave.f.b : llave.f.a, semi } : { semi };
}

/* ---------------- el pozo ---------------- */
export const pozo = liga => enOrden(liga && liga.fechas).reduce((s, [, f]) => s + (+(f && f.pozo) || 0), 0);
/* Lo de cada lugar con el pozo de ahora: campeón, segundo y cada semifinalista. */
export function premios(total, reparto = REPARTO){
  const p = pct => Math.round(total * pct / 100);
  return { top: reparto.top.map(p), anti: reparto.anti.map(p) };
}
export const pesos = n => "$" + Math.round(+n || 0).toLocaleString("es-CL");

/* ---------------- los equipos ---------------- */
export const miembros = eq => Object.entries((eq && eq.miembros) || {}).map(([uid, m]) => ({ uid, ...m }))
  .sort((a, b) => (a.rol === "titular" ? 0 : 1) - (b.rol === "titular" ? 0 : 1) || (a.desde || 0) - (b.desde || 0));
/* La foto del equipo: «Dragapult ex + Budew» → los nombres de sus (hasta dos) Pokémon. */
export const fotoDe = eq => String((eq && eq.foto) || "").split(/\s*\+\s*/).map(s => s.trim()).filter(Boolean).slice(0, 2);
/* El código de una invitación: 16 letras sin las que se confunden. */
export function codigo(rnd = Math.random){
  const L = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 16 }, () => L[Math.floor(rnd() * L.length)]).join("");
}
