/**
 * fate/scene/CoinPile.jsx — La posta in monete sul tavolo (Quaternius "Coin_Pile_2").
 *
 * Il modello è un'unica mesh: qui viene separata nelle sue parti (ogni moneta o pila è un pezzo
 * di geometria a sé) e la moneta in cima a ogni pila diventa un oggetto con cui giocare:
 *  - al passaggio del mouse si solleva appena;
 *  - al clic tintinna (varianti casuali) e ricade;
 *  - easter egg: ogni 100 clic su una moneta qualsiasi, 1 moneta d'oro vera (coinEgg.js).
 */
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { setCursor } from '../ui/cursor';
import { play } from '../audio/fateAudio';
import { countCoinClick } from './coinEgg';

const URL = '/fate/models/props/Coin_Pile_2.gltf';
const damp = THREE.MathUtils.damp;

/** Pezzi della mesh: gruppi di vertici collegati (stessa posizione = stesso vertice) */
function splitParts(geometry) {
  const pos = geometry.attributes.position;
  const n = pos.count;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const index = geometry.index ? geometry.index.array : Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < index.length; i += 3) { join(index[i], index[i + 1]); join(index[i], index[i + 2]); }
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    if (seen.has(k)) join(i, seen.get(k)); else seen.set(k, i);
  }
  const parts = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!parts.has(r)) parts.set(r, { verts: [], min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), tris: [] });
    const p = parts.get(r);
    p.verts.push(i);
    p.min.min(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
    p.max.max(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  for (let i = 0; i < index.length; i += 3) parts.get(find(index[i])).tris.push(index[i], index[i + 1], index[i + 2]);
  return [...parts.values()];
}

/** La moneta in cima a ogni pila: un pezzo sollevato dal tavolo che nessun altro copre */
function topCoins(parts) {
  const center = (p) => new THREE.Vector2((p.min.x + p.max.x) / 2, (p.min.z + p.max.z) / 2);
  return parts.filter((p) => {
    if (p.min.y < 0.005) return false;                       // appoggiata sul tavolo: non è in cima a una pila
    const c = center(p);
    return !parts.some((q) => q !== p && q.min.y > p.min.y + 0.002 && center(q).distanceTo(c) < 0.04);
  });
}

function subGeometry(geometry, tris) {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes)) g.setAttribute(name, attr);
  g.setIndex(tris);
  return g;
}

function Coin({ geometry, material, pivot, scale }) {
  const ref = useRef();
  const [hover, setHover] = useState(false);
  const bump = useRef(0);       // salto al clic, poi ricade
  const over = (e) => { e.stopPropagation(); setHover(true); setCursor('hand'); };
  const out = () => setHover(false);
  const click = (e) => {
    e.stopPropagation();
    bump.current = 1;
    try { play('coinClink', { volume: 0.9 + Math.random() * 0.2 }); } catch { /* audio non disponibile */ }
    countCoinClick();
  };
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    bump.current = Math.max(0, bump.current - dt * 3.2);
    const jump = Math.sin(bump.current * Math.PI) * 0.016;
    const lift = (hover ? 0.008 : 0) + jump;
    g.position.y = damp(g.position.y, pivot.y + lift, 14, Math.min(dt, 0.05));
    g.rotation.z = damp(g.rotation.z, hover ? 0.12 : 0, 10, Math.min(dt, 0.05));
  });
  return (
    <group ref={ref} position={[pivot.x, pivot.y, pivot.z]}>
      <mesh geometry={geometry} material={material} position={[-pivot.x, -pivot.y, -pivot.z]} castShadow receiveShadow
        onPointerOver={over} onPointerOut={out} onClick={click} />
      {/* area di clic un po' più larga della moneta (sono piccole) */}
      <mesh visible={false} position={[0, 0.004, 0]} scale={scale} onPointerOver={over} onPointerOut={out} onClick={click}>
        <cylinderGeometry args={[0.03, 0.03, 0.02, 12]} />
      </mesh>
    </group>
  );
}

export default function CoinPile({ position, rotation = [0, 0, 0], scale = 1 }) {
  const { scene } = useGLTF(URL);
  const data = useMemo(() => {
    let src = null;
    scene.traverse((o) => { if (!src && o.isMesh) src = o; });
    if (!src) return null;
    const parts = splitParts(src.geometry);
    const tops = new Set(topCoins(parts));
    const rest = parts.filter((p) => !tops.has(p)).flatMap((p) => p.tris);
    return {
      material: src.material,
      base: subGeometry(src.geometry, rest),
      coins: [...tops].map((p) => ({
        geometry: subGeometry(src.geometry, p.tris),
        pivot: new THREE.Vector3((p.min.x + p.max.x) / 2, p.min.y, (p.min.z + p.max.z) / 2),
      })),
    };
  }, [scene]);
  if (!data) return null;
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={data.base} material={data.material} castShadow receiveShadow />
      {data.coins.map((c, i) => (
        <Coin key={i} geometry={c.geometry} material={data.material} pivot={c.pivot} scale={1} />
      ))}
    </group>
  );
}

useGLTF.preload(URL);
