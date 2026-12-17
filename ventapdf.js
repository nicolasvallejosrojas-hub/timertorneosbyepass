/* ============================================================
   ventapdf.js — el PDF de venta de «Para cambio» (Mi colección), para publicar en los grupos de compra y venta.
   Idea y código de CitriCool (fork ByePass-by-nicolasvallejosrojas-hub-modded), adaptado:
   el QR sale de qr.js y el precio es el valor que la persona le puso a cada carta.
   ------------------------------------------------------------
   Cada hoja se dibuja en un canvas (A4 a 150 ppp, 12 cartas por hoja) y se guarda como JPEG dentro de un PDF
   armado acá mismo, sin subir nada a otro servidor. pdfVenta(datos) → Blob.
   ============================================================ */
import { qrMatriz } from "./qr.js?v=064ce3915a36";
const W = 1240, H = 1754, M = 70, COLS = 4, FILAS = 3, GAP = 24, CAB = 250, PIE = 90, TEXTO = 128;
export const POR_HOJA = COLS * FILAS;
/* A dónde lleva el QR de cada hoja. Cuando exista un perfil público, basta con cambiarlo aquí. */
export const QR_DESTINO = "https://byepass.cl";
const LOGO = "icono-512.png";
const PT = [595.28, 841.89];   // A4 en puntos

/* hojas: [{ jpeg: Uint8Array, w, h }] → los bytes de un PDF con una imagen a toda página por hoja. */
export function armarPdf(hojas, titulo = ""){
  const enc = new TextEncoder(), partes = [], offs = [];
  let largo = 0;
  const poner = x => { const b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, cuerpo, flujo) => { offs[n] = largo; poner(`${n} 0 obj\n${cuerpo}\n`); if (flujo){ poner("stream\n"); poner(flujo); poner("\nendstream\n"); } poner("endobj\n"); };
  /* el título va en UTF-16 (hex) para que acentos y «ñ» se vean bien en el visor */
  const hex = s => "<FEFF" + [...String(s)].map(c => { const u = c.codePointAt(0); return u > 0xFFFF ? "003F" : u.toString(16).padStart(4, "0").toUpperCase(); }).join("") + ">";
  poner("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const n = hojas.length, kids = hojas.map((_, i) => `${4 + i * 3} 0 R`).join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${kids}] >>`);
  obj(3, `<< /Title ${hex(titulo)} /Producer (ByePass) >>`);
  hojas.forEach((h, i) => {
    const p = 4 + i * 3, dib = `q ${PT[0]} 0 0 ${PT[1]} 0 0 cm /Im0 Do Q`;
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT[0]} ${PT[1]}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
    obj(p + 1, `<< /Length ${dib.length} >>`, enc.encode(dib));
    obj(p + 2, `<< /Type /XObject /Subtype /Image /Width ${h.w} /Height ${h.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${h.jpeg.length} >>`, h.jpeg);
  });
  const total = 4 + n * 3, xref = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1, total).map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
  poner(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(largo); let k = 0; for (const b of partes){ out.set(b, k); k += b.length; }
  return out;
}

const MEM = new Map();
const traer = u => !u ? Promise.resolve(null) : MEM.get(u) ?? (MEM.set(u, new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous";
  i.onload = () => ok(i); i.onerror = () => { MEM.delete(u); ok(null); }; i.src = u; })), MEM.get(u));
const corto = (x, t, max) => { t = String(t ?? ""); if (x.measureText(t).width <= max) return t; while (t && x.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; };
const redondo = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, h, r) : x.rect(X, Y, w, h); };
const pesos = n => "$" + Math.round(n).toLocaleString("es-CL");
const COLOR_ESTADO = { NM: "#267260", LP: "#4F7A2A", MP: "#B88A27", HP: "#B4503B", DMG: "#7A2E2E" };

/* datos: { titulo, bajada, contacto, nota, cartas: [{ n, linea, e, para, c, precio, foto }] } → Blob (application/pdf).
   precio: número (pesos por unidad) o texto («Trade», «Consultar»). alAvanzar(hoja, de) para mostrar el avance. */
