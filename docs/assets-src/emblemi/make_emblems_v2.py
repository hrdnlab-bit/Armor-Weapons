"""Emblemi colorati v2 (12/2026): Downloads/Carte/Simboli/nuovi/emblema_<tipo>.jpeg e icona_<tipo>.jpeg.

Uso:
    python -I make_emblems_v2.py <cartella-uscita>

Uscite per ogni tipo:
    <tipo>.png/.webp (512), <tipo>-256.png/.webp
        Medaglione completo, ritagliato a disco con il bordo morbido.
    <tipo>-sm.png/.webp (128)
        Icona piccola senza medaglione. Il fondo nero viene scontornato
        (alpha calcolata dalla luminosità, colore de-premoltiplicato:
        niente alone scuro).
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC = r'C:/Users/manue/Downloads/Carte/Simboli/nuovi/'
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
NAMES = {'cavalieri': 'knight', 'armi': 'weapon', 'scudi': 'shield', 'oggetti': 'item', 'terreni': 'terrain'}


def disc(img, cx, cy, r, size):
    box = tuple(int(round(v)) for v in (cx - r, cy - r, cx + r, cy + r))
    c = img.crop(box).resize((size, size), Image.LANCZOS)
    yy, xx = np.mgrid[0:size, 0:size] + 0.5
    d = np.hypot(xx - size / 2, yy - size / 2)
    a = np.clip((size / 2 - d) / 1.2, 0, 1)
    return Image.fromarray(np.dstack([np.asarray(c.convert('RGB')), (a * 255).astype(np.uint8)]), 'RGBA')


def save(im, name):
    im.save(f'{out}/{name}.png', optimize=True)
    im.save(f'{out}/{name}.webp', quality=90, method=6)


for k, n in NAMES.items():
    # ── medaglione: centro e raggio dal disco chiaro sul fondo nero
    im = Image.open(SRC + f'emblema_{k}.jpeg').convert('RGB')
    L = np.asarray(im).astype(float).mean(2)
    m = L > 30
    cols = np.nonzero(m.sum(0) >= 25)[0]
    rows = np.nonzero(m.sum(1) >= 25)[0]
    cx, cy = (cols.min() + cols.max() + 1) / 2, (rows.min() + rows.max() + 1) / 2
    R = max(cols.max() - cols.min() + 1, rows.max() - rows.min() + 1) / 2 - 2
    save(disc(im, cx, cy, R, 512), n)
    save(disc(im, cx, cy, R, 256), f'{n}-256')

    # ── icona piccola: scontorno del nero
    ic = np.asarray(Image.open(SRC + f'icona_{k}.jpeg').convert('RGB')).astype(float)
    mx = ic.max(2)
    a = np.clip((mx - 14) / 46, 0, 1)                # nero → trasparente, rampa morbida
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(float) / 255
    rgb = np.clip(ic / np.maximum(a[..., None], 0.08), 0, 255)   # de-premoltiplica il fondo nero
    rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
    # riquadro dalle parti piene: fumo e bagliori tenui non rimpiccioliscono il simbolo
    ys, xs = np.nonzero(a > (0.55 if n == 'item' else 0.12))
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    side = int(max(x1 - x0, y1 - y0) * 1.06)
    cxs, cys = (x0 + x1) // 2, (y0 + y1) // 2
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    crop = Image.fromarray(rgba, 'RGBA').crop((cxs - side // 2, cys - side // 2, cxs - side // 2 + side, cys - side // 2 + side))
    sq.alpha_composite(crop)
    small = sq.resize((128, 128), Image.LANCZOS)
    # leggero contrasto locale: i dettagli restano leggibili a 20 px
    r, g, b, al = small.split()
    rgb_s = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=2))
    save(Image.merge('RGBA', (*rgb_s.split(), al)), f'{n}-sm')
    print(n, round(cx), round(cy), round(R), (x0, y0, x1, y1))
