/**
 * fate/scene/Environment.jsx — Ambiente della partita: tenda, tavolo, candele, lanterne,
 * luci calde con ombre, e l'AVVERSARIO seduto di fronte (non un mazziere).
 *
 * L'avversario è costruito dai suoi slot cosmetici (logic/players.js): elmo, armatura,
 * spallacci, mantello, guanti, stendardo. Oggi sono forme procedurali; quando ci saranno
 * i modelli (GLB) basterà sostituire il pezzo di ogni slot.
 * Texture CC0 opzionali da public/fate/textures (vedi docs/ASSET-FATE.md).
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, Environment as DreiEnvironment } from '@react-three/drei';
import * as THREE from 'three';
import { feltTexture, woodTexture, tentTexture } from './cardTextures';
import { cosmetic } from '../logic/players';
import { WORLD_SCALE } from './OpponentModel';
import RealFlame from './Flame';
import WindowLight from './WindowLight';
import CoinPile from './CoinPile';

const damp = THREE.MathUtils.damp;
/* proporzioni vicine al panno ricamato (16:9, deformazione < 5%) */
export const TABLE_W = 9.6;
export const TABLE_D = 5.6;
/** Pavimento: il tavolo è alto 75 cm in scala reale (WORLD_SCALE unità per metro) */
export const FLOOR_Y = -0.75 * WORLD_SCALE;

/**
 * Carica una texture opzionale da public/; se manca resta quella procedurale.
 * `color` = true per le immagini di colore (sRGB); false per normal/roughness (dati lineari).
 */
function useOptionalTexture(url, fallback, repeat = [1, 1], color = true, clamp = false) {
  const [tex, setTex] = useState(fallback);
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    fetch(url, { method: 'HEAD' }).then((r) => {
      if (!alive || !r.ok || !(r.headers.get('content-type') ?? '').startsWith('image')) return;
      new THREE.TextureLoader().load(url, (t) => {
        if (!alive) return;
        t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.repeat.set(repeat[0], repeat[1]);
        t.anisotropy = 8;
        setTex(t);
      });
    }).catch(() => {});
    return () => { alive = false; };
  }, [url, repeat[0], repeat[1], color, clamp]); // eslint-disable-line react-hooks/exhaustive-deps
  return tex;
}

/** Mappe di rilievo e ruvidità (Poly Haven) di una superficie: { normalMap, roughnessMap } */
function useSurfaceMaps(name, repeat) {
  const normalMap = useOptionalTexture(`/fate/textures/${name}_nor.jpg`, null, repeat, false);
  const roughnessMap = useOptionalTexture(`/fate/textures/${name}_rough.jpg`, null, repeat, false);
  return useMemo(() => {
    const m = {};
    if (normalMap) m.normalMap = normalMap;
    if (roughnessMap) m.roughnessMap = roughnessMap;
    return m;
  }, [normalMap, roughnessMap]);
}

/**
 * Riflessi caldi da fuoco (HDRI "fireplace" di Poly Haven, CC0) solo come luce ambientale:
 * non si vede come sfondo. Se il file manca non succede nulla.
 */
export function RoomReflections({ intensity = 0.35 }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch('/fate/textures/fireplace_1k.hdr', { method: 'HEAD' })
      .then((r) => { if (alive && r.ok && !(r.headers.get('content-type') ?? '').startsWith('text/html')) setOk(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!ok) return null;
  return (
    <Suspense fallback={null}>
      <DreiEnvironment files="/fate/textures/fireplace_1k.hdr" environmentIntensity={intensity} />
    </Suspense>
  );
}

function Flame({ position, intensity = 3, distance = 7, size = 0.06, seed = 1 }) {
  /* candela: fiamma vera (shader) alta come una fiamma di 3-4 cm in scala */
  return <RealFlame position={position} height={size * 3.4} intensity={intensity * 1.6} distance={distance} decay={2} seed={seed} halo={0.45} />;
}

export function Candle({ position, seed }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 0.44, 16]} />
        <meshStandardMaterial color="#e8dcc0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.16, 0.18, 0.04, 20]} />
        <meshStandardMaterial color="#6a4a20" metalness={0.6} roughness={0.4} />
      </mesh>
      <Flame position={[0, 0.5, 0]} intensity={1.6} distance={4.5} size={0.035} seed={seed} />
    </group>
  );
}

