/**
 * fate/scene/PlayCard.jsx — Una carta della partita, con la cornice vera (proporzioni 1610×2449).
 *
 * Nessuna animazione a tempo: a ogni frame si avvicina in modo morbido al bersaglio,
 * quindi non può bloccarsi a metà. In più rispetto a TableCard:
 *  - non compenetra mai il tavolo: l'altezza minima tiene conto di inclinazione e scala;
 *  - hover: si solleva/ingrandisce e chiama onHover (anteprima grande nell'HUD);
 *  - trascinamento verso il tavolo per giocarla (come in /dev-game), clic = gioca;
 *  - lampo rosso quando viene colpita (flashId), dissolvenza quando cade (fade).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CARD_ASPECT, cardBack } from './cardFaces';
import { setCursor } from '../ui/cursor';

export const PC_W = 0.62;
export const PC_H = PC_W * CARD_ASPECT;
const THICK = 0.01;
/* raggio degli angoli della cornice, misurato sull'alpha di fronte_carta.png:
   ~103 px su 1610 (arco di cerchio, non curva quadratica) */
export const CORNER = PC_W * 0.064;

/** Rettangolo arrotondato centrato, con archi di cerchio veri */
function roundRect(path, w, h, r) {
  path.moveTo(-w + r, -h);
  path.lineTo(w - r, -h);
  path.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  path.lineTo(w, h - r);
  path.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  path.lineTo(-w + r, h);
  path.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-w, -h + r);
  path.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/**
 * Carta con gli angoli smussati come la cornice: lastra estrusa da un rettangolo
 * arrotondato. Materiali: 0 = bordo, 2 = fronte (verso +y), 3 = dorso.
 * Fronte e dorso usano l'alpha della cornice (alphaTest), così anche i bordi
 * irregolari della pergamena restano ritagliati.
 */
const geoCache = new Map();
export function cardGeometry(depth = THICK) {
  const key = depth.toFixed(4);
  if (geoCache.has(key)) return geoCache.get(key);
  const w = PC_W / 2;
  const h = PC_H / 2;
  const r = CORNER;
  const shape = roundRect(new THREE.Shape(), w, h, r);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);           // spessore lungo +y, la cima della carta verso -z
  g.translate(0, -depth / 2, 0);
  /* UV di fronte e dorso: tutta la texture sulla sagoma della carta */
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const caps = g.groups.find((gr) => gr.materialIndex === 0);
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = (x + w) / PC_W;
    const v = (-z + h) / PC_H;
    uv.setXY(i, pos.getY(i) > 0 ? u : 1 - u, v);
  }
  /* divide i coperchi in dorso (sotto) e fronte (sopra) */
  const half = caps.count / 2;
  const firstIsBottom = pos.getY(caps.start) < 0;
  const sides = g.groups.find((gr) => gr.materialIndex === 1);
  g.clearGroups();
  g.addGroup(caps.start, half, firstIsBottom ? 3 : 2);
  g.addGroup(caps.start + half, half, firstIsBottom ? 2 : 3);
  g.addGroup(sides.start, sides.count, 0);
  geoCache.set(key, g);
  return g;
}

const geometry = cardGeometry(THICK);
const edgeMat = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.9 });

/**
 * Filo dorato sottilissimo attorno alla carta giocabile: segue esattamente il
 * perimetro (stessi angoli della cornice), appena fuori dal bordo.
 */
const OUTLINE_GAP = 0.0025;
const OUTLINE_W = 0.0055;
const outlineGeo = (() => {
  const w = PC_W / 2;
  const h = PC_H / 2;
  const outer = roundRect(new THREE.Shape(), w + OUTLINE_GAP + OUTLINE_W, h + OUTLINE_GAP + OUTLINE_W, CORNER + OUTLINE_GAP + OUTLINE_W);
  outer.holes.push(roundRect(new THREE.Path(), w + OUTLINE_GAP, h + OUTLINE_GAP, CORNER + OUTLINE_GAP));
  const g = new THREE.ShapeGeometry(outer, 10);
  g.rotateX(-Math.PI / 2);
  return g;
})();
/* ═══════ Ombra di contatto ═══════
   Piccola e sfumata, spostata dalla parte opposta alla lampada: dà il peso della carta vera
   (l'ombra della luce principale da sola, per una carta spessa un millimetro, non si vede). */
