/**
 * fate/scene/TableCard.jsx — Una carta sul tavolo: parallelepipedo sottile con fronte e dorso.
 * Non ha animazioni a tempo: a ogni frame si avvicina in modo morbido al bersaglio
 * (posizione, inclinazione, faccia in su/giù, scala). Così non può "bloccarsi" a metà.
 */
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { backTexture } from './cardTextures';

export const CARD_W = 0.62;
export const CARD_H = CARD_W * (448 / 320);
const THICK = 0.012;
const geometry = new THREE.BoxGeometry(CARD_W, THICK, CARD_H);
const edgeMat = new THREE.MeshStandardMaterial({ color: '#cbb68a', roughness: 0.9 });

const damp = THREE.MathUtils.damp;

/**
 * @param {object} p
 * @param {THREE.Texture} p.front     texture della faccia
 * @param {number[]} p.position       bersaglio [x, y, z]
 * @param {number} [p.tilt]           inclinazione verso la camera (radianti, attorno a X)
 * @param {number} [p.yaw]            rotazione sul tavolo (attorno a Y)
 * @param {boolean} [p.faceUp]
 * @param {number} [p.scale]
 * @param {boolean} [p.highlight]     bordo luminoso (carta selezionabile)
 * @param {number[]} [p.from]         posizione iniziale (es. dal mazzo)
 */
export default function TableCard({
  front, position, tilt = 0, yaw = 0, faceUp = true, scale = 1, highlight = false,
  dim = false, from, onClick, onContextMenu, hoverLift = 0, speed = 8, castShadow = true,
}) {
  const group = useRef();
  const [hover, setHover] = useState(false);
  const flip = useRef(faceUp ? 0 : Math.PI);
  const started = useRef(false);

  const materials = useMemo(() => {
    const glow = { emissive: new THREE.Color('#c9a84c'), emissiveIntensity: 0 };
    const frontMat = new THREE.MeshStandardMaterial({ map: front, roughness: 0.75, metalness: 0, ...glow });
    const backMat = new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.6, metalness: 0.05, ...glow, emissive: glow.emissive.clone() });
    /* ordine facce del box: +x, −x, +y (fronte), −y (dorso), +z, −z */
    return [edgeMat, edgeMat, frontMat, backMat, edgeMat, edgeMat];
  }, [front]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (!started.current) {
      started.current = true;
      const p = from ?? position;
      g.position.set(p[0], p[1], p[2]);
      g.scale.setScalar(scale);
    }
    const d = Math.min(dt, 0.05);
    const lift = (hover && hoverLift ? hoverLift : 0);
    flip.current = damp(flip.current, faceUp ? 0 : Math.PI, speed * 0.9, d);
    const flipArc = Math.sin(flip.current) * 0.35;   // la carta si solleva mentre si gira
    g.position.x = damp(g.position.x, position[0], speed, d);
    g.position.y = damp(g.position.y, position[1] + lift + flipArc, speed, d);
    g.position.z = damp(g.position.z, position[2] - lift * 0.6, speed, d);
    g.rotation.x = damp(g.rotation.x, tilt, speed, d);
    g.rotation.y = damp(g.rotation.y, yaw, speed, d);
    g.rotation.z = flip.current;
    const sc = damp(g.scale.x, scale * (hover && hoverLift ? 1.06 : 1), speed, d);
    g.scale.setScalar(sc);
    const target = highlight ? (hover ? 0.55 : 0.25 + Math.sin(performance.now() / 300) * 0.08) : 0;
    materials[2].emissiveIntensity = damp(materials[2].emissiveIntensity, target, 6, d);
    materials[3].emissiveIntensity = materials[2].emissiveIntensity;
    materials[2].color.setScalar(dim ? 0.45 : 1);
  });

  const interactive = !!onClick || !!onContextMenu;
  return (
    <group ref={group}>
      <mesh
        geometry={geometry}
        material={materials}
        castShadow={castShadow}
        receiveShadow
        onClick={onClick ? (e) => { e.stopPropagation(); onClick(e); } : undefined}
        onContextMenu={onContextMenu ? (e) => { e.stopPropagation(); e.nativeEvent?.preventDefault?.(); onContextMenu(e); } : undefined}
        onPointerOver={interactive ? (e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } : undefined}
        onPointerOut={interactive ? () => { setHover(false); document.body.style.cursor = ''; } : undefined}
      />
    </group>
  );
}
