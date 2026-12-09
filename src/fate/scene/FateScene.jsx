/**
 * fate/scene/FateScene.jsx — La scena al tavolo: tenda, tavolo, mazziere (segnaposto),
 * tabellone di carte incontro con pedina, carte delle prove di fortuna, ricompense,
 * mercante e battaglia — tutto sullo stesso tavolo.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import useFateStore from '../store';
import { reachableTiles, currentBoard, currentTrial, trialPick } from '../logic/fate';
import { getEffectiveStats, buyOffer } from '../../engine';
import TableCard, { CARD_W, CARD_H } from './TableCard';
import {
  tileTexture, outcomeTexture, gameCardTexture, catalogTexture, feltTexture, woodTexture, tentTexture,
  backTexture,
} from './cardTextures';

const damp = THREE.MathUtils.damp;

/* ═══════ Posizioni ═══════ */
const TABLE_W = 9.4;
const TABLE_D = 6.4;
const tilePos = (tile) => [(tile.col - 2) * 0.8, 0.012, 2.05 - tile.row * 1.0];
const FOCUS = { position: [-1.45, 2.35, 2.55], tilt: 0.95, scale: 2.1 };
const GATHER = [-3.4, 0.03, -1.9];     // dove si raccolgono le carte del tabellone durante la battaglia

/* ═══════ Ambiente ═══════ */
function CameraRig() {
  const { camera, pointer } = useThree();
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    const sway = Math.sin(t.current * 0.6) * 0.03;
    camera.position.x = damp(camera.position.x, pointer.x * 0.25, 2, dt);
    camera.position.y = damp(camera.position.y, 4.4 + pointer.y * 0.12 + sway, 2, dt);
    camera.position.z = 6.3;
    camera.lookAt(0, 0.75, -1.0);
  });
  return null;
}

function Flame({ position, intensity = 3, distance = 7, size = 0.06, seed = 1 }) {
  const light = useRef();
  const flame = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 7 + seed * 13;
    const f = 0.85 + Math.sin(t) * 0.06 + Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.03;
    if (light.current) light.current.intensity = intensity * f;
    if (flame.current) flame.current.scale.set(1, 0.9 + f * 0.3, 1);
  });
  return (
    <group position={position}>
      <pointLight ref={light} color="#ffad5c" intensity={intensity} distance={distance} decay={1.6} />
      <mesh ref={flame}>
        <sphereGeometry args={[size, 12, 12]} />
        <meshBasicMaterial color="#ffd28a" />
      </mesh>
    </group>
  );
}

function Candle({ position, seed }) {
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

function Lantern({ position, seed }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.32, 0.46, 0.32]} />
        <meshStandardMaterial color="#2a1c10" metalness={0.5} roughness={0.5} transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <coneGeometry args={[0.24, 0.16, 4]} />
        <meshStandardMaterial color="#3a2814" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 2.2, 6]} />
        <meshStandardMaterial color="#1a1208" />
      </mesh>
      <Flame position={[0, 0, 0]} intensity={5} distance={11} size={0.07} seed={seed} />
    </group>
  );
}

function Room() {
  const tent = useMemo(() => tentTexture(), []);
  return (
    <group>
      {/* tenda */}
      <mesh position={[0, 4, -1]}>
        <cylinderGeometry args={[11, 11, 12, 48, 1, true]} />
        <meshStandardMaterial map={tent} side={THREE.BackSide} roughness={1} color="#9a7a6a" />
      </mesh>
      {/* pavimento */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, 0]} receiveShadow>
        <circleGeometry args={[11, 48]} />
        <meshStandardMaterial color="#1a120c" roughness={1} />
      </mesh>
      <Lantern position={[-4.2, 3.4, -3.2]} seed={1} />
      <Lantern position={[4.4, 3.1, -2.6]} seed={2} />
      {/* casse e scaffali sullo sfondo */}
      <mesh position={[-5.5, -1.2, -5]} castShadow>
        <boxGeometry args={[1.6, 2, 1.2]} />
        <meshStandardMaterial map={woodTexture()} roughness={0.9} />
      </mesh>
      <mesh position={[5.8, -0.6, -4.6]} castShadow>
        <boxGeometry args={[1.4, 3.2, 1]} />
        <meshStandardMaterial map={woodTexture()} roughness={0.9} color="#8a6a4a" />
      </mesh>
    </group>
  );
}

