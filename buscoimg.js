/* ============================================================
   buscoimg.js — la imagen del busco para compartir en los grupos (Mi colección → Busco)
   ------------------------------------------------------------
   Se dibuja en el teléfono (canvas): las fotos de TCGdex mandan Access-Control-Allow-Origin, así que el lienzo se puede
   exportar. Tres plantillas; título, bajada y pie los cambia la persona (vacío = el de la plantilla). El fondo propio se
   lee del archivo en el navegador (blob:) y no se sube a ningún lado. Sin logos, letras ni arte de Pokémon (PRODUCT.md).
   Las cartas van en grilla o donde la persona las deje: mov = { clave: [x, y] } (esquina de arriba a la izquierda, en
   pixeles de la imagen); las movidas se dibujan encima, la última más arriba. tam = tamaño de todas (1 = el que cabe);
   esc = { clave: factor } el de una carta en particular.
   qr = matriz de qr.js (qrMatriz) o null: el QR permanente a la colección de la persona, en un recuadro blanco.
   dibujar({ plantilla, fmt, busco, cambio, textos, fondo, mov, foto, modo, qr }) → { canvas, cajas: [{ k, X, Y, w, h }] }
   modo "venta": las cartas para cambio con su precio (van en busco; la plantilla Oferta no aplica). max = cuántas caben
   en una imagen: el PDF las reparte en hojas de ese tamaño.
     busco: [{ k, n, s, num, img, l?, nota, precio? }]   precio (venta) = texto que va sobre la carta, abajo al centro   cambio: [{ k, n, img, x, nota }]   img = ruta TCGdex o ""   foto(ruta, "low"|"high") → url
   ============================================================ */
const W = 1080, ALTO = { post: 1350, historia: 1920 };
/* la firma al pie de todas las imágenes y PDF: invita a armar la propia */
const FIRMA = "Crea tu carpeta de ventas en byepass.cl";
const MEM = new Map();
const traer = u => MEM.get(u) ?? (MEM.set(u, new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { MEM.delete(u); ok(null); }; i.src = u; })), MEM.get(u));

let LETRAS = null;
const letras = () => LETRAS ??= new Promise(ok => {
  const l = document.createElement("link"); l.rel = "stylesheet"; l.onload = l.onerror = ok;
  l.href = "https://fonts.googleapis.com/css2?family=Rye&display=swap"; document.head.appendChild(l);
}).then(() => Promise.all(["80px Rye", "800 40px Inter", "600 24px Inter", "500 24px Inter"].map(f => document.fonts.load(f).catch(() => {}))));

/* ── ayudas de dibujo ── */
const caja = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
function corto(x, t, max){ t = String(t); if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; }
/* escribe achicando la letra hasta que quepa en max */
function ajustado(x, t, X, Y, max, fuente, size, min = size * .5, align = "center"){
  x.textAlign = align; let k = size; x.font = fuente(k);
  while (k > min && x.measureText(t).width > max) x.font = fuente(k -= 2);
  x.fillText(corto(x, t, max), X, Y);
}
function lineas(x, t, max){ const r = []; let l = ""; for (const p of String(t).split(/\s+/)){ const k = l ? l + " " + p : p; if (l && x.measureText(k).width > max){ r.push(l); l = p; } else l = k; } if (l) r.push(l); return r; }
function fondoPropio(x, img, H, velo){ const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); x.fillStyle = velo; x.fillRect(0, 0, W, H); }
/* cuántas columnas dejan las cartas más grandes dentro de la caja (lab = alto de la etiqueta de abajo). tam ≠ 1: la persona
   las quiso más chicas o más grandes; la grilla se rearma con ese ancho (si no caben, se salen por abajo: lo eligió ella). */
