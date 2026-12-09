"""
Livelli della hero della Home (docs/PROMPT-HERO.md) → public/home/hero/.

Uso:
    python -I docs/assets-src/hero/make_hero.py "C:/Users/manue/Downloads/Carte/Hero"

Per ogni livello e formato:
  cielo      opaco
  castello   il cielo nero diventa trasparente: per colonna trova la linea del profilo
             (primo punto chiaro dall'alto), sotto è opaco, sopra la trasparenza segue la luce
  nebbia     bianco con trasparenza pari alla luminosità (equivale a "screen", ma è più leggero da comporre)
  cavaliere  il nero collegato ai bordi diventa trasparente, con bordo morbido

Uscite (WebP):
  <livello>-1920.webp, <livello>-1280.webp   (16:9, computer)
  <livello>-m.webp                            (9:16, 1080×1920, telefono; cavaliere 900×1600)
Prima l'immagine viene ingrandita a gradini (docs/assets-src/mappa/upscale.py).
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'mappa'))
from upscale import upscale  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'home', 'hero')


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unpremultiply(rgb, alpha):
    a = np.maximum(alpha, 1e-3)[..., None]
    return np.clip(rgb / a, 0, 255)


def key_castle(im):
    """Profilo per colonna: sotto la linea opaco, sopra trasparenza in base alla luce."""
    rgb = np.asarray(im, dtype=np.float32)
    mx = rgb.max(axis=2)
    h, w = mx.shape
    bright = mx > 34
    # primo punto chiaro "vero" (3 pixel di fila) dall'alto, per colonna
    run = bright[:-2] & bright[1:-1] & bright[2:]
    top = np.where(run.any(axis=0), run.argmax(axis=0), h - 1).astype(np.float32)
    # lisciatura: mediana mobile, così una stella o una brace non abbassa il cielo
    k = max(5, w // 180) | 1
    pad = np.pad(top, k // 2, mode='edge')
    top = np.array([np.median(pad[i:i + k]) for i in range(w)])
    rows = np.arange(h, dtype=np.float32)[:, None]
    ramp = max(4.0, h / 160)
    below = smooth(rows - top[None, :], -ramp, ramp)          # 0 sopra il profilo, 1 sotto
    lum = smooth(mx, 22, 70)                                  # sopra: luci, finestre, fumo
    alpha = np.maximum(below, lum)
    out = unpremultiply(rgb, alpha)
    return Image.fromarray(np.dstack([out, alpha * 255]).astype(np.uint8), 'RGBA')


def key_figure(im, clear_top=0.0):
    """Il nero collegato ai bordi è sfondo; dentro la figura tutto resta opaco."""
    rgb = np.asarray(im, dtype=np.float32)
    mx = rgb.max(axis=2)
    h, w = mx.shape
    dark = Image.fromarray(((mx < 10) * 255).astype(np.uint8), 'L').copy()  # copia: l'array di numpy è di sola lettura
    # riempie lo sfondo dai bordi (valore 128), il resto è figura
    for x, y in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2)]:
        if dark.getpixel((x, y)) == 255:
            ImageDraw.floodfill(dark, (x, y), 128)
    bg = np.asarray(dark) == 128
    soft = smooth(mx, 10, 40)                                  # nello sfondo: solo alone e braci, niente rumore
    alpha = np.where(bg, soft, 1.0).astype(np.float32)
    # bordo morbido fra figura e sfondo (1 px), senza riaprire il rumore dello sfondo
    a_img = Image.fromarray((alpha * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1.0))
    alpha = np.where(bg, np.minimum(np.asarray(a_img, dtype=np.float32) / 255, np.maximum(soft, 0.0) + 0.35), 1.0)
    alpha[alpha < 0.04] = 0
    if clear_top:                                                # 9:16: in alto c'è solo l'alone della luna
        top = int(h * clear_top)
        alpha[:top] = 0
        alpha[top:top + 40] *= np.linspace(0, 1, 40, dtype=np.float32)[:, None]  # raccordo morbido
    alpha = np.round(alpha * 8) / 8                             # 8 livelli: il canale alfa pesa molto meno
    out = unpremultiply(rgb, alpha)
    out[alpha == 0] = 0                                         # colore nullo dove è trasparente: file più leggero
    return Image.fromarray(np.dstack([out, alpha * 255]).astype(np.uint8), 'RGBA')


def bake_fog(im):
    """Nebbia su nero -> bianco con trasparenza = luminosità.
    Sopra uno sfondo b: b·(1−a) + 255·a = b + f − b·f/255, cioè esattamente la fusione "screen",
    ma con la fusione normale, che il browser compone senza ridisegnare gli strati sotto."""
    rgb = np.asarray(im, dtype=np.float32)
    alpha = rgb.max(axis=2) / 255
    alpha[alpha < 0.03] = 0
    out = unpremultiply(rgb, alpha)
    out[alpha == 0] = 0
    return Image.fromarray(np.dstack([out, alpha * 255]).astype(np.uint8), 'RGBA')


def find(src, name, ratio):
    hits = glob.glob(os.path.join(src, f'{name}_{ratio}.*'))
    if not hits:
        raise SystemExit(f'manca {name}_{ratio} in {src}')
    return hits[0]


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    for name in ['cielo', 'castello', 'nebbia', 'cavaliere']:
        for ratio, sizes in [('16x9', [(1920, 1080), (1280, 720)]), ('9x16', [(1080, 1920)])]:
            im = Image.open(find(src, name, ratio)).convert('RGB')
            big = upscale(im, sizes[0][0], sizes[0][1])
            if name == 'castello':
                big = key_castle(big)
            elif name == 'cavaliere':
                big = key_figure(big, clear_top=0.4 if ratio == '9x16' else 0.0)
            elif name == 'nebbia':
                big = bake_fog(big)
            for (w, h) in sizes:
                if name == 'cavaliere' and ratio == '9x16':
                    w, h = 900, 1600                           # sul telefono: dettaglio pieno ma file leggero
                res = big if (w, h) == big.size else big.resize((w, h), Image.LANCZOS)
                suffix = 'm' if ratio == '9x16' else str(w)
                out = os.path.join(OUT, f'{name}-{suffix}.webp')
                q = {'cielo': 72, 'nebbia': 72, 'castello': 68, 'cavaliere': 70}[name]
                res.save(out, 'WEBP', quality=q, method=6, alpha_quality=70)
                print(f'{os.path.basename(out)}: {res.size[0]}x{res.size[1]} {os.path.getsize(out) // 1024} KB')


if __name__ == '__main__':
    main()
