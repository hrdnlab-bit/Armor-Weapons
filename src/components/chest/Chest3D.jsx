/**
 * chest/Chest3D.jsx — Il forziere iniziale in 3D (modello Poly Haven "Treasure Chest", CC0).
 *
 * Il modello ha il coperchio come nodo a parte con l'origine sulla cerniera posteriore,
 * quindi si apre ruotandolo sull'asse X. Fasi (prop `phase`, il tempo riparte a ogni cambio):
 *   sealed — galleggia piano, bagliore sotto, serratura chiusa
 *   unlock — trema, il coperchio sbatte contro la serratura, la serratura si sgancia
 *   open   — il coperchio si spalanca, luce dorata dall'interno, scintille e polvere
 * La tela copre sempre tutto lo schermo: `frame` dice dove sta il forziere (vedi ChestRig.jsx).
 *   reveal — resta aperto e scende un po' per lasciare spazio alle carte
 */
import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import ChestRig from './ChestRig';

const MODEL = '/fate/models/treasure_chest/treasure_chest.gltf';
const LID_OPEN = -1.95;                 // radianti: coperchio spalancato all'indietro
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutBack = (x) => { const c = 1.4; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/* ── Scintille dorate e polvere ─────────────────────── */
function makeSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,230,160,0.9)');
  grd.addColorStop(1, 'rgba(255,200,80,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* alone morbido sul pavimento (gradiente radiale, niente bordo netto) */
function makeGlow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,190,90,0.9)');
  grd.addColorStop(0.45, 'rgba(200,120,40,0.35)');
  grd.addColorStop(1, 'rgba(120,60,20,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Particles({ start, count, kind, rig }) {
  const sprite = useMemo(makeSprite, []);
  const { geo, seeds } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const s = Array.from({ length: count }, () => ({
      a: Math.random() * Math.PI * 2,
      r: Math.random(),
      v: kind === 'spark' ? 0.55 + Math.random() * 0.9 : 0.08 + Math.random() * 0.15,
      delay: Math.random() * (kind === 'spark' ? 2.2 : 0.4),
      life: kind === 'spark' ? 1.1 + Math.random() * 1.2 : 1.6 + Math.random() * 1.2,
      sway: Math.random() * 6,
    }));
    return { geo: g, seeds: s };
  }, [count, kind]);
  const mat = useRef();
  useFrame(() => {
    if (mat.current) mat.current.size = (kind === 'spark' ? 0.05 : 0.09) * rig.current.k;   // stessa misura di prima, quale che sia la tela
    const t0 = start.current;
    const pos = geo.attributes.position.array;
    const col = geo.attributes.color.array;
    const now = performance.now() / 1000;
    const t = t0 == null ? -1 : now - t0;
    seeds.forEach((p, i) => {
      const age = t - p.delay;
      const alive = age > 0 && (kind === 'spark' ? true : age < p.life);
      const u = kind === 'spark' ? (age % p.life) / p.life : age / p.life;
      let x = 0; let y = -10; let z = 0; let fade = 0;
      if (alive) {
        if (kind === 'spark') {
          const rr = 0.05 + p.r * 0.32;
          x = Math.cos(p.a) * rr + Math.sin(now * 2 + p.sway) * 0.03;
          z = Math.sin(p.a) * rr * 0.5;
          y = 0.36 + u * p.v * 1.3;
          fade = Math.sin(Math.PI * u) * (t < 2.5 ? 1 : 0.55);
        } else {
          const rr = 0.45 + u * (0.5 + p.r * 0.6);
          x = Math.cos(p.a) * rr;
          z = Math.sin(p.a) * rr * 0.7;
          y = 0.02 + u * p.v * 2;
          fade = (1 - u) * 0.6;
        }
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const [r, g, b] = kind === 'spark' ? [1, 0.78 + p.r * 0.2, 0.35 + p.r * 0.3] : [0.55, 0.5, 0.45];
      col[i * 3] = r * fade; col[i * 3 + 1] = g * fade; col[i * 3 + 2] = b * fade;
    });
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial
        ref={mat} map={sprite} vertexColors size={kind === 'spark' ? 0.05 : 0.09} sizeAttenuation transparent
        depthWrite={false} blending={kind === 'spark' ? THREE.AdditiveBlending : THREE.NormalBlending} opacity={kind === 'spark' ? 1 : 0.5}
      />
    </points>
  );
}

/* ── Il forziere ───────────────────────────────────── */
function ChestModel({ phase, phaseStart, openStart }) {
  const { scene } = useGLTF(MODEL);
  const model = useMemo(() => {
    const s = scene.clone(true);
    s.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return s;
  }, [scene]);
  const lid = useMemo(() => model.getObjectByName('treasure_chest_lid'), [model]);
  const lock = useMemo(() => model.getObjectByName('treasure_chest_lock'), [model]);
  const lockRest = useMemo(() => lock?.position.clone(), [lock]);
  const root = useRef();
  const inner = useRef();
  const rays = useRef();
  const glowFloor = useRef();
  const glowTex = useMemo(makeGlow, []);
  /* fascio morbido: sfuma verso l'alto e ai bordi (niente sagoma netta) */
  const rayMat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { opacity: { value: 0 }, color: { value: new THREE.Color('#ffcf7a') }, time: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float opacity; uniform vec3 color; uniform float time; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float up = pow(1.0 - vUv.y, 1.6);
        float streak = 0.75 + 0.25 * sin(vUv.x * 60.0 + time * 0.8) * sin(vUv.x * 23.0 - time * 0.5);
        gl_FragColor = vec4(color, opacity * edge * up * streak);
      }`,
  }), []);

  useFrame(() => {
    const now = performance.now() / 1000;
    const t = now - phaseStart.current;
    const g = root.current;
    if (!g || !lid) return;
    let lidX = 0; let shake = 0; let lift = 0; let light = 0; let rayO = 0; let lockSwing = 0; let lockDrop = 0;
    let y = 0; let rotY = Math.sin(now * 0.6) * 0.12;
    if (phase === 'sealed') {
      y = Math.sin(now * 1.6) * 0.015;
      light = 0.25 + Math.sin(now * 2.2) * 0.1;
    } else if (phase === 'unlock') {
      const k = clamp01(t / 1.1);
      shake = (0.012 + k * 0.03) * Math.sin(now * 55) ;
      lift = Math.max(0, Math.sin(now * 23)) * 0.06 * k;     // il coperchio sbatte contro la serratura
      lidX = -lift;
      lockSwing = k > 0.8 ? easeInOut((k - 0.8) / 0.2) * 1.3 : Math.sin(now * 40) * 0.08;
      light = 0.3 + k * 0.9;
      rotY *= 1 - k;
    } else if (phase === 'open' || phase === 'reveal') {
      const to = now - openStart.current;
      const k = clamp01(to / 1.05);
      lidX = LID_OPEN * easeOutBack(k);
      lockSwing = 1.3;
      lockDrop = 1;
      light = 1.2 + clamp01(to / 0.6) * 2.4 + Math.sin(now * 9) * 0.15;
      rayO = clamp01((to - 0.15) / 0.5) * (0.85 + Math.sin(now * 3) * 0.1);
      shake = to < 0.25 ? Math.sin(now * 60) * 0.02 * (1 - to / 0.25) : 0;
      rotY = 0;
      if (phase === 'reveal') {
        const kr = easeInOut(clamp01(t / 0.9));
        y = -0.32 * kr;
        rayO *= 1 - kr * 0.45;
      }
    }
    g.position.set(shake, y, 0);
    g.rotation.set(0, rotY, shake * 3);
    lid.rotation.x = lidX;
    if (lock && lockRest) {
      lock.rotation.x = lockSwing;
      lock.position.y = lockRest.y - lockDrop * 0.01;
    }
    if (inner.current) inner.current.intensity = light;
    rayMat.uniforms.opacity.value = rayO * 0.55;
    rayMat.uniforms.time.value = now;
    if (glowFloor.current) glowFloor.current.material.opacity = Math.min(1, 0.35 + light * 0.18);
  });

  return (
    <group ref={root}>
      <primitive object={model} />
      {/* luce dorata dall'interno */}
      <pointLight ref={inner} position={[0, 0.42, 0.02]} color="#ffbe5c" distance={3} decay={1.6} intensity={0.3} />
      {/* fascio di luce che esce dalla bocca del forziere */}
      <mesh ref={rays} position={[0, 1.05, 0]} renderOrder={5} material={rayMat}>
        <cylinderGeometry args={[0.8, 0.36, 1.3, 48, 1, true]} />
      </mesh>
      {/* alone sul pavimento */}
      <mesh ref={glowFloor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[1.9, 1.9]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Scene({ phase, frame }) {
  const rig = useRef({ k: 1 });
  const phaseStart = useRef(performance.now() / 1000);
  const openStart = useRef(null);
  const last = useRef(phase);
  if (last.current !== phase) {
    last.current = phase;
    phaseStart.current = performance.now() / 1000;
    if (phase === 'open') openStart.current = phaseStart.current;
  }
  if ((phase === 'open' || phase === 'reveal') && openStart.current == null) openStart.current = performance.now() / 1000;
  const sparks = useRef(null);
  const dust = useRef(null);
  sparks.current = openStart.current;
  dust.current = openStart.current;
  return (
    <>
      <ChestRig frame={frame} look={[0, 0.38, 0]} out={rig} />
      <ambientLight intensity={0.3} color="#a08c78" />
      <hemisphereLight args={['#ffe2b8', '#2a1a10', 0.35]} />
      <spotLight position={[1.4, 2.6, 2.4]} angle={0.55} penumbra={0.9} intensity={34} decay={1.6} color="#ffd8a8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <directionalLight position={[-2, 1.5, -2]} intensity={1.1} color="#7a8ac0" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6, 6]} />
        <shadowMaterial opacity={0.5} />
      </mesh>
      <Suspense fallback={null}>
        <ChestModel phase={phase} phaseStart={phaseStart} openStart={openStart} />
      </Suspense>
      <Particles start={sparks} count={140} kind="spark" rig={rig} />
      <Particles start={dust} count={60} kind="dust" rig={rig} />
    </>
  );
}

export default function Chest3D({ phase, style, frame }) {
  return (
    <Canvas
      shadows="percentage" dpr={[1, 2]}
      camera={{ position: [0, 1.05, 2.25], fov: 34, near: 0.05, far: 30 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
      style={{ position: 'absolute', inset: 0, ...style }}
    >
      <Scene phase={phase} frame={frame} />
    </Canvas>
  );
}

useGLTF.preload(MODEL);
