/**
 * fate/scene/WindowLight.jsx — Finestra a sinistra, tagliata dal bordo dell'inquadratura.
 *
 *  - muro di pietra scura con una finestra a croce: vetri appena illuminati dalla luna;
 *  - luce fredda (faretto con ombre morbide; la croce della finestra arriva sul tavolo come penombra sfocata, da una texture proiettata);
 *  - raggio volumetrico finto: un tronco di piramide con uno shader additivo che sfuma
 *    ai bordi e lungo la lunghezza, con lievi striature che si muovono;
 *  - pulviscolo: punti minuscoli che fluttuano lentamente e brillano solo dentro il raggio.
 * Tutto calcolato in GPU: un solo draw call per raggio e uno per la polvere.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* posizione e direzione della luce (unità di scena) */
export const WINDOW = {
  center: [-7.9, 1.75, -4.2],
  size: [2.1, 2.9],
  dir: [4.7, -2.2, 4.4],      // in diagonale, dall'alto, sul lato sinistro del tavolo
  length: 10,
  spread: 1.55,               // il fascio si allarga di poco lungo la strada
};

const beamVert = /* glsl */`
  uniform float uSpread;
  attribute float aLat;
  varying vec2 vLz;
  varying float vFace;
  void main() {
    vec3 p = position;
    float s = mix(1.0, uSpread, p.z);
    p.xy *= s;
    vLz = vec2(aLat, p.z);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    /* i piani visti di taglio spariscono: niente linee nette */
    vec3 n = normalize(normalMatrix * normal);
    vFace = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;
const beamFrag = /* glsl */`
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vLz;
  varying float vFace;
  void main() {
    float lat = vLz.x;            // -0.5..0.5 di traverso al fascio
    float z = vLz.y;              // 0 alla finestra, 1 in fondo
    float edge = 1.0 - smoothstep(0.05, 0.5, abs(lat));
    float along = smoothstep(0.0, 0.08, z) * pow(max(0.0, 1.0 - z), 1.5);
    /* striature lente, come aria che si muove nel fascio */
    float streak = 0.8 + 0.2 * sin(lat * 21.0 + uTime * 0.25) * sin(lat * 13.0 - uTime * 0.17 + z * 5.0);
    float a = edge * along * streak * uStrength * smoothstep(0.05, 0.6, vFace);
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`;

const dustVert = /* glsl */`
  uniform float uTime;
  uniform float uSpread;
  uniform float uPx;
  attribute vec4 aSeed;
  varying float vA;
  void main() {
    /* posizione nel fascio (coordinate locali 0..1), con deriva lenta e ondeggio */
    vec3 l = aSeed.xyz;
    float t = uTime * (0.012 + aSeed.w * 0.02);
    l.z = fract(l.z + t);
    l.x += sin(uTime * 0.21 + aSeed.w * 40.0) * 0.06;
    l.y += cos(uTime * 0.17 + aSeed.x * 30.0) * 0.06 - fract(t * 0.5) * 0.04;
    vec3 p = vec3((l.x - 0.5), (l.y - 0.5), l.z);
    float s = mix(1.0, uSpread, p.z);
    vec3 world = vec3(p.xy * s, p.z);
    vec4 mv = modelViewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    /* brilla solo dentro il fascio, e scintilla piano */
    float inside = (1.0 - smoothstep(0.25, 0.48, abs(p.x))) * (1.0 - smoothstep(0.25, 0.48, abs(p.y)));
    float along = smoothstep(0.12, 0.4, p.z) * (1.0 - smoothstep(0.7, 0.97, p.z));
    float tw = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (0.7 + aSeed.w * 1.6) + aSeed.y * 50.0), 3.0);
    vA = inside * along * tw * 0.7;
    gl_PointSize = uPx * (0.6 + aSeed.w * 0.9) / -mv.z;
  }
