/**
 * chest/ChestRig.jsx — Inquadratura del forziere su una tela a tutto schermo.
 *
 * Prima ogni forziere aveva una tela grande quanto il suo riquadro: coperchio aperto, luce, fumo e
 * scintille finivano tagliati sui bordi (sul telefono anche il modello). Ora la tela copre tutto lo
 * schermo e il forziere resta esattamente dove stava: questo componente apre il campo visivo e sposta
 * il centro dell'immagine, così la parte di scena che stava nel riquadro cade nello stesso punto.
 *
 * frame(W, H) → { x, y, h } in pixel: centro e altezza del riquadro che conterrebbe il forziere.
 * Il passaggio da un riquadro all'altro è morbido. `out.current.k` = altezza riquadro / altezza tela
 * (serve alle particelle, la cui misura dipende dall'altezza della tela).
 */
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export default function ChestRig({ frame, fov = 34, look, speed = 3.4, out }) {
  const { camera, size } = useThree();
  const cur = useRef(null);
  useFrame((_, dt) => {
    const W = size.width; const H = size.height;
    if (!W || !H) return;
    const f = frame(W, H);
    const c = cur.current ??= { ...f, W, H };
    if (c.W !== W || c.H !== H) Object.assign(c, f, { W, H });       // finestra ridimensionata: subito al posto giusto
    const d = Math.min(dt, 0.05);
    for (const k of ['x', 'y', 'h']) c[k] = THREE.MathUtils.damp(c[k], f[k], speed, d);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (H / c.h)));
    camera.setViewOffset(W, H, W / 2 - c.x, H / 2 - c.y, W, H);      // aggiorna anche la matrice di proiezione
    camera.lookAt(...look);
    if (out) out.current = { k: c.h / H, h: c.h };
  }, -1);
  return null;
}
