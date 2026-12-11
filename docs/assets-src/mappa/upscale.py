"""
Ingrandimento "a gradini" di un'immagine, con una leggera maschera di contrasto a ogni passo.

Uso:
    python -I upscale.py <ingresso> <uscita.png> <larghezza> [altezza]

Raddoppia finché non supera la metà del bersaglio, poi fa l'ultimo passo alla misura esatta
(Lanczos). Rispetto a un unico salto grande i bordi restano più netti e non compaiono aloni.
Non inventa dettagli come un upscaler a rete neurale (Real-ESRGAN): se in futuro serve di più,
si può passare l'uscita di Real-ESRGAN a make_tiles.py al posto di questa.
"""
import sys

from PIL import Image, ImageFilter


def upscale(im, tw, th):
    im = im.convert('RGB')
    while im.width * 2 <= tw:
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=45, threshold=2))
    if im.size != (tw, th):
        im = im.resize((tw, th), Image.LANCZOS)
        im = im.filter(ImageFilter.UnsharpMask(radius=1.0, percent=35, threshold=2))
    return im


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    src, out, tw = sys.argv[1], sys.argv[2], int(sys.argv[3])
    im = Image.open(src)
    th = int(sys.argv[4]) if len(sys.argv) > 4 else round(im.height * tw / im.width)
    res = upscale(im, tw, th)
    res.save(out)
    print(f'{im.size[0]}x{im.size[1]} -> {res.size[0]}x{res.size[1]}: {out}')


if __name__ == '__main__':
    main()
