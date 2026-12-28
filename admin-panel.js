import { montarIdentidad, aplicarMarca } from './identidad.js?v=ddc93b3d1b26';
import { planPublicacion } from "./admin-publicacion.js?v=ddc93b3d1b26";
import { avisarError } from "./errores.js?v=ddc93b3d1b26";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, connectDatabaseEmulator, ref, onValue, set, get, push, remove, update, query, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, signInWithEmailAndPassword, signOut, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { aEpoch, estaVigente, urlGoogle, bajarIcs, fechaLegible, cuantoFalta, ordenar,
         MES_LARGO, DOWS, mesDesplazado, celdasDelMes, porFecha } from "./agenda.js?v=ddc93b3d1b26";
import { activarPush, renovarPush, pushActivo } from "./push.js?v=ddc93b3d1b26";
import { qrImg, qrPng } from "./qr.js?v=ddc93b3d1b26";
import { slug, SALA, BASE, TIENDA, BASE_T, MAX_TIMERS, numTimer, salaDeTimer, nombreTienda, iniciales, COLOR_TIENDA, INVITADO, PERSONAL, SIN_TIENDA } from "./sala.js?v=ddc93b3d1b26";
import { vigilar } from "./mantenimiento.js?v=ddc93b3d1b26";
import { estoyEnLinea } from "./presencia.js?v=ddc93b3d1b26";
import { barras } from "./graficos.js?v=ddc93b3d1b26";
import { AUTO, ICONOS, ICONOS_EVENTO, parche, repartoEvento, claveFila, norm as normNombre } from "./insignias.js?v=ddc93b3d1b26";
import { claveJugador, porCategoria } from "./clasificacion.js?v=ddc93b3d1b26";
import { planClaves, parecido } from "./jugadores.js?v=ddc93b3d1b26";
import { importarArchivo, importarTexto, PLANTILLA } from "./importar.js?v=ddc93b3d1b26";
import { rondasDe, resumen, tabla, emparejar, rondasSugeridas, aPairings, aHistorial,
         delCorte, emparejarCorte, clasificacion, tamanoCorte, corteTerminado, nombreCorte, CORTES,
         GANA_A, GANA_B, EMPATE, DOBLE } from "./torneo.js?v=ddc93b3d1b26";
import { MAPA as PAL_MAPA, TOKENS as PAL_TOKENS, DEF as PAL_DEF, PRESETS as PAL_SETS,
         leerColor, formatear, extraerColores, contraste, derivar, resolver,
         revisar, esOriginal, aplicar as palAplicarEn, alDia } from "./paleta.js?v=ddc93b3d1b26";
/* Los módulos de las imágenes (tabla final, calendario, fondo) pesan y solo se usan al apretar un botón: se bajan entonces. */
const tablaFinal = () => import("./tablafinal.js?v=ddc93b3d1b26");
const entregarCalendario = datos => import("./calendarioimg.js?v=ddc93b3d1b26").then(m => m.entregarCalendario(datos));
const dibujarCalendario = datos => import("./calendarioimg.js?v=ddc93b3d1b26").then(m => m.dibujarCalendario(datos));
const entregarFechas = datos => import("./calendarioimg.js?v=ddc93b3d1b26").then(m => m.entregarFechas(datos));
const dibujarFechas = datos => import("./calendarioimg.js?v=ddc93b3d1b26").then(m => m.dibujarFechas(datos));
let FONDO_DEF = null;   // fondoimg.js: se carga al abrir la pestaña Tienda (fiAbrir)
import { celdaCsv } from "./csv.js?v=ddc93b3d1b26";
import { vistaDe, publicable } from "./vistapub.js?v=ddc93b3d1b26";
import { leerLista, division, hoja, imprimir, ddmmaaaa, cargarEstandar, usarTemporadaDe } from "./listamazo.js?v=ddc93b3d1b26";
import { pokemonDe, clasificar, hash } from "./arquetipos.js?v=ddc93b3d1b26";
import { rondasDesde, tipoDe, vocabulario, pokemonTodos, canonica } from "./partidas.js?v=ddc93b3d1b26";
import { opciones as selOpciones, montar as selMontar, refrescar as selRefrescar } from "./selpoke.js?v=ddc93b3d1b26";

/* ▌BLOQUE 11 · Arranque: Firebase, sala y utilidades ════════════════════════════
   Conecta Firebase (app «invitado» si la sala es de invitado), apunta al emulador si corresponde,
   calcula la hora del servidor (offset) y define conTimeout / mensajeConexion. */
/* =========================================================
   1. Arranque: Firebase, sala y utilidades
   ========================================================= */
/* La sala de invitado usa su propia app de Firebase: su sesión anónima queda
   guardada aparte y las demás páginas (muro, cuenta) no la confunden con una
   cuenta de verdad. */
const app  = initializeApp(FIREBASE_CONFIG, INVITADO ? "invitado" : undefined);
const db   = getDatabase(app);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });

/* Si el interruptor de config.js esta encendido, todo apunta al emulador en vez
   de a la base real. Tiene que ir ANTES de cualquier lectura o escritura: una
   vez que el SDK hablo con el servidor, connect*Emulator ya no puede cambiarlo. */
if (typeof EMULADOR !== "undefined" && EMULADOR){
  connectAuthEmulator(auth, "http://" + EMULADOR.host + ":" + EMULADOR.auth, { disableWarnings: true });
  connectDatabaseEmulator(db, EMULADOR.host, EMULADOR.db);
}
vigilar(db, auth);   // la pantalla de mantenimiento
estoyEnLinea(db, "panel");

const $ = id => document.getElementById(id);

/* Cada organizador tiene su propio espacio de datos */
const T  = ref(db, BASE + "/timer");
const LS = k => "tt-" + SALA + "-" + k;

let offset = 0;                                   // diferencia con la hora del servidor
const now = () => Date.now() + offset;
onValue(ref(db, ".info/serverTimeOffset"), s => offset = s.val() || 0);

/* Evita que un clic quede "colgado" para siempre si se corta la conexión a
   mitad de una publicación: a los 15 s se avisa y se libera el botón para
   reintentar (la escritura original puede igual llegar después, sola). */
function conTimeout(promesa, ms){
  return Promise.race([
    promesa,
    new Promise((_, rej) => setTimeout(() => rej(new Error("sin-respuesta")), ms))
  ]);
}
function mensajeConexion(e){
  return e.message === "sin-respuesta"
    ? "Sin conexión: no hubo respuesta en 15 s. Revisa el wifi e inténtalo de nuevo."
    : "Error: " + (e.code || e.message);
}

/* ▌BLOQUE 12 · Login, tienda y rol ══════════════════════════════════════════════
   Entrar y salir; leer ?sala, ?unirse, ?elegir; decidir qué se abre según quién entra: selector de
   tiendas, timer personal, sala de invitado, invitación a organizar o la tienda pedida.
   onAuthStateChanged es el punto de partida de todo el panel. */
/* =========================================================
   2. Login, sala y pestañas
   ========================================================= */
$("loginBtn").onclick = async () => {
  $("loginMsg").textContent = "Entrando…";
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("pass").value); }
  catch(e){ $("loginMsg").innerHTML = '<span class="err">Error: '+ e.code +'</span>'; }
};
$("logoutBtn").onclick = $("logoutBtn2").onclick = () => signOut(auth);
/* A la cuenta con el ?emu=1, o en una prueba local abriría la base real. */
const aCuenta = h => "cuenta.html" + (typeof EMULADOR !== "undefined" && EMULADOR ? "?emu=1" : "") + "#" + h;
$("aOlvide").href = aCuenta("olvide");
$("aCrearCuenta").href = aCuenta("crear");
$("cambiarTienda").onclick = () => irA(null, "elegir");
document.querySelectorAll(".herr").forEach(b => b.onclick = () =>
  location.href = "herramientas.html" + (typeof EMULADOR !== "undefined" && EMULADOR ? "?emu=1" : ""));

/* ------------------------------------------------------------
   Tiendas. Desde el 25-09-2026 una sala es una tienda (tiendas/<id>, mismo
   id) con dueño y organizadores. Ya no queda de dueño el primero que abre una
   sala: las tiendas se crean desde el selector, y a organizar se entra con
   una invitación. Las reglas de Firebase son las que de verdad lo aseguran.
   ------------------------------------------------------------ */
const Q = new URLSearchParams(location.search);
const PEDIDA = Q.get("sala") ? TIENDA : null;   // la tienda, aunque se abra uno de sus timers
const UNIRSE = Q.get("unirse");
const ELEGIR = Q.has("elegir");
/* Sale en el perfil PÚBLICO de la tienda: el nombre de la cuenta de jugador
   si tiene; si no, el de Auth; y sin ninguno, «Organizador» (nunca la parte
   del correo antes de la arroba). */
const NOMBRES = {};
const miNombre = u => NOMBRES[u.uid] ??= get(ref(db, "usuarios/" + u.uid + "/nombre"))
  .then(s => s.val(), () => null).then(n => (n || u.displayName || "Organizador").slice(0, 80));
/* Quien administra el sistema: admins/<uid> = true, puesto a mano en la consola.
   Cuenta como dueño de todas las tiendas sin quedar de miembro de ninguna. */
const ADMIN = {};
const soyAdmin = u => ADMIN[u.uid] ??= get(ref(db, "admins/" + u.uid)).then(s => s.val() === true, () => false);
function irA(sala, modo){
  const p = new URLSearchParams();
  if (typeof EMULADOR !== "undefined" && EMULADOR) p.set("emu", "1");
  if (sala) p.set("sala", sala);
  if (modo === "elegir") p.set("elegir", "1");
  location.href = "admin.html" + (String(p) ? "?" + p : "");
}
const carpeta = () => location.origin + location.pathname.replace(/admin(\.html)?\/?$/, "").replace(/[^/]*$/, "");
const conEmu = () => (typeof EMULADOR !== "undefined" && EMULADOR) ? "&emu=1" : "";

/* ------------------------------------------------------------
   Sala de invitado (desde el 30-09-2026). La crea invitado.html; acá solo se
   entra si la sala es de esta sesión anónima y no venció. Lo que no aplica
   (Calendario, Tienda, Estadísticas, logo propio, imagen de fondo, cajas,
   archivar) se esconde; la tabla final como imagen sí queda.
   ------------------------------------------------------------ */
let VENCE = 0;
function salaPerdida(txt, tit){
  $("all").style.display = "none"; $("invCard").style.display = "block";
  if (tit) $("invTit").textContent = tit;
  if (txt) $("invTxt").textContent = txt;
}
async function entrarComoInvitado(u){
  let own = null, vence = 0;
  try { [own, vence] = await Promise.all(["owner", "vence"].map(k => get(ref(db, BASE + "/" + k)).then(s => s.val()))); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  if (own !== u.uid || !(vence > now())){
    salaPerdida(own && own !== u.uid ? "Esta sala se abrió en otro navegador. Cada sala de invitado queda en el navegador donde se creó."
                                      : "Las salas de invitado duran 24 horas y después se borran solas.");
    return false;
  }
  miRol = "dueno"; VENCE = vence;
  $("salaLogo").innerHTML = '<span style="font-family:var(--fuente-reloj);font-weight:300;font-size:var(--t4)">Bye<span style="color:var(--accion-texto)">Pass</span></span>';
  $("invBanner").hidden = false;
  const queda = () => {
    const m = Math.max(0, Math.round((VENCE - now()) / 60000));
    if (m <= 0) return salaPerdida("Pasaron las 24 horas: la sala se cerró y sus datos se borran.", "Tu sala de invitado venció");
    $("invQueda").textContent = "se borra en " + (m >= 60 ? Math.floor(m / 60) + " h " : "") + (m % 60) + " min";
  };
  queda(); setInterval(queda, 30000);
  return true;
}
/* Sin tienda (invitado y timer personal): sin Calendario, Tienda ni
   Estadísticas, con el logo de ByePass, y sin archivar (la tabla final sí). */
async function entrarPersonal(u){
  let own = null;
  try { own = (await get(ref(db, BASE + "/owner"))).val(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  if (own !== u.uid){
    salaPerdida("Este timer es de otra cuenta. El tuyo lo abres desde «Mis tiendas» → Mi timer.", "Este timer no es tuyo");
    $("invCard").querySelector(".row").innerHTML = '<a class="btn" href="admin.html?elegir=1">Ir a mi timer</a>';
    return false;
  }
  miRol = "dueno";
  $("salaLogo").innerHTML = '<span style="font-family:var(--fuente-reloj);font-weight:300;font-size:var(--t4)">Bye<span style="color:var(--accion-texto)">Pass</span></span>';
  return true;
}
/* Abre el timer personal; la primera vez lo crea, junto con usuarios/<uid>/sala
   (las reglas piden las dos cosas en la misma escritura: uno por cuenta). */
async function abrirMiTimer(u){
  $("miTimerIr").disabled = true; $("miTimerMsg").textContent = "Abriendo…";
  try {
    let mia = (await get(ref(db, "usuarios/" + u.uid + "/sala"))).val();
    if (!mia){
      for (let i = 0; i < 4 && !mia; i++){
        const c = "mi-" + [...crypto.getRandomValues(new Uint32Array(6))].map(n => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join("");
        try { await update(ref(db), { ["salas/" + c + "/owner"]: u.uid, ["usuarios/" + u.uid + "/sala"]: c }); mia = c; }
        catch(e){ if (i === 3) throw e; }
      }
    }
    irA(mia);
  } catch(e){ $("miTimerIr").disabled = false; $("miTimerMsg").textContent = "No se pudo abrir. Revisa la conexión."; }
}

if (SIN_TIENDA){
  ["tabC", "tabO", "tabE", "tabM", "timerSel"].forEach(id => $(id).hidden = true);
  $("fLogo").closest("section").hidden = true;
  ["archiveBtn", "archFechaLbl", "archJuegoLbl", "archFmLbl"].forEach(id => $(id).hidden = true);
  /* Sin tienda no se archiva ni hay clasificación del mes: fuera los torneos archivados y los puntos por puesto. */
  $("archCard").hidden = true;
  $("bjTit").textContent = "Jugadores";
  $("archTxt").textContent = "Cuando termine el torneo, descarga la tabla final como imagen para compartirla.";
}
/* Solo el invitado: además sin imagen de fondo ni cajas, y sin salir (perdería su sala). */
if (INVITADO){
  ["cambiarTienda", "logoutBtn", "bgTImg", "hintCajas"].forEach(id => $(id).hidden = true);
}
if (PERSONAL) $("cambiarTienda").textContent = "Mis tiendas";

/* El rol que tengo en una tienda. Una sala de antes tiene dueño (owner) pero
   no tienda: su dueño pasa a ser el dueño de la tienda, una vez. */
async function rolEn(sala, u){
  let own = null, mem = null;
  try {
    [own, mem] = await Promise.all([get(ref(db, "salas/" + sala + "/owner")),
                                    get(ref(db, "tiendas/" + sala + "/miembros/" + u.uid))]);
  } catch(e){ return null; }
  if (mem.exists()) return mem.val().rol;
  if (own.val() !== u.uid) return own.exists() && await soyAdmin(u) ? "admin" : null;
  const rutas = { ["tiendas/" + sala + "/miembros/" + u.uid]: { rol: "dueno", nombre: await miNombre(u), desde: Date.now() },
                  ["organiza/" + u.uid + "/" + sala]: "dueno" };
  try {
    if (!(await get(ref(db, "tiendas/" + sala + "/perfil"))).exists())
      rutas["tiendas/" + sala + "/perfil"] = { nombre: nombreTienda(null, sala), creada: Date.now() };
    await update(ref(db), rutas);
  } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  return "dueno";
}

const logoT = (perfil, id, px) => '<span class="logoT" style="--c:' + esc((perfil && perfil.color) || "var(--franja)") +
  ";width:" + px + "px;height:" + px + "px;font-size:" + Math.round(px * .36) + 'px" aria-hidden="true">' +
  esc(iniciales(nombreTienda(perfil, id))) + "</span>";

async function mostrarSelector(u, aviso){
  $("elegirCard").style.display = "block";
  $("elegirAviso").hidden = !aviso;
  $("elegirAviso").textContent = aviso || "";
  $("elegirLista").innerHTML = '<div class="muted" style="margin-top:10px">Buscando tus tiendas…</div>';
  let mias = {};
  try { mias = (await get(ref(db, "organiza/" + u.uid))).val() || {}; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  const filas = (await Promise.all(Object.keys(mias).map(async id => {
    let t = null;
    try { t = (await get(ref(db, "tiendas/" + id))).val(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    const m = t && t.miembros && t.miembros[u.uid];
    /* El espejo puede quedar viejo si el dueño te sacó: se limpia solo. */
    if (!m){ update(ref(db), { ["organiza/" + u.uid + "/" + id]: null }).catch(e => avisarError(e)); return null; }
    return { id, t, rol: m.rol };
  }))).filter(Boolean).sort((a, b) => nombreTienda(a.t.perfil, a.id).localeCompare(nombreTienda(b.t.perfil, b.id)));

  if (filas.length === 1 && !ELEGIR && !aviso) return irA(filas[0].id);
  $("elegirLista").innerHTML = filas.length ? filas.map(f =>
    '<button class="tfila" data-id="' + esc(f.id) + '">' + logoT(f.t.perfil, f.id, 44) +
    '<span class="txt"><b>' + esc(nombreTienda(f.t.perfil, f.id)) + "</b><small>" +
    (f.rol === "dueno" ? "Dueño" : "Organizador") + " · " +
    (f.t.verificada ? "verificada" : f.t.verificada === false ? "no verificada" : "pendiente de verificación") +
    "</small></span></button>").join("")
    : '<div class="muted" style="margin-top:10px">El panel del organizador es para quienes organizan torneos en una tienda. ' +
      "Se abre cuando aprobamos la cuenta de tu tienda, o cuando el dueño de una te invita con su enlace.</div>";
  $("elegirLista").querySelectorAll(".tfila").forEach(b => b.onclick = () => irA(b.dataset.id));
  $("miTimerIr").onclick = () => abrirMiTimer(u);
  $("elegirTit").textContent = filas.length ? "¿Para qué tienda organizas hoy?" : "Todavía no organizas ninguna tienda";
  $("elegirSub").hidden = !filas.length;

  pintarPedir(u, filas.length);
}

/* ------------------------------------------------------------
   Pedir una tienda. Desde el 28-09-2026 se pide en Tu cuenta → Ajustes → «Tu
   tienda», no acá: el panel es para quienes ya organizan. Esta tarjeta solo
   lleva allá, o dice en qué va la solicitud que ya se mandó. Quien administra
   también crea las suyas allá, sin pedirlas.
   ------------------------------------------------------------ */
async function pintarPedir(u, cuantas){
  const admin = await soyAdmin(u);
  let sol = null;
  try { sol = (await get(ref(db, "solicitudes/" + u.uid))).val(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  const nom = sol ? "«" + esc(sol.nombre) + "»" : "";
  let txt, boton;
  if (admin){ txt = "Como administras, creas tiendas sin pedirlas, en Tu cuenta."; boton = "Crear una tienda"; }
  else if (sol && sol.aprobada){ txt = "<b>Aprobamos " + nom + ".</b> Créala en Tu cuenta y vuelves acá como dueño."; boton = "Crear " + nom; }
  else if (sol && sol.rechazada){ txt = "<b>No aprobamos " + nom + ".</b>" + (sol.nota ? " " + esc(sol.nota) : "") +
    " Puedes corregirla y mandarla de nuevo."; boton = "Corregir la solicitud"; }
  else if (sol){ txt = "Tu solicitud de " + nom + " está en revisión. Cuando la aprobemos, la creas en Tu cuenta."; boton = "Ver mi solicitud"; }
  else if (cuantas){ txt = "¿Organizas en otra tienda más? Pide su cuenta."; boton = "Pedir otra tienda"; }
  else { txt = "¿Tu tienda todavía no está? Pide su cuenta: cuando la aprobemos, la creas y entras acá como dueño."; boton = "Pedir la cuenta de mi tienda"; }
  $("pedirTxt").innerHTML = txt;
  $("pedirIr").innerHTML = boton;
  $("pedirIr").className = cuantas && !sol ? "sec small" : "";
  $("pedirIr").onclick = () => { location.href = "cuenta.html" + (conEmu() ? "?emu=1" : "") + "#tienda"; };
  $("pedirBloque").hidden = false;
}

async function mostrarInvitacion(u){
  $("unirseCard").style.display = "block";
  $("unirseNo").onclick = () => irA(null, "elegir");
  let inv = null, perfil = null, ya = false;
  try {
    const [a, b, c] = await Promise.all([get(ref(db, "invitaciones/" + PEDIDA + "/" + UNIRSE)),
      get(ref(db, "tiendas/" + PEDIDA + "/perfil")), get(ref(db, "tiendas/" + PEDIDA + "/miembros/" + u.uid))]);
    inv = a.val(); perfil = b.val(); ya = c.exists();
  } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  const nombre = nombreTienda(perfil, PEDIDA);
  if (ya) return irA(PEDIDA);
  if (!inv){
    $("unirseTxt").innerHTML = "Este enlace de invitación ya se usó o fue anulado. Pídele otro al dueño de <b>" + esc(nombre) + "</b>.";
    $("unirseSi").hidden = true;
    return;
  }
  $("unirseTxt").innerHTML = '<h2 class="h2p">Te invitaron a organizar en ' + esc(nombre) + "</h2>" +
    '<div class="muted">Vas a poder usar el timer, publicar emparejamientos y archivar resultados de esa tienda, ' +
    "con su diseño y sus puntos. Entras con esta cuenta" + (u.email ? " (" + esc(u.email) + ")" : "") + ".</div>";
  $("unirseSi").onclick = async () => {
    try {
      await update(ref(db), {
        ["tiendas/" + PEDIDA + "/miembros/" + u.uid]: { rol: "organizador", nombre: await miNombre(u), codigo: UNIRSE, desde: Date.now() },
        ["invitaciones/" + PEDIDA + "/" + UNIRSE]: null,
        ["organiza/" + u.uid + "/" + PEDIDA]: "organizador" });
      irA(PEDIDA);
    } catch(e){ $("unirseMsg").textContent = "No se pudo aceptar. Puede que el enlace ya se haya usado."; }
  };
}

let soyDueno = false;          // puede organizar ESTA tienda (el nombre es de cuando había un solo dueño)
let miRol = null;              // "dueno" | "organizador"
onAuthStateChanged(auth, async u => {
  $("loginCard").style.display = u || INVITADO ? "none" : "block";
  ["all", "elegirCard", "unirseCard"].forEach(id => $(id).style.display = "none");
  document.querySelectorAll(".herr").forEach(b => b.hidden = true);
  /* El invitado entra solo, con una sesión anónima de este navegador. */
  if (!u){ if (INVITADO) signInAnonymously(auth).catch(() => salaPerdida("No se pudo abrir la sala. Revisa la conexión y recarga.")); return; }
  if (INVITADO){ if (!(await entrarComoInvitado(u))) return; }
  else if (PERSONAL){ if (!(await entrarPersonal(u))) return; }
  else {
  /* Lo del sitio entero vive en su propia página, solo para quien administra. */
  soyAdmin(u).then(si => document.querySelectorAll(".herr").forEach(b => b.hidden = !si));

  if (UNIRSE && PEDIDA) return mostrarInvitacion(u);
  if (!PEDIDA || ELEGIR) return mostrarSelector(u);
  miRol = await rolEn(PEDIDA, u);
  if (!miRol){
    let existe = false;
    try { existe = (await get(ref(db, "salas/" + PEDIDA + "/owner"))).exists(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    return mostrarSelector(u, existe
      ? "No organizas «" + PEDIDA + "». Para entrar, pídele al dueño un enlace de invitación."
      : "La tienda «" + PEDIDA + "» no existe. Puedes pedirla abajo.");
  }
  if (SALA !== TIENDA){
    let de = null;
    try { de = (await get(ref(db, BASE + "/tienda"))).val(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    if (de !== TIENDA) return mostrarSelector(u, "Ese timer no existe, o lo eliminaron. Elige la tienda de nuevo.");
  }
  }
  $("all").style.display = "block";
  /* Mi nombre en la tienda, al día con mi cuenta (antes quedaba «Organizador»). */
  if (!SIN_TIENDA && (miRol === "dueno" || miRol === "organizador")) miNombre(u).then(n =>
    get(ref(db, "tiendas/" + PEDIDA + "/miembros/" + u.uid + "/nombre")).then(s => {
      if (s.exists() && s.val() !== n) return set(s.ref, n); })).catch(e => avisarError(e));

  // Oculto pestañas y timer hasta confirmar que eres el dueño de la sala,
  // para no mostrar por un instante controles que después se esconden.
  $("tabs").style.display = "none";
  $("panelT").style.display = "none";
  $("salaName").textContent = INVITADO ? "Sala de invitado" : PERSONAL ? "Mi timer" : TIENDA;

  /* Lo publicado de la tienda: estado, diseño e imágenes. Si no hay nada, es
     una tienda recién creada y la primera vez se publica todo. */
  let publicado = null, salaNueva = false;
  try { publicado = (await get(T)).val(); salaNueva = !publicado; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  soyDueno = true;
  if (!SIN_TIENDA){ escucharTienda(u); escucharTimers(); escucharRifas(); escucharChat(u); escucharBarajas(); }

  if (soyDueno){
    $("salaMsg").innerHTML = "";
    $("tabs").style.display = ""; $("panelT").style.display = "";
    if (!SIN_TIENDA) escucharEnlaces();
    escucharTorneoPagina();
    /* Si la huella guardada no coincide con lo que hay ahora, esta sesion se
       abrio sobre un borrador que nunca se confirmo: hay que avisarlo en vez
       de dejar al organizador creyendo que los jugadores ya lo ven. */
    let previa = null;
    try { previa = localStorage.getItem(LS("apariencia")); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    let borrador = !!previa && previa !== huellaApariencia();
    /* Sin borrador propio, el diseño sale de lo publicado y no de este equipo:
       otro organizador pudo cambiarlo, o es la primera vez que se abre la
       tienda acá y lo único que hay es el de fábrica. Antes se partía de lo
       local, y el primer Iniciar de un organizador nuevo les cambiaba a los
       jugadores el color y el tamaño del reloj por los de fábrica. */
    if (publicado && !borrador){ adoptarApariencia(publicado); borrador = alDiaColores(); }
    renderAll();
    // Solo la primera vez que se reclama la sala se publica todo (estado +
    // diseño + medios). En recargas normales no se publica nada al entrar:
    // con varios organizadores, el segundo que abría el panel le pisaba la
    // ronda al primero. Se adopta el reloj publicado.
    if (salaNueva) cleanAndPublish();
    else if (publicado && publicado.state) adoptar(publicado.state);
    else publishState();
    onValue(R_STATE, s => {
      const r = s.val();
      /* Por igualdad y no por «más nuevo»: los relojes de dos computadores no
         coinciden, y comparar horas de máquinas distintas ignoraba al otro. */
      if (r && r.updatedAt !== ultimaMia) adoptar(r);
    });
    if (borrador){
      /* El borrador local no coincide con lo ultimo que se publico desde este
         equipo. La version publicada no esta aca, asi que descartar no puede
         prometer volver a ella: se deja sin copia y el boton lo dice en vez de
         restaurar el mismo borrador y fingir que hizo algo. */
      aparienciaSucia = true;
      apUltima = null;
    } else {
      apUltima = copiaApariencia();
      guardarHuella();
    }
    pintarPendiente();
  }
});

/* ▌BLOQUE 13 · Varios timers por tienda ═════════════════════════════════════════
   Lista los timers de la tienda (principal, -t2…-t5), los muestra, crea uno nuevo copiando el
   diseño del timer 1 y guarda qué tablas de clasificación se ocultan. */
/* ------------------------------------------------------------
   Timers de la tienda. El 1 es la sala de la tienda; del 2 al MAX_TIMERS son
   <tienda>-tN (ver sala.js). Existe el que tiene salas/<id>/tienda. Las
   reglas ponen el tope y quién los crea: quien organiza la tienda.
   ------------------------------------------------------------ */
const HAY = { 1: true }, NOM = {};
/* Cada timer tiene su tabla de clasificación (clasificacion.js, timerDe). La
   tienda elige cuáles se ven en su perfil: config/tablas/<n> = false la esconde. */
let OCULTAS = {};
const nombreTimer = n => NOM[n] || "Timer " + n;
const pantallaDe = id => carpeta() + "timer-view.html?sala=" + id + conEmu();
function escucharTimers(){
  for (let n = 1; n <= MAX_TIMERS; n++){
    const id = salaDeTimer(TIENDA, n);
    onValue(ref(db, "salas/" + id + "/nombre"), s => { NOM[n] = s.val(); pintarTimers(); }, () => {});
    if (n > 1) onValue(ref(db, "salas/" + id + "/tienda"), s => {
      if (s.val() === TIENDA) HAY[n] = true; else delete HAY[n];
      pintarTimers(); }, () => {});
  }
  $("timerSel").onchange = e => e.target.value === "nuevo" ? crearTimer() : irA(salaDeTimer(TIENDA, +e.target.value));
  $("timerNuevo").onclick = crearTimer;
}
function pintarTimers(){
  const ns = Object.keys(HAY).map(Number).sort((a, b) => a - b), actual = numTimer(SALA);
  $("timerSel").innerHTML = ns.map(n => '<option value="' + n + '"' + (n === actual ? " selected" : "") + ">" +
      esc(nombreTimer(n)) + "</option>").join("") +
    (ns.length < MAX_TIMERS ? '<option value="nuevo">+ Crear otro timer</option>' : "");
  $("timersCuenta").textContent = ns.length + " de " + MAX_TIMERS;
  $("timerNuevo").disabled = ns.length >= MAX_TIMERS;
  $("timerNuevo").textContent = ns.length >= MAX_TIMERS ? "Llegaste al tope de " + MAX_TIMERS + " timers" : "Crear otro timer";
  $("timersLista").innerHTML = ns.map(n => {
    const id = salaDeTimer(TIENDA, n);
    return '<div class="miembro"><div class="txt"><b>' + esc(nombreTimer(n)) + (n === actual ? " · el que tienes abierto" : "") +
      '</b><small>Timer ' + n + ' · pantalla: <a href="' + esc(pantallaDe(id)) + '" target="_blank" rel="noopener">' + esc(id) + "</a></small></div>" +
      '<label class="chk" style="margin:0 6px 0 0;white-space:nowrap"><input type="checkbox" data-tabla="' + n + '"' +
        (OCULTAS[n] !== false ? " checked" : "") + "> Su tabla en el perfil</label>" +
      (n !== actual ? '<button class="small" data-abrir="' + n + '">Abrir</button>' : "") +
      '<button class="small sec" data-renombrar="' + n + '">Renombrar</button>' +
      (n > 1 ? '<button class="small sec" data-eliminar="' + n + '">Eliminar</button>' : "") + "</div>";
  }).join("");
  $("timersLista").querySelectorAll("[data-abrir]").forEach(b => b.onclick = () => irA(salaDeTimer(TIENDA, +b.dataset.abrir)));
  $("timersLista").querySelectorAll("[data-tabla]").forEach(c => c.onchange = () =>
    update(ref(db, BASE_T + "/config/tablas"), { [c.dataset.tabla]: c.checked ? null : false })
      .catch(() => { c.checked = !c.checked; $("timersMsg").textContent = "No se pudo guardar. Revisa la conexión."; }));
  pintarHist();
  $("timersLista").querySelectorAll("[data-renombrar]").forEach(b => b.onclick = async () => {
    const n = +b.dataset.renombrar, v = (prompt("Nombre del timer:", nombreTimer(n)) || "").trim().slice(0, 40);
    if (!v) return;
    try { await set(ref(db, "salas/" + salaDeTimer(TIENDA, n) + "/nombre"), v); }
    catch(e){ $("timersMsg").textContent = "No se pudo renombrar. Revisa la conexión."; }
  });
  $("timersLista").querySelectorAll("[data-eliminar]").forEach(b => b.onclick = async () => {
    const n = +b.dataset.eliminar;
    if (!confirm("¿Eliminar «" + nombreTimer(n) + "»? Se borran su reloj, sus mesas y su sorteo. Los torneos que archivaste quedan en la tienda.")) return;
    try { await remove(ref(db, "salas/" + salaDeTimer(TIENDA, n))); if (n === actual) irA(TIENDA); }
    catch(e){ $("timersMsg").textContent = "No se pudo eliminar. Revisa la conexión."; }
  });
}
/* Uno nuevo parte con el diseño del timer 1 (logo, fondo, colores), que es el
   de la tienda. Se escribe en dos pasos: las reglas del reloj miran a qué
   tienda pertenece el timer, y eso tiene que existir antes. */
async function crearTimer(){
  pintarTimers();
  const libre = Array.from({ length: MAX_TIMERS - 1 }, (_, i) => i + 2).find(n => !HAY[n]);
  if (!libre) return;
  const nombre = (prompt("Nombre del timer nuevo (por ejemplo «Mesa grande» o «Juvenil»):", "Timer " + libre) || "").trim().slice(0, 40);
  if (!nombre) return;
  const id = salaDeTimer(TIENDA, libre);
  $("timersMsg").textContent = "Creando…";
  try {
    await update(ref(db, "salas/" + id), { tienda: TIENDA, nombre });
    const t1 = (await get(ref(db, BASE_T + "/timer"))).val() || {};
    const diseno = {};
    if (t1.theme) diseno.theme = temaPublicable(t1.theme);
    if (t1.media) diseno.media = mediaPublicable(t1.media);
    if (t1.mediaVersion !== undefined) diseno.mediaVersion = t1.mediaVersion;
    if (Object.keys(diseno).length) await update(ref(db, "salas/" + id + "/timer"), diseno);
    irA(id);
  } catch(e){ $("timersMsg").textContent = "No se pudo crear. Revisa la conexión."; }
}

/* ▌BLOQUE 14 · La tienda: perfil, miembros y permisos ═══════════════════════════
   Escucha tiendas/<id> (perfil, miembros, verificada) y deja listo el panel según el rol: dueño,
   organizador o admin. */
/* ------------------------------------------------------------
   Pestaña Tienda: el perfil público y los organizadores
   ------------------------------------------------------------ */
function escucharTienda(u){
  const esDueno = miRol === "dueno" || miRol === "admin";
  $("verPerfil").href = "tienda.html?sala=" + TIENDA + conEmu();
  $("verDuplas").href = "duplas.html?sala=" + TIENDA + conEmu();
  ["pfNombre", "pfComuna", "pfDireccion", "pfHorario", "pfInstagram", "pfColor"].forEach(id => $(id).disabled = !esDueno);
  $("pfAcciones").hidden = !esDueno;
  $("pfSoloDueno").hidden = esDueno;
  $("invitarCaja").hidden = !esDueno;
  $("salirCaja").hidden = esDueno;

  const identidad = montarIdentidad({root:$("identidadTienda"),puedeEditar:esDueno,colorInput:$("pfColor")});
  let logoMarca=null;
  const pintarLogoMarca=()=>{if(logoMarca){const i=new Image();i.src=logoMarca;i.alt="Logo de la tienda";i.style.cssText="width:36px;height:36px;object-fit:contain";$("salaLogo").replaceChildren(i);}};
  onValue(ref(db,"fotos/"+TIENDA+"/logo"), snap => {logoMarca=snap.val();identidad.cargar(logoMarca);if(logoMarca)pintarLogoMarca();else $("salaLogo").innerHTML=logoT(TIENDA_P?.perfil,TIENDA,30);});
  let editando = false;
  ["pfNombre", "pfComuna", "pfDireccion", "pfHorario", "pfInstagram", "pfColor"].forEach(id =>
    $(id).addEventListener("input", () => editando = true));

  onValue(ref(db, "tiendas/" + TIENDA), s => {
    const t = s.val() || {}, p = t.perfil || {}, mm = t.miembros || {};
    TIENDA_P = t; pintarInsPanel(); aplicarMarca(document.documentElement,p.color);
    /* Una organización la representa una sola cuenta: no se invitan organizadores (el staff del día sí). */
    $("invitarCaja").hidden = !esDueno || p.tipo === "comunidad";
    $("orgUna").hidden = p.tipo !== "comunidad";
    $("salaName").textContent = nombreTienda(p, TIENDA);
    $("salaLogo").innerHTML = logoT(p, TIENDA, 30); pintarLogoMarca();
    $("salaRol").textContent = { dueno: "· dueño", organizador: "· organizador", admin: "· administrador" }[miRol];
    document.title = nombreTienda(p, TIENDA) + " — Panel";
    /* Lo que el dueño está escribiendo no se pisa con lo que llega. */
    if (!editando){
      $("pfNombre").value = p.nombre || nombreTienda(null, TIENDA);
      $("pfComuna").value = p.comuna || "";
      $("pfDireccion").value = p.direccion || "";
      $("pfHorario").value = p.horario || "";
      $("pfInstagram").value = p.instagram || "";
      $("pfColor").value = p.color || "#243B60";
    }
    /* Para verificarla: un mensaje al Instagram de ByePass (config.js); verificada = sale en el buscador de tiendas. */
    const igBP = '<a href="https://instagram.com/' + INSTAGRAM_BYEPASS + '" target="_blank" rel="noopener">@' + INSTAGRAM_BYEPASS + "</a>",
          comoVerificar = " <b>Para verificarla</b> y que aparezca en el buscador de tiendas, escríbenos un mensaje por Instagram a " + igBP + " contándonos cuál es tu tienda.";
    $("verifTxt").innerHTML = t.verificada
      ? '<span class="ok">Tienda verificada</span>: sale en el directorio de tiendas.'
      : t.verificada === false
      ? "No verificada: el timer y todo lo demás funciona igual, pero la tienda no sale en el directorio." + comoVerificar
      : "Pendiente de verificación: el timer y todo lo demás funciona igual, pero la tienda todavía no sale en el directorio." + comoVerificar;
    $("miembrosLista").innerHTML = Object.entries(mm)
      .sort(([, a], [, b]) => (a.rol === "dueno" ? -1 : 1) - (b.rol === "dueno" ? -1 : 1))
      .map(([uid, m]) => '<div class="miembro"><span class="logoT" style="--c:var(--sup-alta);color:var(--texto);width:34px;height:34px;font-size:var(--t2)">' +
        esc(iniciales(m.nombre)) + '</span><div class="txt"><b>' + esc(m.nombre) + (uid === u.uid ? " (tú)" : "") +
        "</b><small>" + (m.rol === "dueno" ? "Dueño" : "Organizador") + "</small></div>" +
        (esDueno && m.rol !== "dueno" ? '<button class="small sec" data-quitar="' + esc(uid) + '">Quitar</button>' : "") + "</div>").join("");
    $("miembrosLista").querySelectorAll("[data-quitar]").forEach(b => b.onclick = async () => {
      if (!confirm("¿Quitar a esta persona? Deja de poder organizar en esta tienda.")) return;
      /* Junto con su marca de organizador: sin ella deja de leer el chat entre tiendas (las reglas solo dejan
         al dueño borrarla si la persona ya no es miembro, por eso van en la misma escritura). */
      try { await update(ref(db), { ["tiendas/" + TIENDA + "/miembros/" + b.dataset.quitar]: null, ["organiza/" + b.dataset.quitar + "/" + TIENDA]: null }); }
      catch(e){ $("orgMsg").textContent = "No se pudo quitar. Revisa la conexión."; }
    });
  });

  $("pfGuardar").onclick = async () => {
    const insta = $("pfInstagram").value.trim().replace(/^@/, "");
    const nombre = $("pfNombre").value.trim().replace(/\s+/g, " ");
    if (nombre.length < 2) return $("pfMsg").textContent = "El nombre es obligatorio.";
    if (!/^[A-Za-z0-9._]*$/.test(insta)) return $("pfMsg").textContent = "El Instagram solo lleva letras, números, punto y guion bajo.";
    try {
      const perfil = { nombre, comuna:$("pfComuna").value.trim(), direccion:$("pfDireccion").value.trim(), horario:$("pfHorario").value.trim(), instagram:insta, color:$("pfColor").value.toUpperCase() };
      const rutas=Object.fromEntries(Object.entries(perfil).map(([k,v])=>[`tiendas/${TIENDA}/perfil/${k}`,v]));
      const cambiosMarca=identidad.cambios(TIENDA,BASE);
      await update(ref(db),{...rutas,...cambiosMarca});
      if(cambiosMarca[BASE+'/timer/theme/paleta']){
        st.paleta=cambiosMarca[BASE+'/timer/theme/paleta'];
        if(Object.hasOwn(cambiosMarca,BASE+'/timer/media/logo')) st.logo=cambiosMarca[BASE+'/timer/media/logo']||'';
        palPintarControles();palAplicar(false);saveLocal();
      }
      identidad.guardado();
      editando = false;
      $("pfMsg").innerHTML = '<span class="ok">Guardado.</span>';
    } catch(e){ $("pfMsg").textContent = e.message || "No se pudo guardar. Revisa la conexión."; }
  };

  if (esDueno){
    const enlace = cod => carpeta() + "admin.html?sala=" + TIENDA + "&unirse=" + cod + conEmu();
    onValue(ref(db, "invitaciones/" + TIENDA), s => {
      const inv = Object.entries(s.val() || {}).sort(([, a], [, b]) => b.creado - a.creado);
      $("invPend").innerHTML = inv.length ? '<div class="muted" style="margin-top:12px">Enlaces sin usar:</div>' + inv.map(([cod]) =>
        '<div class="invLink"><input readonly value="' + esc(enlace(cod)) + '" aria-label="Enlace de invitación">' +
        '<button class="small sec" data-copiar="' + esc(cod) + '">Copiar</button>' +
        '<button class="small sec" data-anular="' + esc(cod) + '">Anular</button></div>').join("") : "";
      $("invPend").querySelectorAll("[data-copiar]").forEach(b => b.onclick = () => {
        navigator.clipboard?.writeText(enlace(b.dataset.copiar)); b.textContent = "Copiado"; });
      $("invPend").querySelectorAll("[data-anular]").forEach(b => b.onclick = () =>
        remove(ref(db, "invitaciones/" + TIENDA + "/" + b.dataset.anular)).catch(e => avisarError(e)));
    });
    /* 12 letras de un alfabeto de 32 son 60 bits: no se adivina. Sin 0/o ni 1/l. */
    $("invitarBtn").onclick = async () => {
      const ABC = "abcdefghijkmnpqrstuvwxyz23456789";
      const cod = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => ABC[b % 32]).join("");
      try { await set(ref(db, "invitaciones/" + TIENDA + "/" + cod), { rol: "organizador", creado: Date.now(), por: await miNombre(u) }); }
      catch(e){ $("orgMsg").textContent = "No se pudo crear la invitación. Revisa la conexión."; }
    };
  } else {
    $("salirTienda").onclick = async () => {
      if (!confirm("¿Dejar de organizar esta tienda? Para volver vas a necesitar otra invitación.")) return;
      try {
        await update(ref(db), { ["tiendas/" + TIENDA + "/miembros/" + u.uid]: null, ["organiza/" + u.uid + "/" + TIENDA]: null });
        irA(null, "elegir");
      } catch(e){ $("orgMsg").textContent = "No se pudo. Revisa la conexión."; }
    };
  }
}

/* ▌BLOQUE 15 · Insignias de la tienda ═══════════════════════════════════════════
   Panel de insignias automáticas y de evento: elegir ícono, nombre y fecha, elegir jugadores
   ganadores (torneo archivado) y guardarlas en tiendas/<id>/insignias. */
/* ------------------------------------------------------------
   Pestaña Tienda: las insignias de la tienda
   ------------------------------------------------------------
   Las automáticas se prenden o apagan (tiendas/<id>/insignias/auto). Las de
   evento se crean para la fecha de un torneo y se entregan solas: el muro de
   cada jugador las calcula con el historial, así que no hay nada que repartir
   a mano. Solo el dueño las toca; las reglas lo aseguran.
   ------------------------------------------------------------ */
let TIENDA_P = null, HIST_P = {}, IE_ICONO = "estrella";
const puedeIns = () => miRol === "dueno" || miRol === "admin";
const estiloIns = () => {
  const p = (TIENDA_P && TIENDA_P.perfil) || {};
  return { color: p.color || COLOR_TIENDA, sigla: iniciales(nombreTienda(p, TIENDA)), nombre: nombreTienda(p, TIENDA) };
};
function pintarInsPanel(){
  if (!TIENDA_P) return;
  const { color, sigla } = estiloIns(), ins = TIENDA_P.insignias || {}, auto = ins.auto || {};
  $("insAuto").innerHTML = AUTO.map(d => '<label class="insFila">' + parche(d.ico, color, sigla, { s: 40 }) +
    '<span class="txt"><b>' + esc(d.nombre) + "</b><small>" + esc(d.niveles.length > 1
      ? "Bronce " + d.niveles[0] + " fechas · plata " + d.niveles[1] + " · oro " + d.niveles[2] : d.como) + "</small></span>" +
    '<input type="checkbox" role="switch" class="sw" data-auto="' + d.id + '" aria-label="' + esc(d.nombre) + '"' +
    (auto[d.id] !== false ? " checked" : "") + (puedeIns() ? "" : " disabled") + "></label>").join("");
  $("insAuto").querySelectorAll("[data-auto]").forEach(c => c.onchange = async () => {
    try { await set(ref(db, "tiendas/" + TIENDA + "/insignias/auto/" + c.dataset.auto), c.checked); }
    catch(e){ c.checked = !c.checked; $("ieMsg").textContent = "No se pudo guardar. Revisa la conexión."; }
  });
  const evs = Object.entries(ins.eventos || {}).sort((a, b) => (b[1].fecha || "").localeCompare(a[1].fecha || ""));
  $("insEventos").innerHTML = evs.length ? evs.map(([id, e]) => {
    const r = repartoEvento(e, HIST_P);
    const estado = r.estado === "entregada" ? "Entregada a " + r.ganadores.length : r.estado === "programada" ? "Programada" : "Sin torneo ese día";
    const quien = e.modo === "top" ? "Top " + e.top : e.modo === "elegidos" ? Object.values(e.elegidos || {}).length + " elegidos"
                : "Todos los que jueguen";
    return '<div class="insFila">' + parche(e.icono, color, sigla, { s: 40, evento: true }) + '<span class="txt"><b>' +
      esc(e.nombre) + "</b><small>" + esc(fechaLarga(e.fecha) + " · " + quien) + '</small></span><span class="chipIns">' +
      esc(estado) + "</span>" + (puedeIns() ? '<button class="small sec" data-borrar-ev="' + esc(id) + '">Borrar</button>' : "") + "</div>";
  }).join("") : '<div class="muted" style="margin-top:8px">Todavía no creas ninguna.</div>';
  $("insEventos").querySelectorAll("[data-borrar-ev]").forEach(b => b.onclick = async () => {
    if (!confirm("¿Borrar esta insignia? Si ya se entregó, los jugadores la pierden.")) return;
    try { await remove(ref(db, "tiendas/" + TIENDA + "/insignias/eventos/" + b.dataset.borrarEv)); }
    catch(e){ $("ieMsg").textContent = "No se pudo borrar. Revisa la conexión."; }
  });
  $("insCrear").hidden = !puedeIns();
  pintarIconosIns(); pintarPreviaIns(); pintarElegidos();
}
function pintarIconosIns(){
  $("ieIconos").innerHTML = ICONOS_EVENTO.map(k => '<button type="button" class="ico' + (k === IE_ICONO ? " on" : "") +
    '" data-ico="' + k + '" aria-pressed="' + (k === IE_ICONO) + '" aria-label="' + k + '">' + ICONOS[k] + "</button>").join("");
  $("ieIconos").querySelectorAll("[data-ico]").forEach(b => b.onclick = () => { IE_ICONO = b.dataset.ico; pintarIconosIns(); pintarPreviaIns(); });
}
function pintarPreviaIns(){
  const { color, sigla, nombre } = estiloIns();
  $("iePrev").innerHTML = parche(IE_ICONO, color, sigla, { s: 96, evento: true }) +
    "<b>" + esc($("ieNombre").value.trim() || "Nombre de la insignia") + "</b><small>" + esc(nombre) + " · evento</small>" +
    "<small>Así la verán los jugadores</small>";
}
/* Elegir jugadores solo se puede con el torneo ya archivado: antes no hay lista. */
function pintarElegidos(){
  const f = $("ieFecha").value, torneos = Object.values(HIST_P).filter(t => t.fecha === f);
  const radio = $("ieModoElegidos");
  radio.disabled = !torneos.length;
  if (!torneos.length && radio.checked) document.querySelector('input[name="ieModo"][value="todos"]').checked = true;
  if (!radio.checked){
    $("ieElegidos").className = "muted";
    $("ieElegidos").textContent = f && !torneos.length ? "Para elegir jugadores, primero archiva el torneo de esa fecha." : "";
    return;
  }
  $("ieElegidos").className = "elegidos";
  $("ieElegidos").innerHTML = torneos.map(t => Object.values(t.standings || {}).map(s =>
    '<label><input type="checkbox" value="' + esc(claveFila(s)) + '"> ' + s.place + "º " + esc(s.name) + "</label>").join("")).join("");
}
$("ieNombre").oninput = pintarPreviaIns;
$("ieFecha").onchange = pintarElegidos;
document.querySelectorAll('input[name="ieModo"]').forEach(r => r.onchange = pintarElegidos);
$("ieCrear").onclick = async () => {
  const msg = t => $("ieMsg").textContent = t;
  const nombre = $("ieNombre").value.trim().replace(/\s+/g, " "), fecha = $("ieFecha").value;
  const modo = document.querySelector('input[name="ieModo"]:checked').value;
  if (nombre.length < 2) return msg("Ponle nombre a la insignia.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return msg("Elige la fecha del torneo.");
  const ev = { nombre, icono: IE_ICONO, fecha, modo, creada: Date.now() };
  if (modo === "top"){
    const n = parseInt($("ieTop").value, 10);
    if (!(n >= 1 && n <= 64)) return msg("El top va de 1 a 64.");
    ev.top = n;
  }
  if (modo === "elegidos"){
    ev.elegidos = [...$("ieElegidos").querySelectorAll("input:checked")].map(c => c.value);
    if (!ev.elegidos.length) return msg("Marca al menos un jugador.");
  }
  try { await push(ref(db, "tiendas/" + TIENDA + "/insignias/eventos"), ev); $("ieNombre").value = ""; pintarPreviaIns(); msg("Creada ✓"); }
  catch(e){ msg("No se pudo crear. Revisa la conexión."); }
};

/* ▌BLOQUE 16 · Cambio de pestaña ════════════════════════════════════════════════
   Muestra la pestaña pedida y carga lo que necesita la primera vez (calendario, estadísticas,
   etc.). */
/* Una entrada por pestaña: agregar una más es agregar una línea acá y el
   botón en el HTML, no seis toggles repartidos. */
const PESTANAS = { t:"panelT", p:"panelP", s:"panelS", c:"panelC", o:"panelO", e:"panelE", m:"panelM" };
function switchTab(t){
  for (const [k, panel] of Object.entries(PESTANAS)){
    $(panel).classList.toggle("hide", k !== t);
    $("tab" + k.toUpperCase()).classList.toggle("on", k === t);
  }
  $("franja").hidden = t === "t";
  if (t === "t") escalar();
  if (t === "s") pintarRuleta();
  if (t === "c") renderAgenda();
  if (t === "e") pintarEstTienda();
  if (t === "o"){ pintarWidget(); fiAbrir(); }
  if (t === "m") abrirChat();
}
Object.keys(PESTANAS).forEach(k => $("tab" + k.toUpperCase()).onclick = () => switchTab(k));

/* ▌BLOQUE 17 · Estado del timer ═════════════════════════════════════════════════
   El objeto st con todo lo del reloj y su diseño (vistas computador/celular, colores, cajas de
   imagen, presets). Lee el respaldo local y adapta los colores viejos. */
/* =========================================================
   3. Estado del timer
   ========================================================= */
const PX = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const SIZES = { desktop:{w:1180,h:660}, mobile:{w:620,h:1100} };

function nuevaVista(){
  return { bgType:"color", bgColor1:"#1B2C49", bgColor2:"#121E30", bgDir:"to right",
           bgImage:"", bgBrightness:100, bgOpacity:100, boxes:[], nextId:1 };
}

let st = {
  presetMin:32, customPresets:[], resetSec:32*60, remaining:32*60, paused:true, endTime:null,
  view:"desktop", logo:"", timerColor:"#F8F7F2", negativeColor:"#FF7A6B", timerSize:150,
  alarmData:"", alarmName:"",
  /* Va en el estado y no en una clave aparte: asi viaja sola dentro de theme,
     que ya se publica y ya se suscribe. Es por sala, o sea por juez. */
  paleta:{ accion:PAL_DEF.accion, base:PAL_DEF.base, manual:{} },
  desktop:nuevaVista(), mobile:nuevaVista()
};
let alarmURL = "", alarmFired = false, audioCtx = null, escala = 1;

try {
  const g = JSON.parse(localStorage.getItem(LS("control")) || "{}");
  Object.assign(st, g);
  st.desktop  = Object.assign(nuevaVista(), g.desktop || {});
  st.mobile   = Object.assign(nuevaVista(), g.mobile  || {});
  /* Los colores del lienzo que eran los de fábrica hasta el 25-09 pasan a los
     nuevos. Queda como cambio sin publicar, y al publicar llega a la sala. */
  alDiaColores();
  st.resetSec = g.resetSec || (st.presetMin*60);

  /* Aquí estaba el bug del timer paralizado: al recargar el panel se forzaba
     el reloj a pausa y ese estado se publicaba enseguida, así que la ronda que
     iba corriendo se congelaba en el celular de todos. Ahora, si la hora de
     término todavía es de esta ronda, la cuenta se retoma donde iba. */
  const RONDA_VIEJA = 2*60*60*1000;               // 2 h: eso ya no es la ronda de hoy
  if (!g.paused && g.endTime && Date.now() - g.endTime < RONDA_VIEJA){
    st.endTime   = g.endTime;
    st.paused    = false;
    st.remaining = Math.round((g.endTime - Date.now())/1000);
    alarmFired   = st.remaining <= 0;
  } else {
    st.paused    = true;
    st.endTime   = null;
    st.remaining = g.paused === false ? st.resetSec : (g.remaining ?? st.resetSec);
  }
} catch(e){ console.warn("No se pudo completar una operación opcional", e); }

const V = () => st[st.view];

/* Pasa los colores de fábrica viejos a los nuevos. Dice si cambió algo. */
function alDiaColores(){
  let cambio = false;
  const f = (o, k) => { const n = alDia(o[k]); if (n !== o[k]){ o[k] = n; cambio = true; } };
  ["timerColor", "negativeColor"].forEach(k => f(st, k));
  [st.desktop, st.mobile].forEach(v => { f(v, "bgColor1"); f(v, "bgColor2"); });
  return cambio;
}

/* El diseño tal como lo ven los jugadores: el nodo timer publicado (estado,
   theme y media) de vuelta al formato del panel. Lo que falta queda como está. */
function adoptarApariencia(t){
  const s = t.state || {}, th = t.theme || {}, md = t.media || {};
  const def = (o, k, v) => { if (v !== undefined && v !== null) o[k] = v; };
  ["timerColor", "negativeColor", "timerSize"].forEach(k => def(st, k, s[k]));
  if (th.paleta) st.paleta = Object.assign({ manual: {} }, th.paleta);
  def(st, "logo", md.logo);
  ["desktop", "mobile"].forEach(k => {
    const v = th[k], m = md[k] || {};
    if (!v) return;
    ["bgType", "bgColor1", "bgColor2", "bgDir", "bgBrightness", "bgOpacity"].forEach(c => def(st[k], c, v[c]));
    st[k].bgImage = m.bgImage || "";
    const src = Object.fromEntries((m.boxes || []).map(b => [b.id, b.src]));
    st[k].boxes = (v.boxes || []).map(b => ({ ...b, flip: !!b.flip, src: src[b.id] || "" }));
    st[k].nextId = Math.max(0, ...st[k].boxes.map(b => b.id)) + 1;
  });
  apPub = { timerColor: st.timerColor, negativeColor: st.negativeColor, timerSize: st.timerSize };
  saveLocal();
  palPintarControles(); palAplicar(false);
}

/* ▌BLOQUE 18 · Publicación a Firebase ═══════════════════════════════════════════
   Escribe el reloj (timer/state: endTime, remaining, paused, updatedAt) apenas cambia, y la
   apariencia (timer/theme y timer/media) solo al confirmar «Publicar». Si hay otro organizador,
   adopta lo publicado. */
/* =========================================================
   4. Publicación a Firebase
   El estado del reloj viaja SOLO (unos 100 bytes) para que iniciar/pausar
   llegue al instante. La apariencia va en dos paquetes aparte:
     - "theme" = disposición (colores, posiciones, tamaños). Pesa bytes.
     - "media" = las imágenes. Pesa cientos de KB y casi nunca cambia.
   Mover una cajita o tocar el brillo reenvía solo lo liviano.
   ========================================================= */
const R_STATE = ref(db, BASE + "/timer/state");
const R_THEME = ref(db, BASE + "/timer/theme");

/* ------------------------------------------------------------
   Apariencia con confirmacion
   ------------------------------------------------------------
   El tiempo tiene que llegar al toque: si el organizador aprieta Iniciar, los
   jugadores lo ven ya. Todo lo demas -colores, fondo, imagenes, paleta, tamano
   del reloj- espera a que se confirme, para que nadie vea la pantalla parpadear
   mientras se prueba un color en medio de una ronda.

   La trampa esta en que tres campos de APARIENCIA viajan dentro del paquete de
   TIEMPO: timerColor, negativeColor y timerSize. Si snapState() los leyera de
   st, se colarian en la primera publicacion de tiempo y la confirmacion seria
   de mentira. Por eso existe apPub: la apariencia tal como esta publicada. */
let apPub = { timerColor: st.timerColor, negativeColor: st.negativeColor,
              timerSize: st.timerSize };
let aparienciaSucia = false;
let mediaSucia = false;

/* La hora de la última escritura de ESTE panel: así reconoce sus propias
   publicaciones cuando vuelven desde Firebase y no las aplica dos veces. */
let ultimaMia = 0;
function snapState(){
  ultimaMia = Math.round(now());   // hora del SERVIDOR (como endTime), no la del PC: la tele se calibra con esto
  return { endTime: st.paused ? null : st.endTime, paused: st.paused,
           remaining: st.remaining, timerColor: apPub.timerColor,
           negativeColor: apPub.negativeColor, timerSize: apPub.timerSize,
           updatedAt: ultimaMia };
}

/* Con varios organizadores, lo publicado manda: otro puede tener la ronda
   corriendo desde su computador. Este panel adopta ese reloj en vez de
   publicar el suyo encima. */
function adoptar(r){
  /* Lo que viaja con el reloj es la apariencia publicada: si otro la cambió,
     el próximo Iniciar de este panel no la devuelve atrás. */
  if (r.timerColor) apPub = { timerColor: r.timerColor, negativeColor: r.negativeColor, timerSize: r.timerSize };
  st.paused    = !!r.paused || !r.endTime;
  st.endTime   = st.paused ? null : r.endTime;
  st.remaining = st.paused ? (r.remaining ?? st.resetSec) : Math.round((r.endTime - now()) / 1000);
  alarmFired   = !st.paused && st.remaining <= 0;
  saveLocal(); renderClock();
}

/* Huella de lo publicado, para saber al recargar si quedaron cambios sin
   confirmar de la sesion anterior. Se calcula con el mismo codigo de los dos
   lados, asi que no hay riesgo de falsos positivos por orden de claves. */
function huellaApariencia(){
  return JSON.stringify(snapTheme()).replace(/"updatedAt":\d+,?/, "")
       + "|" + apPub.timerColor + apPub.negativeColor + apPub.timerSize;
}
function guardarHuella(){
  try { localStorage.setItem(LS("apariencia"), huellaApariencia()); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
}

/* Copia de la apariencia publicada, para poder descartar. Se saca solo al
   publicar y no en cada edicion: aca adentro van las imagenes en base64. */
let apUltima = null;
const CAMPOS_AP = ["logo","timerColor","negativeColor","timerSize","paleta","desktop","mobile"];
function copiaApariencia(){
  const o = {};
  CAMPOS_AP.forEach(k => o[k] = st[k]);
  return JSON.parse(JSON.stringify(o));
}

/* Lo que antes era publishTheme/publishMedia: ahora solo anota que hay algo
   pendiente. Guarda local igual, para que una recarga no pierda el borrador. */
function cambioApariencia(tocaMedia){
  if (tocaMedia) mediaSucia = true;
  aparienciaSucia = true;
  saveLocal();
  pintarPendiente();
}

function pintarPendiente(){
  const bar = $("pendiente");
  if (!bar) return;
  bar.hidden = !aparienciaSucia;
  if (aparienciaSucia){
    $("pendienteTxt").textContent = mediaSucia
      ? "Hay cambios de diseño sin publicar, incluidas imágenes."
      : "Hay cambios de diseño sin publicar.";
  }
}

async function publicarApariencia(){
  const b = $("btnPublicar");
  if (b){ b.disabled = true; b.textContent = "Publicando…"; }
  try {
    apPub = { timerColor: st.timerColor, negativeColor: st.negativeColor,
              timerSize: st.timerSize };
    await set(R_THEME, snapTheme());
    if (mediaSucia){
      await set(ref(db, BASE + "/timer/media"), snapMedia());
      await set(ref(db, BASE + "/timer/mediaVersion"), Date.now());
      mediaSucia = false;
    }
    /* Recien ahora los tres campos de apariencia que viven en state pueden
       viajar: apPub ya quedo al dia. */
    await set(R_STATE, snapState());
    apUltima = copiaApariencia();
    aparienciaSucia = false;
    guardarHuella();
    $("pendienteAviso").textContent = "Publicado ✓";
    setTimeout(() => { const a = $("pendienteAviso"); if (a) a.textContent = ""; }, 2500);
  } catch(e){
    $("pendienteAviso").textContent = "No se pudo publicar. Revisa la conexión e intenta de nuevo.";
  }
  if (b){ b.disabled = false; b.textContent = "Publicar a los jugadores"; }
  pintarPendiente();
}

function descartarApariencia(){
  if (!apUltima){
    $("pendienteAviso").textContent = "No hay una versión publicada en este equipo para volver.";
    return;
  }
  if (!confirm("¿Descartar los cambios de diseño y volver a lo que ven los jugadores?")) return;
  Object.assign(st, JSON.parse(JSON.stringify(apUltima)));
  aparienciaSucia = false; mediaSucia = false;
  saveLocal(); guardarHuella();
  pintarFondo(); renderImgs(); renderClock(); refrescarAjustes(); renderPresets();
  palPintarControles(); palAplicar(false);
  pintarPendiente();
  $("pendienteAviso").textContent = "Descartado.";
  setTimeout(() => { const a = $("pendienteAviso"); if (a) a.textContent = ""; }, 2500);
}
function vistaLimpia(v){
  return { bgType:v.bgType, bgColor1:v.bgColor1, bgColor2:v.bgColor2, bgDir:v.bgDir,
           hasBg: !!v.bgImage, bgBrightness:+v.bgBrightness, bgOpacity:+v.bgOpacity,
           boxes:(v.boxes||[]).filter(b => b.src)
                   .map(b => ({ id:b.id, x:b.x, y:b.y, w:b.w, h:b.h, flip:!!b.flip })) };
}
function vistaMedia(v){
  return { bgImage: v.bgImage||"",
           boxes:(v.boxes||[]).filter(b => b.src).map(b => ({ id:b.id, src:b.src })) };
}
/* Lo que se publica pasa por temaPublicable / mediaPublicable: solo los campos que aceptan las reglas,
   hasta MAX_CAJAS cajas por vista y, en la sala de invitado, sin imágenes (las reglas las rechazan ahí).
   Así un diseño guardado por un panel viejo, con otros campos, se sigue pudiendo publicar. */
const MAX_CAJAS = 20;
const CAMPOS_VISTA = ["bgType", "bgColor1", "bgColor2", "bgDir", "hasBg", "bgBrightness", "bgOpacity"];
function temaPublicable(th){
  const vista = v => v && Object.assign(Object.fromEntries(CAMPOS_VISTA.filter(k => v[k] !== undefined && !Number.isNaN(v[k])).map(k => [k, v[k]])),
    { boxes: (v.boxes || []).slice(0, MAX_CAJAS).map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, flip: !!b.flip })) });
  const p = th.paleta, manual = p && p.manual ? Object.fromEntries(Object.entries(p.manual).filter(([k]) => PAL_TOKENS.includes(k))) : {};
  return { desktop: vista(th.desktop), mobile: vista(th.mobile), ...(p ? { paleta: { accion: p.accion, base: p.base, manual } } : {}),
           updatedAt: th.updatedAt || Date.now() };
}
function mediaPublicable(m){
  const vista = v => ({ bgImage: INVITADO ? "" : (v && v.bgImage) || "",
                        boxes: INVITADO ? [] : ((v && v.boxes) || []).slice(0, MAX_CAJAS).map(b => ({ id: b.id, src: b.src })) });
  return { logo: INVITADO ? "" : (m && m.logo) || "", desktop: vista(m && m.desktop), mobile: vista(m && m.mobile) };
}
function snapTheme(){
  return temaPublicable({ desktop: vistaLimpia(st.desktop), mobile: vistaLimpia(st.mobile), paleta: st.paleta, updatedAt: Date.now() });
}
function snapMedia(){
  return mediaPublicable({ logo: st.logo, desktop: vistaMedia(st.desktop), mobile: vistaMedia(st.mobile) });
}

let backupWarned = false;
function saveLocal(){
  try { localStorage.setItem(LS("control"), JSON.stringify(st)); }
  catch(e){
    if (!backupWarned){
      backupWarned = true;
      alert("Aviso: no se pudo guardar el respaldo local (memoria del navegador llena). El timer sigue funcionando en línea, pero no sobrevivirá a una recarga sin señal.");
    }
  }
}

async function publishState(){
  saveLocal();
  const t0 = performance.now();
  try {
    await set(R_STATE, snapState());
    $("syncMsg").innerHTML = '<span class="ok">Sincronizado &#10003; ('+Math.round(performance.now()-t0)+' ms)</span>';
  } catch(e){
    $("syncMsg").innerHTML = '<span class="err">Sin publicar: '+(e.code||e.message)+'</span>';
  }
}

/* El freno de los deslizadores ya no hace falta acá: arrastrar el color o el
   tamaño no escribe a Firebase, solo marca la apariencia como pendiente. Las
   decenas de eventos por gesto mueren en memoria y sale una sola escritura al
   confirmar. Iniciar y pausar siguen yendo derecho, que es lo que tiene que
   llegar ya. */





async function cleanAndPublish(){
  try { await set(T, { state: snapState(), theme: snapTheme(),
                       media: snapMedia(), mediaVersion: Date.now() }); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
}

/* ▌BLOQUE 19 · Reloj ════════════════════════════════════════════════════════════
   Iniciar, pausar, reiniciar, editar el tiempo a mano, presets y tiempo extra por mesa
   (timer/extras). renderClock dibuja el reloj cada segundo. */
/* =========================================================
   5. Reloj
   ========================================================= */
const currentSec = () => st.paused ? Math.round(st.remaining) : Math.round((st.endTime - now())/1000);
function fmt(sec){
  const n = sec < 0, a = Math.abs(sec);
  return (n?"-":"") + String(Math.floor(a/60)).padStart(2,"0") + ":" + String(a%60).padStart(2,"0");
}

function startPause(){
  ensureAudio();
  if (st.paused){ st.endTime = now() + st.remaining*1000; st.paused = false; alarmFired = false;
    if (typeof LLAMADA === "number") remove(R_LLAMADA).catch(e => avisarError(e)); }   // empezó la ronda: la llamada terminó
  else { st.remaining = currentSec(); st.endTime = null; st.paused = true; }
  publishState(); renderClock();
}
function reset(){
  st.paused = true; st.remaining = st.resetSec; st.endTime = null; alarmFired = false;
  publishState(); renderClock();
  if (Object.keys(EXTRAS).length) remove(R_EXTRAS).catch(e => avisarError(e));   // el tiempo extra era de la ronda que terminó
}

/* Tiempo extra por mesa: minutos que se suman solo a una mesa (una consulta
   larga al juez). Vive en timer/extras/<mesa> = minutos; timer-view lo muestra
   debajo del reloj. Sumar dos veces a la misma mesa acumula, hasta 60. */
const R_EXTRAS = ref(db, BASE + "/timer/extras");
let EXTRAS = {};
onValue(R_EXTRAS, s => { EXTRAS = s.val() || {}; pintarExtras(); }, () => {});
function pintarExtras(){
  $("exLista").innerHTML = Object.keys(EXTRAS).sort((a, b) => a - b).map(m =>
    '<span class="exChip">Mesa ' + esc(m) + " · +" + EXTRAS[m] + ' min<button class="sec" data-m="' + esc(m) +
    '" aria-label="Quitar el tiempo extra de la mesa ' + esc(m) + '" title="Quitar">×</button></span>').join("");
  $("exLista").querySelectorAll("button").forEach(b => b.onclick = () => remove(ref(db, BASE + "/timer/extras/" + b.dataset.m)).catch(e => avisarError(e)));
}
$("exAgregar").onclick = () => {
  const m = parseInt($("exMesa").value, 10);
  if (!(m >= 1 && m <= 999)) return $("exMesa").focus();
  set(ref(db, BASE + "/timer/extras/" + m), Math.min(60, (EXTRAS[m] || 0) + +$("exMin").value))
    .then(() => { $("exMesa").value = ""; }, e => { $("syncMsg").innerHTML = '<span class="err">No se pudo sumar: ' + esc(e.code || e.message) + "</span>"; });
};
$("exMesa").onkeydown = e => { if (e.key === "Enter") $("exAgregar").click(); };
function setPreset(m){ st.presetMin = m; st.resetSec = m*60; reset(); renderPresets(); }

$("toggleBtn").onclick = startPause;
$("fToggle").onclick = startPause;
$("fExtra").onclick = () => { switchTab("t"); modoTimer("vivo"); $("exMesa").focus(); };
$("resetBtn").onclick = () => {
  if (!st.paused && !confirm("El cronómetro está corriendo. ¿Reiniciarlo de todas formas?")) return;
  reset();
};
$("addPreset").onclick = () => {
  const v = parseInt($("newPreset").value, 10);
  if (!v || v <= 0 || [32,53,...st.customPresets].includes(v)) return;
  st.customPresets.push(v); $("newPreset").value = ""; renderPresets(); saveLocal();
};

/* Editar el tiempo a mano tocando el reloj. Se edita sobre el que se está
   mirando: el de la consola, o el del lienzo si se proyecta en pantalla
   completa desde este equipo. */
function editarReloj(){
  const full = document.fullscreenElement === $("canvas");
  if (!full && $("timerLayout").classList.contains("diseno")) modoTimer("vivo");
  const host = full ? $("clock") : $("pClock"), e = $("clockEdit");
  host.after(e);
  e.style.fontSize = getComputedStyle(host).fontSize;
  host.style.display = "none"; e.style.display = "block";
  e.value = fmt(currentSec()).replace("-",""); e.focus(); e.select();
}
function cerrarEdicion(){ $("clockEdit").style.display = "none"; $("clock").style.display = $("pClock").style.display = ""; }
$("clock").onclick = editarReloj;
$("pClock").onclick = editarReloj;
$("pClock").onkeydown = e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); editarReloj(); } };
function commitEdit(){
  const raw = ($("clockEdit").value || "").trim();
  let secs;
  if (raw.includes(":")){ const [m,s] = raw.split(":"); secs = (parseInt(m,10)||0)*60 + (parseInt(s,10)||0); }
  else { const m = parseFloat(raw); secs = isNaN(m) ? currentSec() : Math.round(m*60); }
  st.remaining = Math.max(0, secs);
  st.resetSec  = st.remaining;                    // "Reiniciar" vuelve exactamente a esto
  st.presetMin = st.remaining % 60 === 0 ? st.remaining/60 : null;
  st.paused = true; st.endTime = null; alarmFired = false;
  cerrarEdicion();
  publishState(); renderPresets(); renderClock();
}
function cancelEdit(){ cerrarEdicion(); }
$("clockEdit").onkeydown = e => { if (e.key==="Enter") commitEdit(); if (e.key==="Escape") cancelEdit(); };
// Un clic afuera del campo (perder el foco) cancela en vez de aplicar: así un
// clic accidental en el reloj no pausa ni retrocede el tiempo para todos.
$("clockEdit").onblur = cancelEdit;

let ultimoSeg = null;
function renderClock(){
  const s = currentSec();
  $("clock").textContent = fmt(s);
  $("clock").style.fontSize = st.timerSize+"px";
  $("clock").style.color = s < 0 ? st.negativeColor : st.timerColor;
  // Los cuatro estados tienen que leerse a 3 m sin leer ninguna palabra:
  // apagado = en pausa, crema = corriendo, amarillo = últimos 10 s, rosa =
  // tiempo negativo. El amarillo no repite el rosa del negativo a propósito.
  const porVencer = !st.paused && s <= 10 && s >= 0;
  $("clock").classList.toggle("pulsing", porVencer);
  $("clock").classList.toggle("porvencer", porVencer);
  $("clock").classList.toggle("pausado", st.paused);
  $("toggleBtn").textContent = st.paused ? "Iniciar" : "Pausar";
  /* La consola y la franja de las otras pestañas muestran el mismo reloj, con
     los colores del panel y no los del lienzo, que son para fondo oscuro. */
  ["pClock", "fClock"].forEach(id => {
    const c = $(id); c.textContent = fmt(s);
    c.classList.toggle("pausado", st.paused); c.classList.toggle("porvencer", porVencer);
    c.classList.toggle("pulsing", porVencer); c.classList.toggle("negativo", s < 0);
  });
  $("fToggle").textContent = $("toggleBtn").textContent;
  if (!st.paused){
    // "s <= 0" y no "s === 0": si el navegador frena el intervalo (pestaña de
    // fondo, equipo cargado) el cero puede pasar de largo y la alarma no sonaría.
    if (s <= 0 && !alarmFired){ alarmFired = true; playAlarm(); }
    else if (s > 0 && s <= 10 && s !== ultimoSeg){ ensureAudio(); beep(660,.12); }
    ultimoSeg = s;
  }
}
/* El latido viene de un Worker (reloj-worker.js) y no de un setInterval de la página: con la
   pestaña oculta el navegador frena los temporizadores de la página (uno por segundo y, a los
   5 minutos, uno por minuto) y la alarma del cero sonaba tarde. Un Worker sigue latiendo cada
   250 ms. Si el navegador no lo deja, vuelve al setInterval de siempre. */
let latidoPagina = null;
const latidoDePagina = () => { if (!latidoPagina) latidoPagina = setInterval(() => { try { renderClock(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); } }, 250); };
try {
  const w = new Worker("reloj-worker.js?v=ddc93b3d1b26");
  w.onmessage = () => { try { renderClock(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); } };
  w.onerror = latidoDePagina;
} catch(e){ latidoDePagina(); }
// Al volver a la pestaña se redibuja de inmediato, sin esperar el intervalo
["visibilitychange","pageshow","focus"].forEach(ev =>
  window.addEventListener(ev, () => { try { renderClock(); } catch(e){ console.warn("No se pudo completar una operación opcional", e); } }));

/* ▌BLOQUE 20 · Sonido ═══════════════════════════════════════════════════════════
   La alarma al llegar a cero: sonido subido por la tienda o tres pitidos. */
/* =========================================================
   6. Sonido
   ========================================================= */
function ensureAudio(){
  if (!audioCtx){ const C = window.AudioContext || window.webkitAudioContext; if (C) audioCtx = new C(); }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function loadAlarm(dataUrl){ alarmURL = dataUrl || ""; }
function playAlarm(){
  if (alarmURL){ try { const a = new Audio(alarmURL); a.play().catch(() => tripleBeep()); return; } catch(e){ console.warn("No se pudo completar una operación opcional", e); } }
  tripleBeep();
}
function tripleBeep(){ ensureAudio(); beep(880,.35); setTimeout(()=>beep(880,.35),420); setTimeout(()=>beep(880,.5),840); }
function beep(f,d){ try{
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.frequency.value = f; o.type = "sine";
  g.gain.setValueAtTime(.0001, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.25, audioCtx.currentTime+.02);
  g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime+d);
  o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+d+.02);
}catch(e){ console.warn("No se pudo completar una operación opcional", e); } }

$("fAlarm").onchange = e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    st.alarmData = ev.target.result; st.alarmName = f.name; loadAlarm(st.alarmData);
    try { localStorage.setItem(LS("alarm"), JSON.stringify({ d:st.alarmData, n:st.alarmName })); } catch(err){ console.warn("No se pudo completar una operación opcional", err); }
    refrescarAjustes();
  };
  r.readAsDataURL(f);
};
$("testSound").onclick  = () => { ensureAudio(); playAlarm(); };
$("clearSound").onclick = () => {
  st.alarmData = ""; st.alarmName = ""; alarmURL = "";
  try { localStorage.removeItem(LS("alarm")); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  refrescarAjustes();
};

/* ▌BLOQUE 21 · Fondo, escala y presets ══════════════════════════════════════════
   Pinta el fondo del lienzo (color, degradé o imagen), escala el lienzo a la ventana y dibuja los
   botones de tiempos guardados. */
/* =========================================================
   7. Fondo, escala y presets
   ========================================================= */
function pintarFondo(){
  const v = V(), c = $("canvas"), img = $("bgImg"), dim = SIZES[st.view];
  c.style.width = dim.w+"px"; c.style.height = dim.h+"px";
  c.style.background = v.bgType === "gradient"
    ? `linear-gradient(${v.bgDir}, ${v.bgColor1}, ${v.bgColor2})` : v.bgColor1;
  const usa = v.bgType === "image" && v.bgImage;
  img.style.display = usa ? "block" : "none";
  if (usa){ img.src = v.bgImage; img.style.filter = `brightness(${v.bgBrightness}%) opacity(${v.bgOpacity}%)`; }
  $("logo").src = st.logo || PX;
  $("logo").style.display = st.logo ? "block" : "none";
  $("btnDesktop").classList.toggle("on", st.view === "desktop");
  $("btnMobile").classList.toggle("on", st.view === "mobile");
  c.classList.toggle("vmobile", st.view === "mobile");
  escalar();
}
function escalar(){
  const dim = SIZES[st.view];
  const ancho = $("stageWrap").clientWidth || 900;
  escala = Math.min(ancho/dim.w, 1);
  $("scaler").style.transform = "scale("+escala+")";
  $("stageWrap").style.height = (dim.h*escala)+"px";
}
window.addEventListener("resize", escalar);

function renderPresets(){
  const c = $("presets"); c.innerHTML = "";
  [32,53,...st.customPresets].forEach(m => {
    const w = document.createElement("div");
    w.style.cssText = "display:inline-flex;align-items:center;gap:3px";
    const b = document.createElement("button");
    b.className = "preset" + (st.presetMin === m ? " sel" : "");
    b.textContent = m+" min"; b.onclick = () => setPreset(m);
    w.appendChild(b);
    if (m !== 32 && m !== 53){
      const x = document.createElement("button");
      x.className = "presetX"; x.textContent = "×";
      x.onclick = () => { st.customPresets = st.customPresets.filter(p => p !== m); renderPresets(); saveLocal(); };
      w.appendChild(x);
    }
    c.appendChild(w);
  });
}

function cambiarVista(v){ st.view = v; pintarFondo(); renderImgs(); refrescarAjustes(); saveLocal(); }
$("btnDesktop").onclick = () => cambiarVista("desktop");
$("btnMobile").onclick  = () => cambiarVista("mobile");
$("btnFull").onclick = () => {
  const el = $("canvas");
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(e => console.warn("Operación secundaria sin confirmar", e));
  else if (document.exitFullscreen) document.exitFullscreen().catch(e => console.warn("Operación secundaria sin confirmar", e));
};

/* «En vivo» para correr la ronda y «Diseñar la pantalla» para la apariencia.
   Se recuerda por sala. */
function modoTimer(m){
  const dis = m === "diseno";
  $("timerLayout").classList.toggle("diseno", dis);
  $("modoVivo").classList.toggle("on", !dis); $("modoVivo").setAttribute("aria-pressed", String(!dis));
  $("modoDiseno").classList.toggle("on", dis); $("modoDiseno").setAttribute("aria-pressed", String(dis));
  try { localStorage.setItem(LS("modoTimer"), dis ? "diseno" : "vivo"); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  escalar();
}
$("modoVivo").onclick = () => modoTimer("vivo");
$("modoDiseno").onclick = () => modoTimer("diseno");
let modoGuardado = "vivo";
try { modoGuardado = localStorage.getItem(LS("modoTimer")) || "vivo"; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
modoTimer(modoGuardado);

/* Proyectando en pantalla completa desde este equipo, los mandos vuelven al
   lienzo como antes: sin ellos habría que salir de la pantalla completa para pausar. */
document.addEventListener("fullscreenchange", () => {
  const full = document.fullscreenElement === $("canvas");
  if (full) $("stage").appendChild($("mandos"));
  else { $("consola").insertBefore($("mandos"), $("extraMesa")); cancelEdit(); }
});

/* ▌BLOQUE 22 · Cajas de imagen sobre el lienzo ══════════════════════════════════
   Agregar, mover, redimensionar y borrar imágenes sobre el timer (clic derecho en el lienzo). */
/* =========================================================
   8. Cajitas de imagen sobre el lienzo
   ========================================================= */
const HANDLES = [
  {dir:"n", cur:"ns-resize",   pos:"top:-4px;left:50%;transform:translateX(-50%);width:16px;height:8px;"},
  {dir:"s", cur:"ns-resize",   pos:"bottom:-4px;left:50%;transform:translateX(-50%);width:16px;height:8px;"},
  {dir:"e", cur:"ew-resize",   pos:"right:-4px;top:50%;transform:translateY(-50%);width:8px;height:16px;"},
  {dir:"w", cur:"ew-resize",   pos:"left:-4px;top:50%;transform:translateY(-50%);width:8px;height:16px;"},
  {dir:"ne",cur:"nesw-resize", pos:"top:-4px;right:-4px;width:12px;height:12px;"},
  {dir:"nw",cur:"nwse-resize", pos:"top:-4px;left:-4px;width:12px;height:12px;"},
  {dir:"se",cur:"nwse-resize", pos:"bottom:-4px;right:-4px;width:12px;height:12px;"},
  {dir:"sw",cur:"nesw-resize", pos:"bottom:-4px;left:-4px;width:12px;height:12px;"}
];
const caja = id => V().boxes.find(b => b.id === id);

function renderImgs(){
  document.querySelectorAll(".box").forEach(e => e.remove());
  V().boxes.forEach(b => {
    const d = document.createElement("div");
    d.className = "box"; d.dataset.id = b.id;
    d.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;

    const bar = document.createElement("div");
    bar.className = "boxbar"; bar.title = "Arrastrar para mover";
    bar.addEventListener("mousedown", e => arrastrar(b.id, e));

    const body = document.createElement("div");
    body.className = "boxbody";
    if (!b.src) body.innerHTML = '<span class="boxempty">Clic para poner<br>imagen o GIF</span>';
    else { const im = document.createElement("img"); im.src = b.src; im.style.transform = `scaleX(${b.flip?-1:1})`; body.appendChild(im); }
    body.onclick = () => pedirImagen(b.id);

    d.appendChild(bar); d.appendChild(body);
    HANDLES.forEach(h => {
      const k = document.createElement("div"); k.className = "handle";
      k.style.cssText = h.pos + "cursor:" + h.cur + ";";
      k.addEventListener("mousedown", e => redimensionar(b.id, h.dir, e));
      d.appendChild(k);
    });
    d.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); menuCaja(b.id, e); });
    $("canvas").appendChild(d);
  });
}

function agregarCaja(x,y){
  if (V().boxes.length >= MAX_CAJAS){ alert("Caben hasta " + MAX_CAJAS + " cajas de imagen por pantalla."); return null; }
  const v = V(), dim = SIZES[st.view], id = v.nextId++;
  v.boxes.push({ id,
    x: Math.max(0, Math.min(x!=null ? x : dim.w/2-75, dim.w-150)),
    y: Math.max(0, Math.min(y!=null ? y : dim.h/2-100, dim.h-200)),
    w:150, h:200, src:"", flip:false });
  renderImgs(); cambioApariencia();
  return id;
}
function arrastrar(id, e){
  e.preventDefault();
  const b = caja(id), x0 = e.clientX, y0 = e.clientY, ox = b.x, oy = b.y, dim = SIZES[st.view];
  const mover = ev => {
    b.x = Math.max(0, Math.min(ox+(ev.clientX-x0)/escala, dim.w-20));
    b.y = Math.max(0, Math.min(oy+(ev.clientY-y0)/escala, dim.h-20));
    const el = document.querySelector('.box[data-id="'+id+'"]');
    if (el){ el.style.left = b.x+"px"; el.style.top = b.y+"px"; }
  };
  const soltar = () => { window.removeEventListener("mousemove",mover); window.removeEventListener("mouseup",soltar); cambioApariencia(); };
  window.addEventListener("mousemove", mover); window.addEventListener("mouseup", soltar);
}
function redimensionar(id, dir, e){
  e.preventDefault(); e.stopPropagation();
  const b = caja(id), o = {x:b.x,y:b.y,w:b.w,h:b.h}, x0 = e.clientX, y0 = e.clientY;
  const mover = ev => {
    const dx = (ev.clientX-x0)/escala, dy = (ev.clientY-y0)/escala;
    let {x,y,w,h} = o;
    if (dir.includes("e")) w = Math.max(50, o.w+dx);
    if (dir.includes("s")) h = Math.max(50, o.h+dy);
    if (dir.includes("w")){ w = Math.max(50, o.w-dx); x = o.x+(o.w-w); }
    if (dir.includes("n")){ h = Math.max(50, o.h-dy); y = o.y+(o.h-h); }
    Object.assign(b, {x,y,w,h});
    const el = document.querySelector('.box[data-id="'+id+'"]');
    if (el) el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  };
  const soltar = () => { window.removeEventListener("mousemove",mover); window.removeEventListener("mouseup",soltar); cambioApariencia(); };
  window.addEventListener("mousemove", mover); window.addEventListener("mouseup", soltar);
}

let cajaObjetivo = null;
function pedirImagen(id){ cajaObjetivo = id; $("fBox").value = ""; $("fBox").click(); }
$("fBox").onchange = e => {
  const f = e.target.files && e.target.files[0];
  if (!f || cajaObjetivo == null) return;
  compressImage(f, 700, .85, d => { const b = caja(cajaObjetivo); if (b){ b.src = d; renderImgs(); cambioApariencia(true); } });
};

/* Menú de clic derecho */
function abrirMenu(x, y, items){
  const m = $("menu"); m.innerHTML = "";
  items.forEach(it => {
    if (it === "-"){ m.appendChild(document.createElement("hr")); return; }
    const b = document.createElement("button");
    b.textContent = it.label; if (it.danger) b.className = "danger";
    b.onclick = () => { cerrarMenu(); it.fn(); };
    m.appendChild(b);
  });
  m.style.display = "block";
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth-r.width-8)+"px";
  m.style.top  = Math.min(y, innerHeight-r.height-8)+"px";
}
function cerrarMenu(){ $("menu").style.display = "none"; }
window.addEventListener("click", cerrarMenu);

function menuCaja(id, e){
  const b = caja(id);
  abrirMenu(e.clientX, e.clientY, [
    {label: b.src ? "Cambiar imagen o GIF" : "Poner imagen o GIF", fn: () => pedirImagen(id)},
    {label: "Voltear (espejo)", fn: () => { b.flip = !b.flip; renderImgs(); cambioApariencia(); }},
    "-",
    {label: "Eliminar esta cajita", danger:true,
     fn: () => { V().boxes = V().boxes.filter(x => x.id !== id); renderImgs(); cambioApariencia(true); }}
  ]);
}
$("canvas").addEventListener("contextmenu", e => {
  if (INVITADO || e.target.closest(".box")) return;
  e.preventDefault();
  const r = $("canvas").getBoundingClientRect();
  const x = (e.clientX-r.left)/escala, y = (e.clientY-r.top)/escala;
  abrirMenu(e.clientX, e.clientY, [
    {label:"Agregar cajita aquí",  fn: () => { const id = agregarCaja(x-75, y-100); if (id != null) pedirImagen(id); }},
    {label:"Agregar cajita vacía", fn: () => agregarCaja(x-75, y-100)}
  ]);
});

/* =========================================================
   9. Hoja de ajustes e imágenes
   ========================================================= */


/* ▌BLOQUE 23 · Hoja de ajustes e imágenes ═══════════════════════════════════════
   Conecta cada control de apariencia con st, comprime las imágenes antes de subirlas y avisa al
   cerrar con cambios sin publicar. */
function refrescarAjustes(){
  const v = V();
  $("bgWhich").textContent = st.view === "desktop" ? "vista computador" : "vista celular";
  $("bgHint").textContent = "El brillo y la opacidad se aplican a la vista que estás mirando ahora ("
    + (st.view === "desktop" ? "computador" : "celular") + ").";
  const kb = s => s ? " — " + Math.round(s.length*0.75/1024) + " KB" : "";
  $("stDesktop").textContent = st.desktop.bgImage ? "Imagen cargada ✓" + kb(st.desktop.bgImage) : "Sin imagen cargada";
  $("stMobile").textContent  = st.mobile.bgImage  ? "Imagen cargada ✓" + kb(st.mobile.bgImage)  : "Sin imagen cargada";
  $("stLogo").textContent    = st.logo ? "Logo cargado ✓" + kb(st.logo) : "Sin logo";
  const totalKB = Math.round(JSON.stringify(snapTheme()).length*0.75/1024);
  $("stPeso").textContent = "Peso total que descarga cada jugador: " + totalKB + " KB"
    + (totalKB > 600 ? "  ⚠ conviene bajarlo" : "");
  $("bgTColor").classList.toggle("on", v.bgType === "color");
  $("bgTGrad").classList.toggle("on",  v.bgType === "gradient");
  $("bgTImg").classList.toggle("on",   v.bgType === "image");
  $("bgColorWrap").style.display = v.bgType === "color"    ? "block" : "none";
  $("bgGradWrap").style.display  = v.bgType === "gradient" ? "block" : "none";
  $("bgImgWrap").style.display   = v.bgType === "image"    ? "block" : "none";
  $("bgC1").value = v.bgColor1; $("bgG1").value = v.bgColor1; $("bgG2").value = v.bgColor2;
  $("bgDir").value = v.bgDir; $("bgBri").value = v.bgBrightness; $("bgOpa").value = v.bgOpacity;
  $("cTimer").value = st.timerColor; $("cNeg").value = st.negativeColor;
  $("cSize").value = st.timerSize; $("szVal").textContent = st.timerSize;
  $("alarmName").textContent = st.alarmName || "Sin archivo: usa un tono triple.";
}

/* Los colores del rediseño entran como valores por defecto solo para salas
   nuevas, así que una sala que ya existía se queda con los suyos. Este botón
   es el atajo para pasarse a mano, sin ir color por color.

   No toca el TIPO de fondo a propósito: si la tienda puso una imagen, cambiarlo
   a color le escondería su imagen de golpe. Se dejan los colores listos y se
   avisa qué pasó. */
const PALETA = { fondo1:"#1B2C49", fondo2:"#121E30", timer:"#F8F7F2", negativo:"#FF7A6B" };
$("btnPaleta").onclick = () => {
  if (!confirm("Se reemplazan los colores actuales del fondo, del timer y del tiempo negativo, en las dos vistas.\n\n¿Aplicar la paleta del rediseño?")) return;
  ["desktop","mobile"].forEach(k => {
    st[k].bgColor1 = PALETA.fondo1;
    st[k].bgColor2 = PALETA.fondo2;
  });
  st.timerColor = PALETA.timer;
  st.negativeColor = PALETA.negativo;
  pintarFondo(); renderClock(); refrescarAjustes();
  cambioApariencia();                  // queda pendiente de confirmar
  $("stPeso").textContent = V().bgType === "image"
    ? "Paleta aplicada. Ojo: esta vista está en modo imagen, así que el color nuevo se ve recién si cambias el fondo a Color."
    : "Paleta aplicada ✓";
};

function setBgType(t){ V().bgType = t; pintarFondo(); refrescarAjustes(); cambioApariencia(); }
$("btnPublicar").onclick  = publicarApariencia;
$("btnDescartar").onclick = descartarApariencia;

/* Cerrar la pestana con cambios sin publicar es justo el caso que esto viene a
   evitar, asi que el navegador pregunta. */
window.addEventListener("beforeunload", e => {
  if (!aparienciaSucia) return;
  e.preventDefault(); e.returnValue = "";
});

$("bgTColor").onclick = () => setBgType("color");
$("bgTGrad").onclick  = () => setBgType("gradient");
$("bgTImg").onclick   = () => setBgType("image");
$("bgC1").oninput   = e => { V().bgColor1 = e.target.value; pintarFondo(); cambioApariencia(); };
$("bgG1").oninput   = e => { V().bgColor1 = e.target.value; pintarFondo(); cambioApariencia(); };
$("bgG2").oninput   = e => { V().bgColor2 = e.target.value; pintarFondo(); cambioApariencia(); };
$("bgDir").onchange = e => { V().bgDir = e.target.value; pintarFondo(); cambioApariencia(); };
$("bgBri").oninput  = e => { V().bgBrightness = +e.target.value; pintarFondo(); cambioApariencia(); };
$("bgOpa").oninput  = e => { V().bgOpacity = +e.target.value; pintarFondo(); cambioApariencia(); };
$("cTimer").oninput = e => { st.timerColor = e.target.value; renderClock(); cambioApariencia(); };
$("cNeg").oninput   = e => { st.negativeColor = e.target.value; renderClock(); cambioApariencia(); };
$("cSize").oninput  = e => { st.timerSize = +e.target.value; $("szVal").textContent = st.timerSize; renderClock(); cambioApariencia(); };

function compressImage(file, maxW, quality, cb, forceJpeg){
  const r = new FileReader();
  r.onload = ev => {
    const im = new Image();
    im.onload = () => {
      let w = im.width, h = im.height;
      const k = Math.min(1, maxW/Math.max(w,h));
      w = Math.round(w*k); h = Math.round(h*k);
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0, w, h);
      if (forceJpeg) return cb(cv.toDataURL("image/jpeg", quality));
      // Los GIF se dejan intactos para que sigan animándose
      if (/gif/i.test(file.type)) return cb(ev.target.result);
      // PNG solo si de verdad tiene zonas transparentes; si no, JPEG (mucho más liviano)
      let transp = false;
      try {
        const px = cx.getImageData(0,0,w,h).data;
        for (let i = 3; i < px.length; i += 4){ if (px[i] < 250){ transp = true; break; } }
      } catch(e){ transp = /png|webp/i.test(file.type); }
      cb(transp ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", quality));
    };
    im.onerror = () => cb(ev.target.result);
    im.src = ev.target.result;
  };
  r.readAsDataURL(file);
}

$("fLogo").onchange = e => {
  const f = e.target.files && e.target.files[0];
  if (f) compressImage(f, 600, .9, d => { st.logo = d; pintarFondo(); refrescarAjustes(); cambioApariencia(true); });
};
$("btnDelLogo").onclick = () => { st.logo = ""; pintarFondo(); refrescarAjustes(); cambioApariencia(true); };

function subirFondo(vista, f){
  compressImage(f, 1280, .70, d => {
    st[vista].bgImage = d; st[vista].bgType = "image";
    pintarFondo(); refrescarAjustes(); cambioApariencia(true);
  }, true);
}
$("fBgDesktop").onchange = e => { const f = e.target.files && e.target.files[0]; if (f) subirFondo("desktop", f); };
$("fBgMobile").onchange  = e => { const f = e.target.files && e.target.files[0]; if (f) subirFondo("mobile", f); };
$("btnDelBgD").onclick = () => { st.desktop.bgImage = ""; pintarFondo(); refrescarAjustes(); cambioApariencia(true); };
$("btnDelBgM").onclick = () => { st.mobile.bgImage  = ""; pintarFondo(); refrescarAjustes(); cambioApariencia(true); };

/* ▌BLOQUE 24 · Arranque de la interfaz ══════════════════════════════════════════
   renderAll: dibuja todo una vez que llegaron los datos del timer. */
/* =========================================================
   10. Arranque de la interfaz
   ========================================================= */
/* Código de la tele: byepass.cl/tv + 5 números abre este timer (tv.html). teleCodigos/<código> = sala y
   teleCodigoDe/<sala> = código van siempre juntos (las reglas lo exigen); si no hay, se crea uno al azar.
   Si el número ya es de otro timer, las reglas rechazan la escritura y se prueba otro. */
let teleCodMontado = false;
function montarCodigoTele(){
  if (teleCodMontado) return;
  teleCodMontado = true;
  let actual = null, creando = false;
  async function nuevo(viejo){
    if (creando) return;
    creando = true;
    for (let i = 0; i < 6; i++){
      const c = String(10000 + Math.floor(Math.random() * 90000));
      try { await update(ref(db), { ["teleCodigos/" + c]: SALA, ["teleCodigoDe/" + SALA]: c, ...(viejo ? { ["teleCodigos/" + viejo]: null } : {}) }); break; }
      catch(e){ if (!/permission/i.test(e.message)) break; }
    }
    creando = false;
  }
  onValue(ref(db, "teleCodigoDe/" + SALA), s => {
    actual = s.val();
    $("teleCod").hidden = !actual;
    if (actual) $("teleCodNum").textContent = actual; else nuevo(null);
  }, () => {});
  $("teleCodOtro").onclick = () => {
    if (actual && confirm("La tele que tenga abierto el código " + actual + " va a necesitar el nuevo. ¿Cambiarlo?")) nuevo(actual);
  };
}

let arrancado = false;
function renderAll(){
  // Netlify y otros servidores esconden el ".html", así que cortamos por "/"
  const carpeta = location.pathname.replace(/admin\/?$/, "").replace(/[^/]*$/, "");
  const url = location.origin + carpeta + "timer-view.html"
              + "?sala=" + SALA;
  $("shareUrl").value = url;
  $("qr").src = qrImg(url);
  $("copyBtn").onclick = () => navigator.clipboard?.writeText(url);
  montarCodigoTele();

  try {
    const a = JSON.parse(localStorage.getItem(LS("alarm")) || "null");
    if (a?.d){ st.alarmData = a.d; st.alarmName = a.n; loadAlarm(a.d); }
  } catch(e){ console.warn("No se pudo completar una operación opcional", e); }

  pintarFondo(); renderImgs(); renderPresets(); renderClock(); refrescarAjustes();

  // onAuthStateChanged puede volver a pasar por acá (reconexión, cambio de
  // cuenta). Lo que se engancha al documento o al disco se hace una sola vez:
  // repetirlo dejaba oyentes de clic duplicados y relanzaba la vigilancia.
  if (!arrancado){
    arrancado = true;
    document.addEventListener("click", ensureAudio);
    restaurarVigilancia();
  }
}

/* ▌BLOQUE 25 · El torneo leído del archivo ══════════════════════════════════════
   Lo que dejó importar.js: el torneo para publicar (parsed), los ID de cada puesto (ID_POR_PUESTO,
   que nunca se publica) y las partidas para las rachas (DUELOS). */
/* =========================================================
   11. El torneo leído del archivo (importar.js)
   ========================================================= */
let parsed = null;
/* El ID de jugador de cada puesto de la tabla, por indice. Vive FUERA de
   `parsed` a proposito: `parsed` se publica entero en el nodo pairings, que es
   de lectura publica, y esto son los ID de jugador de toda la sala. Lo unico
   que sale de aca es el uid —opaco— de quien pidio que saliera. */
let ID_POR_PUESTO = [];
/* Las partidas del torneo, para las rachas del perfil: [ronda, a, b, g], con a
   y b el índice del jugador en la tabla final —así heredan el «Jugador
   reservado» y el ID no viaja— y g: 1 ganó a, 2 ganó b, 0 empate, 3 doble
   derrota. Vive fuera de `parsed` por lo mismo que ID_POR_PUESTO. */
let DUELOS = [];
/* Con la tabla dividida por categoría, la general (todos juntos): la imagen puede salir de cualquiera de las dos. */
let GENERAL = null, GENERAL0 = null;   // GENERAL0: el orden calculado, para volver a él
/* La lista para corregir a mano el orden de la tabla general (↑ ↓). Cambia GENERAL, que solo usa la imagen. */
const NOM_CAT_G = ["Junior", "Senior", "Masters"];
function pintarOrdenGeneral(){
  const ver = !!GENERAL && $("tablaFmt").value === "general";
  $("tablaOrdenar").hidden = !ver;
  if (!ver) return;
  const L = $("tablaOrdenLista");
  L.innerHTML = GENERAL.filas.map((p, i) => '<li><b>' + (i + 1) + '.</b><span>' + esc(p.name) + ' <small>· ' + (p.pts || 0) + " pts · " +
    (p.w || 0) + "-" + (p.l || 0) + "-" + (p.t || 0) + (p.categoria != null ? " · " + NOM_CAT_G[p.categoria] : "") + "</small></span>" +
    '<button class="sec small" data-gsube="' + i + '" aria-label="Subir a ' + esc(p.name) + '"' + (i ? "" : " disabled") + ">↑</button>" +
    '<button class="sec small" data-gbaja="' + i + '" aria-label="Bajar a ' + esc(p.name) + '"' + (i < GENERAL.filas.length - 1 ? "" : " disabled") + ">↓</button></li>").join("");
  const mover = (i, j) => {
    if (j < 0 || j >= GENERAL.filas.length) return;
    [GENERAL.filas[i], GENERAL.filas[j]] = [GENERAL.filas[j], GENERAL.filas[i]];
    [GENERAL.ids[i], GENERAL.ids[j]] = [GENERAL.ids[j], GENERAL.ids[i]];
    pintarOrdenGeneral();
    const b = L.querySelector("[data-" + (j < i ? "gsube" : "gbaja") + '="' + j + '"]');   // el foco sigue al jugador movido
    (b && !b.disabled ? b : L.querySelector("[data-" + (j < i ? "gbaja" : "gsube") + '="' + j + '"]')).focus();
  };
  L.querySelectorAll("[data-gsube]").forEach(b => b.onclick = () => mover(+b.dataset.gsube, +b.dataset.gsube - 1));
  L.querySelectorAll("[data-gbaja]").forEach(b => b.onclick = () => mover(+b.dataset.gbaja, +b.dataset.gbaja + 1));
}

/* ▌BLOQUE 26 · Vista previa y publicación de emparejamientos ════════════════════
   Muestra lo leído del archivo (aplicarLectura, con los avisos de importar.js), y publica en
   salas/<sala>/pairings solo lo que cambió (lo que leen las pantallas de los jugadores). También
   borra lo publicado. */
/* =========================================================
   12. Vista previa y publicación de emparejamientos
   ========================================================= */
const pctTxt = r => { const j = r.w + r.l + r.t;
  return j ? ` · ${Math.round((r.w + r.t/2) / j * 100)}%` : ""; };
const recTxt = r => r ? ` (${r.w}-${r.l}-${r.t} · ${r.pts} pts${pctTxt(r)})` : "";

function showPreview(d){
  const last = d.rounds[d.rounds.length-1];
  let html = `<div style="margin-top:10px"><b>${esc(d.name)}</b> — se publicará hasta la <b>${esc(last.etiqueta || "ronda " + last.number)}</b>`;
  if (d.standings.length) html += ` + tabla de posiciones`;
  html += `</div><div style="margin-top:6px;font-size:var(--t2)">` + (d.phase === "results"
    ? '<span class="ok">Todos los resultados de esta ronda están cargados</span> — los jugadores verán el aviso para revisarlos.'
    : '<span class="warnc">Faltan '+d.pendientes+' resultado(s)</span> — se publicará como ronda en juego.') +
    `</div><table><tr><th>Mesa</th><th>Jugador 1</th><th>Jugador 2</th><th>Resultado</th></tr>`;
  last.matches.forEach(m => {
    html += `<tr><td>${m.p2 ? m.table : "—"}</td>
      <td>${esc(m.p1)}<span class="rec">${recTxt(m.p1rec)}</span></td>
      <td>${m.p2 ? esc(m.p2)+'<span class="rec">'+recTxt(m.p2rec)+'</span>' : "<i>BYE</i>"}</td>
      <td>${m.p2 ? esc(m.result) : "Bye"}</td></tr>`;
  });
  html += `</table>`;
  /* Con varias categorías, una tabla por cada una (Masters, Senior, Junior), cada una con su 1.º. */
  porCategoria(d.standings).forEach(sec => {
    html += `<div style="margin-top:14px;font-size:var(--t2)"><b>Posiciones${sec.nombre ? " · " + esc(sec.nombre) : ""}</b></div>
      <table><tr><th>#</th><th>Jugador</th><th>V-D-E</th><th>Puntos</th></tr>`;
    sec.filas.forEach(s => html += `<tr><td>${s.place}</td><td>${esc(s.name)}</td><td>${s.w}-${s.l}-${s.t}</td><td>${s.pts}</td></tr>`);
    html += `</table>`;
  });
  $("preview").innerHTML = html;
}

/* El archivo entra por tres puertas —arrastrado, pegado o traído por la
   vigilancia de la carpeta— así que el trabajo vive acá, separado del arrastre.
   "silencioso" es para la vigilancia: si el archivo está a medio escribirse,
   sale cortado y no hay que pintar un error rojo por algo que en dos segundos
   se arregla solo. */
/* Lo que dejó el archivo para revisar (un ID raro, alguien que llegó tarde…). */
let AVISOS = [];
/* fuente: el texto pegado o los bytes del archivo. El ID de cada puesto y las
   partidas quedan aparte, porque `parsed` se publica entero. */
function aplicarLectura(fuente, nombre, { autoPublicar = false, silencioso = false } = {}){
  try {
    const r = typeof fuente === "string" ? importarTexto(fuente) : importarArchivo(fuente);
    parsed = r.parsed; ID_POR_PUESTO = r.ids; DUELOS = r.duelos; AVISOS = r.avisos;
    GENERAL = r.general; GENERAL0 = GENERAL && { filas: GENERAL.filas.slice(), ids: GENERAL.ids.slice() };
    $("tablaFmt").hidden = !GENERAL; pintarOrdenGeneral();
    showPreview(parsed); BZ_L = null; pintarBarajas();
    /* Las rondas de ESTE torneo: las que el organizador escribió para él; si no, las del archivo; si no, las
       del manual por cantidad de jugadores. Hasta el 20-10-2026 se recordaba el último número escrito
       para la sala, y un torneo de 4 heredaba las 4 rondas de otro. */
    const sug = rondasSugeridas(parsed.standings.length), puestas = rondasManuales(parsed.name);
    $("rondasTot").value = puestas || parsed.rondasTotales || sug;
    $("rondasHint").textContent = puestas ? "Las escribiste tú para este torneo. El manual pide " + sug + " para " + parsed.standings.length + " jugadores."
      : parsed.rondasTotales ? "Las dice el archivo. El manual pide " + sug + " para " + parsed.standings.length + " jugadores."
      : "Calculadas para " + parsed.standings.length + " jugadores, como pide el manual. Cámbialas si tu torneo tiene otras.";
    $("publishBtn").disabled = false;
    $("archiveBtn").disabled = false; $("tablaBtn").disabled = false;
    $("archDate").value = parsed.fecha || new Date().toISOString().slice(0,10);
    $("archFm").value = fmDeNombre(parsed.name);
    $("archMsg").innerHTML = parsed.fecha
      ? 'Fecha leída del archivo: <b>'+fechaLarga(parsed.fecha)+'</b>. Corrígela si no calza.'
      : '<span class="err">El archivo no trae fecha; se usó la de hoy. Revísala.</span>';
    $("parseMsg").innerHTML = '<span class="ok">'+esc(nombre)+' leído ✓</span>' + (AVISOS.length
      ? '<ul class="warnc" style="margin:6px 0 0;padding-left:18px">' + AVISOS.map(a => "<li>" + esc(a) + "</li>").join("") + "</ul>" : "");
    if (autoPublicar) publishPairings();
    return true;
  } catch(err){
    if (!silencioso){
      parsed = null; $("publishBtn").disabled = true; $("archiveBtn").disabled = true; $("tablaBtn").disabled = true; $("preview").innerHTML = ""; pintarBarajas();
      $("parseMsg").innerHTML = '<span class="err">No pude leer el archivo: '+esc(err.message)+'</span>';
    }
    return false;
  }
}

function handleFile(f){
  if (f) f.arrayBuffer().then(buf => aplicarLectura(buf, f.name, { autoPublicar: $("autoPub").checked }));
}
$("pegadoBtn").onclick = () => {
  const txt = $("pegado").value;
  if (txt.trim()) aplicarLectura(txt, "Lo pegado", { autoPublicar: $("autoPub").checked });
};
/* La plantilla con «;», que es lo que usa Excel en español; el BOM es para que abra bien los tildes. */
$("plantillaBtn").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + PLANTILLA], { type: "text/csv;charset=utf-8" }));
  a.download = "plantilla-torneo.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$("archivoIn").onchange = e => { handleFile(e.target.files[0]); e.target.value = ""; };
const drop = $("drop");
drop.onclick = () => $("archivoIn").click();
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => {
  e.preventDefault(); e.stopPropagation(); drop.classList.add("over"); }));
["dragleave","dragend"].forEach(ev => drop.addEventListener(ev, e => {
  e.preventDefault(); e.stopPropagation(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => {
  e.preventDefault(); e.stopPropagation(); drop.classList.remove("over");
  handleFile(e.dataTransfer.files && e.dataTransfer.files[0]);
});
["dragover","drop"].forEach(ev => window.addEventListener(ev, e => e.preventDefault()));

/* Cuántas rondas va a tener el torneo: el archivo casi nunca lo dice (salvo «# suizas»), así que se
   calculan por cantidad de jugadores (el manual) y el organizador las cambia si su torneo tiene otras
   (hay torneos de tienda de 38 jugadores a 4 rondas). Lo que escribe se recuerda para ESE torneo (por
   su nombre), no para la sala: así un torneo no hereda las rondas de otro. */
const rondasManuales = nombre => { try { return parseInt(localStorage.getItem(LS("rondas:" + nombre)), 10) || 0; } catch(e){ return 0; } };
$("rondasTot").onchange = () => {
  if (!parsed) return;
  const v = parseInt($("rondasTot").value, 10);
  try { if (v > 0 && v <= 20) localStorage.setItem(LS("rondas:" + parsed.name), String(v)); else localStorage.removeItem(LS("rondas:" + parsed.name)); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  $("rondasHint").textContent = v > 0 ? "Las escribiste tú para este torneo." : "Vacío: la pantalla no dice de cuántas rondas es el torneo.";
};

/* =========================================================
   Publicar los emparejamientos mandando solo lo que cambió (28-09-2026).
   Cada celular escucha pairings, y Firebase le manda solo lo que se escribe:
   al tocar un ganador baja «Mesa 7: gana Camila» y no la hoja entera, que con
   50 jugadores llega a 27 KB y antes se reenviaba en cada toque. El reloj no
   pasa por acá: ya mandaba solo la hora de término.
   Las posiciones se publican cuando la ronda queda completa: a mitad de
   ronda la tabla está a medias y confunde.
   Se compara contra lo que HAY publicado (PUB, que el lienzo ya escucha más
   abajo) y no contra lo que este panel cree haber mandado: con dos
   organizadores, cada uno compara contra lo mismo.
   ========================================================= */
let PUB = null, VISTA = vistaDe();   // VISTA: lo que la tienda deja ver a los jugadores (salas/<tienda>/vistaJugadores, vistapub.js)
/* Las rutas que cambian entre lo publicado y lo nuevo, hoja por hoja. null y
   un campo ausente son lo mismo: Firebase no guarda los null. */
function diferencias(viejo, nuevo, ruta, out){
  const esObj = x => x != null && typeof x === "object";
  if (esObj(viejo) && esObj(nuevo)){
    for (const k of new Set([...Object.keys(viejo), ...Object.keys(nuevo)])) diferencias(viejo[k], nuevo[k], ruta + "/" + k, out);
  } else if (esObj(viejo) || esObj(nuevo) || (viejo ?? null) !== (nuevo ?? null)){
    out[ruta] = nuevo ?? null;
  }
  return out;
}
/* «Posiciones» no se elige: se publica solo al final del torneo. Desde archivo, cuando la ronda leída llega a las rondas
   suizas con todos sus resultados, o cuando se archiva ese torneo. */
let ARCHIVADO_ARCH = "";
const finArchivo = () => !!parsed && (ARCHIVADO_ARCH === parsed.name ||
  ((parseInt($("rondasTot").value, 10) || 0) > 0 && parsed.lastRound >= parseInt($("rondasTot").value, 10) && parsed.phase === "results"));
async function publicarPairings(nuevo){
  const base = BASE + "/pairings";
  if (!nuevo) return;
  nuevo = publicable(nuevo, { ...VISTA, pos: finArchivo() });   // lo que la tienda decidió no mostrar (récord, puntos) ni se publica
  /* La primera vez (o después de borrar) no hay con qué comparar: va entera, una vez. */
  if (!PUB) return set(ref(db, base), nuevo);
  const rutas = diferencias(PUB, nuevo, base, {}), n = Object.keys(rutas).length;
  if (!n) return;
  /* Si cambió casi todo (otro torneo, otro archivo), la hoja entera pesa lo mismo. */
  if (n > 300) return set(ref(db, base), nuevo);
  return update(ref(db), rutas);
}

async function publishPairings(){
  if (!parsed) return;
  const tot = parseInt($("rondasTot").value, 10);
  parsed.rondasTotales = (tot > 0 && tot <= 20) ? tot : null;
  $("pubMsg").textContent = "Publicando…";
  drop.classList.add("busy");
  try {
    await conTimeout(publicarPairings(parsed), 15000);
    const hora = new Date().toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});
    $("pubMsg").innerHTML = '<span class="ok">Publicado ✓ ronda '+parsed.lastRound+' — '+hora+'</span>';
  } catch(e){ $("pubMsg").innerHTML = '<span class="err">'+mensajeConexion(e)+'</span>'; }
  drop.classList.remove("busy");
}
$("publishBtn").onclick = publishPairings;

/* Borra lo publicado y deja la vista de los jugadores limpia.
   Pide confirmación porque no se puede deshacer. */
$("clearBtn").onclick = async () => {
  if (!confirm("¿Borrar los emparejamientos publicados?\n\n" +
               "La pestaña de los jugadores queda en blanco y los nombres se " +
               "dejan de estar publicados.\n\nLos torneos archivados NO se tocan."))
    return;
  $("clearMsg").textContent = "Borrando…";
  try {
    await conTimeout(remove(ref(db, BASE + "/pairings")), 15000);
    const hora = new Date().toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});
    $("clearMsg").innerHTML = '<span class="ok">Borrado ✓ ' + hora + '</span>';
  } catch(e){ $("clearMsg").innerHTML = '<span class="err">'+mensajeConexion(e)+'</span>'; }
};

/* ▌BLOQUE 27 · Vigilancia de la carpeta ═════════════════════════════════════════
   En Chrome/Edge, vigila la carpeta del torneo cada 4 s y publica solo cuando el archivo cambia.
   Guarda el permiso en IndexedDB para retomarlo al recargar. */
/* =========================================================
   12b. Vigilancia de la carpeta — sincronización automática
   El navegador no puede "mirar" el disco por su cuenta, pero sí puede quedarse
   con el permiso de una carpeta que el usuario le entrega a mano UNA vez
   (File System Access API). Con eso, cada pocos segundos se busca el archivo
   más reciente de esa carpeta y, si cambió, se lee y se publica.

   La carpeta gana sobre el archivo suelto: los programas de torneo van dejando
   respaldos a medida que avanza el torneo, así que "el más nuevo de la
   carpeta" sigue la ronda actual sin que nadie tenga que reapuntar nada.
   (El permiso guardado antes del 12-10-2026 vivía en otra base: hay que elegir
   la carpeta una vez más.)

   Solo Chrome y Edge. En Firefox y Safari los botones avisan que no se puede y
   queda el arrastre de siempre.
   ========================================================= */
const HAY_FSA = !!(window.showDirectoryPicker && window.showOpenFilePicker);
const VIG_MS  = 4000;

/* IndexedDB, y no localStorage, porque un handle de carpeta es un objeto vivo
   del navegador: se puede clonar estructuradamente, pero no serializar a texto. */
const idb = () => new Promise((ok, fail) => {
  const r = indexedDB.open("vigilancia", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("handles");
  r.onsuccess = () => ok(r.result);
  r.onerror   = () => fail(r.error);
});
async function guardarHandle(valor){
  try {
    const d = await idb();
    await new Promise((ok, fail) => {
      const tx = d.transaction("handles", "readwrite");
      tx.objectStore("handles").put(valor, SALA);
      tx.oncomplete = ok; tx.onerror = () => fail(tx.error);
    });
  } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
}
async function leerHandle(){
  try {
    const d = await idb();
    return await new Promise((ok, fail) => {
      const req = d.transaction("handles", "readonly").objectStore("handles").get(SALA);
      req.onsuccess = () => ok(req.result || null);
      req.onerror   = () => fail(req.error);
    });
  } catch(e){ return null; }
}

let vigHandle = null, vigTipo = null, vigTimer = null;
let vigFirma = null, vigUltimo = null, vigRevisado = 0, vigFallos = 0, vigAviso = "";

/* Lo que puede traer un torneo (tablas de texto o XML). Se mira la extensión
   solo para no abrir fotos o instaladores; qué hay adentro lo decide importar.js. */
const LEIBLE = /\.(csv|tsv|txt|xml|tdf)$/i;
/* El archivo más reciente de la carpeta, o el elegido si se vigila uno solo */
async function archivoVigilado(){
  if (vigTipo === "archivo") return await vigHandle.getFile();
  let mejor = null;
  for await (const [nombre, h] of vigHandle.entries()){
    if (h.kind !== "file" || !LEIBLE.test(nombre)) continue;
    const f = await h.getFile();
    if (!mejor || f.lastModified > mejor.lastModified) mejor = f;
  }
  return mejor;
}

function pintarVig(){
  const card = $("vigCard"), est = $("vigEstado");
  const activa = !!vigHandle;
  card.classList.toggle("activo", activa);
  $("vigLuz").style.display     = activa ? "inline-block" : "none";
  $("vigParar").style.display   = activa ? "" : "none";
  $("vigCarpeta").style.display = activa ? "none" : "";
  $("vigArchivo").style.display = activa ? "none" : "";

  if (!activa){
    est.innerHTML = vigAviso || (HAY_FSA
      ? "Apagada. Por ahora hay que arrastrar el archivo a mano."
      : '<span class="warnc">Este navegador no permite vigilar carpetas.</span> Funciona en Chrome y en Edge; acá hay que seguir arrastrando el archivo.');
    return;
  }

  const hace = Math.round((Date.now() - vigRevisado)/1000);
  let h = "Vigilando <b>" + esc(vigHandle.name) + "</b>" +
          (vigTipo === "carpeta" ? " (carpeta)" : " (archivo suelto)") +
          ' &middot; <span class="muted">revisado hace ' + (hace < 2 ? "un instante" : hace + " s") + "</span>";
  if (vigUltimo){
    const hora = new Date(vigUltimo.hora).toLocaleTimeString("es-CL", {hour:"2-digit", minute:"2-digit", second:"2-digit"});
    h += '<br><span class="ok">Último cambio: ' + esc(vigUltimo.nombre) +
         " &middot; ronda " + vigUltimo.ronda + " &middot; " + hora + "</span>";
  } else {
    h += '<br><span class="muted">Sin cambios todavía. Guarda el archivo y aparece solo.</span>';
  }
  if (vigFallos >= 3){
    h += '<br><span class="warnc">El archivo se está leyendo a medio escribir (' + vigFallos +
         " intentos). Suele arreglarse solo apenas termina de guardarse.</span>";
  }
  est.innerHTML = h;
}

async function revisarArchivo(){
  if (!vigHandle) return;
  try {
    const f = await archivoVigilado();
    vigRevisado = Date.now();
    if (!f){ pintarVig(); return; }

    // nombre + fecha de modificación + tamaño: si los tres son iguales, no se
    // escribió nada nuevo y no hay para qué leer ni publicar de nuevo.
    const firma = f.name + "|" + f.lastModified + "|" + f.size;
    if (firma === vigFirma){ pintarVig(); return; }

    if (!aplicarLectura(await f.arrayBuffer(), f.name, { autoPublicar: $("vigAuto").checked, silencioso: true })){
      vigFallos++; pintarVig(); return;             // se reintenta en el próximo ciclo
    }
    vigFirma = firma; vigFallos = 0;
    vigUltimo = { nombre: f.name, hora: Date.now(), ronda: parsed.lastRound };
    pintarVig();
  } catch(e){
    // El permiso se cae si el usuario lo revoca o si la carpeta se movió
    detenerVig(e.name === "NotAllowedError"
      ? '<span class="err">Se perdió el permiso sobre la carpeta.</span> Vuelve a elegirla.'
      : '<span class="err">No pude leer la carpeta: ' + esc(e.message) + "</span>");
  }
}

function arrancarVig(handle, tipo){
  vigHandle = handle; vigTipo = tipo;
  vigFirma = null; vigUltimo = null; vigFallos = 0; vigAviso = "";
  clearInterval(vigTimer);
  vigTimer = setInterval(revisarArchivo, VIG_MS);
  revisarArchivo();
  pintarVig();
}
function detenerVig(aviso = ""){
  clearInterval(vigTimer);
  vigTimer = null; vigHandle = null; vigTipo = null; vigAviso = aviso;
  pintarVig();
}

function elegir(fn){
  return async () => {
    if (!HAY_FSA){
      vigAviso = '<span class="warnc">Este navegador no lo permite.</span> Abre el panel en Chrome o en Edge.';
      pintarVig(); return;
    }
    try {
      const { h, tipo } = await fn();
      await guardarHandle({ h, tipo });
      arrancarVig(h, tipo);
    } catch(e){
      if (e.name === "AbortError") return;          // el usuario cerró el diálogo
      vigAviso = '<span class="err">' + esc(e.message) + "</span>";
      pintarVig();
    }
  };
}
$("vigCarpeta").onclick = elegir(async () => ({
  h: await showDirectoryPicker({ mode:"read", id:"torneo", startIn:"documents" }), tipo:"carpeta" }));
$("vigArchivo").onclick = elegir(async () => {
  const [h] = await showOpenFilePicker({ id:"torneo", startIn:"documents", multiple:false });
  return { h, tipo:"archivo" };
});
$("vigParar").onclick = async () => { await guardarHandle(null); detenerVig("Vigilancia detenida."); };

/* Al recargar el panel el handle sigue guardado, pero el permiso puede haber
   vuelto a "preguntar": pedirlo de nuevo exige un clic del usuario, así que en
   ese caso se ofrece un botón en vez de fallar en silencio. */
async function restaurarVigilancia(){
  if (!HAY_FSA){ pintarVig(); return; }
  const g = await leerHandle();
  if (!g || !g.h){ pintarVig(); return; }
  let permiso = "prompt";
  try { permiso = await g.h.queryPermission({ mode:"read" }); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  if (permiso === "granted"){ arrancarVig(g.h, g.tipo); return; }

  vigAviso = "Hay una " + (g.tipo === "carpeta" ? "carpeta" : "un archivo") + " recordada (<b>" +
             esc(g.h.name) + "</b>), pero el navegador pide confirmarla de nuevo.";
  pintarVig();
  const b = document.createElement("button");
  b.className = "small"; b.textContent = "Reanudar vigilancia";
  b.style.marginTop = "6px";
  b.onclick = async () => {
    try {
      if (await g.h.requestPermission({ mode:"read" }) === "granted") arrancarVig(g.h, g.tipo);
      else { vigAviso = '<span class="err">Permiso denegado.</span>'; pintarVig(); }
    } catch(e){ vigAviso = '<span class="err">' + esc(e.message) + "</span>"; pintarVig(); }
  };
  $("vigEstado").appendChild(document.createElement("br"));
  $("vigEstado").appendChild(b);
}

// El "revisado hace N s" tiene que envejecer aunque no pase nada
setInterval(() => { if (vigHandle) pintarVig(); }, 1000);

/* ▌BLOQUE 28 · Reparto de premios y ronda en el lienzo ══════════════════════════
   Calcula cuánto le toca a cada puesto según el modo elegido y escucha pairings para mostrar el
   nombre del torneo y la ronda sobre el timer. */
/* =========================================================
   12c. Nombre del torneo y ronda en el lienzo
   Lo que se proyecta gana mucho con decir de qué torneo y qué ronda se trata.
   El dato ya existe: lo escribe la pestaña Emparejamientos al publicar. Acá
   solo se lee, y si no hay nada publicado la línea desaparece sola.
   ========================================================= */
/* ------------------------------------------------------------ reparto de premios
   Con la tabla publicada (sirve igual desde archivo y con el torneo de la página).
   «Más para los primeros»: el 1º pesa k, el 2º k-1… y el último 1. Lo que no
   alcanza a repartirse entero va a los decimales más altos, que por cómo son
   los pesos siempre son los mejores puestos: nadie recibe más que alguien que
   le ganó. Se recuerda lo elegido en este computador. */
function repartir(total, k, modo){
  const pesos = Array.from({ length: k }, (_, i) => modo === "parejo" ? 1 : k - i), suma = pesos.reduce((a, b) => a + b, 0);
  const crudo = pesos.map(w => total * w / suma), base = crudo.map(Math.floor);
  let falta = total - base.reduce((a, b) => a + b, 0);
  crudo.map((c, i) => [c - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (falta > 0){ base[i]++; falta--; } });
  return base;
}
function posicionesPublicadas(){
  return Object.values((PUB && PUB.standings) || {}).filter(f => f && f.name).sort((a, b) => (+a.place || 999) - (+b.place || 999));
}
let PR_TXT = "";
function pintarPremios(){
  const pos = posicionesPublicadas(), n = pos.length || 16;
  const antes = $("prCuantos").value || (() => { try { return localStorage.getItem(LS("premiosCuantos")) || ""; } catch(e){ return ""; } })();
  const opciones = [...new Set([1, 2, 3, 4, 6, 8, 12, 16, 24, 32].filter(k => k <= n).concat(pos.length ? [pos.length] : []))].sort((a, b) => a - b);
  $("prCuantos").innerHTML = opciones.map(k => '<option value="' + k + '">' + (pos.length && k === pos.length ? "todos (" + k + ")" : k + " primeros") + "</option>").join("");
  $("prCuantos").value = opciones.includes(+antes) ? antes : String(opciones.filter(k => k <= Math.max(1, Math.ceil(n / 4))).pop() || opciones[0]);
  const total = parseInt($("prTotal").value, 10), k = +$("prCuantos").value, modo = $("prModo").value;
  $("prCopiar").disabled = true; PR_TXT = "";
  if (!(total > 0)){ $("prTabla").textContent = pos.length ? "Escribe cuánto hay para repartir." :
    "Todavía no hay posiciones publicadas: el reparto sale por puesto igual. Escribe cuánto hay para repartir."; return; }
  const r = repartir(total, k, modo);
  const filas = r.map((c, i) => ({ puesto: pos[i] ? pos[i].place : i + 1, nombre: pos[i] ? pos[i].name : "", c }));
  $("prTabla").className = "";
  $("prTabla").innerHTML = '<table><tr><th>#</th><th>Jugador</th><th style="text-align:right">Le toca</th></tr>' +
    filas.map(f => "<tr><td>" + esc(f.puesto) + "º</td><td>" + esc(f.nombre || "—") + '</td><td style="text-align:right;font-variant-numeric:tabular-nums"><b>' + f.c + "</b></td></tr>").join("") + "</table>";
  PR_TXT = "Premios" + (PUB && PUB.name ? " — " + PUB.name : "") + "\n" + filas.map(f => f.puesto + "º " + (f.nombre ? f.nombre + ": " : "") + f.c).join("\n");
  $("prCopiar").disabled = false;
}
["prTotal", "prCuantos", "prModo"].forEach(id => $(id).addEventListener("input", () => {
  if (id === "prCuantos") try { localStorage.setItem(LS("premiosCuantos"), $("prCuantos").value); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  pintarPremios();
}));
$("prCopiar").onclick = () => navigator.clipboard.writeText(PR_TXT).then(() => { $("prCopiar").textContent = "Copiado ✓"; setTimeout(() => $("prCopiar").textContent = "Copiar", 1800); },
  () => prompt("Copia el reparto:", PR_TXT));

function pintarVista(){
  $("vistaPts").checked = VISTA.pts; $("vistaRec").checked = VISTA.rec;
  $("vistaPct").checked = VISTA.pct && VISTA.rec; $("vistaPct").disabled = !VISTA.rec;
}
async function guardarVista(){
  const rec = $("vistaRec").checked, v = { pts: $("vistaPts").checked, rec, pct: rec && $("vistaPct").checked };
  $("vistaMsg").textContent = "Guardando…";
  try {
    await set(ref(db, BASE + "/vistaJugadores"), v); VISTA = vistaDe(v); pintarVista();
    /* Lo ya publicado se pone al día: con la fuente a mano se vuelve a publicar entera; sin ella solo se puede QUITAR lo que se apagó. */
    if (PUB){
      const fuente = parsed || (TN && rondasDe(TN).length ? aPairings(TN) : null);
      if (fuente) { if (parsed) await publishPairings(); else await publicarTorneo(); }
      else {
        const rutas = diferencias(PUB, publicable(PUB, v), BASE + "/pairings", {});
        if (Object.keys(rutas).length) await update(ref(db), rutas);
      }
    }
    $("vistaMsg").innerHTML = '<span class="ok">Guardado ✓ ' + horaCorta() + "</span>" +
      (PUB && !(parsed || (TN && rondasDe(TN).length)) && (v.pts || v.rec) ? " · Para volver a mostrar algo que estaba apagado, carga el torneo y publica de nuevo." : "");
  } catch(e){ $("vistaMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>"; }
}
["vistaPts", "vistaRec", "vistaPct"].forEach(id => $(id).onchange = guardarVista);
/* Al archivar se vuelve a publicar: ahí la tabla final («Posiciones») queda a la vista aunque faltara algo. */
function posicionesAlCerrar(){ if (MODO === "pagina") publicarTorneo(); else if (parsed){ ARCHIVADO_ARCH = parsed.name; publishPairings(); } }
onValue(ref(db, BASE + "/vistaJugadores"), s => { VISTA = vistaDe(s.val()); pintarVista(); }, () => {});

onValue(ref(db, BASE + "/pairings"), snap => {
  const p = snap.val();
  PUB = p;   // la base de publicarPairings
  pintarPremios();
  if (!p || !p.rounds || !p.rounds.length){
    $("ttitle").textContent = "Timer de torneo";
    $("tsubt").textContent = "";
    $("ronda").style.display = "none";
    $("pRonda").textContent = $("fRonda").textContent = "";
    return;
  }
  const deN = p.rondasTotales ? " de " + p.rondasTotales : "";
  /* Las del top cut traen su nombre («Semifinal»); las suizas, su número. */
  const etq = ((p.rounds.find(r => r.number === p.lastRound) || {}).etiqueta) || "Ronda " + p.lastRound + deN;
  $("ttitle").textContent = p.name || "Timer de torneo";
  $("tsubt").textContent = etq +
    (p.roundtime ? " · rondas de " + p.roundtime + " min" : "");
  $("ronda").textContent = etq +
    (p.phase === "results" ? " · resultados" : " · en curso");
  $("ronda").style.display = "block";
  $("pRonda").textContent = $("tsubt").textContent;
  $("fRonda").textContent = etq;
}, () => {});

/* ▌BLOQUE 29 · Historial, puntos, enlace de ID y archivar ═══════════════════════
   Escucha enlaces (ID que cada jugador comparte) e idsHistorial; enlazarPasados marca con su uid
   las filas de torneos viejos y escribe las claves por ID (jugadores.js). Puntos por puesto.
   archivarTorneo guarda el torneo en historial (público, sin ID) y los ID aparte en idsHistorial.
   Tabla como imagen, recuperar IDs desde archivos viejos y lista del historial. */
/* =========================================================
   13. Historial y puntos por puesto
   ========================================================= */
const R_HIST = ref(db, BASE_T + "/historial");

/* Quien compartio su ID de jugador con esta sala: ID del archivo -> uid de la
   cuenta. El nodo enlaces/<sala> solo lo lee el dueño de la sala, asi que esto
   se engancha recien cuando se confirma que lo eres.

   Si las reglas todavia no estan publicadas en la consola, la lectura falla,
   el mapa queda vacio y se archiva igual: sin marcar las filas, que es
   exactamente como funcionaba antes. */
let ENLACES = {}, CUENTAS_ENL = {};   // CUENTAS_ENL: uid → nombre de quien compartió su ID (para enlazar a mano)
/* «Dónde jugué»: jugo/<uid>/<tienda> = true. El perfil lee también estas tiendas aunque el jugador no las
   siga; sin esto, quien jugó en una tienda que no sigue no veía sus torneos. Es un índice: si falla (reglas
   sin publicar), el torneo queda archivado igual. */
function anotarJugo(uids){
  const r = {};
  (uids || []).forEach(u => { if (u) r["jugo/" + u + "/" + TIENDA] = true; });
  if (Object.keys(r).length) update(ref(db), r).catch(e => console.warn("No se pudo anotar dónde jugó cada jugador", e));
}
/* «Mis partidas» con un toque: a cada fila con cuenta le deja sus rondas (y la baraja de cada rival, sacada de su lista de
   inscripción) en prellenado/<uid>/<tienda>/<torneo>; el jugador las ve en Mis partidas y las anota (salen «verificadas»).
   Las listas: las de los eventos con inscripción de esa semana, por ID de jugador (archivo de TOM), por cuenta o por nombre.
   Es aparte: si falla (reglas sin publicar), el torneo queda archivado igual. Devuelve a cuántos les llegó. */
/* Las listas de las inscripciones de los eventos de ±7 días de la fecha: por ID de jugador, por cuenta y por nombre. */
async function listasCerca(fecha){
  const evs = AGENDA.filter(ev => ev.inscripcion && ev.fecha && Math.abs(Date.parse(ev.fecha) - Date.parse(fecha)) <= 7 * 864e5);
  const L = { porId: {}, porUid: {}, porNom: {}, fm: "", tipo: "" };
  for (const ev of evs){
    const v = (await get(ref(db, "inscripciones/" + TIENDA + "/" + ev.id)).catch(() => null))?.val() || {};
    Object.entries(v).forEach(([uid, ins]) => { if (!ins || !ins.lista) return;
      if (ins.playerId) L.porId[String(ins.playerId)] = ins.lista;
      L.porUid[uid] = ins.lista;
      [[ins.nombre, ins.apellido].filter(Boolean).join(" "), ins.nick].forEach(n => { if (n) L.porNom[normNombre(n)] = ins.lista; }); });
    if (Object.keys(v).length){ L.fm = L.fm || (ev.inscripcion.formato === "expandido" ? "expandido" : "estandar"); L.tipo = L.tipo || tipoDe(ev.tipo || ev.titulo); }
  }
  return L;
}
const listaDe = (L, f, id) => L.porId[String(id || "")] || (f.uid && L.porUid[f.uid]) || (!f.reservado && L.porNom[normNombre(f.name)]) || "";
const arquetipoDe = (lista, base) => { const a = lista && base ? clasificar(pokemonDe(lista, base)).arquetipo : ""; return a && a !== "Sin clasificar" ? a.slice(0, 80) : ""; };

async function enviarPartidas(tid, t, ids){
  if (!t || !t.partidas || !(t.standings || []).some(f => f.uid)) return 0;
  if (!ids) ids = await get(ref(db, "idsHistorial/" + TIENDA + "/" + tid)).then(x => x.val() || {}, () => ({}));
  const L = await listasCerca(t.fecha), { fm, tipo } = L;
  const base = Object.keys(L.porUid).length ? await cargarEstandar() : null;
  /* La baraja que anotó la tienda (barajas del torneo) vale más que la que se deduce de la lista. */
  const barajas = t.standings.map((f, i) => f.b || arquetipoDe(listaDe(L, f, ids[i]), base));
  const rutas = {}, ahora = Date.now(), tienda = nombreDeLaTienda().slice(0, 80);
  t.standings.forEach((f, i) => {
    const r = rondasDesde(t.partidas, i, barajas);
    if (!f.uid || !r.length) return;
    rutas["prellenado/" + f.uid + "/" + TIENDA + "/" + tid] = { f: t.fecha, nombre: String(t.nombre || "Torneo").slice(0, 120), r: r.slice(0, 20), creado: ahora,
      ...(tienda ? { tienda } : {}), ...(fm ? { fm } : {}), ...(tipo ? { tipo } : {}), ...(barajas[i] ? { mia: barajas[i] } : {}) };
  });
  if (Object.keys(rutas).length) await update(ref(db), rutas);
  return Object.keys(rutas).length;
}
/* ID por confirmar. El ID lo escribe cada cuenta en Ajustes y nadie lo comprueba al escribirlo: con poner el ID de otra
   persona, sus resultados de esta tienda pasaban a esa cuenta (y si pedía no salir con su nombre, la fila del otro
   quedaba como «Jugador reservado»). Ahora un ID compartido enlaza torneos solo si está CONFIRMADO en
   enlacesOk/<tienda>/<uid> = { id, por, t }, que escribe solo la tienda: por «inscripcion» (lo confirma el panel solo,
   ver confirmarPorInscripcion) o por «tienda» (aprobado a mano); «rechazo» = la tienda dijo que no es esa persona.
   La confirmación es de ESE ID: si la cuenta cambia de ID, no calza y vuelve a quedar por confirmar.
   Todo pasa por ENLACES, así que archivar, enlazarPasados y recuperar categorías quedan cubiertos de una vez. */
let ENL_TODOS = {}, ENL_OK = {};
const confirmado = (uid, id) => !!ENL_OK[uid] && ENL_OK[uid].id === id && ENL_OK[uid].por !== "rechazo";
const pendientesEnl = () => Object.entries(ENL_TODOS)
  .filter(([uid, e]) => e && e.playerId && !(ENL_OK[uid] && ENL_OK[uid].id === String(e.playerId)))
  .map(([uid, e]) => ({ uid, id: String(e.playerId), nombre: e.nombre || "" }));
/* Las filas de los torneos archivados que tienen ese ID (idsHistorial: solo la tienda lo lee). */
const filasDeId = id => Object.entries(IDS_HIST).flatMap(([tid, ids]) => Object.entries(ids || {})
  .filter(([, x]) => String(x) === id).map(([i]) => ({ tid, t: HIST_P[tid], f: HIST_P[tid] && (HIST_P[tid].standings || [])[i] })).filter(x => x.f));
function armarEnlaces(){
  ENLACES = {}; CUENTAS_ENL = {};
  Object.entries(ENL_TODOS).forEach(([uid, e]) => { if (e && e.nombre) CUENTAS_ENL[uid] = e.nombre; });
  const repetidos = new Set();
  Object.entries(ENL_TODOS).forEach(([uid, e]) => {
    /* publico ausente = sí sale: es como funcionaba todo antes de que
       existiera la opción, y un enlace sin el dato no pidió reservarse. */
    if (!e || !e.playerId) return;
    const id = String(e.playerId);
    if (!confirmado(uid, id)) return;
    if (ENLACES[id] && ENLACES[id].uid !== uid) repetidos.add(id);
    ENLACES[id] = { uid, publico: e.publico !== false };
  });
  /* Si la tienda confirmó el mismo ID en dos cuentas, no se le asignan los torneos a ninguna (si no, la que se
     vincula después le quitaba el historial a la otra). El aviso de «por confirmar» lo advierte antes. */
  /* Confirmadas SIN enlace: cuentas que se inscribieron con su ID sin seguir la tienda ni compartirlo (confirmarPorInscripcion).
     No dijeron si quieren salir con su nombre: la fila queda con el que escribió la tienda (como un torneo de la página). */
  Object.entries(ENL_OK).forEach(([uid, o]) => {
    if (!o || o.por === "rechazo" || !o.id || (ENL_TODOS[uid] && ENL_TODOS[uid].playerId)) return;
    if (ENLACES[o.id] && ENLACES[o.id].uid !== uid) repetidos.add(o.id);
    ENLACES[o.id] = { uid, publico: true };
  });
  repetidos.forEach(id => delete ENLACES[id]);
  enlazarPasados(); pintarHist(); confirmarPorInscripcion();
}
/* Confirmación sola: la misma cuenta se inscribió en la página, con ese ID, a un evento de esta tienda, y en un torneo
   archivado de esos días (±7, como enviarPartidas) la fila de ese ID lleva el nombre de esa inscripción. O sea: quien
   jugó con ese ID es quien se inscribió con esa cuenta.
   ponytail: si la tienda copia a TOM el ID que el jugador escribió al inscribirse, alguien que juega EN PERSONA con el
   ID de otro queda confirmado; para eso está «Quitar» en Jugadores y que la tienda lo vea en la mesa. */
let confirmando = false;
const REVISADO = new Set();
const mismoNombre = (a, b) => normNombre(a) === normNombre(b) || parecido(a, b);
/* Revisa dos cosas, torneo por torneo: (a) los ID compartidos por confirmar y (b) las filas sin cuenta cuyo ID nadie tiene
   confirmado en esta tienda. En (b) basta con que alguien se haya inscrito con su cuenta y ese ID (aunque no siga la tienda
   ni lo haya compartido): al inscribirse ya le dio a la tienda su nombre y su ID, así que no se expone nada nuevo. */
async function confirmarPorInscripcion(){
  if (confirmando || !AGENDA.length) return;
  const pend = new Map(pendientesEnl().map(p => [p.id, p]));
  const tomados = new Set(Object.values(ENL_OK).filter(o => o && o.por !== "rechazo").map(o => o.id));
  const tareas = [];
  Object.entries(IDS_HIST).forEach(([tid, ids]) => {
    const t = HIST_P[tid];
    if (!t) return;
    Object.entries(ids || {}).forEach(([i, x]) => {
      const id = String(x), f = (t.standings || [])[i], p = pend.get(id), k = tid + "|" + id + "|" + (p ? p.uid : "");
      if (!f || REVISADO.has(k)) return;
      if (p ? (!f.uid || f.uid === p.uid) : (!f.uid && !tomados.has(id))) tareas.push({ k, t, f, id, p });
    });
  });
  if (!tareas.length) return;
  confirmando = true;
  const rutas = {}, insc = {}, hechos = new Set();
  try {
    for (const { k, t, f, id, p } of tareas){
      REVISADO.add(k);
      if (hechos.has(id)) continue;
      const evs = AGENDA.filter(ev => ev.inscripcion && ev.fecha && Math.abs(Date.parse(ev.fecha) - Date.parse(t.fecha)) <= 7 * 864e5);
      for (const ev of evs){
        if (!(ev.id in insc)) insc[ev.id] = (await get(ref(db, "inscripciones/" + TIENDA + "/" + ev.id)).catch(() => null))?.val() || {};
        const quien = Object.entries(insc[ev.id]).find(([uid, ins]) => ins && String(ins.playerId || "") === id && (!p || uid === p.uid) &&
          [[ins.nombre, ins.apellido].filter(Boolean).join(" "), ins.nick].some(n => n && mismoNombre(n, f.name)));
        if (!quien) continue;
        const uid = quien[0], o = ENL_OK[uid];
        if (!p && o && (o.por === "rechazo" || o.id !== id)) break;   // la tienda ya decidió otra cosa para esa cuenta
        hechos.add(id);
        rutas["enlacesOk/" + TIENDA + "/" + uid] = { id, por: "inscripcion", t: serverTimestamp() };
        break;
      }
    }
    if (Object.keys(rutas).length) await update(ref(db), rutas);
  } catch(e){ console.warn("No se pudieron confirmar los ID por inscripción", e); }
  confirmando = false;
}
function escucharEnlaces(){
  onValue(ref(db, "enlaces/" + TIENDA), s => { ENL_TODOS = s.val() || {}; armarEnlaces(); }, () => { ENL_TODOS = {}; ENLACES = {}; });
  /* Sin las reglas de enlacesOk publicadas esto falla: ningún ID enlaza solo (lo seguro) hasta publicarlas. */
  onValue(ref(db, "enlacesOk/" + TIENDA), s => { ENL_OK = s.val() || {}; armarEnlaces(); }, () => { ENL_OK = {}; armarEnlaces(); });
  onValue(ref(db, "idsHistorial/" + TIENDA), s => { IDS_HIST = s.val() || {}; enlazarPasados(); confirmarPorInscripcion(); }, () => {});
  /* Jugadores que piden, desde su perfil, que una fila de un torneo archivado quede a su nombre. */
  onValue(ref(db, "reclamos/" + TIENDA), s => { RECLAMOS = s.val() || {}; pintarHist(); }, () => { RECLAMOS = {}; });
}
let RECLAMOS = {};   // reclamos/<tienda>/<uid>/<torneo>~<puesto> = { nombre, fila, creado }

/* Enlazar (o desenlazar, uid vacío) una fila de un torneo archivado con una cuenta: la fila pasa a ser de
   esa persona en su perfil, se anota en «dónde jugué», la base de jugadores aprende su cuenta (así los
   próximos torneos de la página la enlazan solos) y se cierran los pedidos de esa fila. */
async function vincular(tid, i, uid){
  const f = ((HIST_P[tid] || {}).standings || [])[i];
  if (!f) return;
  /* historialVer nuevo: los celulares que guardaron el historial lo bajan de nuevo. */
  await update(ref(db, BASE_T), { ["historial/" + tid + "/standings/" + i + "/uid"]: uid || null, historialVer: Date.now() });
  if (!uid) return;
  anotarJugo([uid]);
  const extra = {};
  const j = Object.entries(BASEJ).find(([, x]) => !x.uid && normNombre(x.nombre) === normNombre(f.name));
  if (j) extra[rutaJ(j[0]) + "/uid"] = uid;
  Object.entries(RECLAMOS).forEach(([u, rs]) => { if (rs && rs[tid + "~" + i]) extra["reclamos/" + TIENDA + "/" + u + "/" + tid + "~" + i] = null; });
  if (Object.keys(extra).length) update(ref(db), extra).catch(e => console.warn("Enlace hecho; no se pudo actualizar la base o los pedidos", e));
}
/* Las cuentas que la tienda conoce, para enlazar a mano: las que compartieron su ID, las de la base de
   jugadores (se inscribieron con su cuenta) y las que pidieron un enlace. */
function cuentasConocidas(){
  const c = { ...CUENTAS_ENL };
  Object.values(BASEJ || {}).forEach(j => { if (j.uid && !c[j.uid]) c[j.uid] = j.nombre; });
  Object.entries(RECLAMOS).forEach(([u, rs]) => { const r = Object.values(rs || {})[0]; if (r && !c[u]) c[u] = r.nombre; });
  return Object.entries(c).sort((a, b) => a[1].localeCompare(b[1]));
}
/* Los ID de cada torneo archivado (idsHistorial/<sala>/<torneo>/<puesto>), en
   un nodo que solo lee la tienda: el historial es público y el ID no viaja.
   Con esto, quien comparte su ID DESPUÉS de jugar también recupera sus torneos
   pasados, aunque el archivo lo tenga con el nombre escrito distinto. Corre en el
   panel del organizador, que es quien puede leer los dos lados. Los torneos
   archivados antes del 29-09-2026 no guardaron ID: esos siguen por nombre. */
let IDS_HIST = {}, enlazando = false;
/* Mientras se reescribe un torneo (recuperar categorías, rehacer claves) no se enlaza: la tabla y sus
   ID llegan por dos oyentes distintos y, entre uno y otro, el orden de la tabla y el de los ID no
   calzan. Así se cruzaron las claves el 20-10-2026 (cada una cayó en la fila de otra persona). */
let reescribiendo = false;
async function enlazarPasados(){
  if (enlazando || reescribiendo) return;
  const rutas = {};
  Object.entries(IDS_HIST).forEach(([tid, ids]) => {
    const t = HIST_P[tid];
    if (!t || !t.standings) return;
    Object.entries(ids || {}).forEach(([i, id]) => {
      const e = ENLACES[String(id)], fila = t.standings[i];
      if (!e || !fila || fila.uid) return;
      const r = "historial/" + tid + "/standings/" + i;
      rutas[r + "/uid"] = e.uid;
      if (!e.publico){ rutas[r + "/name"] = "Jugador reservado"; rutas[r + "/reservado"] = true; }
    });
  });
  /* Misma persona = mismo ID: una clave en todas sus filas, escritas como estén (jugadores.js).
     Va en una escritura aparte: si las reglas todavía no aceptan «clave», el enlace por uid de
     arriba no se pierde. */
  const claves = {};
  Object.entries(planClaves(HIST_P, IDS_HIST)).forEach(([r, v]) => { claves["historial/" + r] = v; });
  if (!Object.keys(rutas).length && !Object.keys(claves).length) return;
  enlazando = true;
  /* historialVer nuevo: los celulares que guardaron el historial lo bajan de nuevo. */
  if (Object.keys(rutas).length) try { await update(ref(db, BASE_T), { ...rutas, historialVer: Date.now() }); anotarJugo(Object.entries(rutas).filter(([r]) => r.endsWith("/uid")).map(([, u]) => u)); }
  catch(e){ avisarError(e, "No se pudo actualizar el historial."); }
  if (Object.keys(claves).length) try { await update(ref(db, BASE_T), { ...claves, historialVer: Date.now() }); } catch(e){ avisarError(e, "No se pudieron guardar los identificadores del historial."); }
  enlazando = false;
}
const R_CFG  = ref(db, BASE_T + "/config");
const PTS_DEF = [12,10,8,7,6,5,4,3], PTS_REST_DEF = 1;
let CFG = { puntos: PTS_DEF, resto: PTS_REST_DEF };

const MESES_L = ["enero","febrero","marzo","abril","mayo","junio","julio",
                 "agosto","septiembre","octubre","noviembre","diciembre"];
function fechaLarga(iso){
  const [a,m,d] = iso.split("-");
  return (+d) + " de " + MESES_L[+m-1] + " de " + a;
}

onValue(R_CFG, snap => {
  const v = snap.val();
  if (v && Array.isArray(v.puntos)) CFG = { puntos: v.puntos, resto: v.resto ?? PTS_REST_DEF };
  OCULTAS = (v && v.tablas) || {}; pintarTimers();
});

/* Barajas del torneo: con el archivo cargado, la tienda anota con qué baraja juega cada uno (para quien no inscribió lista).
   Se guarda al tiro en barajasTorneo/<tienda>/<sala> = { torneo, b: { <clave>: «A + B» } } (otro celular del staff lo ve y no se pierde al
   recargar) y al archivar pasa a cada fila (`b`), que usan Mis partidas (enviarPartidas) y las estadísticas de barajas.
   Clave: «i» + ID de jugador, o «n» + hash del nombre. Si el archivo es de otro torneo (otro nombre), parte vacío. */
const R_BZ = ref(db, "barajasTorneo/" + TIENDA + "/" + SALA);   // aparte de salas/, que se lee en público: la clave lleva el ID
let BZ = { torneo: "", b: {}, c: {} }, BZ_VOC = null, BZ_BASE = null, BZ_L = null, BZ_FIRMA = "", BZ_DELISTA = {};   // BZ_DELISTA: clave → la baraja de su lista inscrita
const claveBz = (p, i, id0 = ID_POR_PUESTO[i]) => { const id = String(id0 || ""); return /^[0-9]{6,8}$/.test(id) ? "i" + id : "n" + hash(normNombre(p.name)); };
const bzDe = () => parsed && BZ.torneo === parsed.name ? BZ.b : {};
const colorDe = () => parsed && BZ.torneo === parsed.name ? BZ.c : {};
function escucharBarajas(){ onValue(R_BZ, s => { const v = s.val() || {}; BZ = { torneo: v.torneo || "", b: v.b || {}, c: v.c || {} }; pintarBarajas(); refrescarBzTn(); }, () => {}); }
/* GLC: además de la baraja, el tipo del mazo («color»). Se anota junto a la baraja (en barajasTorneo/…/c) y al archivar
   pasa a cada fila (`c`). Las claves son las que aceptan las reglas. */
const COLORES = [["planta", "Planta"], ["fuego", "Fuego"], ["agua", "Agua"], ["electrico", "Eléctrico"], ["psiquico", "Psíquico"], ["lucha", "Lucha"],
  ["oscuro", "Oscuro"], ["metalico", "Metálico"], ["hada", "Hada"], ["dragon", "Dragón"], ["incoloro", "Incoloro"]];
const selColor = (attr, k, v, nom) => '<select class="bzColor" ' + attr + '="' + k + '" aria-label="Tipo del mazo de ' + esc(nom) + '"><option value="">Tipo</option>' +
  COLORES.map(([c, t]) => '<option value="' + c + '"' + (c === v ? " selected" : "") + ">" + t + "</option>").join("") + "</select>";
const COLOR_TXT = Object.fromEntries(COLORES);   // para la imagen de la tabla final
/* El vocabulario de Pokémon (para elegir la baraja) se carga una sola vez, para los dos modos. */
let BZ_CARGA = null;
const cargarVocBz = () => BZ_CARGA ??= (async () => { const todos = pokemonTodos(); BZ_BASE = await cargarEstandar().catch(() => null); BZ_VOC = vocabulario(BZ_BASE, await todos); selOpciones(BZ_VOC); })();
async function pintarBarajas(){
  const card = $("bzCard");
  if (SIN_TIENDA){ card.hidden = true; BZ_FIRMA = ""; pintarEtapas(); return; }
  card.hidden = false;
  /* Sin archivo la sección se ve igual, con el aviso: escondida parecía que el torneo no tenía dónde anotar barajas. */
  if (!parsed){
    BZ_FIRMA = ""; $("bzCuenta").textContent = "";
    $("bzLista").innerHTML = '<li class="muted">Carga el archivo del torneo (arriba) para anotar la baraja de cada jugador.</li>';
    return pintarEtapas();
  }
  if (!BZ_VOC){
    $("bzLista").innerHTML = '<li class="muted">Cargando los Pokémon…</li>';
    await cargarVocBz(); BZ_FIRMA = "";
  }
  if (!BZ_L){ BZ_L = {}; listasCerca($("archDate").value || parsed.fecha || new Date().toISOString().slice(0, 10)).then(L => { BZ_L = L; BZ_FIRMA = ""; pintarBarajas(); }).catch(() => {}); }
  const filas = parsed.standings.map((p, i) => {
    const e = ENLACES[String(ID_POR_PUESTO[i] || "")];
    const lista = BZ_L.porId ? listaDe(BZ_L, { ...p, uid: e && e.uid }, ID_POR_PUESTO[i]) : "";
    return { k: claveBz(p, i), name: p.name, deLista: arquetipoDe(lista, BZ_BASE) };
  }).sort((a, b) => a.name.localeCompare(b.name, "es"));
  BZ_DELISTA = Object.fromEntries(filas.map(f => [f.k, f.deLista]));
  const b = bzDe(), c = colorDe(), glc = $("archFm").value === "glc", firma = parsed.name + "|" + glc + "|" + filas.map(f => f.k + f.deLista).join(",");
  if (firma !== BZ_FIRMA){
    BZ_FIRMA = firma;
    $("bzLista").innerHTML = filas.map(f => '<li><div class="bzNom">' + esc(f.name) +
      (f.deLista ? '<small>De su lista: ' + esc(f.deLista) + "</small>" : "") + '</div><div class="bzCampos"><input data-bz="' + f.k + '">' +
      (glc ? selColor("data-bzc", f.k, c[f.k], f.name) : "") + "</div></li>").join("");
    $("bzLista").querySelectorAll("input[data-bz]").forEach(inp => {
      inp.value = b[inp.dataset.bz] || ""; selMontar(inp);
      inp.addEventListener("change", () => guardarBaraja(inp.dataset.bz, canonica(inp.value, BZ_VOC)));
    });
    $("bzLista").querySelectorAll("select[data-bzc]").forEach(sel => sel.addEventListener("change", () => guardarBaraja(sel.dataset.bzc, sel.value, undefined, "c")));
  } else {
    $("bzLista").querySelectorAll("input[data-bz]").forEach(inp => { const v = b[inp.dataset.bz] || ""; if (inp.value !== v){ inp.value = v; selRefrescar(inp); } });
    $("bzLista").querySelectorAll("select[data-bzc]").forEach(sel => { sel.value = c[sel.dataset.bzc] || ""; });
  }
  const n = filas.filter(f => b[f.k] || f.deLista).length;
  $("bzCuenta").textContent = n + " de " + filas.length + " con baraja";
  pintarEtapas();
}
/* torneo: el nombre del archivo, o «pagina:<creado>» para el torneo de la página (un sábado y el siguiente se llaman igual). */
async function guardarBaraja(k, v, torneo = parsed && parsed.name, campo = "b"){   // campo: «b» la baraja, «c» el tipo (GLC)
  const caja = torneo && torneo.startsWith("pagina:") ? $("tnMsg") : $("bzMsg");
  if (!torneo) return;
  try {
    if (BZ.torneo !== torneo) await set(R_BZ, { torneo, ...(v ? { [campo]: { [k]: v } } : {}) });
    else await update(R_BZ, { [campo + "/" + k]: v || null });
    caja.textContent = "";
  } catch(e){ caja.innerHTML = '<span class="err">No se guardó la baraja: ' + esc(mensajeConexion(e)) + "</span>"; }
}

/* El formato que sugiere el nombre del torneo («GLC», «Expandido»); la tienda lo corrige con el selector. */
const FM_OPC = [["estandar", "Estándar"], ["expandido", "Expandido"], ["glc", "GLC"]];
const fmDeNombre = n => /expandid/i.test(n || "") ? "expandido" : /\bglc\b|gym leader/i.test(n || "") ? "glc" : "estandar";
async function archivarTorneo(){
  if (!parsed) return;
  if (parsed.phase !== "results"){
    if (!confirm("Todavía hay mesas sin resultado en la ronda "+parsed.lastRound+".\n¿Archivar igual?")) return;
  }
  const f = $("archDate").value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)){
    $("archMsg").innerHTML = '<span class="err">Elige la fecha del torneo antes de archivar.</span>';
    return;
  }
  $("archMsg").textContent = "Archivando…";
  const registro = {
    nombre: parsed.name,
    fecha: f,
    mes: f.slice(0,7),
    rondas: parsed.lastRound,
    jugadores: parsed.standings.length,
    ...($("archJuego").value.trim() ? { juego: $("archJuego").value.trim().replace(/\s+/g, " ") } : {}),
    fm: $("archFm").value,   // Estándar / Expandido / GLC: separa las barajas en el Meta de Chile
    /* La tabla de clasificación es la del timer desde donde se archiva. */
    ...(numTimer(SALA) > 1 ? { timer: numTimer(SALA) } : {}),
    /* La fila lleva el uid solo si ese jugador compartio su ID con la sala.
       Es lo que despues deja que su perfil reconozca el torneo sin depender de
       que el nombre este escrito igual que en el archivo. El ID no viaja: el uid
       no le dice nada a nadie que no sea su dueño. */
    /* Quien apagó «salir con mi nombre» queda como «Jugador reservado» en lo
       que se publica. El puesto, el récord y el uid se quedan: su perfil lo
       sigue encontrando y la tabla sigue cuadrando, pero nadie más lee el
       nombre. Solo alcanza a quien compartió su ID con esta sala: sin eso,
       la tienda no tiene cómo saber cuál fila es la suya. */
    standings: parsed.standings.map((p, i) => {
      const e = ENLACES[String(ID_POR_PUESTO[i] || "")];
      const fila = { place:p.place, name:p.name, w:p.w, l:p.l, t:p.t, pts:p.pts };
      if (p.cat != null) fila.cat = p.cat;   // 0 Junior, 1 Senior, 2 Masters: el puesto es dentro de su categoría
      const b = bzDe()[claveBz(p, i)]; if (b) fila.b = b;   // la baraja que anotó la tienda (barajas del torneo)
      const c = $("archFm").value === "glc" && colorDe()[claveBz(p, i)]; if (c) fila.c = c;   // y en GLC, su tipo
      if (e){
        fila.uid = e.uid;
        if (!e.publico){ fila.name = "Jugador reservado"; fila.reservado = true; }
      }
      return fila;
    }),
    partidas: DUELOS,
    creado: Date.now()
  };
  const enlazadas = registro.standings.filter(f => f.uid).length;
  const ids = {};
  ID_POR_PUESTO.forEach((id, i) => { if (/^[0-9]{6,8}$/.test(String(id || ""))) ids[i] = String(id); });
  try {
    const clave = push(R_HIST).key;
    await conTimeout(set(ref(db, BASE_T + "/historial/" + clave), registro), 15000);
    /* Aparte y sin bloquear: si las reglas nuevas no están publicadas, se archiva igual. */
    if (Object.keys(ids).length) set(ref(db, "idsHistorial/" + TIENDA + "/" + clave), ids).catch(e => avisarError(e));
    if (BZ.torneo) set(R_BZ, null).catch(() => {});   // ya quedaron en cada fila
    anotarJugo(registro.standings.map(f => f.uid));
    enviarPartidas(clave, registro, ids).catch(e => console.warn("No se pudieron dejar las partidas para Mis partidas", e));
    posicionesAlCerrar();
    $("archMsg").innerHTML = '<span class="ok">Archivado ✓ ' + esc(parsed.name) +
                             ' &middot; ' + fechaLarga(f) +
                             (enlazadas ? ' &middot; ' + enlazadas +
                               (enlazadas === 1 ? ' jugador enlazado' : ' jugadores enlazados')
                              : '') + '</span>';
  } catch(e){ $("archMsg").innerHTML = '<span class="err">'+mensajeConexion(e)+'</span>'; }
}
$("archiveBtn").onclick = archivarTorneo;

/* La tabla como imagen para compartir. Quien pidió no salir con su nombre
   sale como «Jugador reservado», igual que en lo que se archiva. */
/* En la sala de invitado no hay tienda: la imagen dice «Tabla final». */
const nombreDeLaTienda = () => SIN_TIENDA ? "" : nombreTienda((TIENDA_P || {}).perfil || null, TIENDA);
$("tablaFmt").onchange = pintarOrdenGeneral;
$("tablaOrdenReset").onclick = () => { if (GENERAL0){ GENERAL = { filas: GENERAL0.filas.slice(), ids: GENERAL0.ids.slice() }; pintarOrdenGeneral(); } };
$("tablaBtn").onclick = () => {
  if (!parsed) return;
  /* General (si la hay y está elegida): todos juntos, sin títulos de categoría. Si no, la del archivo. */
  const gen = GENERAL && $("tablaFmt").value === "general";   // en el orden que quedó (calculado o corregido a mano)
  const [filas, idsF] = gen ? [GENERAL.filas, GENERAL.ids] : [parsed.standings, ID_POR_PUESTO];
  const b = bzDe();   // la baraja de cada uno: la que anotó la tienda o, si no, la de su lista inscrita
  abrirTabla({ torneo: parsed.name, fecha: $("archDate").value, tienda: nombreDeLaTienda(), barajas: !SIN_TIENDA,
    filas: filas.map((p, i) => {
      const e = ENLACES[String(idsF[i] || "")], k = claveBz(p, i, idsF[i]);
      return { puesto: gen ? i + 1 : p.place, nombre: e && !e.publico ? "Jugador reservado" : p.name, w: p.w, l: p.l, t: p.t, pts: p.pts, cat: gen ? undefined : p.cat,
               baraja: b[k] || BZ_DELISTA[k] || "", tipo: $("archFm").value === "glc" ? COLOR_TXT[colorDe()[k]] : undefined };
    }) });
};

/* La imagen de la tabla final: el diseño se elige con vista previa antes de descargarla. «Con una foto»: una imagen del
   aparato solo para esta tabla (no se sube a ningún lado). Lo elegido, salvo la foto, se recuerda en este aparato. */
const TF = { datos: null, elegido: "tienda", foto: "", seq: 0, cv: null };
try { const v = localStorage.getItem(LS("tablaImg")); if (v === "play" || v === "clara") TF.elegido = v; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
async function tfDibujar(){
  const mi = ++TF.seq, el = TF.elegido;
  document.querySelectorAll("[data-tf]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tf === el)));
  $("tfPrev").setAttribute("aria-busy", "true"); $("tfBajar").disabled = true; $("tfMsg").textContent = "";
  const estilo = el === "foto" ? { tipo: "imagen", fondo: TF.foto, oscuro: 55 } : el === "clara" ? { tipo: "color", color1: "#F4F1E8" } : estiloImagenes();
  try {
    const cv = await (await tablaFinal()).dibujarTabla({ ...TF.datos, estilo, plantilla: el === "play" ? "play" : "" });
    if (mi !== TF.seq) return;   // se eligió otro mientras dibujaba
    TF.cv = cv; cv.style.cssText = "width:100%;height:auto;display:block"; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Vista previa de la imagen");
    $("tfPrev").replaceChildren(cv); $("tfBajar").disabled = false;
  } catch(e){ if (mi === TF.seq) $("tfMsg").innerHTML = '<span class="err">No se pudo armar la imagen.</span>'; }
  if (mi === TF.seq) $("tfPrev").removeAttribute("aria-busy");
}
async function abrirTabla(datos){
  TF.datos = datos; TF.cv = null;
  const n = datos.filas.filter(f => f.baraja).length;
  $("tfNota").textContent = n ? "Con la baraja de " + n + " de " + datos.filas.length + " jugadores (las anotadas en «Barajas» o las de su lista)."
    : datos.barajas ? "Si anotas con qué baraja jugó cada uno (en «Barajas», más arriba), sale en la imagen." : "";
  $("tfPrev").replaceChildren();
  $("tfDlg").showModal();
  const e = await estiloImagenes();
  $("tfMuestra").style.background = e.tipo === "imagen" && e.fondo ? "center/cover url(" + JSON.stringify(e.fondo) + ")"
    : e.tipo === "degradado" ? "linear-gradient(" + (e.dir || "to bottom") + "," + e.color1 + "," + e.color2 + ")" : e.color1 || "linear-gradient(#1B2C49,#121E30)";
  tfDibujar();
}
document.querySelectorAll("[data-tf]").forEach(b => b.onclick = () => {
  if (b.dataset.tf === "foto" && (!TF.foto || TF.elegido === "foto")) return $("tfFoto").click();   // sin foto, o tocada de nuevo: elegir (otra)
  TF.elegido = b.dataset.tf;
  if (TF.elegido !== "foto") try { localStorage.setItem(LS("tablaImg"), TF.elegido); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  tfDibujar();
});
$("tfFoto").onchange = e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (!f) return;
  if (TF.foto) URL.revokeObjectURL(TF.foto);
  TF.foto = URL.createObjectURL(f); TF.elegido = "foto";
  $("tfMuestraFoto").style.backgroundImage = "url(" + JSON.stringify(TF.foto) + ")"; $("tfMuestraFoto").classList.add("con");
  $("tfFotoTxt").textContent = "Tócala de nuevo para cambiarla";
  tfDibujar();
};
$("tfBajar").onclick = async () => {
  if (!TF.cv) return;
  try { await (await tablaFinal()).entregarImagen(TF.cv, "tabla-" + (TF.datos.torneo || "torneo"), TF.datos.torneo || "Tabla final"); }
  catch(e){ $("tfMsg").innerHTML = '<span class="err">No se pudo descargar.</span>'; }
};

/* Torneos archivados antes de que se guardaran los ID: su archivo se lee de
   nuevo y se empareja con su torneo del historial por nombre, cantidad de
   jugadores y la tabla fila por fila (es el mismo cálculo que al archivar).
   No toca el torneo en curso: importarArchivo no escribe nada global. */
const nomRec = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const mismaFila = (a, b) => a && (a.reservado || nomRec(a.name) === nomRec(b.name)) && a.w === b.w && a.l === b.l && a.t === b.t;
$("recBtn").onclick = () => $("recArchivos").click();
$("recArchivos").onchange = async e => {
  const archivos = [...e.target.files]; e.target.value = "";
  if (!archivos.length) return;
  $("recMsg").textContent = "Leyendo…";
  let ok = 0, sin = [];
  for (const f of archivos){
    let d, ids;
    try { ({ parsed: d, ids } = importarArchivo(await f.arrayBuffer())); }
    catch(err){ sin.push(f.name); continue; }
    let cand = Object.entries(HIST_P).filter(([, t]) => t.nombre === d.name && (t.standings || []).length === d.standings.length &&
      d.standings.every((b, i) => mismaFila(t.standings[i], b)));
    if (cand.length > 1 && d.fecha) cand = cand.filter(([, t]) => t.fecha === d.fecha);
    const v = {};
    ids.forEach((id, i) => { if (/^[0-9]{6,8}$/.test(String(id || ""))) v[i] = String(id); });
    if (!cand.length || !Object.keys(v).length){ sin.push(f.name); continue; }
    try { await Promise.all(cand.map(([tid]) => set(ref(db, "idsHistorial/" + TIENDA + "/" + tid), v))); ok++; }
    catch(err){ sin.push(f.name); }
  }
  $("recMsg").textContent = (ok ? ok + (ok === 1 ? " torneo recuperado." : " torneos recuperados.") : "") +
    (sin.length ? " Sin torneo archivado que calce: " + sin.join(", ") + "." : "");
};

/* Torneos archivados antes de que la tabla se dividiera por categoría: su archivo se lee de nuevo y se
   busca su torneo del historial por nombre, cantidad de jugadores y las filas (nombre y récord), sin
   importar el orden —el archivado está en el orden de antes—. Se rehace su tabla como al archivar hoy:
   cada categoría con su puesto, las partidas en el orden nuevo y los ID. El uid de cada fila sale del
   enlace de su ID con la tienda, igual que al archivar; sin ID, se conserva el de la fila de antes. */
const filaRecCat = p => nomRec(p.name) + "|" + p.w + "-" + p.l + "-" + p.t;
const recRecCat = p => p.w + "-" + p.l + "-" + p.t;
function calzaSinOrden(viejas, nuevas){
  if (viejas.length !== nuevas.length) return false;
  const cuenta = (xs, k) => xs.reduce((m, p) => (m[k(p)] = (m[k(p)] || 0) + 1, m), {});
  const rv = cuenta(viejas, recRecCat), rn = cuenta(nuevas, recRecCat);
  if (Object.keys(rv).some(k => rv[k] !== rn[k])) return false;
  const nn = cuenta(nuevas, filaRecCat), usados = {};
  return viejas.every(p => p.reservado || ((usados[filaRecCat(p)] = (usados[filaRecCat(p)] || 0) + 1) <= (nn[filaRecCat(p)] || 0)));
}
$("recCatBtn").onclick = () => $("recCatArchivos").click();

/* Rehacer las claves: todas las de la tienda fuera y de nuevo con planClaves desde idsHistorial, en una
   sola escritura y sin enlazar en medio. Al final, cuántas claves quedaron con más de un nombre
   (suele ser la misma persona escrita distinto; si son muchas, algún ID quedó mal). */
$("recClavesBtn").onclick = async () => {
  if (!confirm("¿Rehacer las claves de los jugadores de todos los torneos archivados?\n\nNo cambia nombres, récords, categorías ni puestos: solo cómo se junta a cada persona entre torneos.")) return;
  $("recClavesBtn").disabled = true; $("recClavesMsg").textContent = "Rehaciendo…";
  const limpio = {}, rutas = {};
  Object.entries(HIST_P || {}).forEach(([tid, t]) => {
    limpio[tid] = { ...t, standings: (t.standings || []).map(({ clave, claveN, ...f }) => f) };
    (t.standings || []).forEach((f, i) => { const r = "historial/" + tid + "/standings/" + i;
      if (f.clave !== undefined) rutas[r + "/clave"] = null; if (f.claveN !== undefined) rutas[r + "/claveN"] = null; });
  });
  const plan = planClaves(limpio, IDS_HIST);   // { "<torneo>/standings/<i>/clave": valor }
  Object.entries(plan).forEach(([r, v]) => rutas["historial/" + r] = v);
  reescribiendo = true;
  try {
    await conTimeout(update(ref(db, BASE_T), { ...rutas, historialVer: Date.now() }), 20000);
    const nombres = {};
    Object.entries(limpio).forEach(([tid, t]) => t.standings.forEach((f, i) => { const c = plan[tid + "/standings/" + i + "/clave"];
      if (c && !f.reservado) (nombres[c] = nombres[c] || new Set()).add(nomRec(f.name)); }));
    const raras = Object.values(nombres).filter(x => x.size > 1).length;
    $("recClavesMsg").textContent = "Listo: claves rehechas." + (raras ? " " + raras + (raras === 1 ? " clave junta" : " claves juntan") +
      " nombres escritos distinto: revisa que sean la misma persona." : "");
  } catch(e){ $("recClavesMsg").textContent = mensajeConexion(e); }
  finally { reescribiendo = false; $("recClavesBtn").disabled = false; }
};
$("recCatArchivos").onchange = async e => {
  const archivos = [...e.target.files]; e.target.value = "";
  if (!archivos.length) return;
  $("recCatMsg").textContent = "Leyendo…";
  let ok = 0; const sin = [], sinCat = [];
  for (const f of archivos){
    let r;
    try { r = importarArchivo(await f.arrayBuffer()); } catch(err){ sin.push(f.name); continue; }
    const d = r.parsed;
    if (!d.standings.some(p => p.cat != null)){ sinCat.push(f.name); continue; }
    let cand = Object.entries(HIST_P).filter(([, t]) => t.nombre === d.name && calzaSinOrden(t.standings || [], d.standings));
    if (cand.length > 1 && d.fecha) cand = cand.filter(([, t]) => t.fecha === d.fecha);
    if (!cand.length){ sin.push(f.name); continue; }
    try {
      for (const [tid, t] of cand){
        /* la fila de antes de cada persona (por nombre y récord), para conservar su uid si no tiene ID */
        const antes = {}; (t.standings || []).forEach(p => (antes[filaRecCat(p)] = antes[filaRecCat(p)] || []).push(p));
        const standings = d.standings.map((p, i) => {
          const fila = { place: p.place, name: p.name, w: p.w, l: p.l, t: p.t, pts: p.pts };
          if (p.cat != null) fila.cat = p.cat;
          const e = ENLACES[String(r.ids[i] || "")], vieja = (antes[filaRecCat(p)] || []).shift();
          const uid = e ? e.uid : vieja && vieja.uid, reservado = e ? !e.publico : vieja && vieja.reservado;
          if (uid) fila.uid = uid;
          if (reservado){ fila.name = "Jugador reservado"; fila.reservado = true; }
          return fila;
        });
        const ids = {};
        r.ids.forEach((id, i) => { if (/^[0-9]{6,8}$/.test(String(id || ""))) ids[i] = String(id); });
        /* La tabla, sus partidas y sus ID en UNA escritura, y sin enlazar en medio (ver enlazarPasados).
           Las filas nuevas van sin clave: enlazarPasados les pone la de su ID al terminar.
           historialVer nuevo: los celulares que guardaron el historial lo bajan de nuevo. */
        reescribiendo = true;
        try {
          await update(ref(db), { [BASE_T + "/historial/" + tid + "/standings"]: standings, [BASE_T + "/historial/" + tid + "/partidas"]: r.duelos,
            ["idsHistorial/" + TIENDA + "/" + tid]: Object.keys(ids).length ? ids : null, [BASE_T + "/historialVer"]: Date.now() });
        } finally { reescribiendo = false; }
      }
      ok++;
    } catch(err){ sin.push(f.name); }
  }
  enlazarPasados();   // ya con la tabla y los ID nuevos juntos
  $("recCatMsg").textContent = (ok ? ok + (ok === 1 ? " torneo quedó con sus categorías." : " torneos quedaron con sus categorías.") : "") +
    (sinCat.length ? " Sin categorías en el archivo: " + sinCat.join(", ") + "." : "") +
    (sin.length ? " Sin torneo archivado que calce: " + sin.join(", ") + "." : "");
};

onValue(R_HIST, snap => {
  HIST_P = snap.val() || {}; pintarInsPanel(); pintarJuegos(); enlazarPasados(); pintarHist(); confirmarPorInscripcion();
});
let HIST_ABIERTO = null;   // el torneo archivado cuyos jugadores se están mirando (para enlazarlos)
function pintarHist(){
  const items = Object.entries(HIST_P || {}).sort((a,b) => (b[1].creado||0) - (a[1].creado||0));
  if (!$("histList")) return;
  if (!items.length){ $("histList").textContent = "Aún no hay torneos archivados."; return; }
  $("histList").innerHTML = "";
  /* Pedidos de los jugadores («soy yo» desde su perfil): aceptar enlaza la fila con su cuenta. */
  const pedidos = Object.entries(RECLAMOS).flatMap(([u, rs]) => Object.entries(rs || {}).map(([k, r]) => ({ u, k, r })));
  if (pedidos.length){
    const caja = document.createElement("div");
    caja.className = "pedidosEnl";
    caja.innerHTML = '<b>Piden enlazar su resultado (' + pedidos.length + ')</b>' + pedidos.map(({ u, k, r }, n) => {
      const [tid, i] = k.split("~"), t = HIST_P[tid], f = t && (t.standings || [])[i];
      const libre = f && !f.uid;
      return '<div class="row pedido"><span style="flex:1"><b>' + esc(r.nombre) + "</b> dice que es «" + esc(r.fila) + "» en " +
        (t ? esc(t.nombre) + " · " + esc(t.fecha) : "un torneo que ya no está") + (f && f.uid ? " (esa fila ya tiene cuenta)" : "") + "</span>" +
        (libre ? '<button class="small" data-aceptar="' + n + '">Aceptar</button>' : "") +
        '<button class="small sec" data-rechazar="' + n + '">' + (libre ? "Rechazar" : "Quitar") + "</button></div>";
    }).join("");
    caja.querySelectorAll("[data-aceptar]").forEach(b => b.onclick = async () => {
      const { u, k } = pedidos[+b.dataset.aceptar], [tid, i] = k.split("~");
      b.disabled = true;
      try { await vincular(tid, +i, u); } catch(e){ b.disabled = false; alert(mensajeConexion(e)); }
    });
    caja.querySelectorAll("[data-rechazar]").forEach(b => b.onclick = () => {
      const { u, k } = pedidos[+b.dataset.rechazar];
      remove(ref(db, "reclamos/" + TIENDA + "/" + u + "/" + k)).catch(e => alert(mensajeConexion(e)));
    });
    $("histList").appendChild(caja);
  }
  /* ID compartidos que la tienda todavía no confirma: con lo que dicen sus torneos de ese ID, para decidir. */
  const pend = pendientesEnl();
  if (pend.length){
    const caja = document.createElement("div");
    caja.className = "pedidosEnl idsPend";
    caja.innerHTML = '<b>ID de jugador por confirmar (' + pend.length + ')</b><span class="muted">Confirma solo si sabes que ese ID es de esa persona: ' +
      "sus torneos con ese ID pasan a su cuenta. Se confirman solos cuando se inscribe con su cuenta y juega con ese ID.</span>" +
      pend.map((p, n) => {
        const fs = filasDeId(p.id), noms = [...new Set(fs.map(x => x.f.name).filter(x => x && x !== "Jugador reservado"))].slice(0, 2);
        const otra = Object.entries(ENL_OK).some(([u, o]) => u !== p.uid && o && o.id === p.id && o.por !== "rechazo");
        return '<div class="row pedido"><span style="flex:1"><b>' + esc(p.nombre) + "</b> dice tener el ID " + esc(p.id) + ". " +
          (fs.length ? (noms.length ? "En tus torneos ese ID es «" + noms.map(esc).join("», «") + "»" : "Ese ID está en tus torneos") +
            " (" + fs.length + (fs.length === 1 ? " torneo)." : " torneos).") : "Ese ID todavía no aparece en tus torneos.") +
          (otra ? ' <b class="err">Otra cuenta ya tiene este ID confirmado.</b>' : "") + "</span>" +
          '<button class="small" data-confid="' + n + '">Confirmar</button><button class="small sec" data-rechid="' + n + '">No es esa persona</button></div>';
      }).join("");
    const marcar = (b, por) => {
      const p = pend[+(b.dataset.confid ?? b.dataset.rechid)];
      b.disabled = true;
      set(ref(db, "enlacesOk/" + TIENDA + "/" + p.uid), { id: p.id, por, t: serverTimestamp() }).catch(e => { b.disabled = false;
        alert(/permission/i.test(e.code || e.message || "") ? "No se pudo guardar: falta actualizar los permisos del sitio. Avisa a ByePass." : mensajeConexion(e)); });
    };
    caja.querySelectorAll("[data-confid]").forEach(b => b.onclick = () => marcar(b, "tienda"));
    caja.querySelectorAll("[data-rechid]").forEach(b => b.onclick = () => marcar(b, "rechazo"));
    $("histList").appendChild(caja);
  }
  items.forEach(([id, t]) => {
    const row = document.createElement("div");
    row.className = "row";
    row.style.cssText = "align-items:center;padding:6px 0;border-bottom:1px solid var(--divider)";
    row.innerHTML = '<span style="flex:1">' + (t.juego ? '<span class="chipJuego">' + esc(t.juego) + "</span>" : "") + esc(t.nombre) + ' &middot; ' + esc(t.fecha) +
                    ' &middot; ' + t.jugadores + ' jugadores</span>';
    /* Con más de un timer, a qué tabla suma. Los archivados antes del
       01-10-2026 quedaron todos en la del timer 1. */
    const ns = [...new Set([...Object.keys(HAY).map(Number), t.timer || 1])].sort((a, b) => a - b);
    if (ns.length > 1){
      const s = document.createElement("select");
      s.title = "Tabla de clasificación"; s.style.marginRight = "6px";
      s.innerHTML = ns.map(n => '<option value="' + n + '"' + (n === (t.timer || 1) ? " selected" : "") + ">Tabla: " + esc(nombreTimer(n)) + "</option>").join("");
      s.onchange = async () => {
        const n = +s.value;
        /* historialVer nuevo: los celulares que guardaron el historial lo bajan de nuevo. */
        try { await update(ref(db, BASE_T), { ["historial/" + id + "/timer"]: n > 1 ? n : null, historialVer: Date.now() }); }
        catch(e){ s.value = t.timer || 1; alert(mensajeConexion(e)); }
      };
      row.appendChild(s);
    }
    /* El formato del torneo (los archivados antes no lo traen: se deduce del nombre). Cambiarlo recalcula el Meta de Chile. */
    const sf = document.createElement("select");
    sf.title = "Formato del torneo: separa sus barajas en el Meta de Chile"; sf.style.marginRight = "6px";
    sf.innerHTML = FM_OPC.map(([v, tx]) => '<option value="' + v + '">' + tx + "</option>").join("");
    sf.value = t.fm || fmDeNombre(t.nombre);
    sf.onchange = async () => {
      try { await update(ref(db, BASE_T), { ["historial/" + id + "/fm"]: sf.value, historialVer: Date.now() }); }
      catch(e){ sf.value = t.fm || fmDeNombre(t.nombre); avisarError(e, "No se pudo cambiar el formato. Revisa la conexión e inténtalo de nuevo."); }
    };
    row.appendChild(sf);
    const b = document.createElement("button");
    b.className = "small sec"; b.textContent = "Borrar";
    b.onclick = async () => {
      if (!confirm('¿Borrar "' + t.nombre + '" del historial? Dejará de sumar a la clasificación.')) return;
      /* historialVer nuevo: los celulares que guardaron el historial
         (historial.js) lo bajan de nuevo, sin este torneo. */
      b.disabled = true;
      try { await update(ref(db), { [BASE_T + "/historial/" + id]: null, [BASE_T + "/historialVer"]: Date.now(), ["idsHistorial/" + TIENDA + "/" + id]: null }); }
      catch(e){ avisarError(e, "No se pudo borrar el torneo. Puedes volver a intentarlo."); }
      finally { b.disabled = false; }
    };
    row.appendChild(b);
    const bj = document.createElement("button");
    bj.className = "small sec"; bj.textContent = HIST_ABIERTO === id ? "Cerrar" : "Jugadores";
    bj.title = "Ver cada fila y enlazarla con la cuenta de su jugador";
    bj.onclick = () => { HIST_ABIERTO = HIST_ABIERTO === id ? null : id; pintarHist(); };
    row.insertBefore(bj, b);
    /* la imagen de la tabla final, también después de archivar: con las barajas que quedaron en cada fila (b) */
    const bi = document.createElement("button");
    bi.className = "small sec"; bi.textContent = "Imagen";
    bi.title = "La tabla final como imagen, con las barajas anotadas";
    bi.onclick = () => abrirTabla({ torneo: t.nombre, fecha: t.fecha, tienda: nombreDeLaTienda(),
      filas: Object.values(t.standings || {}).filter(Boolean).map(f => ({ puesto: f.place, nombre: f.name, w: f.w || 0, l: f.l || 0, t: f.t || 0, pts: f.pts || 0, cat: f.cat, baraja: f.b || "", tipo: COLOR_TXT[f.c] })) });
    row.insertBefore(bi, b);
    if (t.partidas){
      const bp = document.createElement("button");
      bp.className = "small sec"; bp.textContent = "Enviar partidas";
      bp.title = "Deja a cada jugador con cuenta sus rondas en «Mis partidas», para que las anote con un toque (con la baraja de cada rival, si se inscribieron con lista)";
      bp.onclick = async () => {
        bp.disabled = true;
        try { const n = await enviarPartidas(id, t); bp.textContent = n ? "Enviadas a " + n : "Nadie con cuenta"; }
        catch(e){ bp.disabled = false; alert(mensajeConexion(e)); }
      };
      row.insertBefore(bp, b);
    }
    $("histList").appendChild(row);
    if (HIST_ABIERTO === id) $("histList").appendChild(filasEnlace(id, t));
  });
}
/* Las filas de un torneo archivado: con cuenta o sin ella, para enlazar a mano las que faltan. Las de
   «Jugador reservado» no se tocan: sin su cuenta, la fila se queda sin nombre. */
function filasEnlace(tid, t){
  const cuentas = cuentasConocidas(), nomDe = Object.fromEntries(cuentas);
  const opciones = '<option value="">Enlazar con una cuenta…</option>' + cuentas.map(([u, n]) => '<option value="' + esc(u) + '">' + esc(n) + "</option>").join("");
  const div = document.createElement("div");
  div.className = "filasEnl";
  div.innerHTML = (cuentas.length ? "" : '<div class="muted">La tienda todavía no conoce ninguna cuenta. Se conocen cuando un jugador se inscribe con su cuenta, comparte su ID con la tienda o pide el enlace desde su perfil.</div>') +
    (t.standings || []).map((f, i) => '<div class="row filaEnl"><span style="flex:1">' + f.place + "º " + esc(f.name) + "</span>" +
      (f.uid ? '<span class="muted">' + (nomDe[f.uid] ? "Cuenta de " + esc(nomDe[f.uid]) : "Con cuenta") + "</span>" +
               (f.reservado ? "" : '<button class="small sec" data-desenl="' + i + '">Quitar</button>')
             : cuentas.length ? '<select data-enl="' + i + '" aria-label="Enlazar a ' + esc(f.name) + ' con una cuenta">' + opciones + "</select>" : '<span class="muted">Sin cuenta</span>') +
      "</div>").join("");
  div.querySelectorAll("[data-enl]").forEach(s => s.onchange = async () => {
    if (!s.value) return;
    const f = t.standings[+s.dataset.enl];
    if (!confirm("¿Enlazar «" + f.name + "» con la cuenta de " + nomDe[s.value] + "?\n\nEl resultado pasa a su perfil.")) { s.value = ""; return; }
    s.disabled = true;
    try { await vincular(tid, +s.dataset.enl, s.value); } catch(e){ s.disabled = false; s.value = ""; alert(mensajeConexion(e)); }
  });
  div.querySelectorAll("[data-desenl]").forEach(b => b.onclick = async () => {
    if (!confirm("¿Quitar la cuenta de esta fila? El resultado sale del perfil de esa persona.")) return;
    b.disabled = true;
    try { await vincular(tid, +b.dataset.desenl, null); } catch(e){ b.disabled = false; alert(mensajeConexion(e)); }
  });
  return div;
}

/* ▌BLOQUE 30 · Torneo de la página ══════════════════════════════════════════════
   Correr un suizo en la página con torneo.js: crear, inscribir, emparejar, anotar resultados, top
   cut, publicar cada cambio en pairings y archivar en el historial. */
/* =========================================================
   12d. Torneo de la página
   Dos caminos para lo mismo: el torneo se arma afuera y el panel lee su archivo, o la
   página lo corre sola con torneo.js. Los dos publican el mismo pairings (lo
   que ven la pantalla y los celulares) y archivan igual en el historial.
   La base de jugadores es de la TIENDA (jugadores/<tienda>); el torneo, de
   cada TIMER (salas/<sala>/torneo), así se pueden correr dos a la vez.
   ========================================================= */
const R_TN = ref(db, BASE + "/torneo");
const rutaT = k => BASE + "/torneo" + (k ? "/" + k : "");
const rutaJ = id => "jugadores/" + TIENDA + (id ? "/" + id : "");
let TN = null, BASEJ = {}, MODO = "archivo", modoLeido = false;

/* ── Las tres secciones (jugadores, rondas, cierre) están siempre abiertas; junto a cada título va cómo va esa parte.
   Desde archivo no se sabe cuál es la última ronda: se da por terminada cuando la ronda leída llega a las rondas
   suizas y tiene todos los resultados. */
let RES_TN = ["", "", ""];
function pintarEtapas(){
  let res = RES_TN;
  if (MODO !== "pagina"){
    const tot = parseInt($("rondasTot").value, 10) || 0, bz = $("bzCard").hidden ? "" : $("bzCuenta").textContent;
    const fin = parsed && tot && parsed.lastRound >= tot && parsed.phase === "results";
    res = [!parsed ? "Carga el archivo del torneo" : parsed.standings.length + " jugadores" + (bz ? " · " + bz : ""),
           !parsed ? "Todavía no empieza" : "Ronda " + parsed.lastRound + (tot ? " de " + tot : "") + (parsed.phase === "results" ? " · con todos los resultados" : " · en juego"),
           SIN_TIENDA ? "La imagen de la tabla final" : fin ? "Listo para archivar" : "Cuando termine la última ronda"];
  }
  [1, 2, 3].forEach(i => $("et" + i + "Res").textContent = res[i - 1]);
}
$("rondasTot").addEventListener("change", () => pintarEtapas());
$("archFm").addEventListener("change", () => { BZ_FIRMA = ""; pintarBarajas(); });   // en GLC aparece el tipo junto a cada baraja

/* ── Barajas del torneo de la página: en las mismas barajasTorneo que desde archivo (solo las lee el staff: en salas/
   las vería cualquiera, también el rival de la mesa). Clave «j» + hash del jugador de la base. La anotada vale más que
   la de su lista inscrita (como desde archivo). Al archivar, la anotada pasa a cada fila (`b`). */
const tnClaveBz = () => TN ? ("pagina:" + (TN.creado || TN.nombre)).slice(0, 200) : "";
const claveBzJ = id => "j" + hash(id);
const bzTn = () => TN && BZ.torneo === tnClaveBz() ? BZ.b : {};
const colorTn = () => TN && BZ.torneo === tnClaveBz() ? BZ.c : {};
const FM_TN = {};   // el formato elegido para cada torneo de la página (el selector se vuelve a pintar con cada cambio)
const fmTn = () => FM_TN[tnClaveBz()] || fmDeNombre(TN && TN.nombre);
let BZ_LT = { clave: "", L: null };   // las listas inscritas de la semana del torneo
function deListaTn(id){
  if (!TN || !BZ_BASE) return "";
  const clave = tnClaveBz();
  if (BZ_LT.clave !== clave){ BZ_LT = { clave, L: null };
    listasCerca(TN.fecha).then(L => { if (BZ_LT.clave === clave){ BZ_LT.L = L; pintarTorneo(); } }).catch(() => {}); }
  if (!BZ_LT.L) return "";
  const j = (TN.jugadores || {})[id] || {};
  return arquetipoDe(listaDe(BZ_LT.L, { name: j.nombre || "", uid: (BASEJ[id] || {}).uid }, ""), BZ_BASE);
}
const barajaTn = id => bzTn()[claveBzJ(id)] || deListaTn(id);
function filasBzTn(ids, quitar){
  return '<ul class="bzLista">' + ids.map(id => {
    const J = TN.jugadores[id], dl = deListaTn(id);
    return '<li><div class="bzNom">' + esc(J.nombre) + (quitar ? ' <button class="bzQuitar" type="button" data-quitar="' + esc(id) + '" aria-label="Quitar a ' + esc(J.nombre) + '">×</button>' : "") +
      "<small>" + (dl ? "De su lista: " + esc(dl) : "Sin lista: escríbela a mano") + '</small></div><div class="bzCampos"><input data-bzt="' + claveBzJ(id) + '" aria-label="Baraja de ' + esc(J.nombre) +
      '" placeholder="' + (dl ? "Otra que la de su lista" : "Baraja") + '">' + (fmTn() === "glc" ? selColor("data-bzct", claveBzJ(id), colorTn()[claveBzJ(id)], J.nombre) : "") + "</div></li>";
  }).join("") + "</ul>";
}
async function montarBzTn(){
  if (!document.querySelector("#panelP input[data-bzt]")) return;
  const primera = !BZ_VOC; await cargarVocBz();
  if (primera) return pintarTorneo();   // ahora se pueden leer las de su lista
  const b = bzTn(), clave = tnClaveBz();
  document.querySelectorAll("#panelP input[data-bzt]").forEach(inp => {
    if (inp.dataset.listo) return; inp.dataset.listo = "1";
    inp.value = b[inp.dataset.bzt] || ""; selMontar(inp);
    inp.addEventListener("change", () => guardarBaraja(inp.dataset.bzt, canonica(inp.value, BZ_VOC), clave));
  });
  document.querySelectorAll("#panelP select[data-bzct]").forEach(sel => sel.onchange = () => guardarBaraja(sel.dataset.bzct, sel.value, clave, "c"));
}
/* Llega una baraja (de este u otro celular del staff): se vuelve a pintar, salvo mientras se escribe una. */
function refrescarBzTn(){ if (TN && !document.activeElement?.matches?.("input[data-bzt]")) pintarTorneo(); }
/* Lo recordado antes de que el modo se llamara «archivo» también abre acá. */
try { MODO = localStorage.getItem(LS("modoTorneo")) === "pagina" ? "pagina" : "archivo"; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
function elegirModo(m){
  MODO = m;
  try { localStorage.setItem(LS("modoTorneo"), m); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  document.querySelectorAll("[data-modo]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.modo === m)));
  document.querySelectorAll("#panelP [data-solo]").forEach(x => x.hidden = x.dataset.solo !== m);
  $("modoTxt").textContent = m === "archivo"
    ? "Cargas el archivo del torneo (el que guarda tu programa de torneos, un CSV, el bloc de notas o celdas pegadas desde Excel) y acá se ven y se publican las mesas, los resultados y la tabla."
    : "La página corre el torneo: inscribes a los jugadores por nombre, empareja en suizo, anotas quién ganó cada mesa y la tabla se arma sola, con los desempates del manual.";
  pintarEtapas();
}
document.querySelectorAll("[data-modo]").forEach(b => b.onclick = () => elegirModo(b.dataset.modo));
elegirModo(MODO);

const hoyISO = () => { const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const horaCorta = () => new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const tnFallo = e => $("tnMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>";
const abierto = () => !!TN && !TN.archivado;

function escucharTorneoPagina(){
  onValue(R_TN, s => {
    TN = s.val();
    /* Si en este timer quedó un torneo a medias, el panel abre en ese modo. */
    if (!modoLeido && TN && !TN.archivado) elegirModo("pagina");
    modoLeido = true;
    pintarTorneo(); pintarBaseJ();
  }, () => { $("tnPrep").innerHTML = '<div class="muted">No se pudo leer el torneo. Revisa la conexión y recarga la página.</div>'; });
  onValue(ref(db, rutaJ()), s => { BASEJ = s.val() || {}; pintarBaseJ(); pintarHist(); },
    () => { $("bjLista").innerHTML = '<div class="muted">No se pudo leer la lista de jugadores. Revisa la conexión y recarga la página.</div>'; });
}

/* Cada cambio del torneo se publica al tiro: los jugadores ven su mesa apenas
   se empareja y el resultado apenas se anota. Después de update(), TN ya trae
   el cambio: Firebase avisa las escrituras propias antes de confirmarlas. */
let guardandoTorneo = false;
const pendienteClave = () => LS("publicacionPendiente");
function estadoPublicacion(pendiente, texto){
  try { if (pendiente) localStorage.setItem(pendienteClave(), "1"); else localStorage.removeItem(pendienteClave()); } catch(e){ console.warn("No se pudo conservar el aviso", e); }
  const caja = $("tnPub");
  caja.replaceChildren();
  const mensaje = document.createElement("span"); mensaje.textContent = texto; mensaje.className = pendiente ? "err" : "ok"; caja.appendChild(mensaje);
  if (pendiente){ const b = document.createElement("button"); b.textContent = "Comprobar y publicar"; b.className = "small sec"; b.onclick = publicarTorneo; caja.appendChild(b); }
}
try { if (localStorage.getItem(pendienteClave())) estadoPublicacion(true, "Hay una publicación sin confirmar."); } catch(e){ console.warn(e); }
async function escribirT(rutas, publicar = true){
  if (guardandoTorneo) throw new Error("Hay un guardado en curso. Espera su confirmación.");
  guardandoTorneo = true; let enviada = false; $("tnMsg").textContent = "";
  try {
    const cambios = publicar ? planPublicacion(TN, rutas, BASE, t => {
      return publicable(aPairings(t), { ...VISTA, pos: terminoTn(t) });
    }) : rutas;
    if (publicar) estadoPublicacion(true, "Guardando torneo y publicación…");
    const escritura = update(ref(db), cambios); enviada = true;
    // Una espera agotada no cancela la escritura: se conserva el bloqueo hasta su respuesta.
    escritura.then(() => { if (publicar) estadoPublicacion(false, "Publicado ✓ " + horaCorta()); }, () => {}).finally(() => guardandoTorneo = false);
    await conTimeout(escritura, 15000);
  } catch(e){
    if (publicar) estadoPublicacion(true, "Guardado sin confirmar. Comprueba la conexión antes de continuar.");
    throw e;
  } finally { if (!enviada) guardandoTorneo = false; }
}
async function publicarTorneo(){
  if (guardandoTorneo) return estadoPublicacion(true, "Esperando la confirmación del guardado anterior.");
  try {
    const actual = (await get(R_TN)).val();
    if (!actual || !rondasDe(actual).length){
      await remove(ref(db, BASE + "/pairings")); estadoPublicacion(false, "Sin rondas publicadas."); return;
    }
    await escribirT({ [rutaT()]: actual });
  } catch(e){ estadoPublicacion(true, mensajeConexion(e)); }
}

/* ------------------------------------------------------------ el torneo */
/* ¿Terminó? (la última ronda, o la final del corte, con todos sus resultados; o ya archivado). Solo entonces se
   publica «Posiciones»: durante el torneo los jugadores no ven la clasificación. Mismo criterio que pintarTorneo. */
function terminoTn(t){
  if (!t) return false;
  if (t.archivado) return true;
  const rs = rondasDe(t), n = rs.length;
  if (!n || rs[n - 1].mesas.some(m => m.b && m.r == null)) return false;
  if (delCorte(t).length) return corteTerminado(t);
  return n >= (t.rondas || rondasSugeridas(Object.keys(t.jugadores || {}).length)) && !tamanoCorte(t);
}
/* Las rondas del corte van después de las suizas y se nombran por cuántos quedan. */
const esDelCorte = r => TN.rondas > 0 && r.n > TN.rondas;
const nomRonda = r => esDelCorte(r) ? nombreCorte(r.mesas.length * 2) : "Ronda " + r.n;
/* «la semifinal», «la final», pero «los cuartos», «los octavos». */
const conArticulo = nombre => (/s$/.test(nombre) ? "los " : "la ") + nombre.toLowerCase();
const opcionesCorte = v => CORTES.map(k => '<option value="' + k + '"' + (k === (v || 0) ? " selected" : "") + ">" +
  (k ? "Top " + k : "Sin top cut") + "</option>").join("");
const selCorte = () => '<label style="margin:0">Top cut <select id="tnCorteSel" style="margin-left:6px">' + opcionesCorte(TN.corte) + "</select></label>";
/* El torneo de la página, en las tres secciones: jugadores (inscritos y sus barajas), rondas (la ronda, la tabla,
   los jugadores) y Cerrar (lo que falta, archivar, la imagen). Descartar va a la zona de peligro. */
function pintarTorneo(){
  if (!TN){
    RES_TN = ["Crea el torneo", "Todavía no empieza", "Cuando termine la última ronda"];
    pintarNuevo();
    $("tnJuego").innerHTML = '<div class="muted">Empieza cuando crees el torneo y emparejes la ronda 1.</div>';
    $("tnCierre").innerHTML = '<div class="muted">Se abre al terminar la última ronda.</div>';
    $("tnPeligro").innerHTML = '<div class="muted">No hay un torneo en curso.</div>';
    return pintarEtapas();
  }
  const rs = rondasDe(TN), J = TN.jugadores || {}, ids = Object.keys(J), n = rs.length;
  const tot = TN.rondas || rondasSugeridas(ids.length);
  const orden = l => l.sort((a, b) => J[a].nombre.localeCompare(J[b].nombre, "es"));
  const conBz = ids.filter(id => barajaTn(id)).length;
  const cuentaBz = ids.length ? '<div class="muted" style="margin-top:10px"><b>' + conBz + " de " + ids.length + "</b> con baraja. Quien subió lista trae la suya; " +
    "a quien no, escríbesela (también puedes corregir la de la lista). Solo la ven ustedes: sale en la imagen y en Mis partidas al archivar.</div>" : "";
  let prep = '<div class="row"><h2 class="h2p" style="margin:0;flex:1">' + esc(TN.nombre) + '</h2><span class="muted">' +
    esc(fechaLarga(TN.fecha)) + (TN.minutos ? " · rondas de " + TN.minutos + " min" : "") + "</span></div>";
  let juego = "", cierre = "", fin = !!TN.archivado, r2 = "Todavía no empieza";

  if (!n){
    /* Inscripción: todavía no hay rondas. */
    const k = ids.length, sug = rondasSugeridas(k);
    prep += '<div class="rondasBox"><label>Rondas suizas <input type="number" id="tnRondas" min="1" max="20" placeholder="' + sug + '" value="' + (TN.rondas || "") + '"></label>' +
      '<span class="muted">' + (TN.rondas ? "Fijas en " + TN.rondas + ". Bórralas para que se calculen solas." : "Automático: " + sug + " para " + k + (k === 1 ? " jugador" : " jugadores") + ", como pide el manual. Escribe otro número si tu torneo tiene otras.") + "</span></div>" +
      eventosConInscritos().map(ev => '<div class="row" style="margin-top:8px"><button class="small sec" data-insc="' + esc(ev.id) + '">Agregar los inscritos de «' +
        esc(ev.titulo) + "»</button><span class=\"muted\" style=\"flex:1\">Entran con su cuenta y su lista: su resultado llega a su perfil.</span></div>").join("") +
      '<div class="row" style="margin-top:8px">' + selCorte() + '<span class="muted" style="flex:1">' +
      (TN.corte ? "Después del suizo, los " + TN.corte + " primeros de la tabla juegan eliminación directa." : "Se puede cambiar hasta que termine el suizo.") + "</span></div>" +
      '<div class="muted" style="margin-top:10px">' + k + (k === 1 ? " inscrito" : " inscritos") + ". Búscalos abajo, en los jugadores de la tienda.</div>" +
      cuentaBz + (k ? filasBzTn(orden(ids.slice()), true) : "") +
      '<div class="row" style="margin-top:12px"><button id="tnEmparejar"' + (k < 2 ? " disabled" : "") + ">Emparejar la ronda 1</button></div>";
    juego = '<div class="muted">Empieza cuando emparejes la ronda 1.</div>';
  } else {
    prep += '<div class="muted" style="margin-top:4px">' + ids.length + " jugadores. Para retirar a alguien, ve a «Jugadores» en «Rondas».</div>" +
      cuentaBz + filasBzTn(orden(ids.slice()), false);
    const act = rs[n - 1], antes = resumen(TN, n - 1), pend = act.mesas.filter(m => m.b && m.r == null).length;
    const cortes = delCorte(TN), enCorte = cortes.length > 0, corteAct = esDelCorte(act);
    const titulo = corteAct ? "Top " + cortes[0].mesas.length * 2 + " · " + nombreCorte(act.mesas.length * 2) : "Ronda " + n + " de " + tot;
    r2 = titulo + (pend ? " · " + pend + (pend === 1 ? " mesa" : " mesas") + " sin resultado" : "");
    /* Durante el suizo las rondas se pueden corregir (no menos que las ya jugadas). */
    if (!enCorte && !TN.archivado) juego += '<div class="rondasBox"><label>Rondas suizas <input type="number" id="tnRondas" min="' + n + '" max="20" value="' + tot + '"></label>' +
      '<span class="muted">El manual pide ' + rondasSugeridas(ids.length) + " para " + ids.length + " jugadores. Si te equivocaste, cámbialas acá.</span></div>";
    juego += '<div style="margin-top:6px;font-size:var(--t3)"><b>' + titulo + "</b> · " +
      (pend ? '<span class="warnc">' + pend + (pend === 1 ? " mesa sin resultado" : " mesas sin resultado") + "</span>"
            : '<span class="ok">todos los resultados anotados</span>') + "</div>" +
      (TN.archivado ? "" : '<div class="muted" style="margin-top:2px">Toca al ganador de cada mesa. Tocarlo de nuevo borra el resultado.' +
        (corteAct ? " En el top cut no hay empate: se juega hasta que alguien gane." : "") + "</div>") +
      '<div style="margin-top:8px">' + act.mesas.map((m, i) => mesaHtml(m, i, antes, !TN.archivado, corteAct)).join("") + "</div>";

    juego += '<div class="row" style="margin-top:14px">';
    if (TN.archivado){
      juego += '<span class="ok" style="flex:1">Archivado ✓ Míralo en Cerrar.</span>';
    } else if (pend){
      /* Falta anotar: nada que emparejar todavía. */
    } else if (!enCorte && n < tot){
      juego += '<button id="tnEmparejar">Emparejar la ronda ' + (n + 1) + "</button>";
    } else if (!enCorte && tamanoCorte(TN)){
      /* Terminó el suizo y hay corte: se empieza, o se juega otra suiza. */
      const k = tamanoCorte(TN);
      juego += '<button id="tnEmparejar">Empezar el top ' + k + "</button>" + selCorte() +
        '<button class="sec small" id="tnOtra">Jugar una ronda suiza más</button>';
    } else if (enCorte && !corteTerminado(TN)){
      juego += '<button id="tnEmparejar">Emparejar ' + conArticulo(nombreCorte(act.mesas.length)) + "</button>";
    } else {
      fin = true;
      juego += '<span class="ok">Terminó el torneo: ciérralo en «Cierre y premios», más abajo.</span>' +
        (enCorte ? "" : selCorte() + '<button class="sec small" id="tnOtra">Jugar una ronda suiza más</button>');
    }
    if (!TN.archivado) juego += '<span style="flex:1"></span><button class="sec small" id="tnDeshacer">Deshacer ' +
      (corteAct ? conArticulo(nombreCorte(act.mesas.length * 2)) : "la ronda " + n) + "</button>";
    juego += "</div>";

    /* La tabla, con los desempates y la baraja a la vista. Con el corte empezado, son las
       posiciones finales: arriba los del corte, según hasta dónde llegaron. */
    const tab = clasificacion(TN);
    juego += '<details class="plegable" open><summary>' + (enCorte ? "Posiciones" : "Tabla") + '</summary><div class="tablaScroll"><table><tr><th>#</th><th>Jugador</th><th>Baraja</th>' +
      (enCorte ? "<th>Top cut</th>" : "") + '<th class="num">Pts</th>' +
      '<th class="num">V-D-E</th><th class="num">% rivales</th><th class="num">% riv. de riv.</th></tr>' +
      tab.map(p => "<tr" + (p.drop ? ' class="retirado"' : "") + "><td>" + p.puesto + "</td><td>" + esc(p.nombre) +
        (p.drop ? " · se retiró" : "") + '</td><td class="muted">' + esc(barajaTn(p.id) || "—") + "</td>" + (enCorte ? "<td>" + esc(p.etapa || "") + "</td>" : "") +
        '<td class="num">' + p.pts + '</td><td class="num">' + p.w + "-" + p.l + "-" + p.e +
        '</td><td class="num">' + (p.owp * 100).toFixed(2) + '%</td><td class="num">' + (p.oowp * 100).toFixed(2) + "%</td></tr>").join("") +
      "</table></div></details>" +
      '<div class="row" style="margin-top:8px"><button class="sec small" id="tnTablaImg">Imagen de la tabla</button></div>';

    /* Los jugadores: retirar a quien se va, o devolverlo. */
    if (!TN.archivado && !enCorte) juego += '<details class="plegable"><summary>Jugadores (' + ids.filter(id => !J[id].drop).length + " siguen)</summary>" +
      orden(ids.slice()).map(id => '<div class="miembro"><div class="txt"><b>' + esc(J[id].nombre) + "</b><small>" +
        (J[id].drop ? "Se retiró después de la ronda " + J[id].drop : (J[id].desde || 1) > 1 ? "Entró en la ronda " + J[id].desde : "Desde la ronda 1") +
        "</small></div>" + (J[id].drop ? '<button class="small sec" data-volver="' + esc(id) + '">Volver a emparejarlo</button>'
                                      : '<button class="small sec" data-retirar="' + esc(id) + '">Retirar</button>') + "</div>").join("") + "</details>";

    /* Las rondas anteriores, para revisar. */
    if (n > 1) juego += '<details class="plegable"><summary>Rondas anteriores</summary>' + rs.slice(0, -1).reverse().map(r =>
      '<div style="margin-top:8px;font-weight:600">' + nomRonda(r) + "</div>" + r.mesas.map((m, i) => mesaHtml(m, i, resumen(TN, r.n - 1), false, esDelCorte(r))).join("")).join("") + "</details>";
  }

  /* Cerrar: lo que falta, archivar y la imagen. Los jugadores ya ven «Posiciones» (terminoTn). */
  const imgBtn = '<button class="sec" id="tnTablaImg2">Imagen de la tabla final</button>';
  if (TN.archivado){
    cierre = '<div class="ok">Archivado ✓ Ya suma a la clasificación del mes y los jugadores ven la tabla final en «Posiciones».</div>' +
      '<div class="row" style="margin-top:12px">' + imgBtn + '<span style="flex:1"></span><button id="tnCerrar">Cerrar el torneo</button></div>';
  } else if (fin){
    const faltan = orden(ids.filter(id => !barajaTn(id)));
    cierre = (faltan.length && !SIN_TIENDA ? '<div class="tnFalta"><b>' + faltan.length + (faltan.length === 1 ? " jugador sin baraja." : " jugadores sin baraja.") + "</b> " +
        "Anótala ahora y sale en la imagen y en Mis partidas; si no, se archiva igual." + filasBzTn(faltan, false) + "</div>" : "") +
      (SIN_TIENDA ? '<div class="ok">Terminó el torneo. Descarga la tabla final como imagen para compartirla.</div><div class="row" style="margin-top:10px">' + imgBtn + "</div>" :
        '<div class="row" style="align-items:flex-end">' +
        '<label style="margin:0;white-space:nowrap">Fecha <input type="date" id="tnArchFecha" value="' + esc(TN.fecha) + '" style="width:auto"></label>' +
        '<label style="margin:0;white-space:nowrap">Formato <select id="tnArchFm" style="width:auto">' + FM_OPC.map(([v, t]) => '<option value="' + v + '"' + (v === fmTn() ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label>" +
        '<button id="tnArchivar">Terminar y archivar</button>' + imgBtn + "</div>" +
        '<div class="muted" style="margin-top:8px">Suma a la clasificación del mes y llega a Mis partidas de quien tiene cuenta. ' +
        "Los jugadores ya ven la tabla final en «Posiciones».</div>");
  } else cierre = '<div class="muted">Se abre al terminar la última ronda: lo que falta, archivar y la imagen de la tabla final.</div>';

  RES_TN = [ids.length + (ids.length === 1 ? " jugador" : " jugadores") + " · " + conBz + " con baraja", fin ? n + (n === 1 ? " ronda jugada" : " rondas jugadas") : r2,
    TN.archivado ? "Archivado ✓" : SIN_TIENDA ? "La imagen de la tabla final" : fin ? "Listo para archivar" : "Cuando termine la última ronda"];
  $("tnPrep").innerHTML = prep; $("tnJuego").innerHTML = juego; $("tnCierre").innerHTML = cierre;
  $("tnPeligro").innerHTML = TN.archivado ? '<div class="muted">El torneo ya está archivado: para empezar otro, usa «Cerrar el torneo» en «Cierre y premios».</div>' :
    '<div class="row"><div class="muted" style="flex:1;min-width:200px">Borra «' + esc(TN.nombre) + "» sin archivarlo" + (n ? " y los jugadores dejan de ver sus mesas" : "") +
    '.</div><button class="mal small" id="tnDescartar">Descartar torneo</button></div>';
  enlazarTorneo(); montarBzTn(); pintarEtapas();
  if ($("tnArchFm")) $("tnArchFm").onchange = e => { FM_TN[tnClaveBz()] = e.target.value; pintarTorneo(); };   // en GLC aparece el tipo junto a cada baraja
}

/* Los eventos de la agenda con inscripción de la semana del torneo (7 días antes o después). */
const eventosConInscritos = () => AGENDA.filter(ev => ev.inscripcion && ev.fecha && TN && TN.fecha &&
  Math.abs(Date.parse(ev.fecha) - Date.parse(TN.fecha)) <= 7 * 864e5);
/* Los inscritos de un evento entran al torneo con su cuenta: cada uno es un jugador de la base con su uid
   (el que ya lo tiene; si no, el de su mismo nombre sin cuenta, que la aprende; si no, uno nuevo). Al
   archivar, cada fila sale con su uid y llega al perfil aunque el nombre esté escrito distinto. */
async function inscritosAlTorneo(ev, boton){
  if (!ev || !abierto() || rondasDe(TN).length) return;
  boton.disabled = true;
  try {
    const v = (await get(ref(db, "inscripciones/" + TIENDA + "/" + ev.id))).val() || {};
    const porUid = {}, porNom = {};
    Object.entries(BASEJ).forEach(([id, j]) => { if (j.uid) porUid[j.uid] = id; else porNom[normNombre(j.nombre)] ??= id; });
    const rutas = {}, J = TN.jugadores || {}, nick = (ev.inscripcion || {}).modo === "nick";
    let nuevos = 0;
    Object.entries(v).forEach(([uid, ins]) => {
      const nombre = String(nick && ins.nick ? ins.nick : [ins.nombre, ins.apellido].filter(Boolean).join(" ")).trim().replace(/\s+/g, " ").slice(0, 80);
      if (nombre.length < 2) return;
      let id = porUid[uid] || porNom[normNombre(nombre)];
      if (!id){ id = push(ref(db, rutaJ())).key; rutas[rutaJ(id)] = { nombre, creado: Date.now(), uid }; }
      else if (!BASEJ[id].uid) rutas[rutaJ(id) + "/uid"] = uid;
      delete porNom[normNombre(nombre)]; porUid[uid] = id;
      if (!J[id]){ rutas[rutaT("jugadores/" + id)] = { nombre: (BASEJ[id] || {}).nombre || nombre, desde: 1, drop: 0 }; nuevos++; }
    });
    if (Object.keys(rutas).length) await escribirT(rutas, false);
    $("tnMsg").innerHTML = '<span class="ok">' + (nuevos ? nuevos + (nuevos === 1 ? " inscrito agregado" : " inscritos agregados") + " con su cuenta ✓"
      : "Los inscritos de este evento ya están en el torneo.") + "</span>";
  } catch(e){ tnFallo(e); }
  finally { boton.disabled = false; }
}

/* Una mesa. El bye no tiene rival: gana solo. */
function mesaHtml(m, i, antes, editable, corte = false){
  const J = TN.jugadores || {}, nom = id => (J[id] || {}).nombre || "?";
  const rec = id => { const p = antes[id], bz = barajaTn(id); return (p ? p.w + "-" + p.l + "-" + p.e + " · " + p.pts + " pts" : "") + (bz ? "</small><small>" + esc(bz) : ""); };
  if (!m.b && m.perd) return '<div class="mesa"><span class="n">—</span><span class="solo"><b>' + esc(nom(m.a)) + "</b> pierde la ronda sin rival</span></div>";
  if (!m.b) return '<div class="mesa"><span class="n">Bye</span><span class="solo"><b>' + esc(nom(m.a)) + "</b> gana la ronda sin jugar</span></div>";
  const clase = lado => m.r == null || m.r === EMPATE || m.r === DOBLE ? "" : m.r === lado ? " gana" : " pierde";
  const dis = editable ? "" : " disabled";
  return '<div class="mesa"><span class="n">Mesa ' + (i + 1) + "</span>" +
    '<button class="jugBtn' + clase(GANA_A) + '" data-mesa="' + i + '" data-r="' + GANA_A + '"' + dis + ">" + esc(nom(m.a)) + "<small>" + rec(m.a) + "</small></button>" +
    '<span class="vs">vs</span>' +
    '<button class="jugBtn' + clase(GANA_B) + '" data-mesa="' + i + '" data-r="' + GANA_B + '"' + dis + ">" + esc(nom(m.b)) + "<small>" + rec(m.b) + "</small></button>" +
    (corte ? "<span></span>" : '<span class="otros"><button class="' + (m.r === EMPATE ? "on" : "") + '" data-mesa="' + i + '" data-r="' + EMPATE + '"' + dis + ">Empate</button>" +
    '<button class="' + (m.r === DOBLE ? "on" : "") + '" data-mesa="' + i + '" data-r="' + DOBLE + '"' + dis + ' title="Los dos pierden">Doble derrota</button></span>') + "</div>";
}

function enlazarTorneo(){
  const b = $("panelP"), n = rondasDe(TN).length;
  const btn = (id, f) => { if ($(id)) $(id).onclick = f; };
  b.querySelectorAll("[data-insc]").forEach(x => x.onclick = () => inscritosAlTorneo(AGENDA.find(ev => ev.id === x.dataset.insc), x));
  /* El resultado de una mesa de la ronda actual. Tocar el mismo lo borra. */
  b.querySelectorAll("[data-mesa]:not([disabled])").forEach(x => x.onclick = () => {
    const i = x.dataset.mesa, r = +x.dataset.r, m = rondasDe(TN)[n - 1].mesas[i];
    escribirT({ [rutaT("ronda/" + n + "/mesas/" + i + "/r")]: m.r === r ? null : r }).catch(tnFallo);
  });
  b.querySelectorAll("[data-quitar]").forEach(x => x.onclick = () =>
    escribirT({ [rutaT("jugadores/" + x.dataset.quitar)]: null }, false).catch(tnFallo));
  b.querySelectorAll("[data-retirar]").forEach(x => x.onclick = () => {
    const nom = TN.jugadores[x.dataset.retirar].nombre;
    if (!confirm("¿Retirar a " + nom + "? Sigue en la tabla con lo que jugó, pero no se empareja desde la ronda " + (n + 1) + ".")) return;
    escribirT({ [rutaT("jugadores/" + x.dataset.retirar + "/drop")]: n }).catch(tnFallo);
  });
  b.querySelectorAll("[data-volver]").forEach(x => x.onclick = () =>
    escribirT({ [rutaT("jugadores/" + x.dataset.volver + "/drop")]: 0 }).catch(tnFallo));
  if ($("tnRondas")) $("tnRondas").onchange = e => {
    const v = parseInt(e.target.value, 10), jugadas = rondasDe(TN).filter(r => !esDelCorte(r)).length;
    /* Antes de empezar, vacío = automático; ya empezado, no menos que las rondas jugadas. */
    if (jugadas && !(v >= jugadas && v <= 20)){ alert((jugadas === 1 ? "Ya se jugó 1 ronda" : "Ya se jugaron " + jugadas + " rondas") + ": pon " + jugadas + " o más (hasta 20)."); return pintarTorneo(); }
    escribirT({ [rutaT("rondas")]: v >= 1 && v <= 20 ? v : 0 }, false).catch(tnFallo);
  };
  if ($("tnCorteSel")) $("tnCorteSel").onchange = e =>
    escribirT({ [rutaT("corte")]: +e.target.value || 0 }, false).catch(tnFallo);
  btn("tnEmparejar", async () => {
    const rutas = {};
    if (!n) rutas[rutaT("rondas")] = TN.rondas || rondasSugeridas(Object.keys(TN.jugadores || {}).length);
    /* Terminado el suizo, lo que sigue es el corte. */
    const suizoListo = TN.rondas > 0 && n >= TN.rondas;
    const sig0 = suizoListo ? emparejarCorte(TN) : emparejar(TN);
    if (!sig0) return;
    const { n: sig, mesas, revanchas } = sig0;
    if (revanchas && !confirm("Con estos jugadores ya no alcanza para no repetir rivales. ¿Emparejar igual, repitiendo alguna mesa?")) return;
    rutas[rutaT("ronda/" + sig)] = { mesas };
    $("tnEmparejar").disabled = true;
    try { await escribirT(rutas); } catch(e){ tnFallo(e); $("tnEmparejar").disabled = false; }
  });
  btn("tnDeshacer", () => {
    const r = rondasDe(TN)[n - 1];
    if (!confirm("¿Deshacer " + (esDelCorte(r) ? conArticulo(nomRonda(r)) : "la ronda " + n) +
                 "? Se borran sus mesas y los resultados que tenga. Después la puedes volver a emparejar.")) return;
    escribirT({ [rutaT("ronda/" + n)]: null }).catch(tnFallo);
  });
  btn("tnOtra", () => escribirT({ [rutaT("rondas")]: n + 1 }).catch(tnFallo));
  btn("tnDescartar", async () => {
    if (!confirm("¿Descartar «" + TN.nombre + "»? Se borra sin archivar" + (n ? ", y los jugadores dejan de ver sus mesas." : "."))) return;
    try {
      const rutas = { [rutaT()]: null };
      if (n) rutas[BASE + "/pairings"] = null;
      await escribirT(rutas, false);
    } catch(e){ tnFallo(e); }
  });
  btn("tnArchivar", archivarPagina);
  const tablaImg = () => abrirTabla({ torneo: TN.nombre, fecha: TN.fecha, tienda: nombreDeLaTienda(), barajas: !SIN_TIENDA,
    filas: clasificacion(TN).map(p => ({ puesto: p.puesto, nombre: p.nombre, w: p.w, l: p.l, t: p.e, pts: p.pts, etapa: p.etapa, baraja: barajaTn(p.id), tipo: fmTn() === "glc" ? COLOR_TXT[colorTn()[claveBzJ(p.id)]] : undefined })) });
  btn("tnTablaImg", tablaImg); btn("tnTablaImg2", tablaImg);
  btn("tnCerrar", () => {
    if (!confirm("¿Cerrar el torneo? Ya está archivado; los jugadores siguen viendo la última ronda hasta que empieces otro o borres los emparejamientos.")) return;
    escribirT({ [rutaT()]: null }, false).catch(tnFallo);
  });
}

/* Terminar: el historial, la marca de archivado y «último torneo» en la base,
   en una sola escritura. Suma a la clasificación del mes igual que desde archivo.
   Sin ID de jugador, el perfil de cada uno lo encuentra por su nombre. */
async function archivarPagina(){
  const f = $("tnArchFecha").value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return $("tnMsg").innerHTML = '<span class="err">Elige la fecha del torneo.</span>';
  const h = aHistorial(TN), clave = push(R_HIST).key, ahora = Date.now();
  /* Cada fila con la cuenta de su jugador, si la base la tiene (se inscribió con su cuenta, o la tienda lo
     enlazó): su perfil la encuentra aunque el nombre esté escrito distinto. */
  const uids = [];
  const bzA = bzTn();
  h.standings.forEach((fila, i) => { const u = (BASEJ[h.ids[i]] || {}).uid; if (u){ fila.uid = u; uids.push(u); }
    const b = bzA[claveBzJ(h.ids[i])]; if (b) fila.b = b;   // la anotada; la de su lista la busca enviarPartidas
    const c = $("tnArchFm").value === "glc" && colorTn()[claveBzJ(h.ids[i])]; if (c) fila.c = c; });
  const rutas = {
    [BASE_T + "/historial/" + clave]: { nombre: TN.nombre, fecha: f, mes: f.slice(0, 7), rondas: h.rondas,
      jugadores: h.standings.length, standings: h.standings, partidas: h.partidas, creado: ahora,
      ...(TN.juego ? { juego: TN.juego } : {}), fm: $("tnArchFm").value, ...(numTimer(SALA) > 1 ? { timer: numTimer(SALA) } : {}) },
    [rutaT("archivado")]: ahora };
  Object.keys(TN.jugadores || {}).forEach(id => { if (BASEJ[id]) rutas[rutaJ(id) + "/ultimo"] = ahora; });
  $("tnArchivar").disabled = true;
  try {
    await escribirT(rutas, false); anotarJugo(uids); posicionesAlCerrar();
    enviarPartidas(clave, rutas[BASE_T + "/historial/" + clave], {}).catch(e => console.warn("No se pudieron dejar las partidas para Mis partidas", e));
  }
  catch(e){ tnFallo(e); $("tnArchivar").disabled = false; }
}

function pintarNuevo(){
  $("tnPrep").innerHTML = '<h2 class="h2p">Nuevo torneo</h2>' +
    '<div class="grid2"><label>Nombre del torneo<input id="tnNombre" maxlength="120" placeholder="Liga de los sábados"></label>' +
    '<label>Fecha<input type="date" id="tnFecha" value="' + hoyISO() + '"></label>' +
    '<label>Minutos por ronda<input type="number" id="tnMin" min="0" max="300" placeholder="50"></label>' +
    '<label>Rondas suizas<input type="number" id="tnR" min="1" max="20" placeholder="Automático"></label>' +
    '<label>Top cut<select id="tnCorte">' + opcionesCorte(0) + "</select></label>" +
    '<label>Juego <span class="muted">(opcional)</span><input id="tnJuego" list="tnJuegos" maxlength="40" placeholder="El juego del torneo"><datalist id="tnJuegos"></datalist></label></div>' +
    '<div class="muted" style="margin-top:6px">Rondas automáticas: las del manual según cuántos se inscriban (3 hasta 8 jugadores, 4 hasta 16, 5 hasta 32, 6 hasta 64). ' +
    "Top cut: después del suizo, los mejores de la tabla juegan eliminación directa hasta la final.</div>" +
    '<div class="row" style="margin-top:12px"><button id="tnCrear">Crear torneo</button></div>';
  $("tnCrear").onclick = async () => {
    const nombre = $("tnNombre").value.trim().replace(/\s+/g, " "), fecha = $("tnFecha").value;
    if (!nombre) return $("tnMsg").innerHTML = '<span class="err">Ponle nombre al torneo.</span>';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return $("tnMsg").innerHTML = '<span class="err">Elige la fecha.</span>';
    const r = parseInt($("tnR").value, 10), min = parseInt($("tnMin").value, 10);
    const t = { nombre, fecha, rondas: r >= 1 && r <= 20 ? r : 0, semilla: 1 + Math.floor(Math.random() * 2147483646), creado: Date.now() };
    if (min > 0 && min <= 300) t.minutos = min;
    if (+$("tnCorte").value) t.corte = +$("tnCorte").value;
    const juego = $("tnJuego").value.trim().replace(/\s+/g, " ");
    if (juego) t.juego = juego;
    try { await escribirT({ [rutaT()]: t }, false); $("bjBuscar").focus(); } catch(e){ tnFallo(e); }
  };
  pintarJuegos();
}

/* ▌BLOQUE 31 · Base de jugadores de la tienda ═══════════════════════════════════
   jugadores/<tienda>: buscar, agregar, corregir y borrar los jugadores que se inscriben en los
   torneos de la página. */
/* ------------------------------------------------------------ la base */
function pintarBaseJ(){
  const todos = Object.entries(BASEJ).map(([id, j]) => ({ id, ...j }));
  const texto = $("bjBuscar").value.trim().replace(/\s+/g, " "), q = normNombre(texto);
  const lista = todos.filter(j => !q || normNombre(j.nombre).includes(q))
    .sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0) || a.nombre.localeCompare(b.nombre));
  const exacto = todos.some(j => normNombre(j.nombre) === q), J = (TN && TN.jugadores) || {};
  $("bjCuenta").textContent = todos.length + (todos.length === 1 ? " en la base" : " en la base");
  const inscribible = abierto();
  let h = lista.slice(0, 40).map(j => '<div class="miembro"><div class="txt"><b>' + esc(j.nombre) + "</b><small>" +
      (j.ultimo ? "Último torneo: " + new Date(j.ultimo).toLocaleDateString("es-CL") : "Sin torneos todavía") +
      (j.uid ? " · con cuenta" : "") + "</small></div>" +
      (inscribible ? (J[j.id] ? '<span class="chipIns">Inscrito</span>' : '<button class="small" data-inscribir="' + esc(j.id) + '">Inscribir</button>') : "") +
      '<button class="small sec" data-editar="' + esc(j.id) + '">Editar</button>' +
      '<button class="small sec" data-borrar="' + esc(j.id) + '">Borrar</button></div>').join("");
  if (lista.length > 40) h += '<div class="muted" style="margin-top:6px">Y ' + (lista.length - 40) + " más: escribe parte del nombre para encontrarlos.</div>";
  if (q && !exacto && texto.length >= 2)
    h += '<div class="miembro"><div class="txt"><b>' + esc(texto) + "</b><small>No está en la base</small></div>" +
      '<button class="small" id="bjAgregar">' + (inscribible ? "Agregar e inscribir" : "Agregar a la base") + "</button></div>";
  if (!todos.length && !q) h = '<div class="muted" style="margin-top:6px">La base está vacía. Escribe el nombre de un jugador arriba y agrégalo.</div>';
  $("bjLista").innerHTML = h;
  $("bjLista").querySelectorAll("[data-inscribir]").forEach(x => x.onclick = () => inscribir(x.dataset.inscribir));
  $("bjLista").querySelectorAll("[data-editar]").forEach(x => x.onclick = () => editarJ(x.dataset.editar));
  $("bjLista").querySelectorAll("[data-borrar]").forEach(x => x.onclick = () => borrarJ(x.dataset.borrar));
  if ($("bjAgregar")) $("bjAgregar").onclick = () => agregarJ(texto, inscribible);
}
$("bjBuscar").oninput = pintarBaseJ;
$("bjBuscar").onkeydown = e => {
  if (e.key !== "Enter") return;
  const texto = e.target.value.trim().replace(/\s+/g, " "), q = normNombre(texto);
  if (!q) return;
  const coinciden = Object.entries(BASEJ).filter(([, j]) => normNombre(j.nombre).includes(q));
  const exacto = coinciden.find(([, j]) => normNombre(j.nombre) === q);
  if (exacto && abierto()) return inscribir(exacto[0]);
  if (coinciden.length === 1 && abierto()) return inscribir(coinciden[0][0]);
  /* Con varios parecidos no se adivina: se elige de la lista. */
  if (!coinciden.length && texto.length >= 2) return agregarJ(texto, abierto());
  if (coinciden.length > 1) $("bjMsg").textContent = coinciden.length + " nombres coinciden: toca Inscribir en el que corresponde.";
};

/* Inscribir: con el torneo ya empezado entra atrasado y pierde lo jugado. */
async function inscribir(id){
  if (!abierto() || !BASEJ[id]) return;
  if ((TN.jugadores || {})[id]) return;
  const n = rondasDe(TN).length, nombre = BASEJ[id].nombre;
  if (n && !confirm(nombre + " entra atrasado: juega desde la ronda " + (n + 1) + " y pierde " +
      (n === 1 ? "la ronda 1." : "las " + n + " rondas ya jugadas.") + (n >= 3 ? "\n\nEl manual recomienda no sumar jugadores después de la ronda 3." : ""))) return;
  try {
    await escribirT({ [rutaT("jugadores/" + id)]: { nombre, desde: n + 1, drop: 0 } }, n > 0);
    $("bjBuscar").value = ""; pintarBaseJ(); $("bjBuscar").focus();
  } catch(e){ $("bjMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>"; }
}
async function agregarJ(nombre, tambienInscribir){
  nombre = nombre.slice(0, 80);
  if (nombre.length < 2) return;
  const id = push(ref(db, rutaJ())).key, n = TN ? rondasDe(TN).length : 0;
  if (tambienInscribir && n && !confirm(nombre + " entra atrasado: juega desde la ronda " + (n + 1) + " y pierde las rondas ya jugadas.")) tambienInscribir = false;
  const rutas = { [rutaJ(id)]: { nombre, creado: Date.now() } };
  if (tambienInscribir) rutas[rutaT("jugadores/" + id)] = { nombre, desde: n + 1, drop: 0 };
  try {
    await escribirT(rutas, tambienInscribir && n > 0);
    $("bjBuscar").value = ""; pintarBaseJ(); $("bjBuscar").focus();
    $("bjMsg").innerHTML = '<span class="ok">' + esc(nombre) + (tambienInscribir ? " agregado e inscrito ✓" : " agregado ✓") + "</span>";
  } catch(e){ $("bjMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>"; }
}
/* Corregir el nombre también lo corrige en el torneo abierto, si está inscrito.
   Lo ya archivado no se toca: ahí queda como jugó. */
async function editarJ(id){
  const v = (prompt("Nombre del jugador:", BASEJ[id].nombre) || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (v.length < 2 || v === BASEJ[id].nombre) return;
  const rutas = { [rutaJ(id) + "/nombre"]: v }, enTorneo = abierto() && (TN.jugadores || {})[id];
  if (enTorneo) rutas[rutaT("jugadores/" + id + "/nombre")] = v;
  try { await escribirT(rutas, !!enTorneo); } catch(e){ $("bjMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>"; }
}
async function borrarJ(id){
  if (!confirm("¿Borrar a " + BASEJ[id].nombre + " de la base? Los torneos donde jugó no cambian.")) return;
  try { await remove(ref(db, rutaJ(id))); } catch(e){ $("bjMsg").innerHTML = '<span class="err">' + esc(mensajeConexion(e)) + "</span>"; }
}


/* ▌BLOQUE 32 · Ruleta de sorteos ════════════════════════════════════════════════
   Lista, giro y ganadores. El giro se publica en salas/<sala>/sorteo para que los celulares lo
   vean girar igual. */
/* =========================================================
   14. Ruleta de sorteos
   El giro se publica con hora de partida, ángulo inicial y ángulo final. Cada
   celular anima ESE mismo giro con la hora del servidor, así la rueda frena en
   el mismo nombre y al mismo tiempo en todas las pantallas.
   ========================================================= */
const R_SORT = ref(db, BASE + "/sorteo");
const TAU = Math.PI * 2;
/* Los ocho sectores salen de la familia de tonos del sistema, no de la
   paleta fría anterior. Todos pasan 4.5:1 con el texto oscuro que va
   encima, y el nombre impreso en cada sector hace que el color no sea
   nunca el único código. */
const COLORES_RULETA = ["#DDCC88","#DDA288","#DD88DD","#AB88DD",
                        "#88C1DD","#88DDC1","#88DD88","#BADD88"];
const norm = a => ((a % TAU) + TAU) % TAU;
const easeOut = t => 1 - Math.pow(1 - t, 4);

/* Quien pidio menos movimiento en su sistema operativo lo pidio para todo, no
   solo para el CSS. La ruleta gira con requestAnimationFrame, que ninguna regla
   de hoja de estilo alcanza: hay que preguntarlo a mano. */
const menosMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;


/* Sorteo de verdad: el azar del navegador con rechazo de los valores que
   caerían fuera del múltiplo exacto, para que ningún nombre pese más. */
function azar(n){
  const lim = Math.floor(4294967296 / n) * n;
  const a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while (a[0] >= lim);
  return a[0] % n;
}

let SORT = { titulo:"Sorteo", items:[], ganadores:[], giro:null };
let rot = 0, girando = false, sorteoCargado = false;

function dibujarRueda(cv, items, rotacion){
  const ctx = cv.getContext("2d");
  const R = cv.width/2, cx = R, cy = R, N = items.length;
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!N) return;

  const seg = TAU / N;
  const fuente = Math.max(10, Math.min(20, 460/N));
  for (let i = 0; i < N; i++){
    const a0 = rotacion + i*seg;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R-4, a0, a0+seg);
    ctx.closePath();
    ctx.fillStyle = COLORES_RULETA[i % COLORES_RULETA.length];
    ctx.fill();
    ctx.strokeStyle = "rgba(14,15,24,.5)"; ctx.lineWidth = 2; ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a0 + seg/2);
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#10231E";
    ctx.font = "600 " + fuente + "px Inter, system-ui, sans-serif";
    const txt = items[i].length > 22 ? items[i].slice(0,21) + "…" : items[i];
    ctx.fillText(txt, R - 16, 0);
    ctx.restore();
  }

  ctx.beginPath(); ctx.arc(cx, cy, R*0.13, 0, TAU);
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--pagina").trim(); ctx.fill();
  ctx.strokeStyle = "rgba(233,233,237,.28)"; ctx.lineWidth = 2; ctx.stroke();
}

const leerItems = () => ($("rItems").value || "").split("\n").map(s => s.trim().slice(0, 80)).filter(Boolean);
const MAX_RUEDA = 500;

function pintarRuleta(){
  // Mientras haya un giro publicado se dibuja esa misma rueda, para que la
  // flecha siga apuntando al ganador que todos vieron salir.
  const items = SORT.giro?.items?.length ? SORT.giro.items : SORT.items;
  dibujarRueda($("rCanvas"), items, rot);

  const w = $("rWinner");
  if (girando)                w.innerHTML = '<div class="lbl">GIRANDO…</div>';
  else if (SORT.giro?.ganador) w.innerHTML = '<div class="lbl">GANADOR</div><div class="who">' + esc(SORT.giro.ganador) + '</div>';
  else                         w.innerHTML = '<div class="lbl">LISTO PARA GIRAR</div>';

  $("rGanadores").innerHTML = SORT.ganadores.length
    ? '<div class="muted" style="margin-bottom:4px">Ganadores</div>' +
      SORT.ganadores.map((x,i) => '<div>' + (i+1) + '. ' + esc(x.nombre) + '</div>').join("")
    : "";
}

async function publicarSorteo(){
  if ((SORT.items || []).length > MAX_RUEDA){ $("rMsg").innerHTML = '<span class="err">Caben hasta ' + MAX_RUEDA + " nombres en la rueda.</span>"; return; }
  try { await set(R_SORT, SORT); }
  catch(e){ $("rMsg").innerHTML = '<span class="err">'+(e.code||e.message)+'</span>'; }
}

// La lista se guarda sola mientras se escribe, sin machacar Firebase en cada tecla
let sortTimer = null;
function guardarLista(){
  SORT.titulo = (($("rTitulo").value || "").trim() || "Sorteo").slice(0, 80);
  SORT.items  = leerItems();
  pintarRuleta();
  clearTimeout(sortTimer);
  sortTimer = setTimeout(publicarSorteo, 700);
}
$("rItems").oninput  = guardarLista;
$("rTitulo").oninput = guardarLista;

// Solo la primera lectura llena los campos: después el panel manda, y volver a
// copiar desde Firebase borraría lo que el organizador está escribiendo.
onValue(R_SORT, snap => {
  if (sorteoCargado) return;
  sorteoCargado = true;
  const v = snap.val();
  if (v){
    SORT = { titulo: v.titulo || "Sorteo", items: v.items || [],
             ganadores: v.ganadores || [], giro: v.giro || null };
    if (SORT.giro) rot = SORT.giro.to;
  }
  $("rTitulo").value = SORT.titulo;
  $("rItems").value  = SORT.items.join("\n");
  pintarRuleta();
});

$("rDesdeTorneo").onclick = async () => {
  let nombres = parsed?.standings?.map(p => p.name);
  if (!nombres?.length){
    try {
      const s = await get(ref(db, BASE + "/pairings"));
      nombres = (s.val()?.standings || []).map(p => p.name);
    } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  }
  if (!nombres?.length){
    $("rMsg").innerHTML = '<span class="err">Carga primero el archivo del torneo o publica emparejamientos.</span>';
    return;
  }
  $("rItems").value = nombres.join("\n");
  $("rMsg").innerHTML = '<span class="ok">' + nombres.length + ' jugadores cargados ✓</span>';
  guardarLista();
};

function girar(){
  if (girando) return;
  const items = leerItems();
  if (items.length < 2){
    $("rMsg").innerHTML = '<span class="err">Necesitas al menos dos participantes.</span>';
    return;
  }
  $("rMsg").textContent = "";

  const i   = azar(items.length);
  const seg = TAU / items.length;
  // Ángulo en el que el centro del ganador queda justo bajo la flecha de arriba
  const objetivo = -Math.PI/2 - (i + 0.5)*seg;
  const vueltas  = 5 + azar(3);
  const from = rot;
  const to   = from + norm(objetivo - from) + TAU*vueltas;
  const dur  = 6200;
  // Medio segundo de margen para que el giro alcance a llegar a los celulares
  // antes de empezar, y así todos lo vean partir juntos.
  const startAt = now() + 500;

  const giro = { id: String(startAt), items, from, to, dur, startAt, ganador: items[i] };
  SORT.items = items;
  SORT.giro  = giro;
  girando = true;
  $("rGirar").disabled = true;
  publicarSorteo();

  const fin = () => {
    if (!girando) return;
    girando = false;
    rot = to;
    $("rGirar").disabled = false;
    SORT.ganadores = [...SORT.ganadores, { nombre: items[i], ts: Date.now() }];
    if ($("rQuitar").checked){
      SORT.items = items.filter((_, k) => k !== i);
      $("rItems").value = SORT.items.join("\n");
    }
    publicarSorteo();
    pintarRuleta();
  };
  /* Sin giro: la rueda aparece ya frenada en el ganador. El resultado es el
     mismo y el sorteo sigue siendo sincronizado; lo unico que se pierde son
     los cuatro segundos de rotacion, que es exactamente lo que se pidio. */
  if (menosMovimiento()){ rot = to; pintarRuleta(); fin(); return; }

  const paso = () => {
    if (!girando) return;
    const t = Math.min(1, Math.max(0, (now() - startAt) / dur));
    rot = from + (to - from) * easeOut(t);
    pintarRuleta();
    if (t < 1) requestAnimationFrame(paso); else fin();
  };
  requestAnimationFrame(paso);
  // Red de seguridad por si el navegador congela los frames a mitad del giro
  setTimeout(fin, 500 + dur + 800);
}
$("rGirar").onclick = girar;

$("rReset").onclick = () => {
  if (SORT.ganadores.length &&
      !confirm("Se borra la lista de ganadores y la rueda vuelve a cero. ¿Seguir?")) return;
  SORT.ganadores = []; SORT.giro = null; rot = 0;
  SORT.items = leerItems();
  pintarRuleta(); publicarSorteo();
};

$("rBorrar").onclick = async () => {
  if (!confirm("¿Quitar el sorteo de la vista de los jugadores?\n\nLa pestaña Sorteo desaparece de sus celulares.")) return;
  try {
    await conTimeout(remove(R_SORT), 15000);
    SORT = { titulo: ($("rTitulo").value||"").trim() || "Sorteo", items: leerItems(), ganadores: [], giro: null };
    rot = 0; pintarRuleta();
    $("rMsg").innerHTML = '<span class="ok">Quitado de la vista ✓</span>';
  } catch(e){ $("rMsg").innerHTML = '<span class="err">'+mensajeConexion(e)+'</span>'; }
};
/* ▌BLOQUE 33 · Calendario: agenda y plantillas ══════════════════════════════════
   Escucha salas/<tienda>/agenda y las plantillas de fechas; alternar «todo el día» y mostrar los
   campos de inscripción. */
/* =========================================================
   15. Calendario de torneos
   Lo que se guarda acá lo lee la pestaña "Agenda" de los jugadores. El enlace
   a Google Calendar no necesita API ni permisos: es la URL pública de "evento
   nuevo" con los campos ya rellenos, y en el celular la abre la app.
   ========================================================= */
const R_AGENDA = ref(db, BASE_T + "/agenda");
let AGENDA = [], editandoId = null, verPasados = false;
let mesVista = null;                                // {a, m} con m de 0 a 11

onValue(R_AGENDA, snap => {
  const v = snap.val() || {};
  AGENDA = ordenar(Object.entries(v).map(([id, e]) => ({ id, ...e })));
  renderAgenda(); confirmarPorInscripcion();
}, () => $("evLista").innerHTML = '<span class="err">No se pudo cargar el calendario.</span>');

/* Plantillas: lo que se repite de una fecha a otra (título, hora, duración,
   lugar, detalle) guardado en la tienda, para todos sus organizadores. Se
   elige una y el formulario queda listo: solo falta la fecha. Se guardan con
   el título como nombre; guardar otra con el mismo título la reemplaza. */
const R_PLANT = ref(db, BASE_T + "/plantillas");
let PLANTILLAS = {};
onValue(R_PLANT, s => {
  PLANTILLAS = s.val() || {};
  const elegida = $("evPlantilla").value;
  const ids = Object.keys(PLANTILLAS).sort((a, b) => PLANTILLAS[a].titulo.localeCompare(PLANTILLAS[b].titulo));
  $("evPlantilla").innerHTML = '<option value="">' + (ids.length ? "Elige una…" : "Todavía no hay plantillas") + "</option>" +
    ids.map(id => '<option value="' + esc(id) + '">' + esc(PLANTILLAS[id].titulo) + "</option>").join("");
  $("evPlantilla").value = PLANTILLAS[elegida] ? elegida : "";
  $("evPlBorrar").hidden = !$("evPlantilla").value;
}, () => {});
$("evPlantilla").onchange = () => {
  const p = PLANTILLAS[$("evPlantilla").value];
  $("evPlBorrar").hidden = !p;
  if (!p) return;
  $("evTit").value = p.titulo || "";
  $("evJuego").value = p.juego || "";
  $("evTodoDia").checked = !p.hora;
  $("evHora").value = p.hora || "";
  if (p.duracion) $("evDur").value = p.duracion;
  $("evLugar").value = p.lugar || "";
  $("evDet").value = p.detalle || "";
  modoTodoDia();
  $("evMsg").textContent = "Plantilla cargada: elige la fecha y agrégala.";
  $("evFecha").focus();
};
$("evPlGuardar").onclick = async () => {
  const titulo = $("evTit").value.trim(), todoDia = $("evTodoDia").checked;
  if (!titulo){ $("evMsg").innerHTML = '<span class="err">Escribe al menos el título para guardarlo como plantilla.</span>'; return; }
  const p = { titulo, hora: todoDia ? "" : ($("evHora").value || ""), duracion: todoDia ? 0 : +$("evDur").value,
              lugar: $("evLugar").value.trim(), detalle: $("evDet").value.trim(), juego: $("evJuego").value.trim() };
  const igual = Object.keys(PLANTILLAS).find(id => PLANTILLAS[id].titulo.toLowerCase() === titulo.toLowerCase());
  try {
    const r = igual ? ref(db, BASE_T + "/plantillas/" + igual) : push(R_PLANT);
    await conTimeout(set(r, p), 15000);
    $("evPlantilla").value = r.key; $("evPlBorrar").hidden = false;
    $("evMsg").innerHTML = '<span class="ok">' + (igual ? "Plantilla actualizada ✓" : "Plantilla guardada ✓") + "</span>";
  } catch(e){ $("evMsg").innerHTML = '<span class="err">' + mensajeConexion(e) + "</span>"; }
};
$("evPlBorrar").onclick = async () => {
  const id = $("evPlantilla").value, p = PLANTILLAS[id];
  if (!p || !confirm("¿Borrar la plantilla «" + p.titulo + "»? Las fechas ya agendadas no cambian.")) return;
  try { await remove(ref(db, BASE_T + "/plantillas/" + id)); $("evMsg").textContent = "Plantilla borrada."; }
  catch(e){ $("evMsg").innerHTML = '<span class="err">' + mensajeConexion(e) + "</span>"; }
};

/* Los eventos de todo el día no llevan hora ni duración */
function modoTodoDia(){
  const td = $("evTodoDia").checked;
  $("evHoraWrap").style.display = td ? "none" : "";
  $("evDurWrap").style.display  = td ? "none" : "";
}
$("evTodoDia").onchange = modoTodoDia;
/* Con solo ID, el formato (Estándar o Expandido) no importa: sirve para revisar la lista de mazo. */
const modoInsc = () => {
  const on = $("evInsc").checked;
  $("evModoWrap").style.display = $("evCuposWrap").style.display = on ? "" : "none";
  $("evFmtWrap").style.display = on && $("evModo").value === "lista" ? "" : "none";
};
$("evInsc").onchange = $("evModo").onchange = modoInsc;

/* ▌BLOQUE 34 · Calendario: guardar una fecha y sus cupos ════════════════════════
   planCupos ajusta las plazas cupos/<tienda>/<evento>/<categoría>/<n> a los cupos del evento.
   leerForm/limpiarForm/editar/borrar el evento; el evento y sus plazas se guardan en una sola
   escritura. */
/* Las plazas de cada categoría: cupos/<tienda>/<evento>/<categoría>/<n> vale "" si
   está libre o el uid de quien la tiene (las reglas dejan tomar solo las que
   existen y solo una vez). Al guardar el evento se ajustan a los cupos nuevos:
   se crean o borran plazas, y a quien ya estaba inscrito sin plaza se le asigna
   una. Si hay más inscritos que cupos, no se guarda. */
/* «general»: un cupo total para todos, sin separar por categoría (va solo; si está, las categorías van vacías). */
const DIVS = ["junior", "senior", "masters"], NOM_DIV = { junior: "Junior", senior: "Senior", masters: "Masters" }, CUPOS = [...DIVS, "general"];
const catDe = nac => division(nac).toLowerCase();
const catF = f => f.division && f.division !== "general" ? NOM_DIV[f.division] : division(f.nacimiento) || (f.division ? "General" : "");
async function planCupos(id, cupos, existe){
  const [sl, ins] = existe ? await Promise.all([get(ref(db, "cupos/" + TIENDA + "/" + id)), get(ref(db, "inscripciones/" + TIENDA + "/" + id))]) : [null, null];
  const S = (sl && sl.val()) || {}, I = (ins && ins.val()) || {}, up = {}, asignado = {};
  for (const d of CUPOS){
    const n = cupos[d], viejas = S[d] || {}, base = "cupos/" + TIENDA + "/" + id + "/" + d;
    if (!n){ if (Object.keys(viejas).length) up[base] = null; continue; }
    const duenos = [...new Set(Object.values(viejas).filter(Boolean))];
    const sinPlaza = Object.entries(I).filter(([u, f]) => (d === "general" || (f.division || catDe(f.nacimiento)) === d) && !duenos.includes(u)).map(([u]) => u);
    const todos = duenos.concat(sinPlaza);
    if (todos.length > n) return { error: "Ya hay " + todos.length + " inscritos" + (NOM_DIV[d] ? " en " + NOM_DIV[d] : "") + ": no puedes bajar el cupo a " + n + ". Quita inscritos primero." };
    const plazas = {}, sin = [];
    for (const u of todos){ const k = Object.keys(viejas).find(x => viejas[x] === u); if (k && +k <= n && !plazas[k]) plazas[k] = u; else sin.push(u); }
    for (let k = 1; k <= n; k++) if (!plazas[k]) plazas[k] = sin.shift() || "";
    Object.entries(plazas).forEach(([k, u]) => { if (u) asignado[u] = d + "/" + k; });
    for (let k = 1; k <= Math.max(n, ...Object.keys(viejas).map(Number)); k++){
      const nuevo = k <= n ? plazas[k] : null;
      if ((viejas[k] === undefined ? null : viejas[k]) !== nuevo) up[base + "/" + k] = nuevo;
    }
  }
  /* quien/<uid>: la plaza de cada uno (un cupo por cuenta). Se borra el de quien se quedó sin plaza. */
  const Q = S.quien || {}, baseQ = "cupos/" + TIENDA + "/" + id + "/quien/";
  Object.entries(asignado).forEach(([u, p]) => { if (Q[u] !== p) up[baseQ + u] = p; });
  Object.keys(Q).forEach(u => { if (!asignado[u]) up[baseQ + u] = null; });
  return { up };
}

function leerForm(){
  const titulo = $("evTit").value.trim();
  const fecha  = $("evFecha").value;
  const todoDia = $("evTodoDia").checked;
  const hora   = todoDia ? "" : ($("evHora").value || "");
  if (!titulo) return { error:"Ponle un título al torneo." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error:"Elige la fecha." };
  if (!todoDia && !hora) return { error:"Pon la hora de inicio, o marca «todo el día»." };
  /* Al editar se respeta si la tienda ya las había cerrado. */
  const antes = editandoId && (AGENDA.find(e => e.id === editandoId) || {}).inscripcion;
  const cupos = {};
  for (const d of CUPOS){
    const v = $("evCupo-" + d).value.trim(); if (!v) continue;
    const n = +v;
    if (!Number.isInteger(n) || n < 1 || n > 200) return { error:"Los cupos son números de 1 a 200. Déjalos vacíos si no quieres limitar esa categoría." };
    cupos[d] = n;
  }
  if (cupos.general && Object.keys(cupos).length > 1) return { error:"Usa el cupo general o los cupos por categoría, no los dos." };
  return { ev: {
    inscripcion: $("evInsc").checked ? { abierta: antes ? antes.abierta : true, formato: $("evFmt").value, ...($("evModo").value !== "lista" ? { modo: $("evModo").value } : {}), ...(Object.keys(cupos).length ? { cupos } : {}) } : null,
    titulo, fecha, hora,
    duracion: todoDia ? 0 : +$("evDur").value,
    lugar:    $("evLugar").value.trim(),
    detalle:  $("evDet").value.trim(),
    juego:    $("evJuego").value.trim().replace(/\s+/g, " ") || null,   // null: al editar, borrar el juego lo quita
    tipo:     $("evTipo").value.trim().replace(/\s+/g, " ") || null,
    inicioMs: aEpoch(fecha, hora),
    updatedAt: Date.now()
  }};
}

function limpiarForm(){
  editandoId = null;
  $("evTit").value = ""; $("evJuego").value = ""; $("evTipo").value = ""; $("evLugar").value = ""; $("evDet").value = "";
  $("evTodoDia").checked = false; modoTodoDia();
  $("evInsc").checked = false; $("evFmt").value = "estandar"; $("evModo").value = "lista"; CUPOS.forEach(d => $("evCupo-" + d).value = ""); modoInsc();
  $("evGuardar").textContent = "Agregar fecha";
  $("evCancelar").style.display = "none";
  $("evForm").classList.remove("editando");
}
$("evCancelar").onclick = () => { limpiarForm(); $("evMsg").textContent = ""; };

$("evGuardar").onclick = async () => {
  const { ev, error } = leerForm();
  if (error){ $("evMsg").innerHTML = '<span class="err">' + error + '</span>'; return; }
  $("evMsg").textContent = "Guardando…";
  try {
    const id = editandoId || push(R_AGENDA).key;
    /* Evento y plazas van juntos: los cupos no pueden quedar a medias. */
    const plan = ev.inscripcion || editandoId ? await conTimeout(planCupos(id, (ev.inscripcion && ev.inscripcion.cupos) || {}, !!editandoId), 15000) : { up: {} };
    if (plan.error){ $("evMsg").innerHTML = '<span class="err">' + plan.error + '</span>'; return; }
    const rutas = { ...plan.up };
    if (editandoId){
      // campo por campo y no el nodo entero: reemplazarlo borraría "creado", que el formulario no vuelve a mandar
      for (const [k, v] of Object.entries(ev)) rutas[BASE_T + "/agenda/" + id + "/" + k] = v === undefined ? null : v;
    } else rutas[BASE_T + "/agenda/" + id] = { ...ev, creado: Date.now() };
    await conTimeout(update(ref(db), rutas), 15000);
    $("evMsg").innerHTML = editandoId ? '<span class="ok">Fecha actualizada ✓</span>' : '<span class="ok">Fecha agregada ✓ ya la ven los jugadores</span>';
    limpiarForm();
  } catch(e){ $("evMsg").innerHTML = '<span class="err">' + mensajeConexion(e) + '</span>'; }
};

function editar(ev){
  editandoId = ev.id;
  $("evTit").value   = ev.titulo || "";
  $("evJuego").value = ev.juego || "";
  $("evTipo").value = ev.tipo || "";
  $("evFecha").value = ev.fecha || "";
  $("evTodoDia").checked = !ev.hora;
  $("evHora").value  = ev.hora || "";
  $("evDur").value   = ev.duracion || 240;
  $("evLugar").value = ev.lugar || "";
  $("evDet").value   = ev.detalle || "";
  $("evInsc").checked = !!ev.inscripcion;
  $("evFmt").value   = (ev.inscripcion && ev.inscripcion.formato) || "estandar";
  $("evModo").value  = (ev.inscripcion && ev.inscripcion.modo) || "lista";
  CUPOS.forEach(d => $("evCupo-" + d).value = (ev.inscripcion && ev.inscripcion.cupos && ev.inscripcion.cupos[d]) || "");
  modoTodoDia(); modoInsc();
  $("evGuardar").textContent = "Guardar cambios";
  $("evCancelar").style.display = "";
  $("evForm").classList.add("editando");
  $("evMsg").textContent = "Editando una fecha ya publicada.";
  $("evTit").scrollIntoView({ behavior:"smooth", block:"center" });
}

async function borrar(ev){
  if (!confirm('¿Borrar "' + ev.titulo + '" del calendario?\n\nDesaparece de la agenda de los jugadores. Los que ya lo agregaron a su Google Calendar lo conservan.' +
               (ev.inscripcion ? "\n\nTambién se borran sus inscripciones y listas de mazo." : ""))) return;
  /* Con inscripciones, se borran en la misma escritura: solas no sirven y
     guardan datos personales. Sin ellas no se toca ese nodo. */
  const rutas = { [BASE_T + "/agenda/" + ev.id]: null };
  if (ev.inscripcion){ rutas["inscripciones/" + TIENDA + "/" + ev.id] = null; rutas["cupos/" + TIENDA + "/" + ev.id] = null; }
  try { await update(ref(db), rutas); } catch(e){ alert(mensajeConexion(e)); }
}

/* ▌BLOQUE 35 · Inscritos de un evento ═══════════════════════════════════════════
   Lista de inscritos (inscripciones/<tienda>/<evento>, solo la tienda la lee) con categoría y
   cupos; abrir/cerrar inscripciones, imprimir listas de mazo, CSV, quitar a alguien (libera su
   cupo) y liberar cupos sueltos. */
/* ------------------------------------------------------------
   Inscripciones (League Challenge, League Cup)
   Un evento de la agenda con «inscripcion» tiene un enlace público
   (inscripcion.html) donde el jugador deja sus datos y su lista de mazo, con o
   sin cuenta. Quedan en inscripciones/<tienda>/<evento>/<uid>, que lee solo
   la tienda. Se bajan recién al abrir los inscritos de un evento: una lista
   pesa ~1,5 KB y no hace falta traerlas todas para mostrar el calendario.
   ------------------------------------------------------------ */
let inscAbierto = null, offInsc = null, offPlz = null, INSC = null, PLZ = null, inscQr = null;   // inscQr: evento cuyo QR está a la vista
const urlInscripcion = ev => new URL("inscripcion.html?sala=" + TIENDA + "&evento=" + ev.id, location.href).href;
/* El afiche (afiche.html) se abre ya con el texto de este torneo; lo demás del afiche queda guardado en el navegador. */
const urlAfiche = ev => {
  const [, m, d] = ev.fecha.split("-"), color = (TIENDA_P && TIENDA_P.perfil && TIENDA_P.perfil.color) || COLOR_TIENDA;
  const q = new URLSearchParams({ sala: TIENDA, dia: String(+d), mes: MES_LARGO[+m - 1].toUpperCase(), hora: ev.hora ? ev.hora.replace(":", ".") + " HRS" : "",
    evento: (ev.titulo || "").toUpperCase(), detalle: [ev.tipo, ev.detalle || ev.juego].filter(Boolean).join(" · ").toUpperCase(), direccion: ev.lugar || "",
    inscripcion: ev.inscripcion ? "ESCANEA EL QR\nPARA INSCRIBIRTE" : "", qr: ev.inscripcion ? urlInscripcion(ev) : "", ...(/^#[0-9a-f]{6}$/i.test(color) ? { color } : {}) });
  return "afiche.html?" + q;
};
const paraHoja = ev => ({ ...ev, formato: ev.inscripcion.formato, tienda: nombreDeLaTienda() });

function verInscritos(ev){
  if (offInsc){ offInsc(); offInsc = null; }
  if (offPlz){ offPlz(); offPlz = null; }
  inscAbierto = inscAbierto === ev.id ? null : ev.id; INSC = null; PLZ = null;
  if (inscAbierto){
    usarTemporadaDe(ev.inicioMs);   // las categorías de los inscritos, con la temporada del torneo
    offInsc = onValue(ref(db, "inscripciones/" + TIENDA + "/" + ev.id), s => { INSC = s.val() || {}; pintarInscritos(); },
      () => { const c = $("inscCaja"); if (c) c.innerHTML = '<span class="err">No se pudieron cargar las inscripciones.</span>'; });
    offPlz = onValue(ref(db, "cupos/" + TIENDA + "/" + ev.id), s => { PLZ = s.val() || {}; pintarInscritos(); }, () => {});
  }
  renderAgenda();
}

/* La base de cartas de Estándar: se baja una vez, al abrir los inscritos de un evento Estándar. */
let BASE_E = null;
function pintarInscritos(){
  const c = $("inscCaja"), ev = AGENDA.find(e => e.id === inscAbierto);
  if (!c || !ev || !ev.inscripcion) return;
  const conLista = !ev.inscripcion.modo || ev.inscripcion.modo === "lista", conNick = ev.inscripcion.modo === "nick";
  const estandar = conLista && ev.inscripcion.formato !== "expandido";
  if (estandar && !BASE_E) cargarEstandar().then(b => { if (b){ BASE_E = b; pintarInscritos(); } });
  if (!INSC){ c.textContent = "Cargando…"; return; }
  const filas = Object.entries(INSC).map(([uid, d]) => ({ uid, ...d })).sort((a, b) => (a.creado || 0) - (b.creado || 0));
  const abierta = ev.inscripcion.abierta, empezo = (ev.inicioMs || 0) <= Date.now();
  const cupos = ev.inscripcion.cupos || {}, porCat = { junior: 0, senior: 0, masters: 0 };
  filas.forEach(f => { const c = (f.division !== "general" && f.division) || catDe(f.nacimiento); if (c) porCat[c]++; });
  /* plazas tomadas por alguien que no llegó a inscribirse (se cortó la conexión): se pueden liberar */
  const ids = filas.map(f => f.playerId).filter(Boolean), rep = new Set(ids.filter((x, i) => ids.indexOf(x) !== i));
  const repetido = f => rep.has(f.playerId) ? ' <span class="err" title="Este ID está inscrito más de una vez: quizá se inscribió de nuevo desde otro navegador. Quita la que sobra.">· repetido</span>' : "";
  const sueltas = Object.entries(PLZ || {}).filter(([d]) => CUPOS.includes(d)).flatMap(([d, m]) => Object.entries(m).filter(([, v]) => v && !INSC[v]).map(([n]) => d + "/" + n));
  c.innerHTML =
    '<div class="row" style="align-items:center;gap:8px">' +
      '<input readonly id="inscUrl" value="' + esc(urlInscripcion(ev)) + '" style="flex:1;min-width:220px">' +
      '<button class="small sec" data-i="copiar">Copiar enlace</button>' +
      '<button class="small sec" data-i="qr">' + (inscQr === ev.id ? "Ocultar QR" : "Ver QR") + "</button>" +
      '<button class="small sec" data-i="corto" title="Un enlace corto, como byepass.cl/k7m2xp, que lleva a la inscripción">Enlace corto</button>' +
      "</div>" +
    (inscQr === ev.id ? '<div class="center" style="margin-top:8px"><img src="' + qrImg(urlInscripcion(ev)) + '" alt="QR para inscribirse a ' + esc(ev.titulo) +
      '" style="width:200px;height:200px;background:#fff;padding:8px;border-radius:var(--radio)"><div class="row" style="justify-content:center;margin-top:6px">' +
      '<button class="small sec" data-i="qrpng">Descargar QR</button></div></div>' : "") +
    '<div class="row" style="align-items:center;gap:8px;margin-top:8px">' +
      '<span style="flex:1">' + filas.length + (filas.length === 1 ? " inscrito" : " inscritos") + " · Inscripciones <b>" +
      (!abierta ? "cerradas</b>: el enlace no deja inscribirse" : empezo ? "cerradas</b>: el torneo ya empezó" : "abiertas</b> hasta que empiece el torneo") + "</span>" +
      (empezo ? "" : '<button class="small sec" data-i="abrir">' + (abierta ? "Dejar de recibir inscripciones" : "Volver a abrir inscripciones") + "</button>") +
    "</div>" +
    (cupos.general ? '<div class="muted" style="margin-top:6px">Cupo general: <b>' + filas.length + " de " + cupos.general + "</b></div>" : "") +
    (conLista || (Object.keys(cupos).length && !cupos.general) ? '<div class="muted" style="margin-top:6px">Por categoría: ' + DIVS.map(d => "<b>" + NOM_DIV[d] + "</b> " + porCat[d] + (cupos[d] ? " de " + cupos[d] : " (sin límite)")).join(" · ") + "</div>" : "") +
    (sueltas.length ? '<div class="row" style="align-items:center;gap:8px;margin-top:6px"><span class="err" style="flex:1">' + sueltas.length +
      (sueltas.length === 1 ? " cupo tomado por alguien que no llegó a inscribirse" : " cupos tomados por gente que no llegó a inscribirse") +
      '</span><button class="small sec" data-i="liberar">Liberar</button></div>' : "") +
    (filas.length && !conLista ? '<div style="overflow-x:auto"><table class="inscTabla"><thead><tr><th>#</th>' + (conNick ? "<th>Nick</th><th>Nombre</th>" : "<th>Nombre</th><th>ID</th>") +
      (Object.keys(cupos).length ? "<th>Categoría</th>" : "") + "<th></th></tr></thead><tbody>" +
      filas.map((f, i) => "<tr><td>" + (i + 1) + "</td>" + (conNick ? "<td>" + esc(f.nick) + "</td>" : "") + "<td>" + esc(f.nombre + " " + f.apellido) + '<br><span class="muted">' + esc(f.correo) + "</span></td>" + (conNick ? "" : "<td>" + esc(f.playerId) + repetido(f) + "</td>") +
        (Object.keys(cupos).length ? "<td>" + esc(catF(f)) + "</td>" : "") + '<td><button class="small sec" data-quitar="' + esc(f.uid) + '">Quitar</button></td></tr>').join("") + "</tbody></table></div>" : "") +
    (filas.length && conLista ? '<div style="overflow-x:auto"><table class="inscTabla"><thead><tr><th>#</th><th>Nick</th><th>Nombre</th><th>ID</th>' +
      "<th>Nacimiento</th><th>Categoría</th><th>Lista</th><th></th></tr></thead><tbody>" +
      filas.map((f, i) => { const r = leerLista(f.lista, estandar ? BASE_E : null), av = r.avisos.filter(a => /Estándar|ACE SPEC|Pokémon Básico/.test(a));
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(f.nick) + "</td><td>" + esc(f.nombre + " " + f.apellido) +
          '<br><span class="muted">' + esc(f.correo) + "</span></td><td>" + esc(f.playerId) + repetido(f) + "</td><td>" + esc(ddmmaaaa(f.nacimiento)) +
          "</td><td>" + esc(catF(f)) + (f.division && f.division !== "general" && f.division !== catDe(f.nacimiento) ? ' <span class="err" title="La categoría que marcó no coincide con su fecha de nacimiento">· revisar</span>' : "") + "</td><td>" + (r.errores.length ? '<span class="err">' + r.total + " cartas</span>" : "60 ✓") +
          (av.length ? ' <span class="err" title="' + esc(av.join(" ")) + '">· revisar</span>' : "") +
          '</td><td><button class="small sec" data-imp="' + esc(f.uid) + '">Imprimir</button> <button class="small sec" data-quitar="' + esc(f.uid) + '">Quitar</button></td></tr>';
      }).join("") + "</tbody></table></div>" : "") +
    '<div class="row" style="margin-top:10px;gap:8px">' +
      (conLista ? '<button class="small" data-i="todas"' + (filas.length ? "" : " disabled") + ">Imprimir todas las listas</button>" : "") +
      (conLista ? '<button class="small sec" data-i="meta"' + (filas.length ? "" : " disabled") + ' title="Qué barajas se jugaron y cuánto ganaron: cruza estas listas con el archivo de TOM. Las inscripciones se borran a los 30 días.">Meta del torneo</button>' : "") +
      '<button class="small sec" data-i="correos"' + (filas.length ? "" : " disabled") + ' title="Todos los correos separados por coma, para pegarlos en «CCO» y avisarles a todos">Copiar los correos</button>' +
      '<button class="small sec" data-i="csv"' + (filas.length ? "" : " disabled") + ">Descargar CSV</button></div>";

  c.onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.i === "copiar") navigator.clipboard?.writeText(urlInscripcion(ev)).then(() => { b.textContent = "Copiado ✓"; });
    if (d.i === "qr"){ inscQr = inscQr === ev.id ? null : ev.id; pintarInscritos(); }
    if (d.i === "corto"){
      b.disabled = true; const txt = b.textContent; b.textContent = "Creando…";
      try { const url = await enlaceCorto(urlInscripcion(ev)); await navigator.clipboard?.writeText(url).catch(e => avisarError(e)); b.textContent = "Copiado: " + url.replace(/^https?:\/\//, ""); }
      catch(err){ b.textContent = txt; alert("No se pudo crear el enlace corto. " + mensajeConexion(err)); }
      b.disabled = false;
    }
    if (d.i === "qrpng"){
      const a = document.createElement("a"); a.href = URL.createObjectURL(await qrPng(urlInscripcion(ev)));
      a.download = "qr-inscripcion-" + slug(ev.titulo, 40) + ".png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    if (d.i === "abrir"){
      if (abierta && !confirm("¿Dejar de recibir inscripciones para «" + ev.titulo + "»?\n\nEl enlace deja de aceptar inscripciones y nadie puede corregir su lista. Las que ya llegaron se quedan.")) return;
      try { await update(ref(db, BASE_T + "/agenda/" + ev.id + "/inscripcion"), { abierta: !abierta }); }
      catch(err){ alert(mensajeConexion(err)); }
    }
    if (d.imp && INSC[d.imp]) imprimir([hoja(INSC[d.imp], paraHoja(ev), BASE_E)]);
    if (d.i === "todas") imprimir(filas.map(f => hoja(f, paraHoja(ev), BASE_E)));
    if (d.i === "meta") window.open("meta.html?sala=" + encodeURIComponent(TIENDA) + "&evento=" + encodeURIComponent(ev.id) + conEmu(), "_blank", "noopener");
    if (d.i === "csv") bajarCsvInscritos(ev, filas, conLista);
    if (d.i === "correos"){ const t = b.textContent; await navigator.clipboard?.writeText([...new Set(filas.map(f => f.correo))].join(", ")).catch(e => avisarError(e)); b.textContent = "Copiados ✓"; setTimeout(() => b.textContent = t, 1800); }
    if (d.i === "liberar"){
      /* la plaza queda libre y su dueño, sin el «ya tengo cupo» (quien/<uid>) */
      const base = "cupos/" + TIENDA + "/" + ev.id + "/", cambios = {};
      sueltas.forEach(k => { const [cat, n] = k.split("/"), u = (PLZ[cat] || {})[n]; cambios[base + k] = ""; if (u && (PLZ.quien || {})[u]) cambios[base + "quien/" + u] = null; });
      try { await update(ref(db), cambios); } catch(err){ alert(mensajeConexion(err)); }
    }
    if (d.quitar && INSC[d.quitar] && confirm("¿Quitar a " + INSC[d.quitar].nombre + " " + INSC[d.quitar].apellido + " de «" + ev.titulo + "»? Se borra su lista y se libera su cupo.")){
      const cambios = { ["inscripciones/" + TIENDA + "/" + ev.id + "/" + d.quitar]: null };
      Object.entries(PLZ || {}).filter(([cat]) => CUPOS.includes(cat)).forEach(([cat, m]) => Object.entries(m).forEach(([n, v]) => { if (v === d.quitar) cambios["cupos/" + TIENDA + "/" + ev.id + "/" + cat + "/" + n] = ""; }));
      if ((PLZ.quien || {})[d.quitar]) cambios["cupos/" + TIENDA + "/" + ev.id + "/quien/" + d.quitar] = null;
      try { await update(ref(db), cambios); } catch(err){ alert(mensajeConexion(err)); }
    }
  };
}

/* Con «;» y BOM, como el CSV de estadísticas: así lo abre bien Excel en castellano. */
function bajarCsvInscritos(ev, filas, conLista = true){
  const q = celdaCsv;   // csv.js: una celda que empieza por = + - @ no se ejecuta como fórmula en Excel
  const cuando = f => new Date(f.actualizado || f.creado || 0).toLocaleString("es-CL");
  const t = conLista
    ? [["Nombre", "Apellido", "Nick", "ID de jugador", "Nacimiento", "Categoría", "Correo", "Inscrito", "Lista de mazo"]]
        .concat(filas.map(f => [f.nombre, f.apellido, f.nick, f.playerId, ddmmaaaa(f.nacimiento), catF(f), f.correo, cuando(f), f.lista]))
    : ev.inscripcion.modo === "nick"
    ? [["Nick", "Nombre", "Apellido", "Categoría", "Correo", "Inscrito"]]
        .concat(filas.map(f => [f.nick, f.nombre, f.apellido, f.division ? catF(f) : "", f.correo, cuando(f)]))
    : [["Nombre", "Apellido", "ID de jugador", "Categoría", "Correo", "Inscrito"]]
        .concat(filas.map(f => [f.nombre, f.apellido, f.playerId, f.division ? catF(f) : "", f.correo, cuando(f)]));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + t.map(r => r.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = "inscritos-" + slug(ev.titulo, 40) + "-" + ev.fecha + ".csv";
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ▌BLOQUE 36 · Calendario: rejilla y lista ══════════════════════════════════════
   Dibuja el mes, la lista de próximos y pasados, el filtro por juego y el .ics. */
const MES_CORTO = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];

function irMes(delta){
  mesVista = mesDesplazado(mesVista.a, mesVista.m, delta);
  renderMes();
}
$("calAnt").onclick = () => irMes(-1);
$("calSig").onclick = () => irMes(1);
/* Las dos imágenes del mes (calendarioimg.js), con la plantilla y el fondo de la tienda y la imagen propia del mes, si tiene. */
async function imagenDeCalendario(boton, entregar){
  const b = $(boton), txt = b.textContent; b.disabled = true; b.textContent = "Generando…";
  try { await entregar({ tienda: nombreDeLaTienda(), a: mesVista.a, m: mesVista.m, eventos: AGENDA, estilo: estiloImagenes(), mesImg: imagenDelMes(mesVista.a, mesVista.m) }); }
  catch(e){ console.warn(e); alert("No se pudo generar la imagen del calendario."); }
  b.disabled = false; b.textContent = txt;
}
$("calImg").onclick = () => imagenDeCalendario("calImg", entregarCalendario);
$("calFechas").onclick = () => imagenDeCalendario("calFechas", entregarFechas);
/* ── Eventos oficiales de Play! Pokémon (eventos-pokemon.json, lo arma .github/eventos-pokemon.py desde championships.pokemon.com).
   Se marcan los que se quieren y quedan en la agenda de la tienda como una fecha más (todo el día, el primer día del evento;
   el rango y el enlace oficial van en la descripción). Los que ya están (mismo título y fecha) salen marcados y no se repiten. */
let OFICIALES = null;
const ofYa = e => AGENDA.some(a => a.fecha === e.inicio && a.titulo === e.nombre);
const ofJuego = () => { const j = AGENDA.map(a => a.juego || "").filter(x => /pok[eé]mon/i.test(x)); return j.length ? j.sort((a, b) => j.filter(x => x === b).length - j.filter(x => x === a).length)[0] : "Pokémon TCG"; };
function ofPintar(){
  const reg = $("ofRegion").value, hoy = new Date().toISOString().slice(0, 10);
  const evs = (OFICIALES.eventos || []).filter(e => e.fin >= hoy && (reg === "grandes" ? e.tipo === "Internacional" || e.tipo === "Mundial" : !reg || e.region === reg));
  $("ofInfo").innerHTML = "De <a href=\"https://championships.pokemon.com/es-la/events?status=upcoming&pillar=tcg\" target=\"_blank\" rel=\"noopener\">championships.pokemon.com</a>" +
    (OFICIALES.actualizado ? " · lista al " + esc(OFICIALES.actualizado.split("-").reverse().join("/")) : "") + ". Marca los que quieras: quedan en tu calendario y en la agenda de los jugadores.";
  $("ofLista").innerHTML = evs.length ? evs.map((e, i) => { const ya = ofYa(e);
    return '<label class="ofFila' + (ya ? " ya" : "") + '"><input type="checkbox" data-of="' + (OFICIALES.eventos.indexOf(e)) + '"' + (ya ? " checked disabled" : "") + ">" +
      "<span><b>" + esc(e.nombre) + "</b><small>" + esc(e.rango) + (e.lugar ? " · " + esc(e.lugar) : "") + (ya ? " · ya está en tu calendario" : "") + "</small></span>" +
      '<span class="ofTipo">' + esc(e.tipo) + "</span></label>"; }).join("")
    : '<div class="muted">No hay eventos próximos en esta región.</div>';
  ofContar();
}
function ofContar(){
  const n = $("ofLista").querySelectorAll("input[data-of]:checked:not(:disabled)").length;
  $("ofAgregar").disabled = !n; $("ofAgregar").textContent = n ? "Agregar " + n + (n === 1 ? " evento" : " eventos") + " al calendario" : "Agregar al calendario";
}
$("calOficiales").onclick = async () => {
  const c = $("ofCard"), abrir = c.hidden;
  c.hidden = !abrir; $("calOficiales").setAttribute("aria-expanded", String(abrir));
  if (!abrir) return;
  if (!OFICIALES){
    $("ofLista").innerHTML = '<div class="muted">Cargando…</div>';
    try { const r = await fetch("eventos-pokemon.json", { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); OFICIALES = await r.json(); }
    catch(e){ $("ofLista").innerHTML = '<span class="err">No se pudo cargar la lista de eventos oficiales. Revisa la conexión.</span>'; return; }
  }
  ofPintar(); c.scrollIntoView({ block: "nearest", behavior: "smooth" });
};
$("ofRegion").onchange = () => OFICIALES && ofPintar();
$("ofLista").addEventListener("change", ofContar);
$("ofAgregar").onclick = async () => {
  const elegidos = [...$("ofLista").querySelectorAll("input[data-of]:checked:not(:disabled)")].map(x => OFICIALES.eventos[+x.dataset.of]).filter(e => e && !ofYa(e));
  if (!elegidos.length) return;
  const juego = ofJuego(), ahora = Date.now(), rutas = {};
  for (const e of elegidos){
    const det = (e.rango + " · Evento oficial de Play! Pokémon · " + e.url).slice(0, 1000);
    rutas[BASE_T + "/agenda/" + push(R_AGENDA).key] = { titulo: e.nombre.slice(0, 120), fecha: e.inicio, hora: "", duracion: 0, lugar: (e.lugar || "").slice(0, 200),
      detalle: det, juego: juego.slice(0, 40), tipo: e.tipo.slice(0, 30), inicioMs: aEpoch(e.inicio, ""), creado: ahora, updatedAt: ahora };
  }
  $("ofMsg").textContent = "Agregando…"; $("ofAgregar").disabled = true;
  try { await conTimeout(update(ref(db), rutas), 15000); $("ofMsg").innerHTML = '<span class="ok">Listo: ' + elegidos.length + (elegidos.length === 1 ? " evento agregado" : " eventos agregados") + " ✓</span>"; }
  catch(err){ $("ofMsg").innerHTML = '<span class="err">' + mensajeConexion(err) + "</span>"; }
  setTimeout(ofPintar, 600);   // la agenda se actualiza sola: se marcan como ya agregados
};
$("calHoy").onclick = () => { const h = new Date(); mesVista = { a:h.getFullYear(), m:h.getMonth() }; renderMes(); };

function renderMes(){
  if (!mesVista){ const h = new Date(); mesVista = { a:h.getFullYear(), m:h.getMonth() }; }
  $("calMes").textContent = MES_LARGO[mesVista.m] + " " + mesVista.a;

  if (!$("calDows").childElementCount){
    DOWS.forEach(d => {
      const c = document.createElement("div"); c.className = "calDow"; c.textContent = d;
      $("calDows").appendChild(c);
    });
  }

  const porDia = porFecha(AGENDA);
  const g = $("calGrid"); g.innerHTML = "";

  celdasDelMes(mesVista.a, mesVista.m).forEach(c => {
    const cel = document.createElement("div");
    cel.className = "calDia" + (c.fuera ? " fuera" : "") + (c.hoy ? " hoy" : "");
    cel.title = "Agendar el " + fechaLegible(c.iso);
    cel.onclick = () => agendarEn(c.iso);

    const num = document.createElement("div");
    num.className = "calNum"; num.textContent = c.dia;
    cel.appendChild(num);

    (porDia[c.iso] || []).forEach(ev => {
      const chip = document.createElement("div");
      chip.className = "calEv" + (estaVigente(ev) ? "" : " pasado") + (ev.hora ? "" : " todoDia");
      /* Hora y título por separado: en el celular solo cabe la hora (estilo.css). */
      chip.innerHTML = (ev.hora ? '<span class="calHora">' + esc(ev.hora) + "</span> " : "") +
        '<span class="calTit">' + esc(ev.titulo) + "</span>";
      chip.title = ev.titulo + " — clic para editar";
      chip.onclick = e => { e.stopPropagation(); editar(ev); };
      cel.appendChild(chip);
    });

    g.appendChild(cel);
  });
}

/* Clic en un día vacío: deja la fecha puesta y manda el foco al título, que es
   lo único que falta escribir. No guarda nada solo. */
function agendarEn(iso){
  if (editandoId) limpiarForm();
  $("evFecha").value = iso;
  $("evMsg").textContent = "Fecha puesta: " + fechaLegible(iso);
  $("evTit").scrollIntoView({ behavior:"smooth", block:"center" });
  $("evTit").focus();
}

function filaEvento(ev, pasado){
  const [, m, d] = ev.fecha.split("-");
  const row = document.createElement("div");
  row.className = "evRow" + (pasado ? " pasado" : "");
  row.innerHTML =
    '<div class="evFecha"><div class="d">' + (+d) + '</div><div class="m">' + MES_CORTO[+m-1] + '</div></div>' +
    '<div class="evMid"><div class="evTit">' + (ev.juego ? '<span class="chipJuego">' + esc(ev.juego) + "</span>" : "") + (ev.tipo ? '<span class="chipJuego">' + esc(ev.tipo) + "</span>" : "") + esc(ev.titulo) + '</div><div class="evMeta">' +
      esc(fechaLegible(ev.fecha)) + (ev.hora ? " · " + esc(ev.hora) + " h" : " · todo el día") +
      (pasado ? "" : " · " + esc(cuantoFalta(ev))) +
      (ev.lugar ? "<br>" + esc(ev.lugar) : "") +
      (ev.detalle ? '<br><span style="opacity:.75">' + esc(ev.detalle) + "</span>" : "") +
      (ev.inscripcion ? "<br><b>Inscripciones " + (ev.inscripcion.abierta ? "abiertas" : "cerradas") + "</b> · " +
        (ev.inscripcion.modo === "id" ? "Solo con ID" : ev.inscripcion.modo === "nick" ? "Sin lista de mazo" : ev.inscripcion.formato === "expandido" ? "Expandido" : "Estándar") : "") +
    "</div></div>";

  const acc = document.createElement("div");
  acc.className = "evAcc";
  [...(ev.inscripcion ? [[inscAbierto === ev.id ? "Ocultar inscritos" : "Inscritos", () => verInscritos(ev)]] : []),
   ["Afiche", () => window.open(urlAfiche(ev), "_blank", "noopener")], ["Editar", () => editar(ev)], ["Borrar", () => borrar(ev)]].forEach(([txt, fn]) => {
    const b = document.createElement("button");
    b.className = "small sec"; b.textContent = txt; b.onclick = fn;
    acc.appendChild(b);
  });
  const g = document.createElement("a");
  g.href = urlGoogle(ev); g.target = "_blank"; g.rel = "noopener";
  g.className = "small"; g.textContent = "Ver en Google";
  g.style.cssText = "border:1px solid var(--divider);color:var(--texto);border-radius:var(--radio);padding:5px 10px;font-size:var(--t2);text-decoration:none;align-self:flex-start";
  acc.appendChild(g);
  row.appendChild(acc);
  if (ev.inscripcion && inscAbierto === ev.id){
    const c = document.createElement("div");
    c.id = "inscCaja"; c.className = "inscCaja";
    row.style.flexWrap = "wrap"; row.appendChild(c);
  }
  return row;
}

/* Los juegos que la tienda ya usó, para que el mismo juego no aparezca
   escrito de tres formas y el filtro de los jugadores funcione. */
const TIPOS_BASE = ["Torneo", "Liga", "Campeonato", "Prerelease", "Pokeween", "Draft", "Casual"];
function juegosUsados(){
  const n = {};
  [...AGENDA, ...Object.values(HIST_P || {})].forEach(x => { const j = (x && x.juego || "").trim(); if (j) n[j] = (n[j] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}
function pintarJuegos(){
  const ops = juegosUsados().map(j => '<option value="' + esc(j) + '">').join("");
  ["evJuegos", "tnJuegos", "archJuegos"].forEach(id => { if ($(id)) $(id).innerHTML = ops; });
  /* los tipos de siempre y los que la tienda ya usó */
  const usados = [...new Set([...TIPOS_BASE, ...AGENDA.map(x => (x.tipo || "").trim()).filter(Boolean)])];
  if ($("evTipos")) $("evTipos").innerHTML = usados.map(t => '<option value="' + esc(t) + '">').join("");
}

function renderAgenda(){
  renderMes();
  pintarJuegos();
  const ahora = Date.now();
  const futuros = AGENDA.filter(e => estaVigente(e, ahora));
  const pasados = AGENDA.filter(e => !estaVigente(e, ahora)).reverse();

  const lista = $("evLista"); lista.innerHTML = "";
  lista.className = futuros.length ? "" : "muted";
  if (!futuros.length) lista.textContent = "No hay fechas próximas. Agrega la primera arriba.";
  else futuros.forEach(e => lista.appendChild(filaEvento(e, false)));
  $("evIcsTodo").disabled = !futuros.length;

  $("evVerPasados").textContent = verPasados ? "Ocultar" : "Mostrar";
  $("evVerPasados").disabled = !pasados.length;
  const caja = $("evPasados");
  caja.style.display = verPasados && pasados.length ? "block" : "none";
  if (verPasados){
    caja.innerHTML = "";
    pasados.forEach(e => caja.appendChild(filaEvento(e, true)));
  }
  pintarInscritos();
}
$("evVerPasados").onclick = () => { verPasados = !verPasados; renderAgenda(); };
$("evIcsTodo").onclick = () => {
  const futuros = AGENDA.filter(e => estaVigente(e));
  if (futuros.length) bajarIcs(futuros, "torneos-" + TIENDA + ".ics", "Torneos · " + TIENDA);
};

modoTodoDia();

/* ▌BLOQUE 37 · Paleta del sistema ═══════════════════════════════════════════════
   Editor de la paleta (acento y base) con paleta.js; la publica dentro de timer/theme. */
/* ============================================================
   PALETA DEL SISTEMA — interfaz
   ------------------------------------------------------------
   La matematica vive en paleta.js porque la usan las dos pantallas. Aca queda
   solo la interfaz: los dos colores, el mapa de tokens, los tres formatos y el
   pegado desde afuera.

   Viaja DENTRO de "theme", que ya se publica y ya se suscribe: no hay nodo
   nuevo ni regla nueva que publicar en la consola. Y como ahora llega a la
   pantalla proyectada, el lienzo ya NO se blinda: mostrar la paleta del
   organizador dejo de ser una mentira y paso a ser el preview correcto.
   ============================================================ */
let palFmt = "hex";

/* Lo que de verdad esta pintando el navegador ahora mismo. */
function palActual(){
  const cs = getComputedStyle(document.documentElement);
  const t = {};
  PAL_TOKENS.forEach(k => t[k] = leerColor(cs.getPropertyValue(k).trim()) || "#000000");
  return t;
}

function palMuestras(t){
  const m = $("palMuestra");
  if (!m) return;
  m.innerHTML = "";
  ["--pagina","--sup","--sup-alta","--accion","--texto"].forEach(k => {
    const sp = document.createElement("span");
    sp.style.background = t[k];
    m.appendChild(sp);
  });
}

function palPintarMapa(t){
  const cont = $("palMapa");
  if (!cont || cont.hidden) return;
  const malos = revisar(t);
  cont.innerHTML = "";
  PAL_MAPA.forEach(([tok, rol]) => {
    const fila = document.createElement("div");
    fila.className = "palfila";

    const sw = document.createElement("span");
    sw.className = "palsw";
    sw.style.background = t[tok];

    const lab = document.createElement("div");
    lab.className = "palrol";
    lab.textContent = rol;
    const falla = malos.find(x => x.a === tok || x.b === tok);
    if (falla){
      const av = document.createElement("span");
      av.className = "palmal";
      av.textContent = falla.texto + ": " + falla.r + ":1, bajo " + falla.min;
      lab.appendChild(av);
    }

    const cod = document.createElement("input");
    cod.type = "text";
    cod.className = "palcod";
    cod.value = formatear(t[tok], palFmt);
    cod.setAttribute("aria-label", "Codigo de color de " + rol);
    cod.onchange = () => {
      const c = leerColor(cod.value);
      if (!c){ cod.value = formatear(t[tok], palFmt); return; }
      st.paleta.manual = st.paleta.manual || {};
      st.paleta.manual[tok] = c;
      palAplicar(true);
    };

    fila.appendChild(sw); fila.appendChild(lab); fila.appendChild(cod);
    cont.appendChild(fila);
  });
}

/* Aplica lo que haya en st.paleta. `publicar` distingue el arranque (leer y
   pintar) de un cambio del organizador (que ademas viaja a los jugadores). */
function palAplicar(publicar){
  /* Si la paleta ES la original no se calcula nada: se borran los tokens y
     manda estilo.css. La rampa derivada se acerca pero no la clava. */
  palAplicarEn(document.documentElement, esOriginal(st.paleta) ? null : resolver(st.paleta));

  /* El mapa y las muestras leen lo que quedo RENDERIZANDO, no lo calculado:
     asi son ciertos tanto con paleta propia como con la original. */
  const t = palActual();
  const meta = resolver(st.paleta);
  t.corrigioBase = meta.corrigioBase; t.corrigioAccion = meta.corrigioAccion;

  palMuestras(t);
  palPintarMapa(t);

  const av = $("palAviso");
  if (av){
    const notas = [];
    if (t.corrigioBase)          notas.push("la base se oscurecio para que el texto siga leyendose");
    if (t.corrigioAccion > 0)    notas.push("el acento se aclaro " + t.corrigioAccion + "% para que el texto encima pase 4,5:1");
    const malos = revisar(t);
    if (malos.length)            notas.push(malos.length + " reemplazo(s) manual(es) no pasan contraste, marcados en el mapa");
    av.textContent = notas.length ? "Ajustado: " + notas.join("; ") + "." : "";
  }
  if (publicar){ saveLocal(); cambioApariencia(); }
}

function palPintarControles(){
  $("palAccion").value = st.paleta.accion;
  $("palBase").value   = st.paleta.base;
}

(function palInit(){
  st.paleta = Object.assign({ accion:PAL_DEF.accion, base:PAL_DEF.base, manual:{} }, st.paleta || {});
  st.paleta.manual = st.paleta.manual || {};

  const cont = $("palPresets");
  PAL_SETS.forEach(([nombre, accion, base]) => {
    const b = document.createElement("button");
    b.className = "tbtn"; b.textContent = nombre;
    b.onclick = () => {
      /* Un preset es una paleta completa, asi que borra los reemplazos: si no,
         quedarian pegados encima y el preset no se veria como es. */
      st.paleta = { accion, base, manual:{} };
      palPintarControles(); palAplicar(true);
    };
    cont.appendChild(b);
  });

  const cambio = () => {
    st.paleta.accion = $("palAccion").value;
    st.paleta.base   = $("palBase").value;
    palAplicar(true);
  };
  $("palAccion").oninput = cambio;
  $("palBase").oninput   = cambio;

  $("palFormato").querySelectorAll("button").forEach(b => {
    b.onclick = () => {
      palFmt = b.dataset.f;
      $("palFormato").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      palPintarMapa(palActual());
    };
  });

  $("palVerMapa").onclick = () => {
    const m = $("palMapa"), abre = m.hidden;
    m.hidden = !abre;
    $("palVerMapa").setAttribute("aria-expanded", String(abre));
    $("palVerMapa").textContent = abre ? "Ocultar el mapa" : "Ver el mapa";
    if (abre) palPintarMapa(palActual());
  };

  /* Pegar de afuera: el primer color se toma como base y el segundo como
     acento, que es el orden en que suele venir una paleta (fondo primero).
     Si vienen mas, los que sobran se reparten sobre los tokens en orden. */
  $("palUsarPegado").onclick = () => {
    const cols = extraerColores($("palPegar").value);
    const av = $("palPegarAviso");
    if (cols.length < 2){
      av.textContent = "Se necesitan al menos dos colores. Acepta HEX, RGB y HSL mezclados.";
      return;
    }
    st.paleta = { accion: cols[1], base: cols[0], manual:{} };
    if (cols.length > 2){
      /* Los extra se ordenan de oscuro a claro y caen sobre las superficies,
         que es lo unico donde un color de afuera no rompe la legibilidad. */
      const extra = cols.slice(2).sort((x, y) => x.localeCompare(y));
      ["--campo","--lienzo","--sup","--sup-alta"].forEach((k, i) => {
        if (extra[i]) st.paleta.manual[k] = extra[i];
      });
    }
    av.textContent = "Listo: " + cols.length + " color(es). Base " + cols[0] + ", acento " + cols[1] + ".";
    palPintarControles(); palAplicar(true);
  };

  $("palReset").onclick = () => {
    st.paleta = { accion:PAL_DEF.accion, base:PAL_DEF.base, manual:{} };
    $("palPegar").value = ""; $("palPegarAviso").textContent = "";
    palPintarControles(); palAplicar(true);
  };

  palPintarControles();
  palAplicar(false);
})();

/* ▌BLOQUE 38 · Estadísticas de la tienda ════════════════════════════════════════
   Torneos, jugadores distintos y nuevos, visitas por día y por mes, a partir del historial y de
   stats/tiendas/<id>. */
/* =========================================================
   Estadísticas de la tienda (pestaña Estadísticas)
   Salen del historial que el panel ya escucha (HIST_P) y de las visitas que
   cuenta presencia.js en stats/tiendas/<tienda> (las reglas dejan leerlas a
   quien organiza). Se calcula al abrir la pestaña; «Actualizar» relee visitas.
   ========================================================= */
const ET_MES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const etCorta = f => +f.slice(8) + " " + ET_MES[+f.slice(5, 7) - 1];
const etDia = ms => { const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const etSumar = (f, n) => { const d = new Date(f + "T12:00:00"); d.setDate(d.getDate() + n); return etDia(d.getTime()); };
const etN = n => Math.round(n).toLocaleString("es-CL");
const etDec = n => n.toFixed(1).replace(".", ",");
let VIS_T = null;
async function pintarEstTienda(recargar){
  if (VIS_T === null || recargar){
    try { VIS_T = (await get(ref(db, "stats/tiendas/" + TIENDA))).val() || {}; } catch(e){ VIS_T = {}; }
  }
  const T = Object.values(HIST_P || {}).filter(t => t && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha || ""))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || 0) - (b.creado || 0));
  const quienes = t => Object.values(t.standings || {}).filter(f => f && f.name && !f.reservado);
  const cuantos = t => t.jugadores || Object.keys(t.standings || {}).length;
  const hoy = hoyISO(), hace30 = etSumar(hoy, -29), mesHoy = hoy.slice(0, 7);
  /* La primera vez de cada jugador en la tienda, cuántas veces vino y cómo
     se escribe su nombre en su último torneo. Se cuenta por nombre, como el ranking. */
  const primera = {}, veces = {}, nombre = {};
  T.forEach(t => quienes(t).forEach(f => { const k = claveJugador(f); primera[k] ??= t.fecha; veces[k] = (veces[k] || 0) + 1; nombre[k] = f.name; }));
  const ks = Object.keys(primera);
  $("etTorneos").textContent = etN(T.length);
  $("etTorneosD").textContent = T.filter(t => t.fecha >= hace30).length + " en los últimos 30 días";
  $("etJug").textContent = etN(ks.length);
  const nuevos = ks.filter(k => primera[k].slice(0, 7) === mesHoy).length;
  $("etJugD").textContent = nuevos + (nuevos === 1 ? " nuevo" : " nuevos") + " este mes";
  const ult = T.slice(-10), ant = T.slice(-20, -10), prom = a => a.reduce((x, t) => x + cuantos(t), 0) / a.length;
  $("etProm").textContent = ult.length ? etDec(prom(ult)) : "—";
  $("etPromD").textContent = ult.length ? "en los últimos " + ult.length + (ant.length ? " · antes " + etDec(prom(ant)) : "") : "sin torneos todavía";
  const dias = Array.from({ length: 30 }, (_, i) => etSumar(hoy, i - 29)), porPag = {};
  let v = 0, u = 0;
  const serieV = dias.map(d => { const x = { x: d, a: 0, b: 0 };
    for (const [pg, c] of Object.entries(VIS_T[d] || {})){ x.a += c.v || 0; x.b += c.u || 0; porPag[pg] ??= { v: 0, u: 0 }; porPag[pg].v += c.v || 0; porPag[pg].u += c.u || 0; }
    v += x.a; u += x.b; return x; });
  $("etVis").textContent = etN(v);
  $("etVisD").textContent = etN(u) + " visitantes únicos";
  barras($("etGAsis"), T.slice(-20).map(t => ({ x: t.fecha, b: cuantos(t), n: t.nombre })),
    { etq: etCorta, desc: d => (d.n ? d.n + " · " : "") + etCorta(d.x) + ": " + d.b + " jugadores" });
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(hoy.slice(0, 7) + "-01T12:00:00"); d.setMonth(d.getMonth() - (5 - i)); return etDia(d.getTime()).slice(0, 7); });
  barras($("etGMes"), meses.map(m => {
      const s = new Set(T.filter(t => t.fecha.slice(0, 7) === m).flatMap(t => quienes(t).map(f => claveJugador(f))));
      return { x: m, a: s.size, b: [...s].filter(k => primera[k].slice(0, 7) < m).length }; }),
    { etq: m => ET_MES[+m.slice(5) - 1] + " " + m.slice(2, 4), desc: d => ET_MES[+d.x.slice(5) - 1] + ": " + d.a + " jugaron, " + d.b + " ya habían venido" });
  barras($("etGVis"), serieV, { etq: etCorta, desc: d => etCorta(d.x) + ": " + d.a + " visitas, " + d.b + " únicas" });
  const PAG = { tiendas: "Perfil de la tienda", timer: "Timer y mesas (QR)", muro: "Muro de la tienda", widget: "Widget en tu web" };
  const filasP = Object.entries(porPag).sort((a, b) => b[1].v - a[1].v);
  $("etPaginas").innerHTML = filasP.length ? '<table><tr><th>Página</th><th class="etNum">Visitas</th><th class="etNum">Únicas</th></tr>' +
    filasP.map(([pg, c]) => "<tr><td>" + esc(PAG[pg] || pg) + '</td><td class="etNum">' + etN(c.v) + '</td><td class="etNum">' + etN(c.u) + "</td></tr>").join("") + "</table>" : "";
  const DS = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"], pd = {};
  T.forEach(t => { const w = new Date(t.fecha + "T12:00:00").getDay(); pd[w] ??= { n: 0, j: 0 }; pd[w].n++; pd[w].j += cuantos(t); });
  const maxP = Math.max(1, ...Object.values(pd).map(x => x.j / x.n));
  $("etDias").innerHTML = Object.keys(pd).length ? [1, 2, 3, 4, 5, 6, 0].filter(w => pd[w]).map(w =>
      etFila(DS[w], pd[w].j / pd[w].n / maxP, etDec(pd[w].j / pd[w].n), pd[w].n + (pd[w].n === 1 ? " torneo" : " torneos") + " · jugadores en promedio")).join("")
    : '<div class="muted">Sin torneos todavía.</div>';
  const top = ks.sort((a, b) => veces[b] - veces[a] || nombre[a].localeCompare(nombre[b])).slice(0, 10), maxV = top.length ? veces[top[0]] : 1;
  $("etTop").innerHTML = top.length ? top.map(k => etFila(nombre[k], veces[k] / maxV, veces[k], "")).join("") : '<div class="muted">Sin torneos todavía.</div>';
  const pj = {}; T.forEach(t => { if (t.juego) pj[t.juego] = (pj[t.juego] || 0) + 1; });
  $("etJuegosCard").hidden = !Object.keys(pj).length;
  const maxJ = Math.max(1, ...Object.values(pj));
  $("etJuegos").innerHTML = Object.entries(pj).sort((a, b) => b[1] - a[1]).map(([j, c]) => etFila(j, c / maxJ, c, "")).join("");
}
function etFila(k, frac, valor, nota){
  return '<div class="etFila"><span>' + esc(k) + (nota ? "<small>" + esc(nota) + "</small>" : "") + '</span><span class="etBar"><span style="width:' +
    Math.max(2, Math.round(frac * 100)) + '%"></span></span><b>' + esc(valor) + "</b></div>";
}
$("etActualizar").onclick = () => pintarEstTienda(true);
let etRedibujo = null;
addEventListener("resize", () => {
  if ($("panelE").classList.contains("hide")) return;
  clearTimeout(etRedibujo); etRedibujo = setTimeout(() => pintarEstTienda(), 150);
});

/* ▌BLOQUE 39 · Widget para la web de la tienda ══════════════════════════════════
   Arma el código <iframe> de widget.html para copiar. */
/* =========================================================
   Widget: la agenda y el ranking de la tienda en su propia web
   (widget.html, que cuenta sus visitas como «widget»)
   ========================================================= */
function pintarWidget(){
  const carpeta = location.pathname.replace(/admin\/?$/, "").replace(/[^/]*$/, "");
  const ver = $("wgVer").value;
  const url = location.origin + carpeta + "widget.html?sala=" + encodeURIComponent(TIENDA) + (ver ? "&ver=" + ver : "");
  const nombre = nombreTienda(TIENDA_P && TIENDA_P.perfil, TIENDA).replace(/["<>]/g, "");
  $("wgCodigo").value = '<iframe src="' + url + '" title="Torneos de ' + nombre + ' en ByePass" width="100%" height="' + (ver ? 440 : 640) +
    '" style="border:0;max-width:520px" loading="lazy"></iframe>';
  $("wgPrev").href = url + (typeof EMULADOR !== "undefined" && EMULADOR ? "&emu=1" : "");
}
$("wgVer").onchange = pintarWidget;
$("wgCopiar").onclick = () => navigator.clipboard.writeText($("wgCodigo").value).then(
  () => { $("wgMsg").textContent = "Copiado ✓"; setTimeout(() => $("wgMsg").textContent = "", 2000); },
  () => { $("wgCodigo").select(); $("wgMsg").textContent = "Cópialo con Ctrl+C."; });

/* ▌BLOQUE 40 · Rifas ════════════════════════════════════════════════════════════
   Hasta tres rifas por tienda: premios, números, códigos de un solo uso (rifaCodigos / rifaUsos) y
   sorteo. */
/* ------------------------------------------------------------ rifas
   rifas/<tienda>/<1..3>: título, total, enlace de pago, estado, premios y tomados/<n> (el código con que se tomó).
   rifaCodigos/<tienda>/<r>/<código> = cuántos números deja tomar. rifaUsos/<tienda>/<r>/<código> = quién lo usó y
   qué números (solo la tienda lo lee). Lo que cuida que un código sirva una vez y por N números son las reglas.
   La tienda entrega el código a quien le pagó por su enlace de pago; ByePass no toca el dinero. */
const RF = { rifas: {}, cods: {}, usos: {}, editando: null };
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sin I, O, 0 ni 1: no se confunden al dictarlos
const urlRifa = r => carpeta() + "rifa.html?sala=" + TIENDA + "&r=" + r + conEmu();
const nuevoCodigo = () => Array.from({ length: 8 }, () => ALFABETO[azar(ALFABETO.length)]).join("");
const pCod = c => c.slice(0, 4) + "-" + c.slice(4);

function escucharRifas(){
  const antes = () => { if (RF.editando === null) pintarRifas(); };
  onValue(ref(db, "rifas/" + TIENDA), s => { RF.rifas = s.val() || {}; antes(); }, () => {});
  /* Las reglas dejan a la tienda leer cada rifa por separado, no la carpeta entera. */
  ["1", "2", "3"].forEach(r => {
    onValue(ref(db, "rifaCodigos/" + TIENDA + "/" + r), s => { RF.cods[r] = s.val() || {}; antes(); }, () => {});
    onValue(ref(db, "rifaUsos/" + TIENDA + "/" + r), s => { RF.usos[r] = s.val() || {}; antes(); }, () => {});
  });
  onValue(ref(db, BASE_T + "/config/rifa"), s => { $("rfMostrar").checked = s.val() !== false; }, () => {});
  $("rfMostrar").onchange = e => update(ref(db, BASE_T + "/config"), { rifa: e.target.checked ? null : false })
    .catch(() => { e.target.checked = !e.target.checked; $("rfMsg").textContent = "No se pudo guardar. Revisa la conexión."; });
  $("rfNueva").onclick = () => abrirFormRifa(null);
  $("rfCancelar").onclick = () => cerrarFormRifa();
  $("rfForm").onsubmit = guardarRifa;
}
const tomadosDe = r => Object.keys((r && r.tomados) || {}).map(Number).sort((a, b) => a - b);
const usoDe = (r, cod) => (RF.usos[r] || {})[cod] || null;

function pintarRifas(){
  const ids = Object.keys(RF.rifas).sort();
  $("rfCuenta").textContent = ids.length + " de 3";
  $("rfNueva").disabled = ids.length >= 3;
  $("rfLista").innerHTML = ids.map(r => {
    const rf = RF.rifas[r], tom = tomadosDe(rf), cods = Object.entries(RF.cods[r] || {}).sort(([a], [b]) => a < b ? -1 : 1);
    const libres = cods.filter(([c]) => !usoDe(r, c)), premios = Object.entries(rf.premios || {}).sort(([a], [b]) => a - b);
    const nombreDe = n => { const c = rf.tomados[n], u = usoDe(r, c); return u ? u.nombre + (u.contacto ? " · " + u.contacto : "") : "—"; };
    return '<div class="rifa" data-r="' + esc(r) + '"><div class="row"><b style="flex:1">' + esc(rf.titulo) + '</b>' +
        '<span class="muted">' + tom.length + " de " + rf.total + " números · " + (rf.estado === "abierta" ? "abierta" : "cerrada") + "</span></div>" +
      '<div class="row" style="margin-top:6px"><a href="' + esc(urlRifa(r)) + '" target="_blank" rel="noopener">Ver la rifa</a>' +
        '<button class="small sec" data-copiarlink="' + esc(r) + '">Copiar enlace</button>' +
        '<button class="small sec" data-estado="' + esc(r) + '">' + (rf.estado === "abierta" ? "Cerrar la rifa" : "Reabrir la rifa") + "</button>" +
        '<button class="small sec" data-editar="' + esc(r) + '">Editar</button>' +
        '<button class="small sec" data-borrar="' + esc(r) + '">Borrar</button></div>' +
      '<div class="muted" style="margin-top:10px"><b>Premios</b></div>' +
      (premios.length ? premios.map(([i, p]) => '<div class="gan">' + esc(p.texto) + " — " +
        (p.ganador ? "<b>Nº " + p.ganador + "</b> · " + esc(nombreDe(p.ganador)) + ' <button class="small sec" data-quitar="' + esc(r + "/" + i) + '">Quitar</button>'
          : '<button class="small" data-sortear="' + esc(r + "/" + i) + '"' + (tom.length ? "" : " disabled") + ">Sortear</button>") + "</div>").join("")
        : '<div class="muted">Sin premios cargados: edita la rifa para agregarlos.</div>') +
      '<div class="muted" style="margin-top:10px"><b>Códigos</b> · ' + libres.length + " sin usar, " + (cods.length - libres.length) + " usados</div>" +
      '<div class="row" style="margin-top:6px"><label>Números por código <input type="number" min="1" max="10" value="1" data-cn="' + esc(r) + '" style="width:64px"></label>' +
        '<label>Cuántos códigos <input type="number" min="1" max="50" value="1" data-cc="' + esc(r) + '" style="width:64px"></label>' +
        '<button class="small" data-generar="' + esc(r) + '">Generar</button>' +
        (libres.length ? '<button class="small sec" data-copiarlibres="' + esc(r) + '">Copiar los sin usar</button>' : "") + "</div>" +
      cods.map(([c, n]) => { const u = usoDe(r, c);
        return '<div class="cod' + (u ? " usado" : "") + '"><code>' + esc(pCod(c)) + "</code><span class=\"muted\">" + n + (n === 1 ? " número" : " números") +
          (u ? " · " + esc(u.nombre) + (u.contacto ? " (" + esc(u.contacto) + ")" : "") + ": Nº " + Object.values(u.numeros || {}).sort((a, b) => a - b).join(", ") : "") + "</span>" +
          (u ? '<button class="small sec" data-liberar="' + esc(r + "/" + c) + '">Liberar</button>'
             : '<button class="small sec" data-copiarcod="' + esc(c) + '">Copiar</button><button class="small sec" data-borrarcod="' + esc(r + "/" + c) + '">Borrar</button>') + "</div>"; }).join("") + "</div>";
  }).join("") || '<div class="muted" style="margin-top:10px">Todavía no creas ninguna rifa.</div>';
  const L = $("rfLista"), on = (sel, f) => L.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
  on("[data-copiarlink]", b => { navigator.clipboard?.writeText(urlRifa(b.dataset.copiarlink)); b.textContent = "Copiado"; });
  on("[data-estado]", b => update(ref(db, "rifas/" + TIENDA + "/" + b.dataset.estado), { estado: RF.rifas[b.dataset.estado].estado === "abierta" ? "cerrada" : "abierta" }).catch(falloRifa));
  on("[data-editar]", b => abrirFormRifa(b.dataset.editar));
  on("[data-borrar]", b => borrarRifa(b.dataset.borrar));
  on("[data-generar]", b => generarCodigos(b.dataset.generar));
  on("[data-copiarlibres]", b => { const r = b.dataset.copiarlibres;
    navigator.clipboard?.writeText(Object.keys(RF.cods[r] || {}).filter(c => !usoDe(r, c)).map(pCod).join("\n")); b.textContent = "Copiados"; });
  on("[data-copiarcod]", b => { navigator.clipboard?.writeText(pCod(b.dataset.copiarcod)); b.textContent = "Copiado"; });
  on("[data-borrarcod]", b => { const [r, c] = b.dataset.borrarcod.split("/");
    remove(ref(db, "rifaCodigos/" + TIENDA + "/" + r + "/" + c)).catch(falloRifa); });
  on("[data-liberar]", b => liberarUso(...b.dataset.liberar.split("/")));
  on("[data-sortear]", b => sortear(...b.dataset.sortear.split("/")));
  on("[data-quitar]", b => { const [r, i] = b.dataset.quitar.split("/");
    remove(ref(db, "rifas/" + TIENDA + "/" + r + "/premios/" + i + "/ganador")).catch(falloRifa); });
}
const falloRifa = () => { $("rfMsg").textContent = "No se pudo guardar. Revisa la conexión."; };

function abrirFormRifa(r){
  const rf = r && RF.rifas[r];
  RF.editando = r || "nueva";
  $("rfTitulo").value = rf ? rf.titulo : ""; $("rfTotal").value = rf ? rf.total : 100; $("rfEnlace").value = rf ? rf.enlace || "" : "";
  $("rfPremios").value = rf ? Object.entries(rf.premios || {}).sort(([a], [b]) => a - b).map(([, p]) => p.texto).join("\n") : "";
  $("rfFormMsg").textContent = ""; $("rfForm").hidden = false; $("rfNueva").disabled = true; $("rfTitulo").focus();
}
function cerrarFormRifa(){ RF.editando = null; $("rfForm").hidden = true; pintarRifas(); }

async function guardarRifa(e){
  e.preventDefault();
  const msg = t => $("rfFormMsg").innerHTML = '<span class="err">' + t + "</span>";
  const titulo = $("rfTitulo").value.trim(), total = Math.round(+$("rfTotal").value), enlace = $("rfEnlace").value.trim();
  const premios = $("rfPremios").value.split("\n").map(x => x.trim().slice(0, 100)).filter(Boolean);
  if (!titulo) return msg("Ponle un título.");
  if (!(total >= 1 && total <= 500)) return msg("La cantidad de números va de 1 a 500.");
  if (enlace && !/^https:\/\/\S+$/.test(enlace)) return msg("El enlace de pago tiene que empezar con https://");
  if (premios.length > 10) return msg("Hasta 10 premios.");
  const nueva = RF.editando === "nueva", r = nueva ? ["1", "2", "3"].find(x => !RF.rifas[x]) : RF.editando;
  if (!r) return msg("Ya tienes tres rifas.");
  const antes = RF.rifas[r] || {};
  if (tomadosDe(antes).some(n => n > total)) return msg("Ya hay números tomados más allá del " + total + ". Libéralos primero.");
  const prem = {};
  premios.forEach((t, i) => { const o = (antes.premios || {})[i]; prem[i] = { texto: t, ...(o && o.texto === t && o.ganador ? { ganador: o.ganador } : {}) }; });
  const rutas = { ["rifas/" + TIENDA + "/" + r + "/titulo"]: titulo, ["rifas/" + TIENDA + "/" + r + "/total"]: total,
    ["rifas/" + TIENDA + "/" + r + "/enlace"]: enlace || null, ["rifas/" + TIENDA + "/" + r + "/premios"]: premios.length ? prem : null };
  if (nueva){ rutas["rifas/" + TIENDA + "/" + r + "/estado"] = "abierta"; rutas["rifas/" + TIENDA + "/" + r + "/creado"] = Date.now(); }
  $("rfGuardar").disabled = true;
  try { await conTimeout(update(ref(db), rutas), 15000); cerrarFormRifa(); }
  catch(x){ msg(mensajeConexion(x)); }
  $("rfGuardar").disabled = false;
}

async function generarCodigos(r){
  const L = $("rfLista"), n = Math.round(+L.querySelector('[data-cn="' + r + '"]').value), c = Math.round(+L.querySelector('[data-cc="' + r + '"]').value);
  if (!(n >= 1 && n <= 10) || !(c >= 1 && c <= 50)) return ($("rfMsg").textContent = "Números por código: 1 a 10. Códigos a generar: 1 a 50.");
  const rutas = {};
  while (Object.keys(rutas).length < c){ const k = nuevoCodigo(); if (!(RF.cods[r] || {})[k]) rutas["rifaCodigos/" + TIENDA + "/" + r + "/" + k] = n; }
  try { await update(ref(db), rutas); $("rfMsg").textContent = ""; } catch(e){ falloRifa(); }
}

/* Soltar un uso (reembolso o error): sus números quedan libres y el código se anula, porque quedó a la vista en
   rifas/…/tomados y cualquiera podría volver a canjearlo. Si la persona sigue en la rifa, se le genera otro. */
async function liberarUso(r, cod){
  const u = usoDe(r, cod); if (!u) return;
  if (!confirm("¿Liberar el código " + pCod(cod) + "? Los números de " + u.nombre + " quedan libres y el código se anula (si sigue en la rifa, genérale otro).")) return;
  const rutas = { ["rifaUsos/" + TIENDA + "/" + r + "/" + cod]: null, ["rifaCodigos/" + TIENDA + "/" + r + "/" + cod]: null };
  Object.values(u.numeros || {}).forEach(n => rutas["rifas/" + TIENDA + "/" + r + "/tomados/" + n] = null);
  try { await update(ref(db), rutas); } catch(e){ falloRifa(); }
}

async function borrarRifa(r){
  const rf = RF.rifas[r]; if (!rf) return;
  if (!confirm("¿Borrar la rifa «" + rf.titulo + "» con sus códigos y los números tomados? No se puede deshacer.")) return;
  try { await update(ref(db), { ["rifas/" + TIENDA + "/" + r]: null, ["rifaCodigos/" + TIENDA + "/" + r]: null, ["rifaUsos/" + TIENDA + "/" + r]: null }); }
  catch(e){ falloRifa(); }
}

/* Sortea un premio entre los números tomados que todavía no ganaron nada. */
async function sortear(r, i){
  const rf = RF.rifas[r], ya = new Set(Object.values(rf.premios || {}).map(p => p.ganador).filter(Boolean));
  const quedan = tomadosDe(rf).filter(n => !ya.has(n));
  if (!quedan.length) return ($("rfMsg").textContent = "No quedan números tomados sin premio.");
  const n = quedan[azar(quedan.length)];
  try { await set(ref(db, "rifas/" + TIENDA + "/" + r + "/premios/" + i + "/ganador"), n); } catch(e){ falloRifa(); }
}

/* ▌BLOQUE 41 · Llamada, staff y chat ════════════════════════════════════════════
   Cronómetro de llamada a mesas (timer/llamada), el staff de la tienda con su código, solicitudes
   y chat (salaStaff, salaChat) y el chat entre tiendas (chatTiendas). */
/* ------------------------------------------------------------ llamada a mesas
   timer/llamada = la hora del servidor en que empezó la llamada; sin valor, no hay. La tele y los celulares
   la muestran (timer-view). Cuenta con la hora del servidor, así se ve igual en todos los aparatos. */
const R_LLAMADA = ref(db, BASE + "/timer/llamada");
let LLAMADA = null;
onValue(R_LLAMADA, s => { LLAMADA = typeof s.val() === "number" ? s.val() : null; pintarLlamada(); }, () => {});
function pintarLlamada(){
  const act = LLAMADA !== null, sec = act ? Math.max(0, Math.floor((Date.now() + offset - LLAMADA) / 1000)) : null;
  $("llamadaTiempo").textContent = act ? fmt(sec) : "--:--";
  $("llamadaTiempo").classList.toggle("on", act);
  $("llamadaIr").hidden = act; $("llamadaFin").hidden = !act;
}
setInterval(pintarLlamada, 1000);
$("llamadaIr").onclick = () => set(R_LLAMADA, serverTimestamp()).catch(e => { $("syncMsg").innerHTML = '<span class="err">No se pudo iniciar: ' + esc(e.code || e.message) + "</span>"; });
$("llamadaFin").onclick = () => remove(R_LLAMADA).catch(e => avisarError(e));

/* ------------------------------------------------------------ chat: lo común */
const ALFABETO_STAFF = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sin I, O, 0 ni 1: no se confunden al dictarlos
const horaChat = ms => new Date(ms || 0).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
let canalChat = "staff", ES_ADMIN = false, NOM_TIENDA = {}, SILENCIADAS = {};
const chNuevos = { staff: 0, tiendas: 0 };
const vistos = { staff: null, tiendas: null };   // las claves ya vistas (null = todavía no llegó la primera carga)

/* Avisos: un pitido y el número en la pestaña; con la página oculta, también la notificación del navegador
   si la persona la activó (los avisos con la página cerrada, por push, son aparte). */
function avisarChat(canal, m){
  const mirando = !document.hidden && !$("panelM").classList.contains("hide") && canalChat === canal;
  if (mirando) return;
  chNuevos[canal]++; pintarInsignias();
  try { ensureAudio(); beep(740, .08); setTimeout(() => beep(990, .1), 110); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  if (document.hidden && "Notification" in window && Notification.permission === "granted")
    try { new Notification(canal === "staff" ? "Staff · " + m.nombre : m.nombre + " · " + nomTiendaDe(m.tienda), { body: String(m.texto).slice(0, 140), tag: "chat-" + canal }); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
}
function pintarInsignias(){
  const t = chNuevos.staff + chNuevos.tiendas;
  $("chatBadge").hidden = !t; $("chatBadge").textContent = t;
  $("badgeS").hidden = !chNuevos.staff; $("badgeS").textContent = chNuevos.staff;
  $("badgeT").hidden = !chNuevos.tiendas; $("badgeT").textContent = chNuevos.tiendas;
}
const nomTiendaDe = t => NOM_TIENDA[t] || (get(ref(db, "tiendas/" + t + "/perfil/nombre")).then(s => { NOM_TIENDA[t] = s.val() || t; pintarChatTiendas(); }, () => {}), t);

/* Un canal: cuando llegan mensajes chNuevos de otra persona (después de la primera carga), se avisa. */
function recibir(canal, val, uidMio){
  const ms = Object.entries(val || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => (a.t || 0) - (b.t || 0));
  if (vistos[canal] !== null) ms.filter(m => !vistos[canal].has(m.id) && m.uid !== uidMio).forEach(m => avisarChat(canal, m));
  vistos[canal] = new Set(ms.map(m => m.id));
  return ms;
}
function pintarFeed(el, ms, uidMio, extra){
  const abajo = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  el.innerHTML = ms.length ? ms.map(m => '<div class="msg' + (m.uid === uidMio ? " mio" : "") + '"><div class="quien"><b>' + esc(m.nombre) + "</b>" + extra.quien(m) +
    " · " + horaChat(m.t) + extra.acciones(m, uidMio) + '</div><p>' + esc(m.texto) + "</p></div>").join("")
    : '<div class="muted" style="padding:10px">' + extra.vacio + "</div>";
  if (abajo) el.scrollTop = el.scrollHeight;
}
async function enviar(ruta, valor, msg, input){
  const texto = input.value.trim().slice(0, 500);
  if (!texto) return;
  try {
    await set(push(ref(db, ruta)), { ...valor, texto, t: serverTimestamp() });
    input.value = ""; msg.textContent = "";
  } catch(e){ msg.innerHTML = '<span class="err">No se pudo enviar. ' + (/PERMISSION/i.test(e.code || e.message || "") ? "Puede que no tengas permiso en este canal." : "Revisa la conexión.") + "</span>"; }
}
/* Avisos: el permiso del navegador (pitido y notificación con la pestaña oculta) y, además, el push del servidor
   (push.js + functions/): llegan con la página cerrada. Si el push no se puede, quedan los primeros. */
function textoAvisos(){
  const ok = "Notification" in window && Notification.permission === "granted";
  $("chAvisos").textContent = pushActivo(TIENDA) ? "Avisos activados" : ok ? "Avisos activados (con la página abierta)" : "Activar avisos";
}
$("chAvisos").onclick = async () => {
  if (!("Notification" in window)) return ($("chAvisos").textContent = "Este navegador no avisa");
  $("chAvisosMsg").textContent = "";
  const u = auth.currentUser, razon = await activarPush({ app, db, uid: u && u.uid, tienda: TIENDA, rol: "org" });
  if (!razon){ try { ensureAudio(); beep(740, .08); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    $("chAvisosMsg").textContent = "Listo: recibirás un aviso de los mensajes del staff y de quien pida entrar, aunque tengas la página cerrada."; }
  else { const p = "Notification" in window ? Notification.permission : "denied";
    if (p === "default") await Notification.requestPermission().catch(e => avisarError(e));
    $("chAvisosMsg").textContent = razon; }
  textoAvisos();
};
function verCanal(c){
  canalChat = c; chNuevos[c === "staff" ? "staff" : "tiendas"] = 0; pintarInsignias();
  $("chS").classList.toggle("on", c === "staff"); $("chT").classList.toggle("on", c === "tiendas");
  $("chS").setAttribute("aria-pressed", c === "staff"); $("chT").setAttribute("aria-pressed", c === "tiendas");
  $("chatStaff").hidden = c !== "staff"; $("chatTiendas").hidden = c !== "tiendas";
  $("feedS").scrollTop = $("feedS").scrollHeight; $("feedT").scrollTop = $("feedT").scrollHeight;
}
$("chS").onclick = () => verCanal("staff"); $("chT").onclick = () => verCanal("tiendas");
function abrirChat(){
  textoAvisos();
  verCanal(canalChat);
}

/* ------------------------------------------------------------ staff de la tienda
   staffCodigos/<código> = <tienda> (se lee conociendo el código) y salaStaff/<tienda>/codigo = el vigente.
   salaStaff/<tienda>/miembros/<uid> = { nombre, estado: pendiente|admitido, codigo, creado }: lo escribe quien pide
   entrar (staff.html) y lo admite o lo borra la tienda. El chat va en salaChat/<tienda>. */
let STAFF = null, MSG_STAFF = [];
const urlStaff = c => carpeta() + "staff.html?c=" + c + conEmu();
const generarCodigo = () => Array.from({ length: 6 }, () => ALFABETO_STAFF[azar(ALFABETO_STAFF.length)]).join("");
async function nuevoCodigoStaff(){
  const viejo = STAFF && STAFF.codigo;
  for (let i = 0; i < 6; i++){
    const c = generarCodigo(), rutas = { ["staffCodigos/" + c]: TIENDA, ["salaStaff/" + TIENDA + "/codigo"]: c };
    if (viejo) rutas["staffCodigos/" + viejo] = null;
    try { await update(ref(db), rutas); return; } catch(e){ if (i === 5) $("msgS").innerHTML = '<span class="err">No se pudo crear el código. Revisa la conexión.</span>'; }
  }
}
function pintarStaff(){
  const c = STAFF && STAFF.codigo, mm = Object.entries((STAFF && STAFF.miembros) || {}).sort(([, a], [, b]) => (a.creado || 0) - (b.creado || 0));
  $("stCodigo").innerHTML = c
    ? '<div class="row" style="align-items:center"><span class="muted">Código de staff</span><span class="stCod">' + esc(c) + "</span>" +
      '<button class="small sec" id="stCopiarEnlace">Copiar enlace</button><button class="small sec" id="stCopiarCod">Copiar código</button>' +
      '<button class="small sec" id="stNuevo">Código nuevo</button><button class="small sec" id="stQuitar">Cerrar el acceso</button></div>' +
      '<div class="muted" style="margin-top:4px">Quienes ya están admitidos siguen entrando aunque cambies el código; el código solo sirve para pedir entrar.</div>'
    : '<div class="row" style="align-items:center"><span class="muted" style="flex:1">El acceso de staff está cerrado: nadie puede pedir entrar.</span><button id="stActivar">Activar el staff</button></div>';
  const fila = (uid, m, acciones) => '<div class="miembro"><div class="txt"><b>' + esc(m.nombre) + '</b><small>' + (m.estado === "admitido" ? "Admitido" : "Pide entrar") + " · " +
    new Date(m.creado || 0).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" }) + "</small></div>" + acciones + "</div>";
  const pend = mm.filter(([, m]) => m.estado !== "admitido"), adm = mm.filter(([, m]) => m.estado === "admitido");
  $("stPend").innerHTML = pend.length ? '<div class="muted" style="margin-top:12px"><b>Piden entrar</b></div>' + pend.map(([uid, m]) =>
    fila(uid, m, '<button class="small" data-stadm="' + esc(uid) + '">Admitir</button><button class="small sec" data-stquitar="' + esc(uid) + '">Rechazar</button>')).join("") : "";
  $("stMiem").innerHTML = adm.length ? '<div class="muted" style="margin-top:12px"><b>Staff admitido</b></div>' + adm.map(([uid, m]) =>
    fila(uid, m, '<button class="small sec" data-stquitar="' + esc(uid) + '">Quitar</button>')).join("") : "";
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on("stActivar", nuevoCodigoStaff); on("stNuevo", () => { if (confirm("¿Cambiar el código? El anterior deja de servir para pedir entrar.")) nuevoCodigoStaff(); });
  on("stCopiarEnlace", () => { navigator.clipboard?.writeText(urlStaff(c)); $("stCopiarEnlace").textContent = "Copiado"; });
  on("stCopiarCod", () => { navigator.clipboard?.writeText(c); $("stCopiarCod").textContent = "Copiado"; });
  on("stQuitar", () => { if (confirm("¿Cerrar el acceso? Nadie nuevo podrá pedir entrar hasta que actives el staff otra vez.")) update(ref(db), { ["staffCodigos/" + c]: null, ["salaStaff/" + TIENDA + "/codigo"]: null }).catch(e => avisarError(e)); });
  document.querySelectorAll("[data-stadm]").forEach(b => b.onclick = () => set(ref(db, "salaStaff/" + TIENDA + "/miembros/" + b.dataset.stadm + "/estado"), "admitido").catch(e => avisarError(e)));
  document.querySelectorAll("[data-stquitar]").forEach(b => b.onclick = () => remove(ref(db, "salaStaff/" + TIENDA + "/miembros/" + b.dataset.stquitar)).catch(e => avisarError(e)));
}
const quienStaff = m => m.rol === "org" ? ' <span class="muted">· organizador</span>' : ' <span class="muted">· staff</span>';
function pintarChatStaff(){
  pintarFeed($("feedS"), MSG_STAFF, auth.currentUser && auth.currentUser.uid, { quien: quienStaff, vacio: "Todavía no hay mensajes. Escribe el primero.",
    acciones: (m, yo) => '<button class="sec" data-stborrar="' + esc(m.id) + '" aria-label="Borrar el mensaje">×</button>' });
  document.querySelectorAll("[data-stborrar]").forEach(b => b.onclick = () => remove(ref(db, "salaChat/" + TIENDA + "/" + b.dataset.stborrar)).catch(e => avisarError(e)));
}
$("formS").onsubmit = async e => {
  e.preventDefault();
  const u = auth.currentUser; if (!u) return;
  await enviar("salaChat/" + TIENDA, { uid: u.uid, nombre: await miNombre(u), rol: "org" }, $("msgS"), $("txtS"));
};
$("stVaciar").onclick = () => { if (confirm("¿Vaciar el chat de la sala? Se borran todos los mensajes.")) remove(ref(db, "salaChat/" + TIENDA)).catch(e => avisarError(e)); };

/* ------------------------------------------------------------ chat entre tiendas */
let MSG_TIENDAS = [];
function pintarChatTiendas(){
  const yo = auth.currentUser && auth.currentUser.uid;
  pintarFeed($("feedT"), MSG_TIENDAS, yo, { vacio: "Todavía no hay mensajes entre tiendas.",
    quien: m => ' <span class="muted">· ' + esc(nomTiendaDe(m.tienda)) + (SILENCIADAS[m.tienda] ? " (silenciada)" : "") + "</span>",
    acciones: m => (m.uid === yo || ES_ADMIN ? '<button class="sec" data-tborrar="' + esc(m.id) + '" aria-label="Borrar el mensaje">×</button>' : "") +
      (ES_ADMIN && m.uid !== yo ? '<button class="sec" data-tsil="' + esc(m.tienda) + '">' + (SILENCIADAS[m.tienda] ? "Quitar silencio" : "Silenciar") + "</button>" : "") });
  document.querySelectorAll("[data-tborrar]").forEach(b => b.onclick = () => remove(ref(db, "chatTiendas/" + b.dataset.tborrar)).catch(e => avisarError(e)));
  document.querySelectorAll("[data-tsil]").forEach(b => b.onclick = () => set(ref(db, "chatTiendasSilencio/" + b.dataset.tsil), SILENCIADAS[b.dataset.tsil] ? null : true).catch(e => avisarError(e)));
}
$("formT").onsubmit = async e => {
  e.preventDefault();
  const u = auth.currentUser; if (!u) return;
  if (SILENCIADAS[TIENDA]) return ($("msgT").innerHTML = '<span class="err">La administración silenció a tu tienda en este canal.</span>');
  await enviar("chatTiendas", { uid: u.uid, tienda: TIENDA, nombre: await miNombre(u) }, $("msgT"), $("txtT"));
};

/* Se engancha al confirmar que eres de la tienda (junto con las rifas). */
function escucharChat(u){
  soyAdmin(u).then(a => { ES_ADMIN = a; pintarChatTiendas(); });
  onValue(ref(db, "salaStaff/" + TIENDA), s => { STAFF = s.val(); pintarStaff(); }, () => {});
  onValue(query(ref(db, "salaChat/" + TIENDA), limitToLast(100)), s => { MSG_STAFF = recibir("staff", s.val(), u.uid); pintarChatStaff(); }, () => {});
  onValue(query(ref(db, "chatTiendas"), limitToLast(100)), s => { MSG_TIENDAS = recibir("tiendas", s.val(), u.uid); pintarChatTiendas(); }, () => {});
  onValue(ref(db, "chatTiendasSilencio"), s => { SILENCIADAS = s.val() || {}; pintarChatTiendas(); }, () => {});
  pintarStaff();
  renovarPush({ app, db, uid: u.uid, tienda: TIENDA, rol: "org" });   // si ya estaban activos, el token vigente
}

/* ▌BLOQUE 42 · Conexión ═════════════════════════════════════════════════════════
   Muestra el aviso de «sin señal» y avisa al cerrar la pestaña si quedaron cambios sin enviar. */
/* =========================================================
   Sin señal. Firebase guarda lo que se escribe sin conexión y lo manda solo
   al volver, así que el panel sigue funcionando (el reloj corre por su hora
   de término; los resultados quedan anotados). Lo único que lo pierde es
   cerrar o recargar la pestaña: se avisa arriba y el navegador pregunta.
   ========================================================= */
let conectadoAlgunaVez = false, sinRed = false;
onValue(ref(db, ".info/connected"), s => {
  const ok = s.val() === true;
  if (ok) conectadoAlgunaVez = true;
  if (!conectadoAlgunaVez) return;   // recién abierto y conectando: no es un corte
  const antes = sinRed, a = $("sinRed");
  sinRed = !ok;
  if (sinRed){
    a.className = "aviso"; a.hidden = false;
    a.innerHTML = "<b>Sin conexión.</b> Puedes seguir usando el panel: lo que hagas se envía solo cuando vuelva la señal. " +
      "No cierres ni recargues esta pestaña hasta entonces.";
  } else if (antes){
    a.className = "aviso accion"; a.hidden = false;
    a.textContent = "Volvió la conexión: lo pendiente ya se está enviando.";
    setTimeout(() => { if (!sinRed) a.hidden = true; }, 5000);
  }
});
window.addEventListener("beforeunload", e => { if (!sinRed) return; e.preventDefault(); e.returnValue = ""; });

const ALFA_CORTO = "abcdefghjkmnpqrstuvwxyz23456789";   // sin i, l, o, 0 ni 1: no se confunden al dictarlos
async function enlaceCorto(urlLarga){
  const u = new URL(urlLarga), ruta = u.pathname.split("/").pop() + u.search, clave = "corto:" + TIENDA + ":" + ruta;
  let guardado = ""; try { guardado = localStorage.getItem(clave) || ""; } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
  if (guardado && (await get(ref(db, "cortos/" + guardado + "/ruta"))).val() === ruta) return location.origin + "/" + guardado;
  for (let i = 0; i < 4; i++){   // un código ya tomado se rechaza: se prueba otro
    const cod = Array.from(crypto.getRandomValues(new Uint32Array(6)), n => ALFA_CORTO[n % ALFA_CORTO.length]).join("");
    try { await set(ref(db, "cortos/" + cod), { ruta, tienda: TIENDA, creado: serverTimestamp() }); }
    catch(e){ if (i === 3) throw e; continue; }
    try { localStorage.setItem(clave, cod); } catch(e){ console.warn("No se pudo completar una operación opcional", e); }
    return location.origin + "/" + cod;
  }
}

/* ▌BLOQUE 43 · Fondo de las imágenes para compartir ═════════════════════════════
   Color, degradado o imagen para la tabla final y el calendario del mes (fondoimg.js), guardado en
   salas/<tienda>/imagenes. La tarjeta está en la pestaña Tienda, con vista previa del calendario. */
const R_IMG = ref(db, BASE_T + "/imagenes");
const FI_MAX = 580000;   // caracteres de la imagen en base64: las reglas aceptan hasta 600000
let ESTILO_IMG = null, fiBorrador = null, fiSeq = 0, fiDeb = 0;
const estiloImagenes = () => ESTILO_IMG ? Promise.resolve(ESTILO_IMG) : get(R_IMG).then(sn => (ESTILO_IMG = sn.val() || {}), () => (ESTILO_IMG = {}));
/* La imagen propia de un mes: salas/<tienda>/imagenesMes/<AAAA-MM> = { fondo, zoom, focoX, focoY, oscuro }. Se lee solo la del mes
   que se dibuja (cada una pesa hasta ~600 KB), y queda en memoria. */
const ymDe = (a, m) => a + "-" + String(m + 1).padStart(2, "0");
const MES_IMG = {};
const imagenDelMes = (a, m) => { const k = ymDe(a, m); return k in MES_IMG ? Promise.resolve(MES_IMG[k]) : get(ref(db, BASE_T + "/imagenesMes/" + k)).then(s => (MES_IMG[k] = s.val()), () => (MES_IMG[k] = null)); };
let fiMes = null;   // { ym, a, m, datos (borrador o null), cambio }

function fiControles(){
  const e = fiBorrador;
  $("fiTipo").value = e.tipo; $("fiC1").value = e.color1; $("fiC2").value = e.color2; $("fiDir").value = e.dir; $("fiOscuro").value = e.oscuro; $("fiLetras").value = e.letras;
  $("fiColores").hidden = e.tipo === "imagen"; $("fiC2").hidden = $("fiDir").hidden = e.tipo !== "degradado"; $("fiImgBox").hidden = e.tipo !== "imagen";
  $("fiImgEst").textContent = e.fondo ? "Imagen cargada ✓ (" + Math.round(e.fondo.length / 1024) + " KB)" : "Sin imagen: se usa el color";
  document.querySelectorAll(".fiPlant[data-plantilla]").forEach(b => b.setAttribute("aria-pressed", String((e.plantilla || "byepass") === b.dataset.plantilla)));
  if (fiMes){
    $("fiMesNom").textContent = MES_LARGO[fiMes.m] + " " + fiMes.a;
    $("fiMesEst").textContent = fiMes.datos ? "Imagen de este mes ✓ (" + Math.round(fiMes.datos.fondo.length / 1024) + " KB)" + (fiMes.cambio ? " · sin guardar" : "") : "Sin imagen propia: usa el fondo de arriba";
    $("fiMesQuitar").hidden = !fiMes.datos;
  }
  const enc = fiEncuadrable(); $("fiEncuadre").hidden = !enc;
  if (enc) $("fiZoom").value = enc.zoom || 1;
}
/* Lo que se encuadra: la imagen del mes si hay; si no, la del fondo (si el fondo es imagen). */
const fiEncuadrable = () => fiMes && fiMes.datos ? fiMes.datos : fiBorrador && fiBorrador.tipo === "imagen" && fiBorrador.fondo ? fiBorrador : null;
async function fiVista(){
  const mi = ++fiSeq, h = new Date();
  const datos = { tienda: nombreDeLaTienda(), a: mesVista ? mesVista.a : h.getFullYear(), m: mesVista ? mesVista.m : h.getMonth(), eventos: AGENDA, estilo: fiBorrador, mesImg: fiMes && fiMes.datos };
  const cv = await ($("fiVer").value === "fechas" ? dibujarFechas(datos) : dibujarCalendario(datos));
  if (mi !== fiSeq) return;   // llegó otra vista más nueva
  cv.style.cssText = "width:100%;height:auto;border-radius:8px;display:block"; cv.setAttribute("aria-label", "Vista previa de la imagen con este fondo; arrastra para encuadrar la imagen");
  $("fiPrev").replaceChildren(cv);
}
const fiCambio = () => { fiControles(); clearTimeout(fiDeb); fiDeb = setTimeout(fiVista, 150); $("fiMsg").textContent = ""; };

async function fiAbrir(){
  const h = new Date(), a = mesVista ? mesVista.a : h.getFullYear(), m = mesVista ? mesVista.m : h.getMonth();
  if (!fiMes || fiMes.ym !== ymDe(a, m) && !fiMes.cambio){ const d = await imagenDelMes(a, m); fiMes = { ym: ymDe(a, m), a, m, datos: d ? { ...d } : null, cambio: false }; if (fiBorrador) fiControles(); }
  if (fiBorrador) { fiVista(); return; }   // ya cargado: solo refresca la vista (la agenda pudo cambiar)
  FONDO_DEF = (await import("./fondoimg.js?v=ddc93b3d1b26")).FONDO_DEF;
  fiBorrador = { ...FONDO_DEF, ...(await estiloImagenes()) }; fiControles(); fiVista();
}
$("fiTipo").onchange = e => { fiBorrador.tipo = e.target.value; fiCambio(); };
$("fiC1").oninput = e => { fiBorrador.color1 = e.target.value; fiCambio(); };
$("fiC2").oninput = e => { fiBorrador.color2 = e.target.value; fiCambio(); };
$("fiDir").onchange = e => { fiBorrador.dir = e.target.value; fiCambio(); };
$("fiLetras").onchange = e => { fiBorrador.letras = e.target.value; fiCambio(); };
$("fiOscuro").oninput = e => { fiBorrador.oscuro = +e.target.value; fiCambio(); };
/* La imagen se achica hasta que quepa en lo que aceptan las reglas. */
function fiSubir(f, ancho, calidad){
  compressImage(f, ancho, calidad, d => {
    if (d.length > FI_MAX && ancho > 600) return fiSubir(f, Math.round(ancho * .75), calidad - .1);
    if (d.length > FI_MAX) { $("fiMsg").textContent = "Esa imagen pesa demasiado. Prueba con otra."; return; }
    fiBorrador.fondo = d; fiBorrador.tipo = "imagen"; fiCambio();
  }, true);
}
$("fiFile").onchange = e => { const f = e.target.files && e.target.files[0]; if (f) fiSubir(f, 1400, .75); e.target.value = ""; };
/* plantilla */
document.querySelectorAll(".fiPlant[data-plantilla]").forEach(b => b.onclick = () => { fiBorrador.plantilla = b.dataset.plantilla; fiCambio(); });
$("fiVer").onchange = () => fiVista();
/* imagen propia del mes que se ve en el calendario */
function fiSubirMes(f, ancho, calidad){
  compressImage(f, ancho, calidad, d => {
    if (d.length > FI_MAX && ancho > 600) return fiSubirMes(f, Math.round(ancho * .75), calidad - .1);
    if (d.length > FI_MAX) { $("fiMsg").textContent = "Esa imagen pesa demasiado. Prueba con otra."; return; }
    fiMes.datos = { fondo: d, zoom: 1, focoX: 0, focoY: 0, oscuro: fiBorrador.oscuro }; fiMes.cambio = true; fiCambio();
  }, true);
}
$("fiMesFile").onchange = e => { const f = e.target.files && e.target.files[0]; if (f && fiMes) fiSubirMes(f, 1400, .75); e.target.value = ""; };
$("fiMesQuitar").onclick = () => { if (!fiMes) return; fiMes.datos = null; fiMes.cambio = true; fiCambio(); };
/* encuadre: acercar con la barra y mover arrastrando la vista previa */
$("fiZoom").oninput = e => { const x = fiEncuadrable(); if (!x) return; x.zoom = +e.target.value; if (x !== fiBorrador) fiMes.cambio = true; clearTimeout(fiDeb); fiDeb = setTimeout(fiVista, 60); $("fiMsg").textContent = ""; };
$("fiCentrar").onclick = () => { const x = fiEncuadrable(); if (!x) return; Object.assign(x, { zoom: 1, focoX: 0, focoY: 0 }); if (x !== fiBorrador) fiMes.cambio = true; fiCambio(); };
{
  let ini = null, pend = false;
  const prev = $("fiPrev");
  prev.addEventListener("pointerdown", async e => {
    const x = fiEncuadrable(), cv = prev.querySelector("canvas"); if (!x || !cv) return;
    const { cargarImagen, encuadre } = await import("./fondoimg.js?v=ddc93b3d1b26"), img = await cargarImagen(x.fondo); if (!img) return;
    const p = encuadre(cv.width, cv.height, img, x);
    ini = { x: e.clientX, y: e.clientY, fx: x.focoX || 0, fy: x.focoY || 0, k: cv.width / cv.getBoundingClientRect().width, sobraX: p.w - cv.width, sobraY: p.h - cv.height, obj: x };
    prev.setPointerCapture(e.pointerId); prev.classList.add("arrastrando");
  });
  prev.addEventListener("pointermove", e => {
    if (!ini) return;
    const lim = v => Math.max(-1, Math.min(1, v));
    if (ini.sobraX > 1) ini.obj.focoX = lim(ini.fx + 2 * (e.clientX - ini.x) * ini.k / ini.sobraX);
    if (ini.sobraY > 1) ini.obj.focoY = lim(ini.fy + 2 * (e.clientY - ini.y) * ini.k / ini.sobraY);
    if (ini.obj !== fiBorrador) fiMes.cambio = true;
    if (!pend){ pend = true; requestAnimationFrame(() => { pend = false; fiVista(); }); }
  });
  const soltar = () => { if (!ini) return; ini = null; prev.classList.remove("arrastrando"); $("fiMsg").textContent = ""; fiControles(); };
  prev.addEventListener("pointerup", soltar); prev.addEventListener("pointercancel", soltar);
}
$("fiQuitar").onclick = () => { fiBorrador.fondo = ""; fiBorrador.tipo = "color"; fiCambio(); };
$("fiGuardar").onclick = async () => {
  const e = fiBorrador, num = (v, d) => Number.isFinite(+v) ? Math.round(+v * 1000) / 1000 : d;
  const datos = { tipo: e.tipo, color1: e.color1, color2: e.color2, dir: e.dir, oscuro: e.oscuro, letras: e.letras, plantilla: e.plantilla === "play" ? "play" : "byepass",
                  zoom: num(e.zoom, 1), focoX: num(e.focoX, 0), focoY: num(e.focoY, 0), ...(e.fondo ? { fondo: e.fondo } : {}) };
  try {
    await set(R_IMG, datos); ESTILO_IMG = datos;
    if (fiMes && fiMes.cambio){
      const d = fiMes.datos, r = ref(db, BASE_T + "/imagenesMes/" + fiMes.ym);
      if (d) await set(r, { fondo: d.fondo, zoom: num(d.zoom, 1), focoX: num(d.focoX, 0), focoY: num(d.focoY, 0), oscuro: num(d.oscuro, 40) }); else await remove(r);
      MES_IMG[fiMes.ym] = d ? { ...d } : null; fiMes.cambio = false; fiControles();
    }
    $("fiMsg").textContent = "Guardado ✓ Las imágenes nuevas salen así.";
  }
  catch(err){ $("fiMsg").textContent = mensajeConexion(err); }
};
$("fiReset").onclick = async () => {
  if (!confirm("¿Volver al fondo original (oscuro, verde) en las imágenes de esta tienda?")) return;
  try { await remove(R_IMG); ESTILO_IMG = {}; fiBorrador = { ...FONDO_DEF }; fiCambio(); $("fiMsg").textContent = "Listo: fondo original."; }
  catch(err){ $("fiMsg").textContent = mensajeConexion(err); }
};