function Table() {
  const felt = useMemo(() => feltTexture(), []);
  const wood = useMemo(() => woodTexture(), []);
  const rim = ({ args, position }) => (
    <mesh castShadow receiveShadow position={position}>
      <boxGeometry args={args} />
      <meshStandardMaterial map={wood} roughness={0.7} />
    </mesh>
  );
  return (
    <group>
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <boxGeometry args={[TABLE_W, 0.2, TABLE_D]} />
        <meshStandardMaterial map={felt} roughness={0.95} />
      </mesh>
      {rim({ position: [0, -0.05, TABLE_D / 2 + 0.15], args: [TABLE_W + 0.6, 0.3, 0.3] })}
      {rim({ position: [0, -0.05, -TABLE_D / 2 - 0.15], args: [TABLE_W + 0.6, 0.3, 0.3] })}
      {rim({ position: [TABLE_W / 2 + 0.15, -0.05, 0], args: [0.3, 0.3, TABLE_D] })}
      {rim({ position: [-TABLE_W / 2 - 0.15, -0.05, 0], args: [0.3, 0.3, TABLE_D] })}
      {rim({ position: [0, -1.2, 0], args: [TABLE_W - 0.4, 2, TABLE_D - 0.4] })}
      <Candle position={[-4.0, 0, -2.4]} seed={3} />
      <Candle position={[4.1, 0, -2.2]} seed={4} />
      <Candle position={[4.2, 0, 2.4]} seed={5} />
    </group>
  );
}

/**
 * Mazziere segnaposto: figura neutra con elmo, che respira e guarda verso la pedina.
 * Personaggio definitivo da scegliere (vedi docs/ASSET-FATE.md).
 */
function Dealer({ lookAt = [0, 0, 0] }) {
  const root = useRef();
  const head = useRef();
  const armor = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3a44', metalness: 0.75, roughness: 0.38 }), []);
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a1420', roughness: 0.95 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b08a3a', metalness: 0.8, roughness: 0.3 }), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (root.current) root.current.position.y = Math.sin(t * 1.1) * 0.025;
    if (head.current) {
      const yaw = THREE.MathUtils.clamp(lookAt[0] * 0.12, -0.35, 0.35);
      const pitch = THREE.MathUtils.clamp(0.25 + (lookAt[2] + 3) * 0.03, 0.1, 0.45);
      head.current.rotation.y = damp(head.current.rotation.y, yaw, 2.5, dt);
      head.current.rotation.x = damp(head.current.rotation.x, pitch, 2.5, dt);
    }
  });
  return (
    <group position={[0, -0.45, -4.35]} scale={0.85}>
      <group ref={root}>
        {/* busto */}
        <mesh position={[0, 1.2, 0]} material={cloth} castShadow>
          <cylinderGeometry args={[0.95, 1.25, 2.6, 24]} />
        </mesh>
        <mesh position={[0, 2.05, 0.08]} material={armor} castShadow>
          <cylinderGeometry args={[0.85, 0.95, 1.1, 24]} />
        </mesh>
        {/* spallacci */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.95, 2.45, 0.05]} material={armor} castShadow>
            <sphereGeometry args={[0.42, 20, 16]} />
          </mesh>
        ))}
        {/* braccia appoggiate al tavolo */}
        {[-1, 1].map((s) => (
          <group key={`a${s}`}>
            <mesh position={[s * 1.05, 1.7, 0.6]} rotation={[0.9, 0, s * 0.15]} material={armor} castShadow>
              <cylinderGeometry args={[0.2, 0.22, 1.3, 14]} />
            </mesh>
            <mesh position={[s * 0.75, 0.18, 1.35]} material={armor} castShadow>
              <boxGeometry args={[0.34, 0.18, 0.46]} />
            </mesh>
          </group>
        ))}
        {/* testa con elmo */}
        <group ref={head} position={[0, 2.95, 0.1]}>
          <mesh material={armor} castShadow>
            <sphereGeometry args={[0.48, 24, 20]} />
          </mesh>
          <mesh position={[0, 0.05, 0.36]} material={armor}>
            <boxGeometry args={[0.62, 0.62, 0.3]} />
          </mesh>
          <mesh position={[0, 0.1, 0.52]}>
            <boxGeometry args={[0.5, 0.06, 0.02]} />
            <meshBasicMaterial color="#000" />
          </mesh>
          {/* occhi luminosi dietro la visiera */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.12, 0.1, 0.5]}>
              <sphereGeometry args={[0.025, 8, 8]} />
              <meshBasicMaterial color="#ffb060" />
            </mesh>
          ))}
          <mesh position={[0, 0.5, 0]} material={gold}>
            <coneGeometry args={[0.12, 0.35, 12]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ═══════ Pedina ═══════ */
function Pawn({ target, visible }) {
  const ref = useRef();
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const d = Math.min(dt, 0.05);
    const dx = target[0] - g.position.x;
    const dz = target[2] - g.position.z;
    const dist = Math.hypot(dx, dz);
    g.position.x = damp(g.position.x, target[0], 6, d);
    g.position.z = damp(g.position.z, target[2], 6, d);
    g.position.y = damp(g.position.y, 0.02 + Math.min(dist, 1) * 0.6, 8, d);
    g.scale.setScalar(damp(g.scale.x, visible ? 1 : 0.001, 8, d));
  });
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9a84c', metalness: 0.85, roughness: 0.28 }), []);
  return (
    <group ref={ref} position={target}>
      <mesh position={[0, 0.05, 0]} material={mat} castShadow>
        <cylinderGeometry args={[0.16, 0.19, 0.1, 24]} />
      </mesh>
      <mesh position={[0, 0.28, 0]} material={mat} castShadow>
        <cylinderGeometry args={[0.06, 0.12, 0.38, 16]} />
      </mesh>
      <mesh position={[0, 0.52, 0]} material={mat} castShadow>
        <sphereGeometry args={[0.1, 16, 16]} />
      </mesh>
      <mesh position={[0, 0.66, 0]} material={mat}>
        <coneGeometry args={[0.05, 0.14, 10]} />
      </mesh>
    </group>
  );
}