function grilla(n, X0, Y0, ancho, alto, gap, lab, tam = 1){
  let g = null;
  for (let k = 1; k <= 9; k++){ const r = Math.ceil(n / k), w = Math.min((ancho - (k - 1) * gap) / k, ((alto - (r - 1) * gap - r * lab) / r) * 63 / 88); if (!g || w > g.w) g = { k, r, w }; }
  const w = Math.min(g.w, 330) * tam, h = w * 88 / 63;
  if (tam !== 1){ g.k = Math.max(1, Math.min(n, Math.floor((ancho + gap) / (w + gap)))); g.r = Math.ceil(n / g.k); }
  const x0 = X0 + (ancho - (g.k * w + (g.k - 1) * gap)) / 2, y0 = Y0 + Math.max(0, (alto - (g.r * (h + lab) + (g.r - 1) * gap)) / 2);
  return { w, h, pos: i => [x0 + (i % g.k) * (w + gap), y0 + Math.floor(i / g.k) * (h + lab + gap)] };
}
/* hasta max celdas; si sobran, la última es «+N más» */
const celdas = (l, max, k) => l.length <= max ? l : [...l.slice(0, max - 1), { k, mas: l.length - max + 1 }];
/* Con idioma (venta), la foto de TCGdex en ese idioma si la hay; si no, la inglesa. De CitriCool: estos idiomas numeran igual que la edición en inglés. */
const FOTO_IDIOMA = { es: 1, fr: 1, de: 1, it: 1, pt: 1 };
const fotos = (ls, w, foto) => Promise.all(ls.map(async b => { if (!b.img) return null;
  const u = foto(b.img, w > 200 ? "high" : "low");
  return (FOTO_IDIOMA[b.l] && await traer(u.replace("/en/", "/" + b.l + "/"))) || traer(u); }));
/* una carta: su foto con esquinas redondas o, sin foto (o la celda «+N»), un recuadro con texto */
function carta(x, b, im, X, Y, w, h, fondo, tinta){
  x.save(); caja(x, X, Y, w, h, w * .045); x.clip();
  if (im) x.drawImage(im, X, Y, w, h);
  else {
    x.fillStyle = fondo; x.fillRect(X, Y, w, h); x.fillStyle = tinta; x.textAlign = "center";
    if (b.mas){ x.font = `800 ${w * .3}px Inter`; x.fillText("+" + b.mas, X + w / 2, Y + h / 2); x.font = `600 ${w * .1}px Inter`; x.fillText("más", X + w / 2, Y + h / 2 + w * .16); }
    else { x.font = `700 ${Math.max(14, w * .1)}px Inter`; x.fillText(corto(x, b.n, w - 16), X + w / 2, Y + h / 2);
      x.font = `500 ${Math.max(12, w * .075)}px Inter`; [b.s, b.num].filter(Boolean).forEach((l, i) => x.fillText(corto(x, l, w - 16), X + w / 2, Y + h / 2 + (i + 1) * Math.max(20, w * .11))); }
  }
  x.restore();
}
/* venta: el precio en una píldora sobre la parte de abajo de la carta (la etiqueta de abajo se corta si es larga) */
function precio(x, t, X, Y, w, h, { fondo, tinta }){
  const f = Math.max(14, w * .12); x.font = `800 ${f}px Inter`;
  const pw = Math.min(w * .92, x.measureText(t).width + f * 1.1), ph = f * 1.5, py = Y + h - ph - w * .05;
  x.fillStyle = fondo; caja(x, X + (w - pw) / 2, py, pw, ph, ph / 2); x.fill();
  x.fillStyle = tinta; x.textAlign = "center"; x.fillText(corto(x, t, pw - f * .5), X + w / 2, py + ph / 2 + f * .36);
}
/* pone las cartas (en su celda o donde las dejó la persona) con su etiqueta; anota dónde quedó cada una */
async function poner(x, ls, g, d, { fondo = "#26324A", tinta = "#DCE2EE", marco = null, sombra = null, etiqueta, color, lab, pildora = { fondo: "#F58D76", tinta: "#101A2C" } }){
  const ims = await fotos(ls, g.w * 1.5, d.foto), mov = d.mov || {}, esc = d.esc || {};
  /* cada carta puede tener su tamaño (esc); sin mover, queda centrada en su celda */
  const cs = ls.map((b, i) => { const s = esc[b.k] || 1, w = g.w * s, h = g.h * s, [gx, gy] = g.pos(i);
    const [X, Y] = mov[b.k] || [gx + (g.w - w) / 2, gy + (g.h - h) / 2]; return { b, im: ims[i], X, Y, w, h }; });
  const orden = [...cs.filter(c => !mov[c.b.k]), ...Object.keys(mov).map(k => cs.find(c => c.b.k === k)).filter(Boolean)];
  for (const { b, im, X, Y, w, h } of orden){
    const m = w * .025;   // el marco de papel crece con la carta
    if (marco){ x.fillStyle = marco; if (sombra){ x.shadowColor = sombra; x.shadowBlur = 10; } x.fillRect(X - m, Y - m, w + 2 * m, h + 2 * m); x.shadowColor = "transparent"; }
    else if (sombra){ x.shadowColor = sombra; x.shadowBlur = 16; x.shadowOffsetY = 4; x.fillStyle = "#000"; caja(x, X, Y, w, h, w * .045); x.fill(); x.shadowColor = "transparent"; x.shadowOffsetY = 0; }
    carta(x, b, im, X, Y, w, h, fondo, tinta);
    if (b.precio) precio(x, b.precio, X, Y, w, h, pildora);
    const t = etiqueta(b);
    if (t){ x.fillStyle = color; const s = Math.min(28, Math.max(13, w * .085)); ajustado(x, t, X + w / 2, Y + h + lab * Math.max(1, w / g.w), w + 10, k => `600 ${k}px Inter`, s, Math.min(s, 11)); }   // achica hasta 11 px antes de cortar
    d.cajas.push({ k: b.k, X, Y, w, h });
  }
}
/* el QR en un recuadro blanco de ~S de ancho (módulos enteros, con 4 de margen) y «Mi colección» abajo; mide lado(m, S) × lado(m, S) + 34 */
const lado = (m, S) => Math.max(3, Math.floor(S / (m.length + 8))) * (m.length + 8);
function sello(x, m, X, Y, S, tinta = "#101A2C"){
  const B = lado(m, S), k = B / (m.length + 8);
  x.fillStyle = "#FFFFFF"; caja(x, X, Y, B, B + 34, 12); x.fill(); x.fillStyle = "#000000";
  m.forEach((f, i) => f.forEach((o, j) => { if (o) x.fillRect(X + (j + 4) * k, Y + (i + 4) * k, k, k); }));
  x.fillStyle = tinta; x.font = "700 18px Inter"; x.textAlign = "center"; x.fillText("Mi colección", X + B / 2, Y + B + 18);
}
const cuantas = n => `${n} ${n === 1 ? "carta" : "cartas"}`;