export function Room() {
  const tent = useOptionalTexture('/fate/textures/tent_diff.jpg', useMemo(() => tentTexture(), []), [6, 2]);
  const floor = useOptionalTexture('/fate/textures/floor_diff.jpg', null, [6, 6]);
  const tentMaps = useSurfaceMaps('tent', [6, 2]);
  const floorMaps = useSurfaceMaps('floor', [6, 6]);
  const wood = useMemo(() => woodTexture(), []);
  return (
    <group>
      <mesh position={[0, 4, -1]}>
        <cylinderGeometry args={[11, 11, 12, 48, 1, true]} />
        <meshStandardMaterial map={tent} {...(tent?.image?.width >= 1000 ? tentMaps : {})} side={THREE.BackSide} roughness={1} color="#3a2c28" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <circleGeometry args={[11, 48]} />
        <meshStandardMaterial map={floor} {...(floor ? floorMaps : {})} color={floor ? '#3e342c' : '#1a120c'} roughness={1} />
      </mesh>
      <WindowLight />
      <mesh position={[-5.5, -1.2, -5]} castShadow>
        <boxGeometry args={[1.6, 2, 1.2]} />
        <meshStandardMaterial map={wood} roughness={0.9} color="#6a5a4a" />
      </mesh>
      {/* (08/12) tolto il parallelepipedo di legno segnaposto accanto alla botte: non era un modello vero */}
    </group>
  );
}

export function Table() {
  const felt = useOptionalTexture('/fate/textures/felt_diff.jpg', useMemo(() => feltTexture(), []), [3, 2]);
  /* panno ricamato su tutto il piano (generato da Manuel), con la grana del tessuto come rilievo */
  const mat = useOptionalTexture('/fate/textures/table_mat.jpg', null, [1, 1], true, true);
  const matNormal = useOptionalTexture('/fate/textures/table_detail_nor.jpg', null, [7, 4], false);
  const wood = useOptionalTexture('/fate/textures/wood_diff.jpg', useMemo(() => woodTexture(), []), [4, 1]);
  const feltMaps = useSurfaceMaps('felt', [3, 2]);
  const woodMaps = useSurfaceMaps('wood', [4, 1]);
  const realFelt = felt?.image?.width >= 1000;
  const realWood = wood?.image?.width >= 1000;
  const rim = (key, args, position) => (
    <mesh key={key} castShadow receiveShadow position={position}>
      <boxGeometry args={args} />
      <meshStandardMaterial map={wood} {...(realWood ? woodMaps : {})} color={realWood ? '#9a7458' : '#ffffff'} roughness={0.7} />
    </mesh>
  );
  return (
    <group>
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <boxGeometry args={[TABLE_W, 0.2, TABLE_D]} />
        {mat ? (
          <meshStandardMaterial map={mat} normalMap={matNormal ?? undefined} normalScale={[0.55, 0.55]} color="#c8c0b8" roughness={0.97} />
        ) : (
          <meshStandardMaterial map={felt} {...(realFelt ? feltMaps : {})} normalScale={[0.6, 0.6]} color={realFelt ? '#4a3038' : '#ffffff'} roughness={0.95} />
        )}
      </mesh>
      {rim('f', [TABLE_W + 0.6, 0.3, 0.3], [0, -0.05, TABLE_D / 2 + 0.15])}
      {rim('b', [TABLE_W + 0.6, 0.3, 0.3], [0, -0.05, -TABLE_D / 2 - 0.15])}
      {rim('r', [0.3, 0.3, TABLE_D], [TABLE_W / 2 + 0.15, -0.05, 0])}
      {rim('l', [0.3, 0.3, TABLE_D], [-TABLE_W / 2 - 0.15, -0.05, 0])}
      {rim('base', [TABLE_W - 0.4, -FLOOR_Y - 0.2, TABLE_D - 0.4], [0, (FLOOR_Y - 0.2) / 2, 0])}
    </group>
  );
}

/* ═══════ Oggetti di scena CC0 (Poly Haven e Quaternius, public/fate/models) ═══════ */
const MODEL = (name) => (name.startsWith('kit/') ? `/fate/models/props/${name.slice(4)}.gltf` : `/fate/models/${name}/${name}.gltf`);

/** Modello in scala reale: 1 metro = WORLD_SCALE unità, come l'avversario */
function Model({ name, position, rotation = [0, 0, 0], scale = WORLD_SCALE }) {
  const { scene } = useGLTF(MODEL(name));
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return c;
  }, [scene]);
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />;
}

/**
 * Lanterna accesa (Poly Haven "wooden_lantern_01"): sullo stoppino della candela che sta
 * dentro, la fiamma vera. La luce esce dai vetri, tremola e fa
 * ombre vere (i montanti di legno proiettano le loro strisce sul tavolo).
 */