/* ═══════ Tabellone ═══════ */
function Board({ run, gathered }) {
  const move = useFateStore((s) => s.move);
  const board = currentBoard(run);
  const reachable = new Set(reachableTiles(run));
  const screenOpen = run.screen !== 'map';
  return (
    <group>
      {board.tiles.map((id, i) => {
        const tile = run.map.nodes[id];
        const isFocus = screenOpen && run.position === id && !gathered;
        const pos = gathered ? [GATHER[0], GATHER[1] + i * 0.012, GATHER[2]] : tilePos(tile);
        if (isFocus) return null;    // la carta è "in mano" al giocatore (vedi FocusCard)
        return (
          <TableCard
            key={id}
            front={tileTexture(tile.type)}
            position={pos}
            faceUp={tile.revealed && !gathered}
            highlight={!gathered && reachable.has(id)}
            dim={tile.resolved && tile.type !== 'start' && !gathered}
            onClick={!gathered && reachable.has(id) ? () => move(id) : undefined}
            from={[0, 0.5, -3.2]}
            speed={gathered ? 5 : 8}
          />
        );
      })}
    </group>
  );
}

/** La carta dell'incontro aperto, sollevata davanti al giocatore */
function FocusCard({ run }) {
  const tile = run.map.nodes[run.position];
  if (!tile || run.screen === 'map' || run.screen === 'end') return null;
  if (run.screen === 'battle' && useFateStore.getState().battle) return null;
  if (run.screen === 'reward') return null;
  const sub = run.screen === 'battle' ? run.pending?.enemy?.name : '';
  return (
    <TableCard
      key={`focus-${tile.id}`}
      front={tileTexture(tile.type, sub)}
      from={tilePos(tile)}
      position={FOCUS.position}
      tilt={FOCUS.tilt}
      scale={FOCUS.scale}
      faceUp
      castShadow={false}
    />
  );
}

