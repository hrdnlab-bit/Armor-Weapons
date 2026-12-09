"""
Piramide di tile per la mappa del regno (Task 5).

Uso:
    python -I make_tiles.py <immagine> <cartella_uscita> [--provisional]

Esempio (mappa definitiva):
    python -I docs/assets-src/mappa/make_tiles.py "C:/Users/manue/Downloads/Carte/Mappa/mappa_regno.png" public/kingdom

Produce:
    <uscita>/tiles/<z>/<x>_<y>.webp  tile 256x256 (gli ultimi di riga/colonna possono essere piu' piccoli)
    <uscita>/base.webp               immagine intera a 1024 px di larghezza (sempre visibile sotto i tile)
    <uscita>/manifest.json           dimensioni e livelli, letto da src/kingdom/KingdomMap.jsx

Il livello z ha larghezza  width / 2^(maxZ - z): il livello massimo e' la risoluzione piena.
I livelli scendono fino a quando l'immagine sta in un solo tile.
"""
import json
import math
import os
import shutil
import sys

from PIL import Image

TILE = 256
QUALITY = 82


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    provisional = '--provisional' in sys.argv
    if len(args) != 2:
        print(__doc__)
        sys.exit(1)
    src, out = args
    im = Image.open(src).convert('RGB')
    W, H = im.size
    max_z = max(0, math.ceil(math.log2(max(W, H) / TILE)))

    tiles_dir = os.path.join(out, 'tiles')
    if os.path.isdir(tiles_dir):
        shutil.rmtree(tiles_dir)
    os.makedirs(tiles_dir)

    levels = []
    for z in range(max_z + 1):
        f = 2 ** (max_z - z)
        lw, lh = max(1, round(W / f)), max(1, round(H / f))
        lvl = im if f == 1 else im.resize((lw, lh), Image.LANCZOS)
        cols, rows = math.ceil(lw / TILE), math.ceil(lh / TILE)
        zdir = os.path.join(tiles_dir, str(z))
        os.makedirs(zdir)
        for ty in range(rows):
            for tx in range(cols):
                box = (tx * TILE, ty * TILE, min(lw, (tx + 1) * TILE), min(lh, (ty + 1) * TILE))
                lvl.crop(box).save(os.path.join(zdir, f'{tx}_{ty}.webp'), 'WEBP', quality=QUALITY, method=6)
        levels.append({'z': z, 'width': lw, 'height': lh, 'cols': cols, 'rows': rows})
        print(f'livello {z}: {lw}x{lh}, {cols * rows} tile')

    bw = min(1024, W)
    im.resize((bw, round(H * bw / W)), Image.LANCZOS).save(os.path.join(out, 'base.webp'), 'WEBP', quality=80, method=6)

    manifest = {
        'width': W,
        'height': H,
        'tileSize': TILE,
        'format': 'webp',
        'levels': levels,
        'provisional': provisional,
        'source': os.path.basename(src),
    }
    with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf8') as fh:
        json.dump(manifest, fh, indent=2)
    print('manifest scritto in', os.path.join(out, 'manifest.json'))


if __name__ == '__main__':
    main()