function OilLantern({ position, rotation }) {
  const S = WORLD_SCALE;
  const { scene } = useGLTF(MODEL('wooden_lantern_01'));
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if (!o.isMesh) return;
      const glass = o.material?.name?.includes('glass');
      if (glass) {
        /* vetro sottile e un po' affumicato: lascia passare la luce, niente ombra */
        o.material = o.material.clone();
        o.material.opacity = 0.22;
        o.material.transparent = true;
        o.material.depthWrite = false;
        o.material.emissive = new THREE.Color('#ff9040');
        o.material.emissiveIntensity = 0.06;
        o.castShadow = false;
      } else {
        o.castShadow = true;
      }
      o.receiveShadow = true;
    });
    return c;
  }, [scene]);
  const wick = (0.013 + 0.199) * S;   // cima della candela dentro la lanterna (stoppino)
  return (
    <group position={position} rotation={rotation}>
      <primitive object={obj} position={[0, 0.013 * S, 0]} scale={S} />
      <RealFlame position={[0, wick, 0]} height={0.042 * S} intensity={48} distance={16} decay={2} seed={4} shadows shadowSize={1024} halo={0.5} lightOffset={0.45} />
    </group>
  );
}

/**
 * Arredo, tutto in scala reale rispetto all'avversario: sul tavolo solo oggetti
 * pertinenti a una partita a carte al lume di candela (candele, calice, monete della
 * posta, libri delle regole, pergamena, borsa); sul pavimento forziere e botte.
 * Le posizioni stanno ai margini, lontano da mani, mazzi e Cavalieri.
 */
export function Props() {
  const S = WORLD_SCALE;
  return (
    <>
      {/* candele: un candeliere vicino all'avversario e una candela dal tuo lato */}
      <Suspense fallback={<Candle position={[-4.1, 0, -2.2]} seed={3} />}>
        <Model name="kit/CandleStick" position={[-4.0, 0, -2.15]} rotation={[0, 0.6, 0]} />
        <Flame position={[-4.0 + 0.06 * S, 0.15 * S, -2.15]} intensity={1.5} distance={5} size={0.03} seed={3} />
      </Suspense>
      <Suspense fallback={<Candle position={[4.25, 0, 2.2]} seed={5} />}>
        <Model name="kit/Candle_2" position={[4.25, 0, 2.15]} />
        <Flame position={[4.25, 0.26 * S, 2.15]} intensity={1.6} distance={4.5} size={0.03} seed={5} />
      </Suspense>
      <Suspense fallback={<Candle position={[4.1, 0, -2.2]} seed={4} />}>
        <OilLantern position={[4.45, 0, -2.4]} rotation={[0, -0.4, 0]} />
      </Suspense>
      <Suspense fallback={null}>
        {/* calice dell'avversario, la posta in monete, libri e pergamena, borsa */}
        <Model name="kit/Chalice" position={[3.0, 0, -2.6]} rotation={[0, 0.4, 0]} scale={S * 1.8} />
        <CoinPile position={[3.95, 0, 0.55]} rotation={[0, 1.2, 0]} scale={S} />
        <Model name="kit/Book_Stack_1" position={[-4.1, 0, 2.05]} rotation={[0, -0.35, 0]} />
        <Model name="kit/Scroll_1" position={[-4.15, 0, 0.35]} rotation={[0, 1.4, 0]} />
        <Model name="kit/Pouch_Large" position={[-3.0, 0, -2.4]} rotation={[0, -0.5, 0]} />
        <Model name="treasure_chest" position={[-6.2, FLOOR_Y + 0.17 * S, -3.9]} rotation={[0, 0.6, 0]} />
        <Model name="wine_barrel_01" position={[6.4, FLOOR_Y, -3.6]} />
      </Suspense>
    </>
  );
}

/* ═══════ Avversario ═══════ */
const mat = (color, metal = 0.7, rough = 0.4) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });

/**
 * L'avversario seduto al tavolo, vestito con i suoi slot cosmetici.
 * @param {object} p
 * @param {object} p.avatar   slot cosmetici (logic/players.js)
 * @param {number[]} p.lookAt punto del tavolo che sta guardando
 * @param {'idle'|'think'|'hit'|'win'|'lose'} p.mood
 */
