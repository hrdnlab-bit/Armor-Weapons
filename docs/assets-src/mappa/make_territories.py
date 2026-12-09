"""
make_territories.py — Celle esagonali dei 40 territori della campagna, sul terreno vero.

Uso:  python make_territories.py <mappa_originale.jpg> [anteprima.png]
Legge  src/campaign/data/territory-defs.json  (punti e nomi, coordinate sull'originale 1344x756)
Scrive src/campaign/data/territories.json      (celle, vicini, centro di ogni territorio)

Come funziona:
 1. griglia di esagoni del mondo 7680x4320 (raggio 150, la stessa di src/kingdom/hex.js);
 2. ogni esagono è terra o mare guardando il colore medio dell'originale (mare = blu-verde scuro);
 3. ogni esagono di terra va al territorio più vicino (Voronoi pesato: fortezze e capitali più grandi),
    crescendo dai punti sul terreno così un territorio non salta mai il mare;
 4. due territori sono vicini se si toccano con almeno un lato.
"""
import json, math, sys, os
from collections import deque
from PIL import Image, ImageDraw
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
DEFS = os.path.join(ROOT, 'src', 'campaign', 'data', 'territory-defs.json')
OUT = os.path.join(ROOT, 'src', 'campaign', 'data', 'territories.json')
W, H, SIZE = 7680, 4320, 150
SQ3 = math.sqrt(3)
DIRS = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
WEIGHT = {'capital': 1.35, 'fortress': 1.15, 'contested': 1.0, 'village': 0.9}

def to_px(q, r):
    return SIZE * SQ3 * (q + r / 2), SIZE * 1.5 * r

def grid():
    cells = []
    rmax = int(H / (SIZE * 1.5)) + 1
    for r in range(0, rmax + 1):
        qs = -math.floor(r / 2)
        for q in range(qs - 1, qs + int(W / (SIZE * SQ3)) + 2):
            x, y = to_px(q, r)
            if -SIZE * 0.5 <= x <= W + SIZE * 0.5 and -SIZE * 0.5 <= y <= H + SIZE * 0.5:
                cells.append((q, r))
    return cells

def main():
    src = Image.open(sys.argv[1]).convert('RGB').resize((1344, 756), Image.LANCZOS)
    a = np.asarray(src).astype(np.float32)
    sx = 1344 / W
    defs = json.load(open(DEFS, encoding='utf8'))['territories']
    cells = grid()
    land = {}
    for q, r in cells:
        x, y = to_px(q, r)
        px, py = x * sx, y * sx
        rad = SIZE * sx * 0.75
        x0, x1 = int(max(0, px - rad)), int(min(1343, px + rad))
        y0, y1 = int(max(0, py - rad)), int(min(755, py + rad))
        if x1 <= x0 or y1 <= y0:
            continue
        # cornice di pergamena: fuori
        if px < 22 or px > 1322 or py < 20 or py > 736:
            continue
        m = a[y0:y1, x0:x1].reshape(-1, 3)
        R, G, B = m[:, 0], m[:, 1], m[:, 2]
        sea = (B >= R - 3) & (G >= R - 3) & ((R + G + B) / 3 < 118) & (np.abs(G - B) < 22)
        if sea.mean() < 0.55:
            land[(q, r)] = True
    # i luoghi scuri (il castello nero, le rovine) non sono mare: intorno a ogni punto è sempre terra
    cellset = set(cells)
    for t in defs:
        tx, ty = t['x'] / sx, t['y'] / sx
        ring = 520 if t['type'] == 'capital' else 260
        for c in cellset:
            x, y = to_px(*c)
            if math.hypot(x - tx, y - ty) <= ring:
                land[c] = True
    # seme di ogni territorio = cella di terra più vicina al suo punto
    seeds = []
    for t in defs:
        tx, ty = t['x'] / sx, t['y'] / sx
        best = min(land, key=lambda c: (to_px(*c)[0] - tx) ** 2 + (to_px(*c)[1] - ty) ** 2)
        seeds.append((t, best, tx, ty))
    # crescita: Dijkstra con costo = distanza pesata dal punto del territorio
    import heapq
    owner, heap = {}, []
    for i, (t, c, tx, ty) in enumerate(seeds):
        heapq.heappush(heap, (0.0, i, c))
    while heap:
        d, i, c = heapq.heappop(heap)
        if c in owner:
            continue
        owner[c] = i
        t, _, tx, ty = seeds[i]
        for dq, dr in DIRS:
            n = (c[0] + dq, c[1] + dr)
            if n in land and n not in owner:
                x, y = to_px(*n)
                nd = math.hypot(x - tx, y - ty) / WEIGHT[t['type']]
                heapq.heappush(heap, (nd, i, n))
    groups = {i: [] for i in range(len(seeds))}
    for c, i in owner.items():
        groups[i].append(c)
    adj = {i: set() for i in groups}
    for c, i in owner.items():
        for dq, dr in DIRS:
            j = owner.get((c[0] + dq, c[1] + dr))
            if j is not None and j != i:
                adj[i].add(j)
    out = []
    for i, (t, c, tx, ty) in enumerate(seeds):
        g = groups[i]
        cx = sum(to_px(*k)[0] for k in g) / len(g)
        cy = sum(to_px(*k)[1] for k in g) / len(g)
        out.append({
            'id': t['id'], 'type': t['type'], 'faction': t['faction'], 'rule': t['rule'], 'name': t['name'],
            'anchor': {'x': round(tx), 'y': round(ty)}, 'center': {'x': round(cx), 'y': round(cy)},
            'neighbors': sorted(seeds[j][0]['id'] for j in adj[i]),
            'cells': [{'q': q, 'r': r} for q, r in sorted(g, key=lambda k: (k[1], k[0]))],
        })
    json.dump({'world': {'width': W, 'height': H}, 'hexSize': SIZE, 'territories': out},
              open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('territori', len(out), 'celle terra', len(land), 'assegnate', len(owner))
    for o in out:
        print(o['id'], len(o['cells']), 'vicini', ','.join(o['neighbors']))
    if len(sys.argv) > 2:
        prev = src.copy().resize((1344 * 2, 756 * 2))
        d = ImageDraw.Draw(prev, 'RGBA')
        k = 2 * sx
        pal = [(255, 80, 80), (80, 200, 255), (255, 220, 60), (120, 255, 120), (220, 120, 255), (255, 150, 60)]
        for i, g in groups.items():
            col = pal[i % len(pal)]
            for q, r in g:
                x, y = to_px(q, r)
                pts = [((x + SIZE * math.cos(math.radians(30 + 60 * j))) * k, (y + SIZE * math.sin(math.radians(30 + 60 * j))) * k) for j in range(6)]
                d.polygon(pts, fill=col + (70,), outline=col + (160,))
        for o in out:
            d.text((o['anchor']['x'] * k - 8, o['anchor']['y'] * k - 6), o['id'], fill=(255, 255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
        prev.save(sys.argv[2])

main()