/* ── las plantillas: def = textos por defecto (n cartas), velo = sobre el fondo propio ── */
export const PLANTILLAS = {
  byepass: {
    nombre: "ByePass", velo: "rgba(16,26,44,.72)", max: 36,
    def: (n, modo) => ({ titulo: modo === "venta" ? "Vendo" : "Busco", bajada: cuantas(n), pie: "" }),
    async dibujar(x, H, t, d){
      const B = d.qr ? lado(d.qr, 150) : 0, top = (H > 1400 ? 330 : 240) + (B && H < 1400 ? 40 : 0), bottom = H - (H > 1400 ? 170 : 96), ls = celdas(d.busco, 36, "b:mas");
      const ancho = W - 120 - (B ? B + 40 : 0);
      if (!d.fondo){ x.fillStyle = "#101A2C"; x.fillRect(0, 0, W, H); }
      x.fillStyle = "#F58D76"; ajustado(x, t.titulo, 60, top - 80, ancho, k => `800 ${k}px Inter`, H > 1400 ? 120 : 104, 50, "left");
      if (t.bajada){ x.fillStyle = "#C9D1DF"; ajustado(x, t.bajada, 60, top - 30, ancho, k => `500 ${k}px Inter`, 34, 20, "left"); }
      if (B) sello(x, d.qr, W - 60 - B, top - 24 - B - 34, 150);
      await poner(x, ls, grilla(ls.length, 60, top, W - 120, bottom - top, 18, 40, d.tam), d, { etiqueta: b => b.nota, color: "#E7EBF2", lab: 29 });
      x.font = "500 28px Inter"; const f = FIRMA, fw = x.measureText(f).width;
      x.fillStyle = "#C9D1DF"; x.textAlign = "left"; if (t.pie) x.fillText(corto(x, t.pie, Math.min(600, W - 160 - fw)), 60, H - 44);
      x.fillStyle = "#8F9BB0"; x.textAlign = "right"; x.fillText(f, W - 60, H - 44);
    },
  },

  sebusca: {
    nombre: "Se busca", nombreVenta: "Se vende", velo: "rgba(234,219,192,.8)", max: 24,
    def: (n, modo) => modo === "venta" ? { titulo: "SE VENDE", bajada: "Precios en pesos", pie: "" }
      : { titulo: "SE BUSCA", bajada: "Viva o en cualquier acabado", pie: "Efectivo o cambio" },
    async dibujar(x, H, t, d){
      const tinta = "#3B2A1E";
      if (!d.fondo){   // papel con los bordes tostados
        x.fillStyle = "#EADBC0"; x.fillRect(0, 0, W, H);
        const v = x.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .75); v.addColorStop(0, "rgba(255,248,232,.5)"); v.addColorStop(1, "rgba(120,84,40,.4)"); x.fillStyle = v; x.fillRect(0, 0, W, H);
      }
      x.strokeStyle = tinta; x.lineWidth = 4; x.strokeRect(28, 28, W - 56, H - 56); x.lineWidth = 1.5; x.strokeRect(40, 40, W - 80, H - 80);
      const h1 = H > 1400 ? 250 : 200;
      x.fillStyle = tinta; ajustado(x, t.titulo.toUpperCase(), W / 2, h1, W - 140, k => `${k}px Rye`, 170, 70);
      const raya = Y => { x.fillStyle = tinta; x.fillRect(80, Y, W - 160, 4); };
      let y = h1 + 34;
      if (t.bajada){ ajustado(x, t.bajada.toUpperCase(), W / 2, y + 42, W - 180, k => `${k}px Rye`, 38, 22); y += 70; }
      raya(y); y += 26;
      const B = d.qr ? lado(d.qr, 130) : 0, bottom = H - (t.pie || B ? (H > 1400 ? 340 : 280) : 110), ls = celdas(d.busco, 24, "b:mas");
      await poner(x, ls, grilla(ls.length, 80, y, W - 160, bottom - y, 24, 40, d.tam), d,
        { fondo: "#CDBB98", tinta, marco: "#FBF5E8", sombra: "rgba(60,40,20,.3)", etiqueta: b => b.nota && b.nota.toUpperCase(), color: tinta, lab: 34, pildora: { fondo: tinta, tinta: "#FBF5E8" } });
      if (t.pie || B){
        y = bottom + 20; raya(y);
        const cx = B ? (80 + W - 80 - B - 24) / 2 : W / 2, an = B ? W - 160 - B - 48 : W - 180;
        if (t.pie){
          x.fillStyle = tinta; x.font = "34px Rye"; x.textAlign = "center"; x.fillText(d.modo === "venta" ? "CONTACTO" : "RECOMPENSA", cx, y + 62);
          ajustado(x, t.pie.toUpperCase(), cx, y + (H > 1400 ? 180 : 150), an, k => `${k}px Rye`, 88, 36);
        }
        if (B) sello(x, d.qr, t.pie ? W - 80 - B : (W - B) / 2, y + 22, 130, tinta);
      }
      x.fillStyle = "rgba(59,42,30,.7)"; x.font = "500 21px Inter"; x.textAlign = "center"; x.fillText(FIRMA, W / 2, H - 50);
    },
  },

  trato: {
    nombre: "Oferta", velo: "rgba(30,12,60,.72)", soloBusco: true,
    def: () => ({ titulo: "Oferta de cambio", bajada: "", pie: "¿Trato? Hablemos por interno", recibes: "Efectivo o cambio" }),
    async dibujar(x, H, t, d){
      if (!d.fondo){ const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2B1657"); g.addColorStop(1, "#140C2C"); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      /* la franja roja con los dos avisos amarillos, como el meme */
      const T = t.titulo.toUpperCase(), y0 = H > 1400 ? 120 : 64; x.font = "800 54px Inter"; const tw = Math.min(W - 280, x.measureText(T).width), bw = tw + 200;
      x.fillStyle = "#E4483A"; caja(x, (W - bw) / 2, y0, bw, 96, 14); x.fill();
      const aviso = cx => { x.fillStyle = "#FFD23F"; x.beginPath(); x.moveTo(cx, y0 + 22); x.lineTo(cx + 30, y0 + 74); x.lineTo(cx - 30, y0 + 74); x.closePath(); x.fill(); x.fillStyle = "#1A1A1A"; x.font = "900 36px Inter"; x.textAlign = "center"; x.fillText("!", cx, y0 + 70); };
      aviso((W - bw) / 2 + 52); aviso((W + bw) / 2 - 52);
      x.fillStyle = "#FFFFFF"; ajustado(x, T, W / 2, y0 + 67, tw, k => `800 ${k}px Inter`, 54, 30);
      let y = y0 + 130;
      if (t.bajada){ x.fillStyle = "#E3D6FF"; ajustado(x, t.bajada, W / 2, y + 30, W - 120, k => `500 ${k}px Inter`, 30, 20); y += 56; }
      const B = d.qr ? lado(d.qr, 150) : 0, col = (W - 120 - 40) / 2, bottom = H - (t.pie ? 150 : 90) - (B ? B + 58 : 0);
      for (const [rot, ls, X0] of [["Recibo:", celdas(d.busco, 12, "b:mas"), 60], ["Recibes:", celdas(d.cambio, 12, "c:mas"), 60 + col + 40]]){
        x.fillStyle = "#FFFFFF"; x.textAlign = "center"; x.font = "700 52px Inter"; x.fillText(rot, X0 + col / 2, y + 60);
        if (!ls.length){   // sin cartas para cambio: el texto que escribió la persona (o el de la plantilla)
          x.fillStyle = "#E3D6FF"; x.font = "600 34px Inter"; x.textAlign = "center";
          lineas(x, t.recibes || "", col - 40).slice(0, 6).forEach((l, i) => x.fillText(l, X0 + col / 2, y + 280 + i * 44)); continue; }
        await poner(x, ls, grilla(ls.length, X0, y + 90, col, bottom - y - 90, 14, 32, d.tam), d,
          { fondo: "#3A2470", tinta: "#F2EBFF", sombra: "rgba(0,0,0,.45)", etiqueta: b => [b.x && "×" + b.x, b.nota].filter(Boolean).join(" · "), color: "#E3D6FF", lab: 25 });
      }
      if (B) sello(x, d.qr, (W - B) / 2, bottom + 12, 150, "#2B1657");
      if (t.pie){ x.fillStyle = "#FFFFFF"; ajustado(x, t.pie, W / 2, H - 92, W - 120, k => `700 ${k}px Inter`, 40, 24); }
      x.fillStyle = "rgba(227,214,255,.6)"; x.font = "500 22px Inter"; x.textAlign = "center"; x.fillText(FIRMA, W / 2, H - 40);
    },
  },
};

export async function dibujar({ plantilla = "byepass", fmt = "post", busco, cambio = [], textos = {}, fondo = null, mov = null, esc = null, tam = 1, foto, modo = "busco", qr = null }){
  await letras();
  const P = PLANTILLAS[plantilla] || PLANTILLAS.byepass, H = ALTO[fmt] || ALTO.post, def = P.def(busco.length, modo);
  /* vacío = el texto de la plantilla; solo espacios = sin ese texto */
  const t = Object.fromEntries(["titulo", "bajada", "pie", "recibes"].map(k => [k, textos[k] ? textos[k].trim() : def[k]]));
  if (!t.titulo) t.titulo = " ";
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H; const x = canvas.getContext("2d"), cajas = [];
  x.textBaseline = "alphabetic";
  if (fondo) fondoPropio(x, fondo, H, P.velo);
  await P.dibujar(x, H, t, { busco, cambio, fondo, mov, esc, tam, foto, cajas, modo, qr });
  return { canvas, cajas };
}
