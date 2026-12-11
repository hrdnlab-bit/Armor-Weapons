/**
 * fate/scene/cine/PostFX.jsx — Post-produzione delle sequenze cinematiche.
 *
 * Catena: scena (MSAA, in HDR lineare) → bagliore (UnrealBloom a metà risoluzione) → uscita
 * (ACES + sRGB, come il disegno normale) → passo "cine": aberrazione cromatica, sfocatura
 * radiale, vignettatura, desaturazione, oscuramento, bande nere e lampo.
 *
 * A riposo (nessuna sequenza, canali a zero) si disegna la scena direttamente, come prima:
 * nessun costo e immagine identica. La catena si accende solo durante le sequenze.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CINE, postActive } from './runtime';

/* pulizia prima del bagliore: un solo pixel NaN/infinito (un riflesso estremo) basterebbe a
   annerire tutto lo schermo attraverso la sfocatura; i valori troppo alti vengono limitati */
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(min(c.rgb, vec3(48.0)), c.a);
    }`,
};

const CineShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAberr: { value: 0 }, uRadial: { value: 0 }, uVignette: { value: 0 }, uDesat: { value: 0 },
    uDim: { value: 0 }, uLetterbox: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color('#fff') },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uAberr, uRadial, uVignette, uDesat, uDim, uLetterbox, uFlash, uAspect;
    uniform vec3 uFlashColor; uniform vec2 uCenter;
    varying vec2 vUv;
    vec3 sampleAb(vec2 uv, vec2 dir, float amt) {
      return vec3(texture2D(tDiffuse, uv + dir * amt).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - dir * amt).b);
    }
    void main() {
      vec2 d = vUv - uCenter;
      float dist = length(d * vec2(uAspect, 1.0));
      /* aberrazione: cresce verso i bordi, come una lente sotto sforzo */
      float amt = uAberr * 0.012 * (0.25 + dist);
      vec3 col = sampleAb(vUv, normalize(d + 1e-5), amt);
      /* sfocatura radiale verso il centro dell'azione (il ruggito, l'onda d'urto) */
      if (uRadial > 0.001) {
        vec3 acc = col;
        for (int i = 1; i < 10; i++) {
          float s = 1.0 - float(i) * 0.012 * uRadial;
          acc += texture2D(tDiffuse, uCenter + d * s).rgb;
        }
        col = acc / 10.0;
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l), uDesat);
      col *= 1.0 - uDim * 0.75;
      float vig = smoothstep(0.35, 1.05, dist);
      col *= 1.0 - uVignette * vig * 0.9;
      /* lampo: schiarisce in modo additivo, si copre del colore solo in piccola parte */
      col += uFlashColor * uFlash * 0.7;
      col = mix(col, uFlashColor, uFlash * 0.2);
      /* bande nere del cinema */
      float bar = uLetterbox * 0.11;
      if (vUv.y < bar || vUv.y > 1.0 - bar) col = vec3(0.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export default function PostFX() {
  const { gl, scene, camera, size } = useThree();
  const chain = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(gl, target);
    const render = new RenderPass(scene, camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0, 0.55, 0.82);
    const cine = new ShaderPass(CineShader);
    composer.addPass(render);
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(cine);
    return { composer, bloom, cine, target };
  }, [gl, scene, camera]);

  useEffect(() => {
    const dpr = Math.min(gl.getPixelRatio(), 1.5);
    chain.composer.setPixelRatio(dpr);
    chain.composer.setSize(size.width, size.height);
    chain.bloom.resolution.set(size.width / 2, size.height / 2);
    chain.bloom.setSize(Math.round(size.width * dpr / 2), Math.round(size.height * dpr / 2));
    chain.cine.uniforms.uAspect.value = size.width / size.height;
  }, [chain, size, gl]);
  useEffect(() => () => { chain.composer.dispose(); chain.target.dispose(); }, [chain]);

  const tmp = useMemo(() => new THREE.Vector3(), []);
  /* priorità 1: da qui in poi il disegno della scena lo fa questo componente */
  useFrame(() => {
    if (!postActive()) { gl.render(scene, camera); return; }
    const c = CINE.ch;
    chain.bloom.strength = c.bloom * 1.4;
    chain.bloom.threshold = 0.82 - Math.min(0.3, c.bloom * 0.2);
    const u = chain.cine.uniforms;
    u.uAberr.value = c.aberr; u.uRadial.value = c.radial; u.uVignette.value = c.vignette; u.uDesat.value = c.desat;
    u.uDim.value = c.dim; u.uLetterbox.value = c.letterbox; u.uFlash.value = Math.min(1, c.flash);
    u.uFlashColor.value.copy(CINE.flashColor);
    /* centro degli effetti radiali: il punto inquadrato, proiettato sullo schermo */
    tmp.copy(CINE.focus).project(camera);
    u.uCenter.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    chain.composer.render();
  }, 1);
  return null;
}