`;
const dustFrag = /* glsl */`
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.2, 1.0, r)) * vA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`;

const DUST = 320;

export default function WindowLight() {
  const beam = useRef();
  const spot = useRef();
  const target = useMemo(() => new THREE.Object3D(), []);
  const rimTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 2.0, -3.2); return o; }, []);
  const moonRim = useRef();
  const W = WINDOW;
  const dir = useMemo(() => new THREE.Vector3(...W.dir).normalize(), [W.dir]);
  /* orientamento del fascio: asse z locale lungo la direzione della luce */
  const quat = useMemo(() => {
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), dir.clone().negate(), new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }, [dir]);

  /* fascio: 4 piani incrociati lungo l'asse, ognuno sfumato di traverso */
  const beamGeo = useMemo(() => {
    const pos = [];
    const nor = [];
    const lat = [];
    const idx = [];
    const SEG = 10;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const base = pos.length / 3;
      for (let i = 0; i <= SEG; i++) {
        const z = i / SEG;
        for (const l of [-0.5, 0.5]) {
          pos.push(dx * l, dy * l, z);
          nor.push(-dy, dx, 0);
          lat.push(l);
        }
      }
      for (let i = 0; i < SEG; i++) {
        const v = base + i * 2;
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aLat', new THREE.Float32BufferAttribute(lat, 1));
    g.setIndex(idx);
    return g;
  }, []);
  const mats = useMemo(() => ({
    beam: new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uTime: { value: 0 }, uSpread: { value: W.spread }, uColor: { value: new THREE.Color('#9fb8e8') }, uStrength: { value: 0.17 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    }),
    dust: new THREE.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      uniforms: { uTime: { value: 0 }, uSpread: { value: W.spread }, uPx: { value: 60 }, uColor: { value: new THREE.Color('#dfe8ff') } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }),
  }), [W.spread]);
  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(DUST * 4);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < DUST * 4; i++) seed[i] = rnd();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.5), 20);
    return g;
  }, []);

  useEffect(() => {
    const t = new THREE.Vector3(...W.center).addScaledVector(dir, 7);
    target.position.copy(t);
    target.updateMatrixWorld();
    if (spot.current) spot.current.target = target;
    rimTarget.updateMatrixWorld();
    if (moonRim.current) moonRim.current.target = rimTarget;
  }, [target, rimTarget, dir, W.center]);

  useFrame(({ clock, size }) => {
    const t = clock.elapsedTime;
    mats.beam.uniforms.uTime.value = t;
    mats.dust.uniforms.uTime.value = t;
    mats.dust.uniforms.uPx.value = size.height * 0.034;
  });

  /* "gobo" della finestra: il tavolo è a un paio di metri, quindi la croce arriva come
     penombra larga e chiara, non come ombra netta. La sagoma la proietta la luce stessa
     (spotLight.map) con una texture sfocata; il telaio non getta ombre dure. */
  const gobo = useMemo(() => {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
    x.filter = 'blur(14px)';
    x.fillStyle = '#fff';
    const pw = S * 0.62; const ph = S * 0.8;
    x.fillRect((S - pw) / 2, (S - ph) / 2, pw, ph);           // vano della finestra
    x.filter = 'blur(18px)';
    x.fillStyle = 'rgba(0,0,0,0.38)';                          // croce: appena più scura
    x.fillRect(S / 2 - S * 0.03, (S - ph) / 2, S * 0.06, ph);
    x.fillRect((S - pw) / 2, S * 0.44 - S * 0.03, pw, S * 0.06);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => gobo.dispose(), [gobo]);

  const [cx, cy, cz] = W.center;
  const [ww, wh] = W.size;
  const frame = (args, pos) => (
    <mesh position={pos}>
      <boxGeometry args={args} />
      <meshStandardMaterial color="#1e1610" roughness={0.9} />
    </mesh>
  );
  return (
    <group>
      {/* muro di pietra scura e finestra (il muro guarda verso il tavolo) */}
      <group position={[cx, cy, cz]} rotation={[0, Math.PI / 2 - 0.42, 0]}>
        <mesh position={[0, 0, -0.18]} receiveShadow>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial color="#17120f" roughness={1} />
        </mesh>
        {/* vetri: cielo notturno appena luminoso */}
        <mesh position={[0, 0, -0.14]}>
          <planeGeometry args={[ww, wh]} />
          <meshBasicMaterial color="#141c2a" toneMapped={false} />
        </mesh>
        {frame([ww + 0.3, 0.16, 0.3], [0, wh / 2, 0])}
        {frame([ww + 0.3, 0.2, 0.34], [0, -wh / 2, 0])}
        {frame([0.16, wh, 0.3], [ww / 2, 0, 0])}
        {frame([0.16, wh, 0.3], [-ww / 2, 0, 0])}
        {frame([0.08, wh, 0.12], [0, 0, -0.1])}
        {frame([ww, 0.08, 0.12], [0, wh * 0.12, -0.1])}
      </group>
      {/* luce della luna: fredda, con ombre */}
      <spotLight
        ref={spot}
        position={new THREE.Vector3(cx, cy, cz).addScaledVector(dir, -1.2).toArray()}
        angle={0.3}
        penumbra={0.65}
        intensity={190}
        distance={24}
        decay={1.6}
        color="#9cb6ee"
        map={gobo}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-radius={8}
        shadow-blurSamples={16}
      />
      {/* la stessa luna sfiora l'avversario dal suo lato destro: luce fredda di taglio */}
      <spotLight
        ref={moonRim}
        position={new THREE.Vector3(cx, cy, cz).addScaledVector(dir, -1.2).toArray()}
        angle={0.32}
        penumbra={0.9}
        intensity={110}
        distance={22}
        decay={1.6}
        color="#a8bff0"
      />
      <primitive object={rimTarget} />
      <primitive object={target} />
      {/* raggio volumetrico e pulviscolo */}
      <group position={[cx, cy, cz]} quaternion={quat} scale={[ww * 0.9, wh * 0.8, W.length]}>
        <mesh ref={beam} geometry={beamGeo} material={mats.beam} renderOrder={20} />
        <points geometry={dustGeo} material={mats.dust} renderOrder={21} frustumCulled={false} />
      </group>
    </group>
  );
}