export async function pdfVenta(datos, alAvanzar = () => {}){
  await Promise.all(["700 56px Inter", "600 24px Inter", "500 20px Inter", "800 30px Inter"].map(f => document.fonts?.load(f).catch(() => {})));
  const cartas = datos.cartas, nHojas = Math.max(1, Math.ceil(cartas.length / POR_HOJA)), hojas = [];
  /* cada celda: la foto (63×88) arriba y TEXTO pixeles de nombre, estado y precio abajo */
  const cw = (W - 2 * M - (COLS - 1) * GAP) / COLS, alto = (H - CAB - PIE - M - (FILAS - 1) * GAP) / FILAS;
  const ch = Math.min(cw * 88 / 63, alto - TEXTO), iw = ch * 63 / 88;
  const destino = datos.qr || QR_DESTINO, qr = qrMatriz(destino), logo = await traer(new URL(LOGO, document.baseURI).href);
  for (let h = 0; h < nHojas; h++){
    alAvanzar(h + 1, nHojas);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, W, H);
    /* cabecera: logo, título y datos a la izquierda; QR a la derecha */
    const QR = 120, qx = W - M - QR, qy = M - 8, TX = M + 124, ancho = qx - 40 - TX;
    if (logo) { x.save(); redondo(x, M, M - 6, 100, 100, 22); x.clip(); x.drawImage(logo, M, M - 6, 100, 100); x.restore(); }
    x.fillStyle = "#192B49"; x.textBaseline = "alphabetic"; x.textAlign = "left";
    x.font = "700 56px Inter"; x.fillText(corto(x, datos.titulo || "Venta y trade", ancho), TX, M + 50);
    x.font = "500 24px Inter"; x.fillStyle = "#4A5568";
    if (datos.bajada) x.fillText(corto(x, datos.bajada, ancho), TX, M + 92);
    if (datos.contacto){ x.fillStyle = "#C2462F"; x.font = "600 24px Inter"; x.fillText(corto(x, datos.contacto, W - 2 * M - QR - 40), M, M + 128); }
    const paso = QR / (qr.length + 4);   // 2 módulos de margen blanco por lado
    x.fillStyle = "#192B49";
    qr.forEach((fila, f) => fila.forEach((on, c) => { if (on) x.fillRect(qx + (c + 2) * paso, qy + (f + 2) * paso, Math.ceil(paso), Math.ceil(paso)); }));
    x.font = "600 16px Inter"; x.textAlign = "center"; x.fillText(destino.replace(/^https?:\/\//, "").replace(/\/$/, ""), qx + QR / 2, qy + QR + 20); x.textAlign = "left";
    x.fillStyle = "#E4E0D5"; x.fillRect(M, CAB - 30, W - 2 * M, 2);
    /* cartas */
    const lote = cartas.slice(h * POR_HOJA, (h + 1) * POR_HOJA), fotos = await Promise.all(lote.map(c => traer(c.foto)));
    lote.forEach((c, i) => {
      const X = M + (i % COLS) * (cw + GAP), Y = CAB + Math.floor(i / COLS) * (alto + GAP), f = fotos[i];
      x.save(); redondo(x, X, Y, iw, ch, 10); x.clip();
      if (f) x.drawImage(f, X, Y, iw, ch);
      else { x.fillStyle = "#EEF1F5"; x.fillRect(X, Y, iw, ch); x.fillStyle = "#4A5568"; x.font = "600 22px Inter"; x.textAlign = "center"; x.fillText(corto(x, c.n, iw - 20), X + iw / 2, Y + ch / 2); x.textAlign = "left"; }
      x.restore();
      if (c.c > 1){ x.fillStyle = "#192B49"; redondo(x, X + iw - 70, Y + 10, 60, 36, 18); x.fill(); x.fillStyle = "#FFFFFF"; x.font = "800 22px Inter"; x.textAlign = "center"; x.fillText("×" + c.c, X + iw - 40, Y + 36); x.textAlign = "left"; }
      let y = Y + ch + 30;
      x.fillStyle = "#192B49"; x.font = "700 23px Inter"; x.fillText(corto(x, c.n, cw), X, y);
      x.fillStyle = "#657084"; x.font = "500 17px Inter"; x.fillText(corto(x, c.linea, cw), X, y += 26);
      /* estado y para qué */
      y += 14; let px = X;
      const pill = (t, fondo, tinta) => { x.font = "700 16px Inter"; const w = x.measureText(t).width + 20; x.fillStyle = fondo; redondo(x, px, y, w, 28, 14); x.fill(); x.fillStyle = tinta; x.fillText(t, px + 10, y + 20); px += w + 8; };
      if (c.e) pill(c.e, COLOR_ESTADO[c.e] || "#267260", "#FFFFFF");
      if (c.para) pill(c.para, "#EEF1F5", "#192B49");
      /* precio */
      x.fillStyle = typeof c.precio === "number" ? "#192B49" : "#657084"; x.font = typeof c.precio === "number" ? "800 30px Inter" : "700 24px Inter";
      const pr = typeof c.precio === "number" ? pesos(c.precio) + (c.c > 1 ? " c/u" : "") : c.precio || "";
      x.fillText(corto(x, pr, cw), X, y + (c.e || c.para ? 62 : 26));   // sin etiquetas, el precio sube
    });
    /* pie: nota del vendedor y la marca con el número de hoja */
    x.fillStyle = "#8A93A3"; x.font = "500 18px Inter"; x.textAlign = "left";
    if (datos.nota) x.fillText(corto(x, datos.nota, W - 2 * M), M, H - 66);
    x.fillStyle = "#E4E0D5"; x.fillRect(M, H - 52, W - 2 * M, 1);
    x.fillStyle = "#192B49"; x.font = "600 18px Inter"; x.fillText("Hecho con ByePass · byepass.cl", M, H - 24);
    x.fillStyle = "#8A93A3"; x.font = "500 18px Inter"; x.textAlign = "right"; x.fillText(`Hoja ${h + 1} de ${nHojas}`, W - M, H - 24); x.textAlign = "left";
    const b = await new Promise(ok => cv.toBlob(ok, "image/jpeg", .88));
    hojas.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: W, h: H });
  }
  return new Blob([armarPdf(hojas, datos.titulo || "Venta y trade")], { type: "application/pdf" });
}
