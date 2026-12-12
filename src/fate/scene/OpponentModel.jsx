/**
 * fate/scene/OpponentModel.jsx — L'avversario 3D seduto di fronte al tavolo.
 *
 * Corpo: Quaternius "Universal Base Characters" (solo testa e collo: il resto è coperto).
 * Vestiti: Quaternius "Modular Character Outfits - Fantasy", completo "Ranger"
 *   (cappuccio = slot elmo, spallaccio = spallacci, bracciali = guanti, tunica = armatura).
 * Animazioni: Quaternius "Universal Animation Library" (stesso scheletro): seduto
 *   fermo, seduto che gesticola mentre "pensa", sobbalzo quando viene colpito.
 * Tutto CC0, file in public/fate/models/opponent (vedi docs/ASSET-FATE.md).
 *
 * Sopra le animazioni: lo sguardo resta frontale verso il giocatore (piccoli
 * aggiustamenti di testa e busto), reazioni a colpo / vittoria / sconfitta.
 *
 * Posa al tavolo (cinematica inversa, a ogni frame dopo le animazioni):
 *  - gomiti appoggiati sul piano del tavolo, alla distanza esatta del braccio dalla spalla;
 *  - avambracci che salgono verso il centro, mani che impugnano il ventaglio coperto
 *    delle sue carte (dita sul dorso, verso di te; pollice sul lato che guarda lui);
 *  - il ventaglio segue le mani (respiro, piccoli movimenti) e ha tante carte quante
 *    ne ha davvero in mano.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { cosmetic } from '../logic/players';
import { cardBack } from './cardFaces';
import { cardGeometry, PC_H } from './PlayCard';
import { handCards, handHidden } from './cine/motion';

const DIR = '/fate/models/opponent';
/** Unità di scena per metro: un adulto seduto in proporzione al tavolo e agli oggetti */
export const WORLD_SCALE = 3.1;
const NECK_CUT = 1.47;   // della figura base si tiene solo ciò che sta sopra (testa e collo)
const NECK_HALF = 0.11;  // …e solo vicino all'asse: niente spalle nude ai lati del collo
const damp = THREE.MathUtils.damp;

/** Misure della posa (metri del modello o unità di scena, vedi i commenti) */
export const POSE = {
  size: 1.95,         // l'avversario è più grande del vero: domina il tavolo come un mazziere
  reach: 0.66,        // spalle sopra il piano dei gomiti (rapporto sulla lunghezza del braccio):
                      // la figura si abbassa da sola finché i gomiti poggiano sul tavolo
  shoulderZ: -3.4,   // le spalle stanno appena dietro il bordo lontano del tavolo
  lean: 0.25,         // busto in avanti sopra il tavolo (rad, sulla colonna)
  elbowPad: 0.05,     // spessore dell'avambraccio sopra il piano (metri)
  /*
   * Le due mani fanno cose diverse (lato visto dal giocatore tra parentesi):
   *  - destra del personaggio (a sinistra dello schermo): avambraccio sollevato dal gomito
   *    appoggiato, la mano stringe il ventaglio coperto delle sue carte;
   *  - sinistra (a destra dello schermo): avambraccio disteso sul tavolo, mano chiusa
   *    a mezzo pugno, rilassata.
   * Entrambe restano ai lati: non coprono mai il suo Cavaliere né i suoi mazzi.
   * Vettori: [verso il centro, in alto, in avanti] (rapporti).
   */
  holdSide: 'r',
  hold: {
    elbowOut: 0.95, forearm: [0.3, 1.9, 1], hand: [0.15, 1, -0.05],
    palm: [0, 0, -1], curl: [0.95, 0.9, 0.6], thumb: [0.45, 0.35, 0.25],
  },
  rest: {
    elbowOut: 1.6, forearm: [0.55, 0.08, 1], hand: [0.45, -0.18, 0.9],
    palm: [0.6, -0.8, 0], curl: [1.25, 1.35, 1.0], thumb: [0.55, 0.45, 0.3],
  },
  fanTilt: 0.3,       // ventaglio inclinato all'indietro (rad)
  cardScale: 1.25,    // carte in mano rispetto a quelle sul tavolo
  fanGrip: 0.085,     // dal polso al punto di presa (metri, lungo la mano)
  fanBack: 0.035,     // il ventaglio sta appena dietro le dita, dal lato di lui (metri)
  fingerSign: 1, palm: 1, headPitch: -0.55,
  headComp: 0.85,     // la testa compensa l'inclinazione del busto: lo sguardo resta su di te
};
/* in sviluppo si può ritoccare la posa dalla console: window.__oppTune = { lean: 0.3 } */
const tune = () => (import.meta.env.DEV && typeof window !== 'undefined' && window.__oppTune) ? { ...POSE, ...window.__oppTune } : POSE;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const V = () => new THREE.Vector3();
const _a = V(); const _b = V(); const _c = V(); const _d = V();
const _q1 = new THREE.Quaternion(); const _q2 = new THREE.Quaternion(); const _q3 = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

