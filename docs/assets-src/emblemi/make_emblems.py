import numpy as np, sys, os
from PIL import Image, ImageEnhance, ImageFilter
src = r'C:/Users/manue/Downloads/Carte/Simboli/'
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
NAMES = {'cavalieri':'knight','armi':'weapon','scudi':'shield','oggetti':'item','terreni':'terrain'}
def disc(img, cx, cy, r, size):
    box = (cx-r, cy-r, cx+r, cy+r)
    c = img.crop(tuple(int(round(v)) for v in box)).resize((size, size), Image.LANCZOS)
    yy, xx = np.mgrid[0:size, 0:size] + 0.5
    d = np.hypot(xx-size/2, yy-size/2)
    a = np.clip((size/2 - d) / 1.2, 0, 1)
    rgba = np.dstack([np.asarray(c.convert('RGB')), (a*255).astype(np.uint8)])
    return Image.fromarray(rgba, 'RGBA')
for k, n in NAMES.items():
    im = Image.open(src+k+'_simbol.jpeg').convert('RGB')
    L = np.asarray(im).astype(float).mean(2); m = L > 35
    cols = np.nonzero(m.sum(0) >= 20)[0]; rows = np.nonzero(m.sum(1) >= 20)[0]
    cx, cy = (cols.min()+cols.max()+1)/2, (rows.min()+rows.max()+1)/2
    R = max(cols.max()-cols.min()+1, rows.max()-rows.min()+1)/2 + 1
    for size in (512, 256):
        e = disc(im, cx, cy, R, size)
        sfx = '' if size == 512 else '-256'
        e.save(f'{out}/{n}{sfx}.png', optimize=True); e.save(f'{out}/{n}{sfx}.webp', quality=88, method=6)
    # versione piccola: solo il disco interno col simbolo, più contrasto
    s = disc(im, cx, cy, R*0.55, 96)
    rgb = s.convert('RGB')
    # il simbolo risalta sul fondo: si scurisce il metallo del disco e si schiariscono le parti in rilievo
    arr = np.asarray(rgb).astype(float); lum = arr.mean(2, keepdims=True)
    t = np.clip((lum - 38) / 70, 0, 1)
    arr = arr * (0.45 + 1.25 * t)
    rgb = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    rgb = ImageEnhance.Contrast(rgb).enhance(1.15)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.2, percent=80, threshold=2))
    # cornice d'oro sottile, leggibile anche a 20 px
    yy, xx = np.mgrid[0:96, 0:96] + 0.5; d = np.hypot(xx-48, yy-48)
    ring = np.clip(1 - np.abs(d - 45.5) / 2.6, 0, 1)[..., None]
    gold = np.array([201, 160, 84], float)
    arr = np.asarray(rgb).astype(float) * (1 - ring) + gold * ring
    rgb = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    s = Image.merge('RGBA', (*rgb.split(), s.split()[3]))
    s.save(f'{out}/{n}-sm.png', optimize=True); s.save(f'{out}/{n}-sm.webp', quality=90, method=6)
    print(n, round(cx), round(cy), round(R))
