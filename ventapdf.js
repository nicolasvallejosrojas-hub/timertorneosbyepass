/* ============================================================
   ventapdf.js — arma un PDF con una imagen JPEG por hoja, sin librerías ni servidor.
   De CitriCool (fork ByePass-by-nicolasvallejosrojas-hub-modded), adaptado: la hoja toma el tamaño de su imagen
   (a 150 ppp), así una publicación o una historia de buscoimg.js quedan sin estirarse.
   armarPdf([{ jpeg: Uint8Array, w, h }], titulo) → Uint8Array. Se prueba en node: pruebas/probar-pdf.mjs.
   ============================================================ */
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
    const p = 4 + i * 3, pw = +(h.w * .48).toFixed(2), ph = +(h.h * .48).toFixed(2), dib = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;   // 72/150 = .48
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
    obj(p + 1, `<< /Length ${dib.length} >>`, enc.encode(dib));
    obj(p + 2, `<< /Type /XObject /Subtype /Image /Width ${h.w} /Height ${h.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${h.jpeg.length} >>`, h.jpeg);
  });
  const total = 4 + n * 3, xref = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1, total).map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
  poner(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(largo); let k = 0; for (const b of partes){ out.set(b, k); k += b.length; }
  return out;
}
