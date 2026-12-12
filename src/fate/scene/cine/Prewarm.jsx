/**
 * fate/scene/cine/Prewarm.jsx — Tutto ciò che una partita può mostrare, preparato dietro il caricamento.
 *
 * Il blocco di qualche secondo dopo la schermata di caricamento veniva da qui: alla prima sequenza
 * il disegno passa dalla catena di post-produzione, e three compila una SECONDA versione di ogni
 * materiale della scena (dentro un render target colori e toni sono diversi), più gli shader degli
 * effetti, le texture delle carte e l'atlante delle particelle. Ora si fa tutto prima:
 *   1. un esemplare di ogni effetto del kit (restano in memoria: così i programmi non si buttano)
 *   2. le facce delle carte della partita, dipinte e caricate sulla GPU un po' per fotogramma
 *   3. compilazione per entrambe le strade (schermo e post-produzione)
 *   4. qualche fotogramma vero con tutto visibile, in entrambe le strade (Warmup.jsx)
 */
import * as THREE from 'three';
import { rustDagger, cardStain, dragonEye, venomDrop, shockwave, groundCracks, sigil, shards, cardProxy } from './fxMeshes';
import { spectralWeapon, pillar, dome, runeCircle, orb, chainLoop, die3d, lightning, mirrorSkin, slashArc } from './kitMeshes';
import { blackHole, voidCard } from './voidMeshes';
import { GpuParticles } from './gpuParticles';
import { cardFace, cardBack } from '../cardFaces';
import { cardGeometry, shadeGeo, shadeTexture } from '../PlayCard';
import { isPhone } from '../../ui/device';
import { primeSynth } from '../../audio/cineSynth';

let kit = null;

/** Gruppo con un esemplare di ogni effetto: invisibile, si accende solo nei fotogrammi di prova */
export function prewarmKit() {
  if (kit) return kit;
  const g = new THREE.Group();
  g.name = 'prewarm';
  const back = cardBack();
  const make = [
    rustDagger, dragonEye, venomDrop, groundCracks, sigil, die3d, pillar, dome, orb, chainLoop, lightning, slashArc, mirrorSkin, blackHole,
    () => voidCard({ front: back, back }),
    () => cardStain({ mode: 'rust' }), () => cardStain({ mode: 'toxic' }),
    () => shockwave(), () => shockwave({ dark: true }),
    () => shards({ texture: back, n: 6 }), () => cardProxy({ front: back, back }),
    ...['sword', 'greatsword', 'axe', 'mace', 'royal', 'hammer', 'scythe', 'flail', 'void'].map((kind) => () => spectralWeapon({ kind })),
    ...['runes', 'web', 'vortex'].flatMap((mode) => [() => runeCircle({ mode }), () => runeCircle({ mode, dark: true })]),
  ];
  for (const f of make) {
    try { g.add(f().obj); } catch (e) { if (import.meta.env.DEV) console.warn('prewarm', e); }
  }
  const gpu = new GpuParticles();
  gpu.emit({ n: 2, shape: 'k:smoke_01', life: [60, 60] });
  gpu.emit({ n: 2, shape: 'k:smoke_01', layer: 'norm', life: [60, 60] });
  gpu.update(0.5, 100);
  g.add(gpu.group);
  /* carta in campo: opaca, trasparente (mentre cade) e ombra di contatto */
  for (const transparent of [false, true]) {
    const m = new THREE.MeshStandardMaterial({ map: back, roughness: 0.7, alphaTest: 0.5, transparent, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, emissive: '#c9a84c', emissiveIntensity: 0 });
    const e = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.9, transparent });
    const mesh = new THREE.Mesh(cardGeometry(), [e, e, m, m]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
  }
  g.add(new THREE.Mesh(shadeGeo(), new THREE.MeshBasicMaterial({ map: shadeTexture(), color: '#000', transparent: true, depthWrite: false, toneMapped: false })));
  g.traverse((o) => { o.frustumCulled = false; });
  g.scale.setScalar(0.04);             // minuscolo: serve a compilare e caricare, non a riempire lo schermo
  g.position.set(0, 0.6, 0);
  g.visible = false;
  kit = { group: g, gpu };
  return kit;
}

/** Texture da avere già sulla GPU: carte della partita (sul telefono quelle che servono per prime) */
export function texturesFor(match) {
  const list = [() => cardBack()];
  if (!match) return list;
  const per = isPhone() ? 7 : 40;
  const seen = new Set();
  const add = (c) => {
    if (!c?.catalogId || seen.has(c.catalogId)) return;
    seen.add(c.catalogId);
    list.push(() => cardFace(c));
  };
  for (const k of ['p1', 'p2']) {
    const p = match.battle[k];
    add(p.activeCard);
    p.weaponSlots?.forEach(add);
    [...(p.deck ?? [])].reverse().forEach(add);
  }
  for (const k of ['p1', 'p2']) [...(match.battle[k].weaponDeck ?? [])].reverse().slice(0, per).forEach(add);
  return list;
}

/** Materiali della scena con le loro texture: caricate qui, non al primo sguardo */
export function sceneTextures(scene) {
  const out = new Set();
  scene.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      for (const v of Object.values(m)) if (v?.isTexture && v.image) out.add(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture && u.value.image) out.add(u.value);
    }
  });
  return [...out].filter((t) => !t.isRenderTargetTexture && !t.isCubeTexture && !t.isDataTexture);
}

export { primeSynth };