export function Opponent({ avatar, lookAt = [0, 0, 0], mood = 'idle' }) {
  const root = useRef();
  const head = useRef();
  const eyes = useRef();
  const parts = useMemo(() => ({
    helm: cosmetic(avatar, 'elmo'),
    armor: cosmetic(avatar, 'armatura'),
    pauldrons: cosmetic(avatar, 'spallacci'),
    cloak: cosmetic(avatar, 'mantello'),
    gloves: cosmetic(avatar, 'guanti'),
    banner: cosmetic(avatar, 'stendardo'),
  }), [avatar]);
  const m = useMemo(() => ({
    helm: mat(parts.helm.color, 0.75, 0.35),
    armor: mat(parts.armor.color, 0.75, 0.38),
    pauldrons: mat(parts.pauldrons.color, 0.8, 0.32),
    cloak: mat(parts.cloak.color, 0, 0.95),
    gloves: mat(parts.gloves.color, 0.7, 0.4),
    gold: mat('#b08a3a', 0.8, 0.3),
    banner: parts.banner.color ? mat(parts.banner.color, 0, 0.9) : null,
  }), [parts]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (root.current) {
      const shake = mood === 'hit' ? Math.sin(t * 40) * 0.03 : 0;
      root.current.position.y = Math.sin(t * 1.1) * 0.025 + (mood === 'lose' ? -0.25 : 0);
      root.current.position.x = shake;
      root.current.rotation.x = damp(root.current.rotation.x, mood === 'lose' ? 0.2 : mood === 'think' ? 0.06 : 0, 3, dt);
    }
    if (head.current) {
      const yaw = THREE.MathUtils.clamp(lookAt[0] * 0.12, -0.35, 0.35) + (mood === 'think' ? Math.sin(t * 0.8) * 0.12 : 0);
      const pitch = THREE.MathUtils.clamp(0.25 + (lookAt[2] + 3) * 0.03, 0.1, 0.45);
      head.current.rotation.y = damp(head.current.rotation.y, yaw, 2.5, dt);
      head.current.rotation.x = damp(head.current.rotation.x, pitch, 2.5, dt);
    }
    if (eyes.current) eyes.current.children.forEach((e) => { e.material.color.set(mood === 'win' ? '#ff5040' : '#ffb060'); });
  });

  return (
    <group position={[0, -0.95, -4.4]} scale={0.85}>
      <group ref={root}>
        {/* mantello e busto */}
        <mesh position={[0, 1.2, -0.1]} material={m.cloak} castShadow>
          <cylinderGeometry args={[1.0, 1.35, 2.7, 24]} />
        </mesh>
        <mesh position={[0, 2.05, 0.08]} material={m.armor} castShadow>
          <cylinderGeometry args={[0.85, 0.95, 1.1, 24]} />
        </mesh>
        {/* spallacci */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.95, 2.45, 0.05]}>
            <mesh material={m.pauldrons} castShadow>
              <sphereGeometry args={[0.42, 20, 16]} />
            </mesh>
            {parts.pauldrons.spikes && [0, 1, 2].map((i) => (
              <mesh key={i} position={[s * 0.15, 0.32, -0.15 + i * 0.15]} material={m.gold}>
                <coneGeometry args={[0.06, 0.25, 8]} />
              </mesh>
            ))}
          </group>
        ))}
        {/* braccia e guanti appoggiati al tavolo */}
        {[-1, 1].map((s) => (
          <group key={`a${s}`}>
            <mesh position={[s * 1.05, 1.7, 0.6]} rotation={[0.9, 0, s * 0.15]} material={m.armor} castShadow>
              <cylinderGeometry args={[0.2, 0.22, 1.3, 14]} />
            </mesh>
            <mesh position={[s * 0.75, 0.18, 1.35]} material={m.gloves} castShadow>
              <boxGeometry args={[0.34, 0.18, 0.46]} />
            </mesh>
          </group>
        ))}
        {/* testa ed elmo */}
        <group ref={head} position={[0, 2.95, 0.1]}>
          <mesh material={m.helm} castShadow>
            <sphereGeometry args={[0.48, 24, 20]} />
          </mesh>
          <mesh position={[0, 0.05, 0.36]} material={m.helm}>
            <boxGeometry args={[0.62, 0.62, 0.3]} />
          </mesh>
          <mesh position={[0, 0.1, 0.52]}>
            <boxGeometry args={[0.5, 0.06, 0.02]} />
            <meshBasicMaterial color="#000" />
          </mesh>
          <group ref={eyes}>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.12, 0.1, 0.5]}>
                <sphereGeometry args={[0.025, 8, 8]} />
                <meshBasicMaterial color="#ffb060" />
              </mesh>
            ))}
          </group>
          {parts.helm.crest === 'horns' && [-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.45, 0.35, 0]} rotation={[0, 0, -s * 0.7]} material={m.gold}>
              <coneGeometry args={[0.09, 0.5, 10]} />
            </mesh>
          ))}
          {parts.helm.crest === 'plume' && (
            <mesh position={[0, 0.55, -0.1]} rotation={[0.4, 0, 0]} material={m.cloak}>
              <boxGeometry args={[0.08, 0.5, 0.6]} />
            </mesh>
          )}
          {!parts.helm.crest && (
            <mesh position={[0, 0.5, 0]} material={m.gold}>
              <coneGeometry args={[0.12, 0.35, 12]} />
            </mesh>
          )}
        </group>
        {/* stendardo dietro le spalle */}
        {m.banner && (
          <group position={[1.6, 2.6, -0.6]}>
            <mesh material={m.gold}>
              <cylinderGeometry args={[0.03, 0.03, 4.2, 8]} />
            </mesh>
            <mesh position={[-0.45, 1.3, 0]} material={m.banner}>
              <boxGeometry args={[0.9, 1.4, 0.02]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
