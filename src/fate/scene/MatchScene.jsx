/**
 * fate/scene/MatchScene.jsx — La partita al tavolo, in prima persona.
 *
 * Disposizione (z positivo = verso di te):
 *   avversario seduto di fronte · sua mano coperta · suoi mazzi e scarti (sinistra in fondo)
 *   terreno attivo (sinistra) · i due Cavalieri al centro · tuoi mazzi e scarti (destra)
 *   la tua mano a ventaglio in basso.
 * Ogni carta scoperta sul tavolo mostra l'anteprima grande al passaggio del mouse.
 * Effetti portati da /dev-game: carta giocata mostrata al centro e poi negli scarti,
 * attacco con carica, scia e impatto (cine/attack.js), numero del danno a colpo arrivato,
 * caduta del Cavaliere, icone dei buff, terreno che cambia la luce (e scuote il tavolo).
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useUiScale } from '../../services/uiScale';
import Warmup from './Warmup';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import useMatchStore, { DEAL_GAP, INTRO_DEAL_DELAY, shownBattle } from '../match/matchStore';
import { getEffectiveStats, OFFENSIVE_ITEMS, attackBlockReason } from '../../engine';
import PlayCard, { PC_W, PC_H, cardGeometry, shadeGeo, shadeTexture } from './PlayCard';
import Effects from './Effects';
import { cardFace, cardBack, cardType } from './cardFaces';
import { Room, Table, Props, Opponent, RoomReflections, FLOOR_Y } from './Environment';
import OpponentModel from './OpponentModel';
import { t } from '../../i18n';
import { PLAY_ANIM } from '../config';
import GameIcon from '../../components/GameIcon';
import CineDirector, { landedKnights, suppressedStains } from './cine/CineDirector';
import PostFX from './cine/PostFX';
import { CINE, onCineSkip } from './cine/runtime';
import { cineFor, cineDuration } from './cine/timing';
import { cardStain } from './cine/fxMeshes';
import { knightMotion, handCards, handHidden } from './cine/motion';
import { setTip } from '../ui/tip';
import { useDevice, isPhone, haptic } from '../ui/device';
import { openCardSheet } from '../ui/phoneUi';

const damp = THREE.MathUtils.damp;

/* ═══════ Posizioni ═══════ */
export const LAYOUT = {
  knight: { 1: [0, 0, 0.64], 2: [0, 0, -1.0] },
  knightScale: 1.5,
  /* terreno attivo: dalla parte di chi l'ha giocato (tu a sinistra, l'avversario a destra) */
  terrain: { 1: [-2.3, 0, -0.25], 2: [2.3, 0, -0.25] },
  knightDeck: { 1: [-2.0, 0, 1.25], 2: [2.5, 0, -1.4] },
  equipDeck: { 1: [-2.85, 0, 1.25], 2: [3.35, 0, -1.4] },
  grave: { 1: [-3.75, 0, 1.25], 2: [4.2, 0, -1.4] },
  showcase: { position: [0, 3.1, 1.9], tilt: 0.88, scale: 1.65 },   // sopra la mano del giocatore, senza toccarla
  hand: { y: 1.86, z: 3.1, gap: 0.76, tilt: 1.12, fan: 0.11, scale: 1.15 },
  /* dove sta il ventaglio dell'avversario (aggiornato a ogni frame dalle sue mani) */
  oppFan: [0, 1.2, -2.6],
  pileScale: 1,
  graveScale: 1,
};

/* Monitor più grandi di 1080p: carte, mazzi e mano più grandi sul tavolo */
const BIG_LAYOUT = {
  knight: { 1: [0, 0, 0.6], 2: [0, 0, -1.1] },
  knightScale: 1.72,
  terrainScale: 1.45,
  pileScale: 1.15,
  graveScale: 1.15,
  knightDeck: { 1: [-2.3, 0, 1.2], 2: [2.5, 0, -1.4] },
  equipDeck: { 1: [-3.2, 0, 1.2], 2: [3.45, 0, -1.4] },
  grave: { 1: [-4.15, 0, 1.2], 2: [4.4, 0, -1.4] },
  showcase: { position: [0, 3.1, 1.9], tilt: 0.88, scale: 1.8 },
  hand: { y: 1.86, z: 3.1, gap: 0.86, tilt: 1.12, fan: 0.11, scale: 1.3 },
};

/* Tavolo per telefono (docs/MOBILE-FATE.md): camera quasi dall'alto, i due Cavalieri uno sopra l'altro,
   mazzi e scarti ai lati, la Rastrelliera (3 carte) in basso sotto il pollice. */
const PHONE_LAYOUT = {
  /* misure pensate per 390×844 (circa 146 px per unità): tutto centrato. Cavalieri e Rastrelliera sull'asse,
     a sinistra Rastrelliera e scarti di ciascuno, a destra i Cavalieri di riserva e in mezzo il terreno.
     In basso restano liberi i comandi e la tua striscia (PhoneHUD). */
  knight: { 1: [0, 0, -0.42], 2: [0, 0, -1.95] },
  knightScale: 1.24,
  terrain: { 1: [0.98, 0, -1.185], 2: [0.98, 0, -1.185] },
  terrainScale: 0.62,
  knightDeck: { 1: [0.98, 0, -0.42], 2: [0.98, 0, -1.95] },
  equipDeck: { 1: [-0.98, 0, -0.12], 2: [-0.98, 0, -2.25] },
  grave: { 1: [-0.98, 0, -0.73], 2: [-0.98, 0, -1.64] },
  pileScale: 0.6,
  graveScale: 0.6,
  showcase: { position: [0, 4, 0.25], tilt: 0.14, scale: 1.25 },
  /* la carta giocata si fa da parte durante la sequenza: resta nello schermo, piccola, sul lato */
  aside: { x: 0.95, y: 3, z: -0.4, scale: 0.6 },
  hand: { x0: 0, y: 0.06, z: 0.95, gap: 0.8, tilt: 0.1, fan: 0.015, scale: 1.14 },
  oppFan: [0, 1.2, -2.6],
};
const TERRAIN_SCALE = 1.15;
const DESKTOP_LAYOUT = JSON.parse(JSON.stringify(LAYOUT));
let layoutMode = 'desktop';
/** Porta LAYOUT e CAM sulla versione per telefono o per computer (gli oggetti restano gli stessi:
    li leggono la regia e le altre parti della scena) */