const SHADE_PAD = 0.07;
const SHADE_DX = 0.008;
const SHADE_DZ = 0.014;
const SHADE_ALPHA = 0.62;
let shadeTex = null;
export function shadeTexture() {
  if (shadeTex) return shadeTex;
  const W = 160; const H = Math.round(W * (PC_H + SHADE_PAD * 2) / (PC_W + SHADE_PAD * 2));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const px = W / (PC_W + SHADE_PAD * 2);
  const pad = SHADE_PAD * px;
  /* la sagoma si disegna fuori campo: nel riquadro cade solo la sua ombra sfumata */
  x.shadowColor = '#fff'; x.shadowOffsetX = W * 2;
  for (const [blur, a] of [[pad * 0.95, 0.75], [pad * 0.35, 0.6]]) {
    x.globalAlpha = a; x.shadowBlur = blur; x.fillStyle = '#fff';
    x.beginPath(); x.roundRect(pad - W * 2, pad, W - pad * 2, H - pad * 2, CORNER * px); x.fill();
  }
  shadeTex = new THREE.CanvasTexture(c);
  return shadeTex;
}
let shadeG = null;
export function shadeGeo() {
  if (!shadeG) { shadeG = new THREE.PlaneGeometry(PC_W + SHADE_PAD * 2, PC_H + SHADE_PAD * 2); shadeG.rotateX(-Math.PI / 2); }
  return shadeG;
}

const damp = THREE.MathUtils.damp;
const DRAG_PLAY_PX = 90;     // trascinamento verso l'alto oltre questa soglia = gioca la carta

/* materiale dell'area sensibile: non si disegna, serve solo al raycast */
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

let anyDragging = false;     // durante un trascinamento le altre carte non reagiscono all'hover

