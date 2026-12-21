# -*- coding: utf-8 -*-
"""
Mazos del meta de Estándar, desde Limitless (limitlesstcg.com)
=============================================================

Arma meta-mazos.json (en la raíz del sitio) para la guía «Mazos del meta» de Recursos:
los arquetipos que más puntos sacaron en torneos presenciales del último mes, con una
lista de ejemplo, el precio que Limitless calcula para esa lista y qué cartas usan.

SE CORRE SOLO: .github/workflows/cartas.yml lo corre cada lunes, después de la base de cartas.
A mano, desde la carpeta del sitio:

    python .github/meta-mazos.py

Tarda unos 3 minutos: pide una página por segundo, a propósito (robots.txt de Limitless lo permite).
No guarda nombres de jugadores: solo el lugar, el torneo y la fecha.
"""
import html, json, re, sys, time, urllib.request
from datetime import date

BASE = "https://limitlesstcg.com"
FILTRO = "time=1months&format=standard"
ARQUETIPOS, LISTAS, PAUSA = 14, 12, 1.0


def bajar(ruta):
    req = urllib.request.Request(BASE + ruta, headers={"User-Agent": "ByePass (byepass.cl) - mazos del meta para la guía de recursos"})
    for intento in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                time.sleep(PAUSA)
                return r.read().decode("utf-8")
        except Exception as e:
            print("  reintento", intento + 1, ruta, e, file=sys.stderr); time.sleep(5)
    raise SystemExit("No se pudo bajar " + ruta)


texto = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def arquetipos():
    s = bajar("/decks?" + FILTRO)
    out = []
    for fila in re.findall(r"<tr[^>]*>(.*?)</tr>", s, re.S):
        m = re.search(r'href="/decks/(\d+)', fila)
        celdas = [texto(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", fila, re.S)]
        if not m or len(celdas) < 3: continue
        nombre = texto(re.search(r'href="/decks/\d+[^"]*"[^>]*>(.*?)</a>', fila, re.S).group(1))
        puntos, share = celdas[-2], celdas[-1]
        out.append({"id": int(m.group(1)), "nombre": nombre, "puntos": int(puntos.replace(",", "") or 0), "share": float(share.rstrip("%") or 0)})
    return out[:ARQUETIPOS]


def resultados(id_):
    """Lugar, torneo y fecha de las listas más recientes del arquetipo (la página va de la más nueva a la más vieja)."""
    s = bajar(f"/decks/{id_}?{FILTRO}")
    torneo, out = "", []
    for fila in re.findall(r"<tr[^>]*>(.*?)</tr>", s, re.S):
        if "/tournaments/" in fila and "/decks/list/" not in fila:
            torneo = texto(fila); continue
        m = re.search(r'href="/decks/list/(\d+)"', fila)
        if not m or not torneo: continue
        lugar = (re.search(r"\b(\d+(?:st|nd|rd|th))\b", texto(fila)) or re.search(r"()", "")).group(1)
        fecha, _, evento = torneo.partition(" - ")
        out.append({"lista": int(m.group(1)), "lugar": lugar, "torneo": evento, "fecha": fecha})
    return out


def lista(id_):
    s = bajar(f"/decks/list/{id_}")
    cartas = []
    for m in re.finditer(r'<div class="decklist-card"([^>]*)>.*?<span class="card-count">(\d+)</span>', s, re.S):
        a = dict(re.findall(r'data-([a-z]+)="([^"]*)"', m.group(1)))
        cartas.append([int(m.group(2)), html.unescape(a.get("name", "")), a.get("set", ""), a.get("number", ""), a.get("type", "")[:1].upper()])
    p = re.search(r'decklist-price card-price usd[^>]*>\s*\$?([\d,.]+)', s)
    return cartas, float(p.group(1).replace(",", "")) if p else None


def numero_lugar(l):
    m = re.match(r"(\d+)", l); return int(m.group(1)) if m else 999


def main():
    salida = {"actualizado": date.today().isoformat(), "fuente": "limitlesstcg.com · torneos presenciales del último mes", "mazos": []}
    for a in arquetipos():
        print(a["nombre"], a["share"], "%", file=sys.stderr)
        res = resultados(a["id"])[:LISTAS]
        if not res: continue
        listas = []
        for r in res:
            cartas, precio = lista(r["lista"])
            if sum(c[0] for c in cartas) == 60: listas.append({**r, "cartas": cartas, "precio": precio})
        if not listas: continue
        # uso: en cuántas listas aparece cada carta (por nombre) y cuántas copias lleva en promedio
        uso = {}
        for l in listas:
            vistas = {}
            for c in l["cartas"]:
                vistas.setdefault(c[1], [0, c])[0] += c[0]
            for n, (cant, c) in vistas.items():
                u = uso.setdefault(n, {"n": n, "set": c[2], "num": c[3], "tipo": c[4], "listas": 0, "copias": 0})
                u["listas"] += 1; u["copias"] += cant
        uso = sorted(uso.values(), key=lambda u: (-u["listas"], -u["copias"]))
        ejemplo = min(listas, key=lambda l: numero_lugar(l["lugar"]))
        precios = sorted(l["precio"] for l in listas if l["precio"])
        salida["mazos"].append({**a, "ejemplo": ejemplo, "nListas": len(listas),
            "precio": precios[len(precios) // 2] if precios else None,
            "uso": [[u["n"], u["set"], u["num"], u["tipo"], round(u["listas"] / len(listas), 2), round(u["copias"] / u["listas"], 1)] for u in uso if u["listas"] / len(listas) >= 0.25]})
    if len(salida["mazos"]) < 5: raise SystemExit("Salieron muy pocos mazos: no se escribe nada.")
    json.dump(salida, open("meta-mazos.json", "w", encoding="utf-8", newline="\n"), ensure_ascii=False, separators=(",", ":"))
    print(len(salida["mazos"]), "mazos", file=sys.stderr)


if __name__ == "__main__":
    main()