function applyLayout(device, scale) {
  const mode = device === 'desktop' && scale > 1 ? 'big' : device;
  if (mode === layoutMode) return;
  layoutMode = mode;
  const src = mode === 'phone' ? PHONE_LAYOUT : mode === 'big' ? { ...DESKTOP_LAYOUT, ...BIG_LAYOUT } : { terrainScale: TERRAIN_SCALE, ...DESKTOP_LAYOUT };
  for (const k of Object.keys(src)) if (k !== 'oppFan') LAYOUT[k] = JSON.parse(JSON.stringify(src[k]));
  const cam = mode === 'phone' ? PHONE_CAM : DESKTOP_CAM;
  CAM.pos = [...cam.pos]; CAM.look = [...cam.look]; CAM.fov = cam.fov;
}

const TERRAIN_LIGHT = {
  terremoto: '#ff8a4a', pioggia: '#6ab0ff', catene: '#ff3a3a', sonno: '#9adfff', riflesso: '#c07aff',
};

// icona incisa + tono per ogni effetto attivo sul cavaliere
/* maledizioni in rosso/verde, protezioni e potenziamenti in oro/argento; tra parentesi i turni rimasti */
const BUFF_ICON = {
  noAttack: ['eyeOff', 'crimson'], sottraiLock: ['noSword', 'crimson'], noDefBoost: ['drop', 'crimson'], noDraw: ['flame', 'crimson'],
  tetano: ['skull', 'crimson'], tossina: ['flask', 'emerald'], terrore: ['skull', '#b07cff'], polvere: ['eyeOff', 'silver'],
  cenere: ['flame', 'silver'], noShield: ['shield', 'crimson'], avvinghia: ['chain', 'crimson'], fumo: ['cards', 'emerald'],
  chiodi: ['shield', 'crimson'], balsamo: ['heart', 'crimson'], berserk: ['flask', 'emerald'], sete: ['drop', 'crimson'],
  esecuzione: ['swords', 'gold'], mietitura: ['urn', 'gold'], furia: ['swords', 'crimson'], saldo: ['shield', 'silver'],
  assorbe: ['shield', '#8a7cff'], smorza: ['shield', 'silver'], spine: ['shield', 'crimson'], scaglie: ['seal', 'gold'],
  fiala: ['sparkle', 'silver'], essenza: ['urn', 'emerald'], riflesso: ['mirror', 'silver'],
};

/* Camera: seduto al tavolo, sguardo inclinato verso il piano; l'avversario occupa la parte alta */
export const CAM = { pos: [0, 6.6, 5.2], look: [0, 0.35, -0.7], fov: 52 };
const DESKTOP_CAM = { pos: [...CAM.pos], look: [...CAM.look], fov: CAM.fov };
/* telefono in verticale: dall'alto, poco inclinata, il tavolo riempie lo schermo da cima a fondo */
const PHONE_CAM = { pos: [0, 13, 1.6], look: [0, 0, -0.25], fov: 24.5 };

/* ═══════ Camera seduta, con un leggero respiro e scossa del terremoto ═══════ */
function CameraRig() {
  const { camera, pointer } = useThree();
  const shake = useRef(0);
  const terrainId = useMatchStore((s) => shownBattle(s)?.activeTerrain?.id);
  const terrainKey = useMatchStore((s) => { const a = shownBattle(s)?.activeTerrain; return a && `${a.id}-${a.owner}-${a.turns}`; });
  useEffect(() => { if (terrainId === 'terremoto') shake.current = 0.8; }, [terrainKey, terrainId]);
  const base = useRef(new THREE.Vector3(...CAM.pos));
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    shake.current = Math.max(0, shake.current - dt);
    const c = CINE.ch;
    /* scossa: terremoto + regia (rumore morbido a più frequenze, non a scatti) */
    const hz = CINE.shakeHz;
    const s = shake.current * 0.06 + c.shake * 0.07;
    const b = base.current;
    /* al tocco il "puntatore" salta dove si tocca: sul telefono niente parallasse */
    const px = isPhone() ? 0 : pointer.x;
    const py = isPhone() ? 0 : pointer.y;
    b.x = damp(b.x, CAM.pos[0] + px * 0.18, 2, dt);
    b.y = damp(b.y, CAM.pos[1] + py * 0.08 + Math.sin(t * 0.6) * 0.02, 2, dt);
    b.z = CAM.pos[2];
    /* avvicinamento al punto inquadrato dalla regia */
    const push = Math.min(0.6, c.push);
    camera.position.copy(b).lerp(CINE.focus, push);
    camera.position.x += (Math.sin(t * 50 * hz) + 0.5 * Math.sin(t * 77 * hz + 1.3)) * s;
    camera.position.y += (Math.cos(t * 43 * hz) + 0.5 * Math.sin(t * 61 * hz + 0.7)) * s;
    look.set(CAM.look[0], CAM.look[1], CAM.look[2]).lerp(CINE.focus, Math.min(1, push * 2.4));
    camera.lookAt(look);
    if (!Number.isFinite(camera.position.x + camera.position.y + look.x)) {
      /* non deve succedere: se un valore della regia diventa NaN si torna alla posa normale */
      if (import.meta.env.DEV) console.error('cine: camera NaN', { focus: CINE.focus.toArray(), push });
      CINE.focus.set(...CAM.look); camera.position.set(...CAM.pos); camera.lookAt(...CAM.look);
    }
    if (c.roll) camera.rotateZ(c.roll);
    const fov = CAM.fov - c.zoom;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  });
  return null;
}

