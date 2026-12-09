/**
 * fate/scene/Flame.jsx — Fiamma vera per candele e lanterne.
 *
 *  - lingua di fuoco disegnata da uno shader (sempre rivolta alla camera): base blu,
 *    nucleo quasi bianco, bordo arancio, che ondeggia e si allunga in modo irregolare;
 *  - alone morbido attorno (finto bloom, solo sulla fiamma);
 *  - luce puntiforme calda con decadimento fisico, che tremola insieme alla fiamma
 *    e, se richiesto, proietta ombre (per la lanterna principale).
 * Il tremolio è la somma di onde a frequenze diverse: naturale, mai ripetitivo a vista.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const flameVert = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const flameFrag = /* glsl */`
  uniform float uTime;
  uniform float uSeed;
  uniform float uFlick;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    vec2 p = vUv - vec2(0.5, 0.0);
    float t = uTime + uSeed * 17.0;
    float y = vUv.y;
    /* la punta ondeggia di lato, di più in alto */
    float sway = (noise(t * 2.1) - 0.5) * 0.16 + (noise(t * 5.3) - 0.5) * 0.06;
    p.x -= sway * y * y;
    /* sagoma a goccia: larga in basso, affusolata in punta */
    float h = 0.82 + uFlick * 0.18;
    float w = 0.34 * pow(max(0.0, 1.0 - y / h), 0.85) * smoothstep(-0.02, 0.2, y);
    float d = abs(p.x) / max(w, 1e-3);
    float shape = 1.0 - smoothstep(0.55, 1.0, d);
    shape *= 1.0 - smoothstep(h * 0.7, h, y);
    if (shape <= 0.001) discard;
    /* colori: blu alla base, nucleo bianco-giallo, bordo arancio */
    float core = (1.0 - smoothstep(0.0, 0.55, d)) * smoothstep(0.05, 0.22, y) * (1.0 - smoothstep(0.3, 0.62, y / h));
    vec3 col = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.78, 0.38), smoothstep(0.1, 0.5, 1.0 - d));
    col = mix(col, vec3(1.0, 0.96, 0.85), core);
    float blue = (1.0 - smoothstep(0.03, 0.16, y)) * (1.0 - smoothstep(0.2, 0.9, d));
    col = mix(col, vec3(0.25, 0.45, 1.0), blue * 0.7);
    float a = shape * (0.75 + core * 0.25) * (1.0 - blue * 0.45);
    gl_FragColor = vec4(col * (1.6 + core * 1.4), a);
  }
`;

const haloFrag = /* glsl */`
  uniform float uFlick;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float g = pow(max(0.0, 1.0 - r), 2.6);
    gl_FragColor = vec4(uColor * g * (0.55 + uFlick * 0.3), 1.0);
  }
`;

const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const haloPlane = new THREE.PlaneGeometry(1, 1);
const _q = new THREE.Quaternion();

/**
 * @param {object} p
 * @param {number[]} p.position base della fiamma (sullo stoppino)
 * @param {number} p.height     altezza della fiamma in unità di scena
 * @param {number} p.intensity  intensità della luce (candela)
 * @param {boolean} p.shadows   la luce proietta ombre
 */
export default function Flame({
  position, height = 0.12, intensity = 2, distance = 6, decay = 2, seed = 1, shadows = false,
  color = '#ffa552', halo = 0.5, lightOffset = 0.5, shadowSize = 512,
}) {
  const light = useRef();
  const flame = useRef();
  const haloRef = useRef();
  const mats = useMemo(() => ({
    flame: new THREE.ShaderMaterial({
      vertexShader: flameVert,
      fragmentShader: flameFrag,
      uniforms: { uTime: { value: 0 }, uSeed: { value: seed }, uFlick: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    halo: new THREE.ShaderMaterial({
      vertexShader: flameVert,
      fragmentShader: haloFrag,
      uniforms: { uFlick: { value: 1 }, uColor: { value: new THREE.Color('#ff9a48') } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  }), [seed]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime + seed * 3.7;
    /* tremolio: onde lente + guizzi rapidi, mai sotto l'80% */
    const f = 0.88 + Math.sin(t * 7.3) * 0.045 + Math.sin(t * 13.1 + 1.3) * 0.03
      + Math.sin(t * 2.1) * 0.035 + Math.sin(t * 23.7) * 0.015;
    mats.flame.uniforms.uTime.value = t;
    mats.flame.uniforms.uFlick.value = f;
    mats.halo.uniforms.uFlick.value = f;
    if (light.current) light.current.intensity = intensity * f;
    /* la fiamma guarda sempre la camera, ma resta dritta (ruota solo attorno all'asse verticale) */
    if (flame.current) {
      const p = flame.current.getWorldPosition(new THREE.Vector3());
      flame.current.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
      flame.current.scale.set(height * 0.55, height * (0.92 + f * 0.1), 1);
    }
    if (haloRef.current) {
      haloRef.current.quaternion.copy(camera.getWorldQuaternion(_q));
      haloRef.current.scale.setScalar(height * 3.2 * halo * (0.95 + f * 0.08));
    }
  });

  return (
    <group position={position}>
      <pointLight
        ref={light}
        position={[0, height * lightOffset, 0]}
        color={color}
        intensity={intensity}
        distance={distance}
        decay={decay}
        castShadow={shadows}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0015}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-near={0.05}
        shadow-camera-far={distance}
      />
      <mesh ref={flame} geometry={plane} material={mats.flame} renderOrder={40} />
      {halo > 0 && <mesh ref={haloRef} geometry={haloPlane} material={mats.halo} position={[0, height * 0.4, 0]} renderOrder={39} />}
    </group>
  );
}