/** Ruota l'osso perché il suo asse +Y (verso il figlio) punti a un punto del mondo */
function aimBone(bone, target) {
  bone.updateWorldMatrix(true, false);
  const p = _a.setFromMatrixPosition(bone.matrixWorld);
  bone.getWorldQuaternion(_q1);
  const cur = _b.copy(Y).applyQuaternion(_q1);
  const want = _c.copy(target).sub(p).normalize();
  _q2.setFromUnitVectors(cur, want);
  _q1.premultiply(_q2);
  bone.parent.getWorldQuaternion(_q3);
  bone.quaternion.copy(_q3.invert().multiply(_q1));
  bone.updateMatrixWorld(true);
}

/** Gira l'osso attorno al suo asse +Y finché l'asse locale `axis` guarda verso `dir` (mondo) */
function twistBone(bone, axis, dir) {
  bone.getWorldQuaternion(_q1);
  const along = _a.copy(Y).applyQuaternion(_q1).normalize();
  const cur = _b.copy(axis).applyQuaternion(_q1);
  cur.addScaledVector(along, -cur.dot(along)).normalize();
  const want = _c.copy(dir);
  want.addScaledVector(along, -want.dot(along)).normalize();
  const ang = Math.atan2(_d.crossVectors(cur, want).dot(along), cur.dot(want));
  _q2.setFromAxisAngle(along, ang);
  _q1.premultiply(_q2);
  bone.parent.getWorldQuaternion(_q3);
  bone.quaternion.copy(_q3.invert().multiply(_q1));
  bone.updateMatrixWorld(true);
}

/** Tiene solo i triangoli sopra una certa altezza (posa di riposo, metri) */
function aboveOnly(geometry, minY) {
  const g = geometry.clone();
  const pos = g.attributes.position;
  const idx = g.index;
  if (!idx) return g;
  const keep = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    const ok = (v) => pos.getY(v) > minY && (Math.abs(pos.getX(v)) < NECK_HALF || pos.getY(v) > minY + 0.12);
    if (ok(a) && ok(b) && ok(c)) keep.push(a, b, c);
  }
  g.setIndex(keep);
  return g;
}

function useOpponentRig(avatar) {
  const ranger = useGLTF(`${DIR}/ranger.gltf`);
  const base = useGLTF(`${DIR}/base_male.gltf`);
  return useMemo(() => {
    const root = SkeletonUtils.clone(ranger.scene);
    let skeleton = null;
    let parent = null;
    const parts = {};
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      skeleton ??= o.skeleton;
      parent ??= o.parent;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      parts[o.name] = o;
    });
    const bones = Object.fromEntries(skeleton.bones.map((b) => [b.name, b]));
    /* testa, occhi e sopracciglia della figura base, legati allo scheletro dei vestiti */
    base.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const geo = o.name.startsWith('SuperHero') ? aboveOnly(o.geometry, NECK_CUT) : o.geometry;
      const mesh = new THREE.SkinnedMesh(geo, o.material.clone());
      /* sopracciglia scure (nel file sono chiarissime) */
      if (o.material.name === 'MI_Hair_1') mesh.material.color = new THREE.Color('#3a2a20');
      mesh.name = `base-${o.name}`;
      const sk = new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] ?? skeleton.bones[0]), o.skeleton.boneInverses);
      mesh.bind(sk, o.bindMatrix);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.material.envMapIntensity = 0.45;
      parent.add(mesh);
    });
    /* colori dell'avatar sui vestiti (tinta leggera, la texture resta leggibile) */
    const armor = cosmetic(avatar, 'armatura');
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      /* niente pelle scoperta su braccia e mani: diventano guanti e maniche di cuoio scuro */
      if (Array.isArray(o.material)) {
        o.material = o.material.map((m) => {
          if (m.name !== 'MI_Regular_Male') return m;
          const c = m.clone();
          c.color = new THREE.Color('#4a3628');
          c.roughness = 0.75;
          return c;
        });
      } else if (o.material?.name === 'MI_Regular_Male') {
        o.material = o.material.clone();
        o.material.color = new THREE.Color('#4a3628');
      }
    });
    /* toni scuri e smorzati: niente verde acceso, un viandante del buio */
    const tint = (m) => {
      if (!m?.name?.includes('Ranger')) return m;
      const c = m.clone();
      c.color = new THREE.Color('#9a9088').lerp(new THREE.Color(armor.color ?? '#555560'), 0.55);
      c.envMapIntensity = 0.45;
      c.roughness = Math.max(c.roughness ?? 0.8, 0.7);
      return c;
    };
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(tint) : tint(o.material);
    });
    return { root, bones };
  }, [ranger.scene, base.scene, avatar]);
}