/* ═══════ Luci (il terreno attivo cambia il colore) ═══════ */
function Lights() {
  const terrainId = useMatchStore((s) => shownBattle(s)?.activeTerrain?.id);
  const tint = useRef();
  const target = useMemo(() => new THREE.Color(TERRAIN_LIGHT[terrainId] ?? '#000000'), [terrainId]);
  useFrame((_, dt) => {
    if (!tint.current) return;
    tint.current.color.lerp(target, Math.min(1, dt * 2));
    tint.current.intensity = damp(tint.current.intensity, terrainId ? 14 : 0, 2, dt);
  });
  return (
    <>
      {/* pochissima luce diffusa: il volume lo danno la lanterna (calda, a destra) e la luna
          (fredda, a sinistra); il lato in ombra resta scuro */}
      <ambientLight intensity={0.14} color="#ffd9b0" />
      {/* riverbero caldo della lanterna sul lato destro dell'avversario (senza ombre) */}
      <pointLight position={[3.0, 2.9, -1.7]} intensity={9} distance={9} decay={2} color="#ffaa66" />
      {/* luce morbida sulla tua mano di carte, dal tuo lato del tavolo */}
      <pointLight position={[0, 4.6, 5.2]} intensity={14} distance={6} decay={2} color="#ffd8b0" />
      <hemisphereLight args={['#3a3450', '#120a06', 0.14]} />
      {/* lampada sopra il tavolo: illumina il piano di gioco, non l'avversario */}
      <spotLight
        position={[0.4, 8.2, 3.0]} angle={0.42} penumbra={0.85} intensity={230} distance={22} decay={1.7}
        color="#ffd2a0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        target-position={[0, 0, 0.35]}
      />
      <pointLight ref={tint} position={[0, 2.2, -0.2]} intensity={0} distance={8} decay={1.4} />
    </>
  );
}

/* ═══════ Anteprima al passaggio del mouse ═══════ */
let previewOwners = 0;
function usePreview(tex, title) {
  const setPreview = useMatchStore((s) => s.setPreview);
  const owner = useMemo(() => `card-${++previewOwners}`, []);
  return useMemo(() => (on) => setPreview(on && tex ? { canvas: tex.image, title } : null, owner), [tex, title, setPreview, owner]);
}

function Card({ card, stats, extra, sheet, ...rest }) {
  const tex = useMemo(() => cardFace(card, stats, extra), [card, stats, extra]);
  const phone = isPhone();
  const onHover = usePreview(rest.faceUp === false || phone ? null : tex, card.name);
  /* telefono: niente mouse sopra; un tocco apre la carta a tutto schermo */
  const onTap = phone && rest.faceUp !== false && !rest.onClick
    ? () => { haptic('tap'); openCardSheet({ canvas: tex.image, title: card.name, card, ...sheet }); }
    : undefined;
  return <PlayCard front={tex} onHover={phone ? undefined : onHover} {...rest} onClick={rest.onClick ?? onTap} />;
}