/* ═══════ Prova di fortuna ═══════ */
function FortuneCards({ run }) {
  const act = useFateStore((s) => s.act);
  const trial = currentTrial(run);
  const { stage, cards, picked } = run.pending ?? {};
  const deck = trial?.deck ?? [];
  const [order, setOrder] = useState(() => deck.map((_, i) => i));
  const [shuffling, setShuffling] = useState(false);
  const [revealAll, setRevealAll] = useState(false);

  /* Mescolata visiva quando le carte vengono girate */
  useEffect(() => {
    if (stage !== 'pick') return undefined;
    setShuffling(true);
    let n = 0;
    const id = setInterval(() => {
      n++;
      setOrder((o) => {
        const a = [...o];
        const i = n % a.length;
        const j = (i + 1 + (n % (a.length - 1))) % a.length;
        [a[i], a[j]] = [a[j], a[i]];
        return a;
      });
      if (n >= 7) { clearInterval(id); setShuffling(false); }
    }, 260);
    return () => clearInterval(id);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'result') { setRevealAll(false); return undefined; }
    const id = setTimeout(() => setRevealAll(true), 900);
    return () => clearTimeout(id);
  }, [stage]);

  if (!trial) return null;
  const n = deck.length;
  const x0 = 0.55 - ((n - 1) * 0.95) / 2 + 0.9;
  return (
    <group>
      {deck.map((_, i) => {
        const slot = stage === 'offer' ? i : order[i];
        const outcome = stage === 'offer' ? deck[i] : cards?.[i];
        const faceUp = stage === 'offer' || (stage === 'result' && (i === picked || revealAll));
        const clickable = stage === 'pick' && !shuffling;
        return (
          <TableCard
            key={`trial-${i}`}
            front={outcomeTexture(outcome ?? 'fail')}
            from={[0, 0.5, -3]}
            position={[x0 + slot * 0.95, stage === 'result' && i === picked ? 0.35 : 0.03, 0.75]}
            tilt={stage === 'result' && i === picked ? 0.5 : 0}
            scale={1.35}
            faceUp={faceUp}
            dim={stage === 'result' && i !== picked}
            highlight={clickable}
            hoverLift={clickable ? 0.15 : 0}
            onClick={clickable ? () => act(trialPick, i) : undefined}
          />
        );
      })}
    </group>
  );
}

/* ═══════ Ricompense e mercante ═══════ */
function OfferCards({ run }) {
  const act = useFateStore((s) => s.act);
  const chooseReward = useFateStore((s) => s.chooseReward);
  if (run.screen === 'reward') {
    const opts = run.pending.options;
    return opts.map((id, i) => (
      <TableCard
        key={`rw-${i}-${id}`}
        front={catalogTexture(id)}
        from={[0, 0.6, -3]}
        position={[0.2 + (i - 1) * 1.25, 0.03, 0.75]}
        scale={1.55}
        highlight
        hoverLift={0.2}
        onClick={() => chooseReward(i)}
      />
    ));
  }
  if (run.screen === 'shop') {
    return run.pending.offers.map((o, i) => (
      <TableCard
        key={`shop-${i}-${o.catalogId}`}
        front={catalogTexture(o.catalogId)}
        from={[0, 0.6, -3]}
        position={o.sold ? [3.6, 0.03, -2.4] : [-0.2 + i * 1.05, 0.03, 0.75]}
        scale={o.sold ? 0.6 : 1.35}
        faceUp={!o.sold}
        highlight={!o.sold && run.gold >= o.price}
        dim={!o.sold && run.gold < o.price}
        hoverLift={o.sold ? 0 : 0.2}
        onClick={o.sold ? undefined : () => act(buyOffer, i)}
      />
    ));
  }
  return null;
}

/* ═══════ Battaglia ═══════ */
function Pile({ position, count, label }) {
  const h = Math.max(0.01, count * 0.012);
  const back = useMemo(() => backTexture(), []);
  if (count <= 0) return null;
  return (
    <group position={position}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[CARD_W, h, CARD_H]} />
        <meshStandardMaterial attach="material-0" color="#cbb68a" />
        <meshStandardMaterial attach="material-1" color="#cbb68a" />
        <meshStandardMaterial attach="material-2" map={back} />
        <meshStandardMaterial attach="material-3" color="#cbb68a" />
        <meshStandardMaterial attach="material-4" color="#cbb68a" />
        <meshStandardMaterial attach="material-5" color="#cbb68a" />
      </mesh>
      <group userData={{ label }} />
    </group>
  );
}