/**
 * @param {object} p
 * @param {object} p.avatar  slot cosmetici
 * @param {'idle'|'think'|'hit'|'win'|'lose'} p.mood
 * @param {number[]} p.lookAt punto del tavolo che segue con lo sguardo
 */
export default function OpponentModel({ avatar, mood = 'idle', lookAt = [0, 0, 2.5], position = [0, -2.45, -4.25], tableY = 0, cards = 3, emptied = false, onFan }) {
  const group = useRef();
  const { root, bones } = useOpponentRig(avatar);
  const { animations } = useGLTF(`${DIR}/anims.glb`);
  const { actions } = useAnimations(animations, group);
  const state = useRef({ hit: 0, look: new THREE.Euler() });
  const fan = useRef();
  const backMats = useMemo(() => {
    const back = new THREE.MeshStandardMaterial({ map: cardBack(), roughness: 0.75, alphaTest: 0.5 });
    const face = new THREE.MeshStandardMaterial({ color: '#2a1e14', roughness: 0.9 });
    const edge = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.9 });
    return [edge, edge, face, back];
  }, []);
  const heldGeo = useMemo(() => cardGeometry(0.004), []);
  /* tiene sempre il suo ventaglio: le carte vere della sua mano; nel tuo turno, quando la
     mano è già stata giocata, le 3 carte coperte della prossima mano. `emptied`: gliele ha appena
     distrutte Sottrai, e la mano deve restare vuota */
  const held = cards > 0 ? Math.min(cards, 6) : emptied ? 0 : 3;
  /* sedia (Quaternius Fantasy Props MegaKit): segue la figura, in scala con lei */
  const chairGltf = useGLTF('/fate/models/props/Chair_1.gltf');
  const chair = useMemo(() => {
    const c = chairGltf.scene.clone(true);
    c.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return c;
  }, [chairGltf.scene]);
  if (import.meta.env.DEV && typeof window !== 'undefined') window.__opp = { bones, group, fan, actions };

  /* posa di base: seduto. Le due pose girano sempre; i pesi si mescolano a ogni frame
     (seduto fermo ↔ seduto che gesticola mentre "pensa"): mai la posa a T. */
  useEffect(() => {
    const idle = actions.Sitting_Idle_Loop;
    const talk = actions.Sitting_Talking_Loop;
    if (!idle) return undefined;
    idle.reset().setEffectiveWeight(1).play();
    if (talk) { talk.reset().setEffectiveTimeScale(0.75).setEffectiveWeight(0).play(); }
    return () => { idle.stop(); talk?.stop(); };
  }, [actions]);

  useEffect(() => { if (mood === 'hit') state.current.hit = 1; }, [mood]);

  /*
   * Le ossa che ritocchiamo a mano. Il mixer di three riscrive un osso solo quando il
   * valore dell'animazione cambia: per le ossa ferme le nostre rotazioni si sommerebbero
   * frame dopo frame. Quindi a ogni frame si riparte dalla posa dell'animazione.
   */
  const touched = useMemo(() => {
    const names = ['Head', 'neck_01', 'spine_01', 'spine_02', 'spine_03'];
    for (const side of ['l', 'r']) {
      names.push(`clavicle_${side}`, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`);
      for (const f of [...FINGERS, 'thumb']) for (let j = 1; j <= 3; j++) names.push(`${f}_0${j}_${side}`);
    }
    return names.filter((n) => bones[n]).map((n) => ({ bone: bones[n], base: bones[n].quaternion.clone(), written: null }));
  }, [bones]);

  useFrame(({ clock }, dtRaw) => {
    for (const t of touched) {
      if (t.written && t.bone.quaternion.equals(t.written)) t.bone.quaternion.copy(t.base);
      else t.base.copy(t.bone.quaternion);
    }
    for (const [i, o] of Object.entries(handCards[2])) o.visible = !handHidden[2].has(Number(i));
    const dt = Math.min(dtRaw, 0.05);
    const s = state.current;
    s.hit = Math.max(0, s.hit - dt * 2.2);
    s.talk = damp(s.talk ?? 0, mood === 'think' ? 0.65 : 0, 2, dt);
    actions.Sitting_Talking_Loop?.setEffectiveWeight(s.talk);
    actions.Sitting_Idle_Loop?.setEffectiveWeight(1 - s.talk);
    /* sguardo: frontale verso il giocatore, con piccole correzioni verso il punto del tavolo */
    const yawTarget = THREE.MathUtils.clamp(lookAt[0] * 0.06, -0.25, 0.25);
    const pitchTarget = mood === 'lose' ? 0.45 : mood === 'win' ? -0.12 : 0.12 + THREE.MathUtils.clamp((lookAt[2] - 1) * 0.03, -0.1, 0.1);
    s.look.y = damp(s.look.y, yawTarget, 2.5, dt);
    s.look.x = damp(s.look.x, pitchTarget, 2.5, dt);
    const head = bones.Head;
    const neck = bones.neck_01;
    const spine = bones.spine_03;
    if (head) {
      head.rotateY(s.look.y * 0.6);
      head.rotateX(s.look.x * 0.6);
    }
    if (neck) {
      neck.rotateY(s.look.y * 0.4);
      neck.rotateX(s.look.x * 0.4);
    }
    const T = tune();
    if (spine) {
      const jolt = Math.sin(s.hit * Math.PI) * 0.22;
      const slump = mood === 'lose' ? 0.18 : mood === 'win' ? -0.06 : 0;
      spine.rotateX(-jolt + slump);
    }
    bones.spine_01?.rotateX(T.lean);
    /* il busto si piega in avanti, la testa no: sguardo dritto verso il giocatore */
    bones.neck_01?.rotateX(-T.lean * T.headComp * 0.5);
    bones.Head?.rotateX(-T.lean * T.headComp * 0.5 + T.headPitch);
    poseArms(T, dt, clock);
    for (const t of touched) (t.written ??= new THREE.Quaternion()).copy(t.bone.quaternion);
  });

  /* ═══════ Braccia sul tavolo e mani sulle carte ═══════ */
  function poseArms(T, dt, clock) {
    const g = group.current;
    if (!g || !bones.upperarm_l) return;
    g.scale.setScalar(WORLD_SCALE * T.size);
    /* altezza e distanza della figura: le spalle all'altezza giusta sopra il tavolo e appena
       dietro il bordo (si corregge da sola, morbida, se l'animazione sposta il busto) */
    g.updateMatrixWorld(true);
    {
      const sl = bones.upperarm_l.getWorldPosition(V());
      const sr = bones.upperarm_r.getWorldPosition(V());
      const L1 = sl.distanceTo(bones.lowerarm_l.getWorldPosition(V()));
      const sy = (sl.y + sr.y) / 2;
      const sz = (sl.z + sr.z) / 2;
      const ty = tableY + T.elbowPad * g.scale.x + T.reach * L1;
      const k = state.current.placed ? Math.min(1, dt * 4) : 1;
      g.position.y += (ty - sy) * k;
      g.position.z += (T.shoulderZ - sz) * k;
      g.position.x = position[0];
      state.current.placed = true;
      g.updateMatrixWorld(true);
    }
    const t = clock.elapsedTime;
    const k = g.scale.x;                        // unità di scena per metro del modello
    const elbowY = tableY + T.elbowPad * k;
    let grip = null;
    for (const side of ['l', 'r']) {
      const P = side === T.holdSide ? T.hold : T.rest;
      const up = bones[`upperarm_${side}`];
      const lo = bones[`lowerarm_${side}`];
      const hand = bones[`hand_${side}`];
      const S = up.getWorldPosition(V());
      const L1 = S.distanceTo(lo.getWorldPosition(V()));
      const L2 = lo.getWorldPosition(V()).distanceTo(hand.getWorldPosition(V()));
      const sx = Math.sign(S.x - g.position.x) || 1;     // verso l'esterno
      /* gomito sul piano: alla distanza del braccio dalla spalla, in avanti e di lato */
      const h = THREE.MathUtils.clamp(S.y - elbowY, 0, L1 * 0.98);
      const r = Math.sqrt(Math.max(0, L1 * L1 - h * h));
      const dir = V().set(sx * P.elbowOut, 0, 1).normalize();
      const E = V().set(S.x + dir.x * r, S.y - h, S.z + dir.z * r);
      /* avambraccio, con un respiro leggero */
      const breathe = Math.sin(t * 1.3 + (side === 'l' ? 0 : 0.6)) * 0.03;
      const fdir = V().set(-sx * P.forearm[0], P.forearm[1] + breathe, P.forearm[2]).normalize();
      const W = E.clone().addScaledVector(fdir, L2);
      aimBone(up, E);
      aimBone(lo, W);
      /* la rotazione del palmo (prono-supinazione) la fa l'avambraccio, non il polso:
         così la pelle del polso non si "avvita"; il polso corregge solo il resto */
      const palmAxis = V().set(T.palm * (side === 'l' ? 1 : -1), 0, 0);
      const palmDir = V().set(-sx * P.palm[0], P.palm[1], P.palm[2]).normalize();
      twistBone(lo, palmAxis, palmDir);
      const hdir = V().set(-sx * P.hand[0], P.hand[1], P.hand[2]).normalize();
      aimBone(hand, W.clone().add(hdir));
      twistBone(hand, palmAxis, palmDir);
      /* dita chiuse: attorno al bordo delle carte, o a mezzo pugno */
      for (const f of FINGERS) {
        for (let j = 1; j <= 3; j++) bones[`${f}_0${j}_${side}`]?.rotateX(P.curl[j - 1] * T.fingerSign);
      }
      for (let j = 1; j <= 3; j++) bones[`thumb_0${j}_${side}`]?.rotateX(P.thumb[j - 1] * T.fingerSign);
      if (side === T.holdSide) {
        hand.updateMatrixWorld(true);
        const along = V().copy(Y).applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())).normalize();
        grip = { pos: hand.getWorldPosition(V()), along };
      }
    }
    /* ventaglio: legato alla mano che lo tiene (segue polso e respiro), appena dietro le dita */
    const fg = fan.current;
    if (!fg || !grip) return;
    const upV = grip.along.clone().multiplyScalar(0.5).add(V().set(0, Math.cos(T.fanTilt), Math.sin(T.fanTilt))).normalize();
    const n0 = V().set(0, 0, 1);
    const n = n0.addScaledVector(upV, -n0.dot(upV)).normalize();
    const across = V().crossVectors(upV, n).normalize();
    const m = new THREE.Matrix4().makeBasis(across, upV, n);
    fg.quaternion.setFromRotationMatrix(m);
    fg.position.copy(grip.pos).addScaledVector(grip.along, T.fanGrip * k).addScaledVector(n, -T.fanBack * k);
    onFan?.(fg.position);
  }

  return (
    <>
      <group ref={group} position={position} scale={WORLD_SCALE * POSE.size}>
        <primitive object={root} />
        <primitive object={chair} position={[0, 0, -0.12]} />
      </group>
      <group ref={fan}>
        {Array.from({ length: held }, (_, i) => {
          const o = i - (held - 1) / 2;
          return (
            <group key={i} rotation={[0, 0, -o * 0.2]} position={[0, 0, i * 0.006]}>
              <group position={[0, (PC_H / 2) * POSE.cardScale * 0.92, 0]} rotation={[0, 0, Math.PI]} scale={POSE.cardScale}>
                <mesh ref={(o) => { if (o) handCards[2][i] = o; else delete handCards[2][i]; }} geometry={heldGeo} material={backMats} rotation={[-Math.PI / 2, 0, 0]} castShadow />
              </group>
            </group>
          );
        })}
      </group>
    </>
  );
}

useGLTF.preload(`${DIR}/ranger.gltf`);
useGLTF.preload(`${DIR}/base_male.gltf`);
useGLTF.preload(`${DIR}/anims.glb`);
useGLTF.preload('/fate/models/props/Chair_1.gltf');