/* ═══════ Mazzi ═══════ */
function Pile({ position, count, label }) {
  const phone = isPhone();
  const h = Math.max(0.01, count * 0.008);
  const back = cardBack();
  if (count <= 0) return null;
  return (
    <group position={position} scale={LAYOUT.pileScale ?? 1}>
      {/* ombra di contatto del mazzo: un filo più larga di quella di una carta, cresce con l'altezza */}
      <mesh geometry={shadeGeo()} position={[0.012 + h * 0.12, 0.0024, 0.018 + h * 0.1]} scale={1.015 + h * 0.2}>
        <meshBasicMaterial map={shadeTexture()} color="#000000" transparent opacity={0.72} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow geometry={cardGeometry(Number(h.toFixed(3)))}>
        <meshStandardMaterial attach="material-0" color="#a8936a" roughness={0.95} />
        <meshStandardMaterial attach="material-1" color="#a8936a" />
        <meshStandardMaterial attach="material-2" map={back} alphaTest={0.5} />
        <meshStandardMaterial attach="material-3" color="#a8936a" />
      </mesh>
      <Html position={[0, h + 0.02, phone ? 0 : PC_H / 2 + 0.12]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        {phone ? (
          /* telefono: solo il numero, grande, sopra il dorso */
          <div style={{ fontFamily: '"Cinzel", Georgia, serif', fontWeight: 700, fontSize: 15, color: '#f4e6c8', textShadow: '0 0 6px #000, 0 1px 0 #000' }}>{count}</div>
        ) : (
          <div className="fate-z" style={{
            fontFamily: '"IM Fell English", Georgia, serif', fontSize: 12.5, color: '#f0dfb8', whiteSpace: 'nowrap',
            background: 'rgba(10,6,4,0.7)', padding: '1px 6px', borderRadius: 4, border: '1px solid #c9a84c55',
          }}>{label}: {count}</div>
        )}
      </Html>
    </group>
  );
}

/** Posa di una carta negli scarti (la stessa usata dal volo della carta giocata) */
function graveSlot(c, i, p) {
  const base = LAYOUT.grave[p];
  const jitter = ((c.id.charCodeAt(1) ?? 0) % 7 - 3) * 0.04;
  const k = LAYOUT.graveScale ?? 1;
  return { position: [base[0] + jitter * 0.5 * k, 0.006 + i * 0.011, base[2] + jitter * 0.3 * k], yaw: jitter };
}

/** Scarti: le ultime carte usate, a faccia in su, leggermente sparse; la più alta si può ingrandire.
    Le carte ancora in volo (coda delle carte giocate) compaiono solo quando arrivano. */
function Grave({ p }) {
  const all = useMatchStore((s) => s.graves[p]);
  const inFlight = useMatchStore((s) => s.inFlight);
  const cards = useMemo(() => all.filter((c) => !inFlight.includes(c)), [all, inFlight]);
  const base = LAYOUT.grave[p];
  return (
    <group>
      {cards.map((c, i) => {
        const top = i === cards.length - 1;
        const slot = graveSlot(c, i, p);
        return (
          <Card
            key={`g-${c.id}`}
            card={c}
            position={slot.position}
            yaw={slot.yaw}
            scale={0.95 * (LAYOUT.graveScale ?? 1)}
            dim={!top}
            castShadow={top}
            speed={6}
          />
        );
      })}
      {cards.length === 0 && (
        <mesh position={[base[0], 0.003, base[2]]} scale={0.95 * (LAYOUT.graveScale ?? 1)} geometry={cardGeometry(0.001)}>
          <meshBasicMaterial color="#000" transparent opacity={0.25} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/* ═══════ Cavalieri ═══════ */
function Knight({ p }) {
  /* si disegna la battaglia "mostrata": i numeri cambiano a fine animazione (matchStore) */
  const shown = useMatchStore(shownBattle);
  const side = shown[p === 1 ? 'p1' : 'p2'];
  const terrain = shown.activeTerrain;
  const lastHit = useMatchStore((s) => s.lastHit);
  const fallen = useMatchStore((s) => s.fallShown);
  const canAct = useMatchStore((s) => s.canAct());
  const battle = useMatchStore((s) => s.match.battle);
  const command = useMatchStore((s) => s.command);
  const card = side.activeCard;
  /* il Cavaliere nemico è il bersaglio: spada se puoi attaccare, X se no */
  const target = p === 2 && canAct && !isPhone();
  const canAttack = target && attackBlockReason(battle, 1) === null;

  const foe = shown[p === 1 ? 'p2' : 'p1'].activeCard;
  const stats = useMemo(() => (card ? getEffectiveStats(card, terrain, foe) : null), [card, terrain, foe]);
  const entering = useMatchStore((s) => (card ? s.entering.includes(card.id) : false));
  if (!card || entering) return null;
  const base = LAYOUT.knight[p];
  const landed = landedKnights.has(card.id);
  return (
    <Card
      key={`kn-${p}-${card.id}`}
      card={card}
      stats={stats}
      from={landed ? base : LAYOUT.knightDeck[p].map((v, i) => (i === 1 ? 0.4 : v))}
      position={base}
      motion={knightMotion[p]}
      scale={LAYOUT.knightScale}
      flashId={lastHit?.target === p && !lastHit.missed && lastHit.damage > 0 ? lastHit.id : lastHit && lastHit.target !== p && lastHit.back > 0 ? `${lastHit.id}-b` : null}
      fade={fallen === p}
      speed={8}
      onClick={target ? () => command({ type: 'attack' }) : undefined}
      cursor={target ? (canAttack ? 'sword' : 'no') : 'hand'}
    />
  );
}

/** Buff attivi e numero del danno sopra un Cavaliere */
function KnightOverlay({ p }) {
  const side = useMatchStore((s) => shownBattle(s)[p === 1 ? 'p1' : 'p2']);
  const entering = useMatchStore((s) => (side.activeCard ? s.entering.includes(side.activeCard.id) : false));
  const lastHit = useMatchStore((s) => s.lastHit);
  const [hit, setHit] = useState(null);
  useEffect(() => {
    if (!lastHit) return undefined;
    /* numero del danno su chi è colpito; su chi attacca solo i danni di ritorno (Specchio, Spine) */
    const n = lastHit.target === p ? lastHit.damage : lastHit.back;
    if (lastHit.missed || (lastHit.target !== p && !n)) return undefined;
    const late = lastHit.target === p ? 0 : 320;
    const on = setTimeout(() => setHit({ id: lastHit.id, damage: n, big: n >= 5 }), late);
    const off = setTimeout(() => setHit(null), late + 1300);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [lastHit, p]);
  if (!side.activeCard || entering) return null;
  const base = LAYOUT.knight[p];
  const buffs = side.buffs.filter((b) => BUFF_ICON[b.id]);
  if (side.hiddenOriginalCard) buffs.push({ id: 'riflesso', turns: '' });
  const z = base[2] + (p === 1 ? 1 : -1) * (PC_H * LAYOUT.knightScale) / 2;
  return (
    <>
      {buffs.length > 0 && (
        <Html
          position={isPhone()
            ? [base[0] - PC_W * LAYOUT.knightScale * 0.5, 0.05, base[2] - (PC_H * LAYOUT.knightScale) / 2]
            : [base[0] + PC_W * LAYOUT.knightScale * 0.5 + 0.15, 0.05, z - (p === 1 ? 0.25 : -0.25)]}
          style={{ pointerEvents: 'none' }} zIndexRange={[6, 0]}
        >
          <div className="fate-z" style={isPhone()
            ? { display: 'flex', flexWrap: 'wrap', gap: 3, width: 150, transform: p === 2 ? 'translateY(-16px)' : 'translateY(-100%)', fontFamily: 'Georgia, serif', fontSize: 10 }
            : { display: 'grid', gap: 3, fontFamily: 'Georgia, serif', fontSize: 11 }}>
            {buffs.map((b, i) => (
              <span
                key={`${b.id}-${i}`}
                /* spiegazione: segue il mouse finché sta sul riquadro; sul telefono si apre con un tocco (ui/tip.js) */
                onPointerMove={(e) => { if (e.pointerType === 'mouse') setTip({ buff: b, x: e.clientX, y: e.clientY }); }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setTip(null); }}
                onClick={(e) => { e.stopPropagation(); if (isPhone()) setTip({ buff: b, x: e.clientX, y: e.clientY, tap: true }); }}
                style={{ pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', color: '#f4e6c8', background: 'rgba(30,10,10,0.8)', border: '1px solid #c9a84c66', borderRadius: 4, padding: '1px 6px' }}>
                <GameIcon name={BUFF_ICON[b.id][0]} tone={BUFF_ICON[b.id][1]} size={13} />{t(`game.buffs.${b.id}`)}{b.turns ? ` (${b.turns})` : ''}
              </span>
            ))}
          </div>
        </Html>
      )}
      {hit && (
        <Html key={hit.id} position={[base[0], 0.6, base[2]]} center style={{ pointerEvents: 'none' }} zIndexRange={[7, 0]}>
          <div className={`fate-z fate-dmg${hit.big ? ' big' : ''}`}>{hit.damage > 0 ? `−${hit.damage}` : '0'}</div>
        </Html>
      )}
    </>
  );
}

/* ═══════ Mano del giocatore a ventaglio ═══════ */
function Hand() {
  const held = useMatchStore((s) => s.match.battle.p1.weaponSlots);
  const doomed = useMatchStore((s) => s.doomed);
  const slots = doomed ? held.map((c, i) => c ?? doomed[i]) : held;
  const intro = useMatchStore((s) => s.intro);
  const arriving = useMatchStore((s) => s.arriving);     // pescate da una carta ancora in animazione
  /* carte appena arrivate: partono dal mazzo una alla volta, allo stesso ritmo dei suoni (DEAL_GAP) */
  const known = useRef(null);
  const delays = useRef(new Map());
  const waiting = intro && !intro.done;
  if (!waiting) {
    const first = known.current === null;
    if (first) known.current = new Set();
    let k = 0;
    for (const c of slots) {
      if (!c || known.current.has(c.id) || arriving.includes(c.id)) continue;
      known.current.add(c.id);
      /* prima vista: distribuzione iniziale (in ritardo sul mescolare) oppure partita ripresa (subito, tutte) */
      delays.current.set(c.id, first ? (intro?.done ? INTRO_DEAL_DELAY + k++ * DEAL_GAP : 0) : k++ * DEAL_GAP);
    }
  }
  const canAct = useMatchStore((s) => s.canAct());
  const command = useMatchStore((s) => s.command);
  const blockReason = useMatchStore((s) => s.blockReason);
  const H = LAYOUT.hand;
  const n = slots.length;
  const phone = isPhone();
  if (waiting) return null;      // la schermata di caricamento è ancora su: niente carte, niente suoni
  const draw = (card, i) => {
    if (!card || arriving.includes(card.id)) return null;
    const o = i - (n - 1) / 2;
    const playable = canAct && blockReason({ type: 'play', slot: i }) === null;
    if (phone) {
      /* telefono: tocco = la carta a tutto schermo con "Usa" e "Sostituisci"; trascinarla in su la gioca */
      return (
        <Card
          key={`h-${card.id}`}
          card={card}
          from={[LAYOUT.equipDeck[1][0], 0.3, LAYOUT.equipDeck[1][2]]}
          position={[H.x0 + o * H.gap, H.y, H.z]}
          tilt={H.tilt}
          yaw={-o * H.fan}
          scale={H.scale}
          highlight={playable}
          dim={canAct && !playable}
          hoverScale={1}
          renderOrder={10 + i}
          onClick={() => { haptic('lift'); openCardSheet({ canvas: cardFace(card).image, title: card.name, card, slot: i }); }}
          onDragPlay={canAct ? () => { haptic('play'); command({ type: 'play', slot: i }); } : undefined}
          speed={9}
          delay={delays.current.get(card.id) ?? 0}
        />
      );
    }
    return (
      <Card
        key={`h-${card.id}`}
        card={card}
        from={[LAYOUT.equipDeck[1][0], 0.3, LAYOUT.equipDeck[1][2]]}
        position={[o * H.gap, H.y - Math.abs(o) * 0.06, H.z + Math.abs(o) * 0.05 - i * 0.002]}
        tilt={H.tilt}
        yaw={-o * H.fan}
        scale={H.scale}
        highlight={playable}
        dim={canAct && !playable}
        hoverLift={0.28}
        hoverScale={1.12}
        renderOrder={10 + i}
        onClick={canAct ? () => command({ type: 'play', slot: i }) : undefined}
        onDragPlay={canAct ? () => command({ type: 'play', slot: i }) : undefined}
        onContextMenu={canAct ? () => command({ type: 'discard', slot: i }) : undefined}
        cursor={canAct && !playable ? 'no' : 'hand'}
        speed={9}
        delay={delays.current.get(card.id) ?? 0}
      />
    );
  };
  return slots.map((card, i) => <HandSlot key={i} slot={i}>{draw(card, i)}</HandSlot>);
}

/** Un posto della mano: dice alla regia dov'è la carta e la nasconde mentre la porta via la sequenza */
function HandSlot({ slot, children }) {
  const ref = useRef();
  useEffect(() => () => { delete handCards[1][slot]; }, [slot]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    handCards[1][slot] = g.children[0] ?? null;
    g.visible = !handHidden[1].has(slot);
  });
  return <group ref={ref}>{children}</group>;
}

/* ═══════ Segni dei veleni sulla carta: ruggine del Tetano, vene della Tossina ═══════
   Restano finché dura la maledizione; si nascondono mentre una sequenza disegna la sua. */
const STAIN_OF = { tetano: 'rust', tossina: 'toxic' };
function BuffStains({ p }) {
  const side = useMatchStore((s) => shownBattle(s)[p === 1 ? 'p1' : 'p2']);
  const entering = useMatchStore((s) => (side.activeCard ? s.entering.includes(side.activeCard.id) : false));
  if (!side.activeCard || entering) return null;
  const ids = [...new Set(side.buffs.map((b) => b.id).filter((id) => STAIN_OF[id]))];
  return ids.map((id) => <Stain key={`${side.activeCard.id}-${id}`} p={p} id={id} />);
}
function Stain({ p, id }) {
  const fx = useMemo(() => cardStain({ mode: STAIN_OF[id], origin: [0.5, 0.5] }), [id]);
  useEffect(() => () => fx.dispose(), [fx]);
  const a = useRef(0);
  useFrame(({ clock }, dt) => {
    const hidden = suppressedStains.has(`${p}:${id}`);
    a.current = damp(a.current, hidden ? 0 : 1, hidden ? 30 : 4, dt);
    fx.u.uAlpha.value = a.current * (id === 'tetano' ? 1 : 0.8);
    fx.u.uGrow.value = 1;
    fx.u.uTime.value = clock.elapsedTime;
    /* la tossina pulsa lenta, come un battito */
    if (id === 'tossina') fx.u.uPulse.value = Math.pow(0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2), 4);
    fx.obj.visible = a.current > 0.01;
  });
  const k = LAYOUT.knight[p];
  return <primitive object={fx.obj} position={[k[0], 0.03, k[2]]} scale={LAYOUT.knightScale / DESKTOP_LAYOUT.knightScale} />;
}

/* ═══════ Terreno attivo ═══════ */
function Terrain() {
  const active = useMatchStore((s) => shownBattle(s).activeTerrain);
  const pending = useMatchStore((s) => s.terrainPending);
  const landed = useMatchStore((s) => s.landedTerrain);
  /* mentre un nuovo terreno è in volo resta quello di prima; all'arrivo compare quello vero */
  const t = !active ? null : pending > 0 ? landed : active;
  const extra = useMemo(() => (t ? { turns: t.turns } : null), [t]);
  if (!t) return null;
  return (
    <Card
      key={`terrain-${t.card.id}-${t.owner}`}
      card={t.card}
      extra={extra}
      position={LAYOUT.terrain[t.owner === 2 ? 2 : 1]}
      scale={LAYOUT.terrainScale ?? TERRAIN_SCALE}
      yaw={t.owner === 2 ? Math.PI : 0}
      speed={5}
    />
  );
}

/* ═══════ Carta giocata: timeline GSAP — al centro → pausa di lettura → scarti / slot Terreno ═══════
   Una carta alla volta (la coda è nello store): a fine volo chiama showDone e parte la successiva. */
const showEdge = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.9 });
function ShowcaseCard({ show }) {
  const group = useRef();
  const alive = useRef(false);
  const tex = useMemo(() => cardFace(show.card), [show.card]);
  const back = cardBack();
  useEffect(() => {
    const g = group.current;
    if (!g) return undefined;
    const S = LAYOUT.showcase;
    const H = LAYOUT.hand;
    /* partenza: la tua mano, il ventaglio dell'avversario, oppure il mazzo (terreno pescato) */
    let from; let fromTilt = 0; let fromScale = 0.9; let faceDown = false;
    if (show.from === 'deck') { from = [...LAYOUT.equipDeck[show.by]]; from[1] = 0.06; faceDown = true; fromScale = 1; }
    else if (show.by === 1) { from = [0, H.y, H.z]; fromTilt = H.tilt; fromScale = H.scale; }
    else { from = [...LAYOUT.oppFan]; fromTilt = -0.4; faceDown = true; fromScale = 0.8; }
    /* arrivo: negli scarti (sopra l'ultima carta visibile) o nello slot Terreno */
    let to; let toYaw = 0; let toScale = 0.95;
    if (show.dest === 'terrain') {
      const tp = LAYOUT.terrain[show.by === 2 ? 2 : 1];
      to = [tp[0], 0.012, tp[2]];
      toYaw = show.by === 2 ? Math.PI : 0;
      toScale = LAYOUT.terrainScale ?? TERRAIN_SCALE;
    } else {
      const st = useMatchStore.getState();
      const visible = st.graves[show.by].filter((c) => !st.inFlight.includes(c) || c === show.card);
      const slot = graveSlot(show.card, Math.max(0, visible.indexOf(show.card)), show.by);
      to = [slot.position[0], slot.position[1] + 0.006, slot.position[2]];
      toYaw = slot.yaw;
      toScale = 0.95 * (LAYOUT.graveScale ?? 1);
    }
    g.position.set(...from);
    g.rotation.set(fromTilt, 0, faceDown ? Math.PI : 0);
    g.scale.setScalar(fromScale);
    const done = () => useMatchStore.getState().showDone(show.id);
    /* carta con sequenza cinematica: la pausa al centro dura quanto la sequenza */
    const hold = Math.max(PLAY_ANIM.hold, cineDuration(show.card.catalogId));
    useMatchStore.getState().showStarted(show.id);
    const tl = gsap.timeline({ onComplete: done });
    tl.to(g.position, { x: S.position[0], y: S.position[1], z: S.position[2], duration: PLAY_ANIM.in, ease: 'power3.out' }, 0)
      .to(g.rotation, { x: S.tilt, z: 0, duration: PLAY_ANIM.in, ease: 'power2.out' }, 0)
      .to(g.scale, { x: S.scale, y: S.scale, z: S.scale, duration: PLAY_ANIM.in, ease: 'back.out(1.4)' }, 0)
      /* pausa di lettura: un respiro appena percettibile, niente movimento che distragga */
      .to(g.position, { y: S.position[1] + (hold > PLAY_ANIM.hold ? 0 : 0.04), duration: hold > PLAY_ANIM.hold ? 0.01 : hold, ease: 'sine.inOut' }, PLAY_ANIM.in)
      .addLabel('out', PLAY_ANIM.in + hold)
      .to(g.position, { x: to[0], z: to[2], duration: PLAY_ANIM.out, ease: 'power2.inOut' }, 'out')
      .to(g.position, { keyframes: [{ y: Math.max(to[1] + 0.6, 1.2), duration: PLAY_ANIM.out * 0.45, ease: 'sine.out' }, { y: to[1], duration: PLAY_ANIM.out * 0.55, ease: 'power2.in' }] }, 'out')
      .to(g.rotation, { x: 0, y: toYaw, duration: PLAY_ANIM.out, ease: 'power2.inOut' }, 'out')
      .to(g.scale, { x: toScale, y: toScale, z: toScale, duration: PLAY_ANIM.out, ease: 'power2.inOut' }, 'out');
    /* sequenza cinematica: dopo un attimo di lettura la carta si fa da parte e lascia vedere il bersaglio */
    if (hold > PLAY_ANIM.hold) {
      const side = show.by === 1 ? -1 : 1;
      const A = LAYOUT.aside ?? { x: 2.5, y: 2.55, z: 1.25, scale: 1.1 };
      tl.to(g.position, { x: side * A.x, y: A.y, z: A.z, duration: 0.4, ease: 'power2.inOut' }, PLAY_ANIM.in + 0.25)
        .to(g.scale, { x: A.scale, y: A.scale, z: A.scale, duration: 0.4, ease: 'power2.inOut' }, PLAY_ANIM.in + 0.25)
        .to(g.rotation, { y: -side * 0.25, duration: 0.4, ease: 'power2.inOut' }, PLAY_ANIM.in + 0.25);
    }
    /* scheda nascosta: requestAnimationFrame si ferma, quindi si salta alla fine */
    const onHide = () => { if (document.hidden) tl.progress(1); };
    /* clic durante la sequenza: la carta riparte subito verso gli scarti */
    const offSkip = onCineSkip(() => { if (tl.time() < tl.labels.out) tl.seek('out'); });
    document.addEventListener('visibilitychange', onHide);
    /* smontata a metà (uscita, nuova partita): la coda non deve restare ferma */
    alive.current = true;
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      offSkip();
      tl.kill();
      alive.current = false;
      setTimeout(() => { if (!alive.current) done(); }, 0);   // non in StrictMode (smonta e rimonta subito)
    };
  }, [show]);
  return (
    <group ref={group} renderOrder={30}>
      <mesh geometry={cardGeometry()} renderOrder={30}>
        <primitive object={showEdge} attach="material-0" />
        <meshStandardMaterial attach="material-1" color="#8a6a4c" />
        <meshStandardMaterial attach="material-2" map={tex} alphaTest={0.5} roughness={0.75} />
        <meshStandardMaterial attach="material-3" map={back} alphaTest={0.5} roughness={0.8} />
      </mesh>
    </group>
  );
}

function Showcase() {
  const show = useMatchStore((s) => s.showcase);
  if (!show?.card || show.dest === 'entrance' || show.dest === 'attack') return null;
  return <ShowcaseCard key={`sc-${show.id}`} show={show} />;
}

/** Proiettile magico dalla carta giocata al Cavaliere bersaglio */
function Projectile() {
  const show = useMatchStore((s) => s.showcase);
  const ref = useRef();
  const light = useRef();
  const st = useRef(null);
  useEffect(() => {
    if (!show?.card || show.dest === 'entrance' || show.dest === 'attack' || cardType(show.card) === 'terreno' || cineFor(show.card.catalogId)) { st.current = null; return; }
    const offensive = cardType(show.card) === 'oggetto' && OFFENSIVE_ITEMS.includes(show.card.itemId);
    const targetP = offensive ? (show.by === 1 ? 2 : 1) : show.by;
    const color = cardType(show.card) === 'arma' ? '#ff6a3a' : cardType(show.card) === 'scudo' ? '#6aff9a' : offensive ? '#c040ff' : '#ffd86a';
    st.current = { t: -0.75, from: new THREE.Vector3(...LAYOUT.showcase.position), to: new THREE.Vector3(...LAYOUT.knight[targetP]).setY(0.25), color };
    ref.current?.material.color.set(color);
    light.current?.color.set(color);
  }, [show]);
  useFrame((_, dt) => {
    const g = ref.current;
    const s = st.current;
    if (!g) return;
    if (!s) { g.visible = false; if (light.current) light.current.intensity = 0; return; }
    s.t += dt;
    const k = THREE.MathUtils.clamp(s.t / 0.45, 0, 1);
    g.visible = s.t > 0 && k < 1;
    const p = s.from.clone().lerp(s.to, k);
    p.y += Math.sin(k * Math.PI) * 0.8;
    g.position.copy(p);
    if (light.current) {
      light.current.position.copy(p);
      light.current.intensity = g.visible ? 6 : s.t > 0 && s.t < 0.9 ? 10 * (1 - (s.t - 0.45) / 0.45) : 0;
    }
    if (s.t > 0.9) st.current = null;
  });
  return (
    <>
      <mesh ref={ref} visible={false}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshBasicMaterial color="#ffd86a" toneMapped={false} />
      </mesh>
      <pointLight ref={light} intensity={0} distance={3} decay={1.5} />
    </>
  );
}

/** Telefono: la linea di mezzo del tavolo, con il turno */
function PhoneMidline() {
  const turn = useMatchStore((s) => s.match?.battle.turn);
  const status = useMatchStore((s) => s.match?.status);
  const fallen = useMatchStore((s) => s.fallShown);
  if (status !== 'playing') return null;
  const mine = turn === 1;
  const label = fallen ? t('game.falling') : mine ? t('game.yourTurn') : t('game.foeTurnShort');
  const z = (LAYOUT.knight[1][2] + LAYOUT.knight[2][2]) / 2;
  return (
    <Html position={[0, 0.01, z]} center style={{ pointerEvents: 'none' }} zIndexRange={[4, 0]}>
      <div className={`ph-midline${mine ? ' mine' : ''}`}><span>{label}</span></div>
    </Html>
  );
}

/** L'avversario siede appena dietro il bordo lontano del tavolo */
const OPP_POS = [0, FLOOR_Y, -3.35];

/* ═══════ Scena ═══════ */
function World() {
  const match = useMatchStore((s) => s.match);
  const aiBusy = useMatchStore((s) => s.aiBusy);
  const lastHit = useMatchStore((s) => s.lastHit);
  const [hitMood, setHitMood] = useState(false);
  useEffect(() => {
    if (lastHit?.target !== 2) return undefined;
    setHitMood(true);
    const id = setTimeout(() => setHitMood(false), 400);
    return () => clearTimeout(id);
  }, [lastHit]);

  const b = useMatchStore(shownBattle);
  const mood = !match ? 'idle' : match.status === 'over' ? (match.outcome === 'loss' ? 'win' : 'lose') : hitMood ? 'hit' : aiBusy ? 'think' : 'idle';
  const opp = match?.players[2];
  const { mode } = useDevice();
  const ui = useUiScale();
  applyLayout(mode, ui);
  const phone = mode === 'phone';
  return (
    <>
      <CameraRig />
      <color attach="background" args={['#070405']} />
      <fog attach="fog" args={['#050304', 10, 21]} />
      <Lights />
      <RoomReflections intensity={0.18} />
      <Room />
      <Table />
      <Props />
      {/* telefono: la camera guarda dall'alto e le braccia dell'avversario coprirebbero le sue carte */}
      {!phone && <Suspense fallback={<Opponent avatar={opp?.avatar} lookAt={b?.turn === 1 ? [0, 0, 2.5] : [0, 0, -1]} mood={mood} />}>
        <OpponentModel
          avatar={opp?.avatar}
          lookAt={b?.turn === 1 ? [0, 0, 2.5] : [0, 0, -1]}
          mood={mood}
          position={OPP_POS}
          cards={b ? b.p2.weaponSlots.filter(Boolean).length : 3}
          emptied={!!b?.p1.buffs.some((x) => x.id === 'sottraiLock')}
          onFan={(p) => { LAYOUT.oppFan[0] = p.x; LAYOUT.oppFan[1] = p.y; LAYOUT.oppFan[2] = p.z; }}
        />
      </Suspense>}
      {match && (
        <>
          <Knight p={1} />
          <Knight p={2} />
          <KnightOverlay p={1} />
          <KnightOverlay p={2} />
          <Terrain />
          <Hand />
          <Showcase />
          <BuffStains p={1} />
          <BuffStains p={2} />
          {phone && <PhoneMidline />}
          <Pile position={LAYOUT.knightDeck[1]} count={b.p1.cardsLeft} label={t('game.pileKnights')} />
          <Pile position={LAYOUT.equipDeck[1]} count={b.p1.weaponsLeft} label={t('game.pileRack')} />
          <Pile position={LAYOUT.knightDeck[2]} count={b.p2.cardsLeft} label={t('game.pileKnights')} />
          <Pile position={LAYOUT.equipDeck[2]} count={b.p2.weaponsLeft} label={t('game.pileRack')} />
          <Grave p={1} />
          <Grave p={2} />
        </>
      )}
      {/* sempre montati: le loro luci contano negli shader, se comparissero con la partita tutto si ricompilerebbe */}
      <Projectile />
      <Effects knightPos={LAYOUT.knight} />
      <CineDirector layout={LAYOUT} />
    </>
  );
}

/** warm*: vedi Warmup.jsx — la scena si mostra solo quando shader e fotogrammi sono pronti */
export default function MatchScene({ warmKey, onWarmProgress, onWarmReady, warmQuietMs }) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: CAM.pos, fov: CAM.fov, near: 0.1, far: 60 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
      onContextMenu={(e) => e.preventDefault()}
      /* touchAction: il dito trascina la carta, non la pagina (altrimenti il telefono annulla il trascinamento) */
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <World />
      <PostFX />
      <Warmup warmKey={warmKey} onProgress={onWarmProgress} onReady={onWarmReady} quietMs={warmQuietMs} />
    </Canvas>
  );
}