function Battle({ battle }) {
  const playCard = useFateStore((s) => s.playCard);
  const discardCard = useFateStore((s) => s.discardCard);
  const lastHit = useFateStore((s) => s.lastHit);
  const fallen = useFateStore((s) => s.fallen);
  const canAct = useFateStore((s) => s.canAct());
  const [lunge, setLunge] = useState(null);

  useEffect(() => {
    if (!lastHit) return undefined;
    setLunge(lastHit.target === 2 ? 1 : 2);
    const id = setTimeout(() => setLunge(null), 280);
    return () => clearTimeout(id);
  }, [lastHit]);

  const knight = (p) => {
    const side = battle[p === 1 ? 'p1' : 'p2'];
    const card = side.activeCard;
    if (!card) return null;
    const st = getEffectiveStats(card, battle.activeTerrain);
    const base = p === 1 ? [0, 0.03, 0.3] : [0, 0.03, -1.55];
    const pos = lunge === p ? [base[0], 0.45, base[2] + (p === 1 ? -0.9 : 0.9)] : base;
    const dead = fallen === p;
    return (
      <TableCard
        key={`kn-${p}-${card.id}`}
        front={gameCardTexture(card, st)}
        from={p === 1 ? [-3.2, 0.3, 1.8] : [3.2, 0.3, -2.0]}
        position={dead ? [base[0], -0.25, base[2]] : pos}
        tilt={p === 1 ? 0.12 : 0}
        scale={1.55}
        dim={dead}
        speed={dead ? 2 : 9}
      />
    );
  };

  const hand = battle.p1.weaponSlots.map((card, i) => card && (
    <TableCard
      key={`h-${card.id}`}
      front={gameCardTexture(card)}
      from={[-3.2, 0.3, 0.4]}
      position={[-1.15 + i * 1.15, 0.35, 2.65]}
      tilt={1.0}
      scale={1.15}
      highlight={canAct}
      hoverLift={canAct ? 0.18 : 0}
      onClick={canAct ? () => playCard(i) : undefined}
      onContextMenu={canAct ? () => discardCard(i) : undefined}
    />
  ));

  const enemyHand = battle.p2.weaponSlots.map((card, i) => card && (
    <TableCard
      key={`eh-${card.id}`}
      front={gameCardTexture(card)}
      from={[3.2, 0.3, -0.6]}
      position={[-0.9 + i * 0.9, 0.03, -2.65]}
      faceUp={false}
      scale={1.05}
    />
  ));

  return (
    <group>
      {knight(1)}
      {knight(2)}
      {hand}
      {enemyHand}
      {battle.activeTerrain && (
        <TableCard
          key={`terrain-${battle.activeTerrain.id}-${battle.activeTerrain.owner}`}
          front={gameCardTexture({ ...battle.activeTerrain.card, desc: `${battle.activeTerrain.card.desc ?? ''} — ${battle.activeTerrain.turns} turni` })}
          from={[0, 0.6, -3]}
          position={[2.55, 0.03, 0.9]}
          scale={1.2}
        />
      )}
      <Pile position={[-3.4, 0, 1.85]} count={battle.p1.cardsLeft} />
      <Pile position={[-3.4, 0, 0.35]} count={battle.p1.weaponsLeft} />
      <Pile position={[3.4, 0, -2.05]} count={battle.p2.cardsLeft} />
      <Pile position={[3.4, 0, -0.6]} count={battle.p2.weaponsLeft} />
    </group>
  );
}

/* ═══════ Scena ═══════ */
function World() {
  const run = useFateStore((s) => s.run);
  const battle = useFateStore((s) => s.battle);
  const pawnTarget = run ? (() => { const t = run.map.nodes[run.position]; return t ? tilePos(t) : [0, 0, 2]; })() : [0, 0, 2];
  const inBattle = !!battle;
  /* Battaglia, ricompense, mercante e prove: le carte del tabellone si raccolgono per fare spazio */
  const gathered = inBattle || ['reward', 'shop', 'fortune'].includes(run?.screen);
  const lookAt = gathered ? [0, 0, 0.5] : pawnTarget;

  return (
    <>
      <CameraRig />
      <color attach="background" args={['#070405']} />
      <fog attach="fog" args={['#0b0607', 9, 22]} />
      <ambientLight intensity={0.4} color="#ffd9b0" />
      <hemisphereLight args={['#5a4a6a', '#1a0e08', 0.25]} />
      <spotLight
        position={[0.5, 7.5, 3.2]} angle={0.7} penumbra={0.75} intensity={180} distance={22} decay={1.7}
        color="#ffd2a0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
      />
      <Room />
      <Table />
      <Dealer lookAt={lookAt} />
      {run && (
        <>
          <Board run={run} gathered={gathered} />
          <Pawn target={pawnTarget} visible={!gathered} />
          <FocusCard run={run} />
          {run.screen === 'fortune' && <FortuneCards key={run.pending?.nodeId} run={run} />}
          <OfferCards run={run} />
          {inBattle && <Battle battle={battle} />}
        </>
      )}
    </>
  );
}

export default function FateScene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [0, 4.4, 6.3], fov: 50, near: 0.1, far: 60 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onContextMenu={(e) => e.preventDefault()}
      style={{ position: 'absolute', inset: 0 }}
    >
      <World />
    </Canvas>
  );
}
