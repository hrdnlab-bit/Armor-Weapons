"""
Importa le illustrazioni delle carte in public/fate/cards/art/ (WebP) e aggiorna manifest.json.

Uso:
    python -I docs/assets-src/carte/import_art.py <cartella_carte> [--force] [ID ...]

  <cartella_carte>  es. C:/Users/manue/Downloads/Carte  (cerca <sottocartella>/<ID>.jpeg|jpg|png)
  ID ...            solo questi ID (es. I061 T050); senza ID importa quelli non ancora presenti
  --force           reimporta anche gli ID già presenti

Qualità: ingrandimento a 1152 px di larghezza (1,5× rispetto ai 768 originali) con Lanczos e una
leggera maschera di contrasto, poi WebP qualità 86. Le proporzioni restano quelle del file
(9:16 o quasi): l'inquadratura in pagina è sempre "cover", regolata solo da focus.y nel manifest.
"""
import glob
import hashlib
import json
import os
import re
import sys

from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ART = os.path.join(ROOT, 'public', 'fate', 'cards', 'art')
TARGET_W = 1152
QUALITY = 86


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    if not args:
        print(__doc__)
        sys.exit(1)
    src, only = args[0], set(args[1:])
    man_path = os.path.join(ART, 'manifest.json')
    man = json.load(open(man_path, encoding='utf8'))
    have = set(man.get('available', []))
    files = {}
    for f in glob.glob(os.path.join(src, '*', '*')):
        m = re.fullmatch(r'([KWSIT]\d{3})\.(jpe?g|png|webp)', os.path.basename(f), re.I)
        if m:
            files[m.group(1).upper()] = f
    todo = sorted(i for i in files if (i in only if only else (force or i not in have)))
    for cid in todo:
        im = Image.open(files[cid]).convert('RGB')
        w, h = im.size
        if w < TARGET_W:
            im = im.resize((TARGET_W, round(h * TARGET_W / w)), Image.LANCZOS)
            im = im.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
        out = os.path.join(ART, cid + '.webp')
        im.save(out, 'WEBP', quality=QUALITY, method=6)
        man.setdefault('versions', {})[cid] = hashlib.sha1(open(out, 'rb').read()).hexdigest()[:8]
        have.add(cid)
        print(f'{cid}: {w}x{h} -> {im.size[0]}x{im.size[1]}')
    man['available'] = sorted(have)
    with open(man_path, 'w', encoding='utf8') as fh:
        json.dump(man, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    print(f'importate {len(todo)}, totale {len(have)}')


if __name__ == '__main__':
    main()
