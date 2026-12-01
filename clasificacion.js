/* ▌ÍNDICE de clasificacion.js (detalle y números de línea en MAPA-CODIGO.md, en la raíz del proyecto)
    1. Meses y puntos
    2. Quién es cada fila
    3. Clasificar
*/
/* ============================================================
   clasificacion.js — la clasificación mensual de una tienda
   ------------------------------------------------------------
   Versión actual: v=6   (subir el ?v= al tocar este archivo)

   La usan la vista de jugadores (pestaña Ranking), el perfil de la tienda y el widget.
   Vive acá para que las dos sumen igual: dos copias de esta cuenta terminan
   dando dos tablas distintas del mismo mes.
   ============================================================ */

/* ▌BLOQUE 1 · Meses y puntos ════════════════════════════════════════════════════
   Nombres de mes, puntos por puesto por defecto, mes y timer de cada torneo. */
export const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio",
                      "agosto","septiembre","octubre","noviembre","diciembre"];
export function nombreMes(m){
  const [a, mm] = m.split("-");
  return MESES[parseInt(mm, 10) - 1] + " " + a;
}

/* ▌BLOQUE 2 · Quién es cada fila ════════════════════════════════════════════════
   claveJugador: la persona es su ID de Play! Pokémon (clave al azar que pone el panel); sin clave,
   el nombre sin tildes. claveGlobal: lo mismo para juntar tiendas (la cuenta une). */
/* Quién es cada fila. La persona es su ID de Play! Pokémon: el panel le pone a cada
   fila con ID una «clave» al azar (la misma para todas las filas de ese ID,
   escritas como estén; ver jugadores.js). Dos nombres con la misma clave son
   la misma persona; el mismo nombre con claves distintas, dos personas.
   `claveN` es la provisional de las filas sin ID (solo si su nombre calza con
   una persona). Sin ninguna, se sigue por nombre sin tildes ni mayúsculas, y
   los reservados (todos dicen «Jugador reservado») por su uid. */
const sinTildes = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
export const claveJugador = p => (p.clave || p.claveN) ? "c:" + (p.clave || p.claveN)
  : p.reservado && p.uid ? "u:" + p.uid : sinTildes(p.name);
/* Para juntar tiendas distintas (directorio, estadísticas): la cuenta (uid) es la misma
   persona en todas; la clave solo vale dentro de su tienda. */
export const claveGlobal = (tienda, p) => p.uid ? "u:" + p.uid : (p.clave || p.claveN) ? tienda + "|c:" + (p.clave || p.claveN) : sinTildes(p.name);

export const PUNTOS_DEF = { puntos: [12, 10, 8, 7, 6, 5, 4, 3], resto: 1 };

/* El mes se saca de la fecha si falta: con UN solo torneo sin el campo, la
   pestaña entera se caía en nombreMes(undefined). */
export const mesDe = t => t.mes || String(t.fecha || "").slice(0, 7);

/* Desde el 01-10-2026 cada timer de la tienda tiene su propia tabla, con el
   nombre del timer. El torneo guarda de qué timer salió (timer: 2..5); sin el
   campo es del 1, que es de donde salían todos antes. */
export const timerDe = t => t.timer || 1;
export const deTimer = (torneos, n) => torneos.filter(t => timerDe(t) === n);

/* Los meses con torneos, del más nuevo al más viejo. */
export const mesesDe = torneos => [...new Set(torneos.map(mesDe).filter(Boolean))].sort().reverse();

/* ▌BLOQUE 3 · Clasificar ════════════════════════════════════════════════════════
   Suma puntos por jugador en el mes, agrupando por claveJugador (mismo ID = una fila aunque cambie
   el nombre; se muestra el del último torneo) y ordena la tabla. */
export function puntosPorPuesto(place, cfg = PUNTOS_DEF){
  const p = cfg.puntos;
  return (place >= 1 && place <= p.length) ? p[place - 1] : (cfg.resto || 0);
}

/* Desde diciembre de 2026 (Temporada 2027) las tablas de todas las tiendas usan la escala de la clasificación nacional,
   fija: 1 por jugar + el puesto según cuántos jugaron (torneos de 4 o más). Los meses anteriores siguen con los puntos que
   eligió cada tienda (config/puntos). Es la misma ESCALA de functions/temporada.js: si cambia allá, cambia acá. */
export const ESCALA_DESDE = "2026-12";
const ESCALA = [[32, [20, 15, 11, 8, 5]], [16, [16, 12, 9, 6, 3]], [8, [12, 9, 6, 4, 0]], [4, [8, 6, 4, 0, 0]]];
export function puntosEscala(n, puesto){
  const tramo = ESCALA.find(([min]) => n >= min);
  if (!tramo) return 0;
  const i = puesto === 1 ? 0 : puesto === 2 ? 1 : puesto <= 4 ? 2 : puesto <= 8 ? 3 : puesto <= 16 ? 4 : 5;
  return 1 + (tramo[1][i] || 0);
}

