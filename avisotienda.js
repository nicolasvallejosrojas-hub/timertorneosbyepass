/* ▌ÍNDICE de avisotienda.js (detalle y números de línea en MAPA-CODIGO.md, en la raíz del proyecto)
    1. Avisar a una tienda aceptada
*/
/* ============================================================
   avisotienda.js — el mensaje para una tienda cuya solicitud se aprobó
   ------------------------------------------------------------
   Versión actual: v=3   (subir el ?v= al tocar este archivo)

   Al aprobar una solicitud, la herramienta de administración ofrece «Avisarle»: arma este mensaje (que ya dice que la
   tienda fue aceptada, dónde entrar y que escriban al Instagram de ByePass para verificarla y salir en el buscador de
   tiendas) y lo manda por donde la tienda dejó su contacto: correo (se abre el correo con el texto puesto), WhatsApp
   (se abre la conversación con el texto) o Instagram (se copia el texto y se abre su perfil, porque Instagram no deja
   escribir el mensaje por enlace). El correo lo manda la función enviarCorreo (functions/correo.js) cuando el administrador lo envía.
   Si la solicitud trae el correo de la cuenta (solicitudes/<uid>/correo, que las reglas aseguran que es el de quien la pidió),
   el aviso va a ese correo. También arma la respuesta al buzón («leímos tu mensaje y lo recibimos»).
   ============================================================ */

/* ▌BLOQUE 1 · Avisar a una tienda aceptada ══════════════════════════════════════
   El mensaje de tienda aceptada (con cómo verificarla por Instagram) y el canal y enlace según el
   contacto: correo, WhatsApp o Instagram. */
const norm = t => String(t || "").trim();

/* El texto del aviso. `origen`: la dirección del sitio (https://byepass.cl). */
export function mensajeAceptada(sol, origen, instagram){
  const s = sol || {}, quien = norm(s.quien) || "equipo de " + norm(s.nombre), tienda = norm(s.nombre) || "tu tienda";
  return "Hola " + quien + ". Tu tienda «" + tienda + "» fue aceptada en ByePass.\n\n" +
    "Ya puedes crearla: entra con tu cuenta" + (norm(s.correo) ? " (" + norm(s.correo) + ")" : "") + " a " + origen + "/cuenta.html#tienda y toca «Crear " + tienda + "». Quedas de dueño y se abre tu panel de organizador.\n\n" +
    "Para que aparezca en el buscador de tiendas necesitamos verificarla: en esa misma página crea «el enlace para la tienda» y mándaselo; " +
    "lo abren sin crear cuenta y confirman que organizas ahí. Si prefieres, escríbenos por Instagram a @" + instagram +
    " (https://instagram.com/" + instagram + ").\n\n" +
    "Cualquier duda, responde este mensaje. ¡Gracias por sumarte!";
}
export const asuntoAceptada = sol => "Tu tienda " + (norm(sol && sol.nombre) || "") + " fue aceptada en ByePass";

/* Por dónde avisarle, según lo que escribió en «contacto» (un Instagram, un WhatsApp o un correo, tal como lo puso). */
export function canalDe(contacto){
  const c = norm(contacto);
  const correo = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.exec(c);
  if (correo && !c.startsWith("@")) return { tipo: "correo", destino: c };
  const ig = /(?:instagram\.com\/)([A-Za-z0-9._]{1,30})/i.exec(c) || /^@?([A-Za-z0-9._]{2,30})$/.exec(c);
  const digitos = c.replace(/[\s().+-]/g, "");
  if (/^\+?\d{8,15}$/.test(digitos) && !/^@/.test(c)){
    /* un celular chileno de 9 dígitos que empieza por 9 va con el 56 delante; si ya trae código de país, se deja */
    return { tipo: "whatsapp", destino: /^9\d{8}$/.test(digitos) ? "56" + digitos : digitos.replace(/^\+/, "") };
  }
  if (ig && (c.startsWith("@") || /instagram\.com\//i.test(c) || /^[A-Za-z0-9._]{2,30}$/.test(c))) return { tipo: "instagram", destino: ig[1] };
  return { tipo: "otro", destino: "" };
}

/* El enlace que abre el programa de correo con asunto y texto puestos (para una solicitud vieja cuyo contacto es un correo). */
export const enlaceMailto = (para, asunto, texto) => "mailto:" + para + "?subject=" + encodeURIComponent(asunto) + "&body=" + encodeURIComponent(texto);

/* La dirección que se abre para ese canal (null si solo se puede copiar el texto). */
export function enlaceAviso(canal, sol, origen, instagram){
  const texto = mensajeAceptada(sol, origen, instagram);
  if (canal.tipo === "correo") return enlaceMailto(canal.destino, asuntoAceptada(sol), texto);
  if (canal.tipo === "whatsapp") return "https://wa.me/" + canal.destino + "?text=" + encodeURIComponent(texto);
  if (canal.tipo === "instagram") return "https://instagram.com/" + encodeURIComponent(canal.destino);
  return null;
}

/* La respuesta a un mensaje del buzón: confirma que se leyó y se recibió, deja un lugar para escribir y cita el mensaje original. */
const QUE = { sugerencia: "sugerencia", error: "reporte del problema", reporte: "reporte", otro: "mensaje" };
export function mensajeRespuesta(msg){
  const m = msg || {}, quien = norm(m.nombre), que = QUE[m.tipo] || "mensaje";
  return "Hola" + (quien ? " " + quien : "") + ". Leímos tu " + que + " y queremos confirmarte que quedó recibido: lo tomamos en cuenta. ¡Gracias por escribirnos!\n\n" +
    "[Escribe aquí tu respuesta]\n\n" +
    "Saludos,\nEquipo ByePass\n\n" +
    "— Tu mensaje —\n" + (norm(m.texto).length > 400 ? norm(m.texto).slice(0, 400) + "…" : norm(m.texto)).split("\n").map(l => "> " + l).join("\n");   // 400 letras: un enlace de correo muy largo se corta en algunos programas
}
export const asuntoRespuesta = () => "Re: tu mensaje a ByePass";
