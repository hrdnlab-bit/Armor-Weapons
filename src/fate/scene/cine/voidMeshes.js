/**
 * fate/scene/cine/voidMeshes.js — Oggetti 3D di Sottrai: il buco nero e la carta che ci finisce dentro.
 *
 *  blackHole  disco rivolto alla camera: centro nero pieno, anello di luce sottile, materia che gira
 *  voidCard   una carta che si può tirare verso un punto: i lembi più vicini partono per primi, si
 *             allungano e si avvitano, mentre i bordi bruciano di viola
 */
import * as THREE from 'three';
import { PC_W, PC_H } from '../PlayCard';

const NOISE = /* glsl */`
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

export function blackHole({ color = '#b07cff', hot = '#f2e4ff', radius = 1.2 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uFeed: { value: 0 }, uC: { value: new THREE.Color(color) }, uHot: { value: new THREE.Color(hot) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uA, uFeed; uniform vec3 uC, uHot; varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * 2.0; float r = length(d); if (r > 1.0) discard;
        /* materia in rotazione: più veloce vicino al centro; due fasi sfumate così il disegno non si stira mai */
        float disk = 0.0;
        for (int i = 0; i < 2; i++) {
          float ph = fract(uTime * 0.45 + float(i) * 0.5);
          float tw = (ph * 2.6 + 1.2) / (0.16 + r);
          vec2 q = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * d;
          float n = fbm(q * 4.2 + float(i) * 9.7);
          disk += smoothstep(0.38, 0.78, n) * (1.0 - abs(ph * 2.0 - 1.0));
        }
        float fall = smoothstep(0.30, 0.40, r) * pow(1.0 - smoothstep(0.34, 1.0, r), 1.7);
        float ring = exp(-pow(abs(r - 0.335) * 46.0, 2.0)) * (1.1 + uFeed * 0.6);
        float halo = exp(-max(r - 0.33, 0.0) * 9.0) * step(0.33, r) * 0.45;
        vec3 col = uC * (disk * fall * 1.7 + halo) + uHot * (ring + disk * fall * smoothstep(0.62, 0.36, r) * (0.7 + uFeed * 0.5));
        /* il nero copre davvero ciò che c'è dietro, con un'ombra morbida tutt'intorno */
        float hole = 1.0 - smoothstep(0.29, 0.335, r);
        float shade = pow(1.0 - smoothstep(0.3, 1.0, r), 1.4) * 0.62;
        float a = max(hole, shade);
        gl_FragColor = vec4(col * uA, a * uA);
      }`,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 43;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

export function voidCard({ front, back, color = '#b07cff' } = {}) {
  const geo = new THREE.PlaneGeometry(PC_W, PC_H, 18, 26);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uFront: { value: front }, uBack: { value: back }, uC: { value: new THREE.Color(color) },
      uHole: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, 0, 1) },
      uPull: { value: 0 }, uBurn: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uSeed: { value: Math.random() * 50 },
    },
    vertexShader: /* glsl */`
      uniform vec3 uHole, uAxis; uniform float uPull; varying vec2 vUv; varying float vK;
      vec3 rot(vec3 v, vec3 a, float g) { return v * cos(g) + cross(a, v) * sin(g) + a * dot(a, v) * (1.0 - cos(g)); }
      void main() {
        vUv = uv;
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 toHole = uHole - c; float len = max(length(toHole), 0.001);
        float lead = dot(w - c, toHole / len) * 0.9;               // il lembo verso il buco parte prima
        float k = clamp(uPull * 1.9 - 0.45 + lead * (1.0 - uPull) * 1.2, 0.0, 1.0) * step(0.0001, uPull);
        k = k * k * (3.0 - 2.0 * k);
        vec3 v = rot(w - uHole, uAxis, k * k * 3.4) * pow(1.0 - k, 1.25);
        vK = k;
        gl_Position = projectionMatrix * viewMatrix * vec4(uHole + v, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform sampler2D uFront, uBack; uniform vec3 uC; uniform float uBurn, uGlow, uTime, uSeed; varying vec2 vUv; varying float vK;
      void main() {
        vec4 c = gl_FrontFacing ? texture2D(uFront, vUv) : texture2D(uBack, vec2(1.0 - vUv.x, vUv.y));
        if (c.a < 0.5) discard;
        vec2 e = min(vUv, 1.0 - vUv); float edge = min(e.x, e.y * 1.4);
        float n = fbm(vUv * vec2(5.0, 7.0) + uSeed) * 0.75 + edge * 0.9;
        float cut = n - uBurn * 1.15;
        if (cut < 0.0) discard;
        float ember = (1.0 - smoothstep(0.0, 0.10, cut)) * step(0.001, uBurn);
        float rim = exp(-edge * 34.0) * uGlow * (0.8 + 0.2 * sin(uTime * 23.0 + uSeed));
        vec3 col = c.rgb * mix(0.85, 0.35, vK) + uC * (rim * 1.5 + ember * 2.4) + vec3(1.0) * ember * ember * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 44;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}