/* Filas de la tabla del mes, ya ordenadas. */
export function clasificar(torneos, mes, cfg = PUNTOS_DEF, cat = null, catDe = null){
  const tabla = {};
  /* De más viejo a más nuevo: el nombre que queda en la fila es el del último
     torneo, que es como el jugador se escribe hoy. */
  torneos.filter(t => mesDe(t) === mes)
    .sort((x, y) => (x.fecha || "").localeCompare(y.fecha || "") || (x.creado || 0) - (y.creado || 0))
    .forEach(t => {
    const fs = Object.values(t.standings || {}).filter(p => p &&
      (cat == null || (catDe ? catDe(p) : p.cat == null ? -1 : p.cat) === cat));   // solo los de esa categoría (-1 = sin categoría)
    /* Con la escala, el puesto y el tamaño son dentro de lo que se clasifica (la categoría o la tabla junta). */
    const orden = mes >= ESCALA_DESDE ? [...fs].sort((a, b) => (a.place || 999) - (b.place || 999)) : null;
    fs.forEach(p => {
      const k = claveJugador(p);
      if (!tabla[k]) tabla[k] = { name: p.name, uid: p.uid || null, reservado: !!p.reservado,
                                  pts: 0, torneos: 0, mejor: 99, w: 0, l: 0, e: 0 };
      const r = tabla[k];
      r.name = p.name; r.reservado = !!p.reservado; if (p.uid) r.uid = p.uid;
      r.pts += orden ? puntosEscala(orden.length, orden.indexOf(p) + 1) : puntosPorPuesto(p.place, cfg);
      r.torneos++;
      r.mejor = Math.min(r.mejor, p.place);
      r.w += p.w || 0; r.l += p.l || 0; r.e += p.t || 0;
    });
  });
  const filas = Object.values(tabla)
    .sort((a, b) => b.pts - a.pts || a.mejor - b.mejor || b.w - a.w || a.name.localeCompare(b.name));
  /* Porcentaje de victorias del mes: se suman TODAS las partidas de todos los
     torneos y se divide una sola vez. Así un torneo de 7 rondas pesa más que
     uno de 3, que es lo justo. El empate vale media victoria. */
  filas.forEach(r => {
    r.jugadas = r.w + r.l + r.e;
    r.wr = r.jugadas ? ((r.w + r.e / 2) / r.jugadas * 100) : null;
  });
  return filas;
}

export const CATEGORIAS = ["Junior", "Senior", "Masters"];
/* [{ cat, nombre, filas }] con Masters primero. Con una sola categoría (o ninguna) vuelve una
   sola sección sin nombre: no hay nada que dividir. */
export function porCategoria(filas){
  filas = filas || [];
  const g = {};
  filas.forEach(f => { const c = f.cat == null ? -1 : f.cat; (g[c] = g[c] || []).push(f); });
  const cs = Object.keys(g).map(Number).sort((a, b) => b - a);
  if (cs.length < 2) return [{ cat: null, nombre: "", filas }];
  return cs.map(c => ({ cat: c, nombre: CATEGORIAS[c] || "Sin categoría", filas: g[c] }));
}

/* La categoría de cada fila para el ranking: la suya; si el torneo no la trae (archivado antes de que la tabla
   se dividiera, o desde un CSV o la página), la de esa misma persona en sus otros torneos (el último con
   categoría); si nunca tuvo, Masters. Hasta el 20-10-2026 esas filas armaban una sección «Sin categoría» con
   gente que sí tiene categoría.
   ponytail: la fila sin categoría suma con su puesto de la tabla junta; para el puesto dentro de su
   categoría, «Recuperar categorías desde archivos» del panel. */
export function categoriaDe(torneos){
  const conocida = {};
  [...torneos].sort((x, y) => (x.fecha || "").localeCompare(y.fecha || "") || (x.creado || 0) - (y.creado || 0))
    .forEach(t => Object.values(t.standings || {}).forEach(p => { if (p.cat != null) conocida[claveJugador(p)] = p.cat; }));
  return p => p.cat != null ? p.cat : (conocida[claveJugador(p)] ?? 2);
}

/* El ranking del mes por categoría: [{ cat, nombre, filas }] con Masters primero, cada una con sus propios
   puntos (el puesto de cada torneo es dentro de su categoría). Si en el mes ningún torneo trae categorías,
   o quedan todos en una, vuelve una sola sección sin nombre: la tabla de siempre. */
export function clasificarPorCategoria(torneos, mes, cfg = PUNTOS_DEF){
  const delMes = torneos.filter(t => mesDe(t) === mes), filas = delMes.flatMap(t => Object.values(t.standings || {}));
  const unica = [{ cat: null, nombre: "", filas: clasificar(torneos, mes, cfg) }];
  if (!filas.some(p => p.cat != null)) return unica;
  const catDe = categoriaDe(torneos), cs = [...new Set(filas.map(catDe))].sort((a, b) => b - a);
  if (cs.length < 2) return unica;
  return cs.map(c => ({ cat: c, nombre: CATEGORIAS[c], filas: clasificar(torneos, mes, cfg, c, catDe) }));
}

/* La tabla que se elige ver: «general» (todos juntos) o por categoría. La elección se recuerda en el
   navegador (VISTA_RANKING) y vale para el perfil de la tienda y el timer. */
export const VISTA_RANKING = "vistaRanking";
export const rankingDelMes = (torneos, mes, cfg, vista) => vista === "general"
  ? [{ cat: null, nombre: "", filas: clasificar(torneos, mes, cfg) }] : clasificarPorCategoria(torneos, mes, cfg);