export default function PlayCard({
  front, position, tilt = 0, yaw = 0, faceUp = true, scale = 1, highlight = false, dim = false,
  from, onClick, onContextMenu, onHover, onDragPlay, hoverLift = 0, hoverScale = 1.06, speed = 8,
  castShadow = true, flashId = null, fade = false, renderOrder = 0, cursor = 'hand',
  motion = null,      // spostamento deciso dalla regia (cine/motion.js), sommato alla posa
  grounded = tilt === 0 && faceUp,   // carta appoggiata: piccola ombra di contatto sul piano
  delay = 0,          // secondi prima di partire da `from` (distribuzione: una carta dopo l'altra)
}) {
  const group = useRef();
  const inner = useRef();
  const shade = useRef();
  const [hover, setHover] = useState(false);
  const flip = useRef(faceUp ? 0 : Math.PI);
  const started = useRef(false);
  const wait = useRef(delay);
  const flash = useRef(0);
  const drag = useRef(null);          // { x0, y0, dx, dy, active }
  const opacity = useRef(1);
  const glow = useRef();
  const hit = useRef();

  const materials = useMemo(() => {
    const glow = () => ({ emissive: new THREE.Color('#c9a84c'), emissiveIntensity: 0 });
    const common = { roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, alphaTest: 0.5 };
    const frontMat = new THREE.MeshStandardMaterial({ map: front, ...common, ...glow() });
    const backMat = new THREE.MeshStandardMaterial({ map: cardBack(), ...common, ...glow() });
    const edge = edgeMat.clone();
    return [edge, edge, frontMat, backMat];
  }, [front]);

  useEffect(() => () => { materials[2].dispose(); materials[3].dispose(); materials[0].dispose(); }, [materials]);
  useEffect(() => { if (flashId) flash.current = 1; }, [flashId]);
  /* solo quando la carta sparisce sotto il mouse: prima la pulizia scattava anche a ogni cambio
     di hover o di faccia, e spegneva l'anteprima appena accesa dalla carta accanto */
  const hoverRef = useRef(false);
  hoverRef.current = hover;
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  useEffect(() => () => { if (hoverRef.current) { setCursor(); onHoverRef.current?.(false); } }, []);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (!started.current) {
      started.current = true;
      const p = from ?? position;
      g.position.set(p[0], p[1], p[2]);
      g.scale.setScalar(from ? scale * 0.8 : scale);
      if (from && wait.current > 0) g.visible = false;
    }
    if (wait.current > 0) {
      wait.current -= dt;
      if (wait.current > 0) return;
      g.visible = true;
    }
    const d = Math.min(dt, 0.05);
    const lifting = hover && hoverLift && !anyDragging;
    const lift = lifting ? hoverLift : 0;
    const dr = drag.current?.active ? drag.current : null;
    flip.current = damp(flip.current, faceUp ? 0 : Math.PI, speed * 0.9, d);
    const flipArc = Math.sin(flip.current) * 0.35;
    const sc = damp(g.scale.x, scale * (lifting ? hoverScale : 1) * (dr ? 1.08 : 1), speed, d);
    g.scale.setScalar(sc);
    /* altezza minima: la carta inclinata non deve entrare nel tavolo */
    const t = dr ? tilt * 0.5 : tilt;
    const minY = (THICK / 2) * sc * Math.cos(t) + (PC_H / 2) * sc * Math.abs(Math.sin(t)) + 0.004;
    const ty = Math.max(position[1] + lift + flipArc + (dr ? 0.5 : 0), minY);
    g.position.x = damp(g.position.x, position[0] + (dr ? dr.dx * 0.006 : 0), dr ? 20 : speed, d);
    g.position.y = damp(g.position.y, fade ? Math.max(minY, position[1]) - 0.02 : ty, fade ? 2 : speed, d);
    g.position.z = damp(g.position.z, position[2] - lift * 0.5 + (dr ? dr.dy * 0.008 : 0), dr ? 20 : speed, d);
    g.rotation.x = damp(g.rotation.x, t, speed, d);
    g.rotation.y = damp(g.rotation.y, dr ? 0 : yaw, speed, d);
    g.rotation.z = flip.current;
    if (motion && inner.current) {
      /* la regia muove la carta vera in coordinate del tavolo (il gruppo è solo scalato e girato) */
      const i = inner.current;
      i.position.set(motion.x / sc, motion.y / sc, motion.z / sc);
      i.rotation.set(motion.rx, motion.ry, motion.rz);
    }
    if (shade.current) {
      /* ombra di contatto: stretta e scura a carta posata, larga e chiara se si alza */
      const lift2 = Math.max(0, g.position.y - Math.max(position[1], minY)) + (motion?.y ?? 0);
      const near = Math.exp(-lift2 * 4.5);
      const sh = shade.current;
      const m = sh.material;
      sh.position.set(g.position.x + (motion?.x ?? 0) + SHADE_DX * sc + lift2 * 0.12, Math.max(0.0022, position[1] - THICK * 0.5 * sc - 0.0012), g.position.z + (motion?.z ?? 0) + SHADE_DZ * sc + lift2 * 0.1);
      sh.rotation.y = g.rotation.y;
      sh.scale.setScalar(sc * (1 + lift2 * 0.28));
      m.opacity = damp(m.opacity, SHADE_ALPHA * near * (fade ? 0.2 : 1), 10, d);
      sh.visible = m.opacity > 0.01;
    }
    /* area sensibile ferma nella posa di riposo: sollevandosi al passaggio del mouse la carta
       non scappa più da sotto il cursore (prima uscita/entrata si alternavano e l'anteprima
       lampeggiava o spariva) */
    const h = hit.current;
    if (h) {
      h.position.set(position[0], Math.max(position[1], minY) + (dr ? 0.5 : 0), position[2]);
      h.rotation.set(t, dr ? 0 : yaw, flip.current);
      h.scale.setScalar(scale);
      if (dr) h.position.copy(g.position);
    }
    /* carta giocabile: filo dorato sottile sul perimetro; lampo rosso quando è colpita */
    if (glow.current) {
      const target = highlight ? (hover ? 0.95 : 0.55 + Math.sin(performance.now() / 420) * 0.15) : 0;
      glow.current.material.opacity = damp(glow.current.material.opacity, target, 8, d);
      glow.current.visible = glow.current.material.opacity > 0.01;
    }
    flash.current = Math.max(0, flash.current - d * 1.6);
    const f = flash.current > 0 ? Math.abs(Math.sin(flash.current * Math.PI * 3)) : 0;
    for (const m of [materials[2], materials[3]]) {
      m.emissiveIntensity = f * 1.2;
      m.emissive.set('#ff2a10');
    }
    materials[2].color.setScalar(dim ? 0.5 : 1);
    opacity.current = damp(opacity.current, fade ? 0.15 : 1, fade ? 1.5 : 8, d);
    const tr = opacity.current < 0.995;
    for (const m of [materials[0], materials[2], materials[3]]) {
      if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      m.opacity = opacity.current;
    }
  });

  /* ═══════ Trascinamento (solo carte con onDragPlay) ═══════ */
  const onPointerDown = onDragPlay ? (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    drag.current = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, active: false };
    const id = e.pointerId;
    const move = (ev) => {
      const dd = drag.current;
      if (!dd || ev.pointerId !== id) return;
      dd.dx = ev.clientX - dd.x0;
      dd.dy = ev.clientY - dd.y0;
      if (!dd.active && Math.hypot(dd.dx, dd.dy) > 10) { dd.active = true; anyDragging = true; }
    };
    const up = (ev) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const dd = drag.current;
      drag.current = null;
      anyDragging = false;
      /* tocco annullato dal telefono (gesto di sistema, chiamata): la carta torna al suo posto */
      if (!dd || ev.type === 'pointercancel') return;
      if (dd.active) { if (-dd.dy > DRAG_PLAY_PX) onDragPlay(); } else onClick?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  } : undefined;

  const interactive = !!onClick || !!onContextMenu || !!onHover || !!onDragPlay;
  return (
    <>
    {grounded && <mesh ref={shade} geometry={shadeGeo()} renderOrder={0} visible={false} raycast={() => null}>
      <meshBasicMaterial map={shadeTexture()} color="#000000" transparent opacity={0} depthWrite={false} toneMapped={false} />
    </mesh>}
    <group ref={group} renderOrder={renderOrder}>
      <group ref={inner}>
      <mesh
        geometry={geometry}
        material={materials}
        castShadow={castShadow}
        receiveShadow
        renderOrder={renderOrder}
        raycast={interactive ? () => null : undefined}
      />
      <mesh ref={glow} geometry={outlineGeo} position={[0, THICK / 2, 0]} visible={false} renderOrder={renderOrder + 1}>
        <meshBasicMaterial color="#e8c068" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      </group>
    </group>
    {interactive && (
      <mesh
        ref={hit}
        geometry={geometry}
        material={hitMat}
        onPointerDown={onPointerDown}
        onClick={onClick && !onDragPlay ? (e) => { e.stopPropagation(); onClick(e); } : undefined}
        onContextMenu={onContextMenu ? (e) => { e.stopPropagation(); e.nativeEvent?.preventDefault?.(); onContextMenu(e); } : undefined}
        onPointerOver={interactive ? (e) => {
          e.stopPropagation();
          if (anyDragging) return;
          setHover(true);
          onHover?.(true);
          if (onClick || onDragPlay || onContextMenu || cursor !== 'hand') setCursor(cursor);
        } : undefined}
        onPointerOut={interactive ? () => { setHover(false); onHover?.(false); setCursor(); } : undefined}
      />
    )}
    </>
  );
}
