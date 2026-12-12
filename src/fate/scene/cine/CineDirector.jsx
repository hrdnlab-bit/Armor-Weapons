/**
 * fate/scene/cine/CineDirector.jsx — Il regista: avvia e fa scorrere le sequenze cinematiche.
 *
 * Ascolta lo store della partita:
 *  - carta giocata con una sequenza (showcase, dest 'grave'): parte quando la carta arriva al centro;
 *  - Cavaliere che entra in campo (showcase, dest 'entrance'): la sequenza lo porta nel suo slot,
 *    poi chiama showDone e il Cavaliere vero compare già al suo posto;
 *  - attacco fra Cavalieri (dest 'attack') ed effetti del motore con una piccola sequenza (dest 'fx'):
 *    passano dalla stessa coda, quindi non si sovrappongono mai e si vedono sempre.
 *  - ogni carta giocata e ogni Cavaliere che entra ha il fumo del colore della sua rarità.
 * Un clic durante una sequenza la salta (inviluppi chiusi in 0.18 s, oggetti tolti, carta che riparte).
 *
 * api delle sequenze (tempi in secondi della sequenza):
 *   at(t, fn) · env(canale, picco, { at, attack, hold, release, punch }) · flash(colore, picco, rilascio)
 *   focus(punto) · emit(opzioni particelle) · add(oggetto) · anim(fn(t, dt) → false per finire)
 *   light({ pos, color, peak, attack, hold, release, punch }) → { pos } · sound(evento) · synth(ricetta)
 *   label({ pos, title, sub, color, icon }) · banner({ title, sub, color }) · suppress(p, buff)
 *   knight(p) · deckPos(p) · handPos(p) · showcasePos() · cameraPos() · args
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import useMatchStore from '../../match/matchStore';
import { CINE, envelope, stepCine, skipCine } from './runtime';
import { GpuParticles } from './gpuParticles';
import { SEQUENCES } from './sequences';
import { cineFor, CINE_CARDS, CINE_FX, ATTACK_DUR } from './timing';
import { raritySmoke, rarityOf } from './attack';
import { resetMotion } from './motion';
import { PC_W, PC_H } from '../PlayCard';
import { cineSpeed, reducedMotion } from './settings';
import { isPhone } from '../../ui/device';
import { play } from '../../audio/fateAudio';
import { synth } from '../../audio/cineSynth';
import GameIcon from '../../../components/GameIcon';
import { PLAY_ANIM } from '../../config';

/** Cavalieri che hanno finito l'ingresso: compaiono già al loro posto (niente volo dal mazzo) */
export const landedKnights = new Set();
/** Macchie dei buff nascoste mentre una sequenza disegna la sua (es. '2:tetano') */
export const suppressedStains = new Set();

const LIGHTS = 4;
let runSeq = 0;

export default function CineDirector({ layout }) {
  const { camera, size, gl } = useThree();
  const gpu = useMemo(() => new GpuParticles(), []);
  const root = useRef();
  const lights = useRef([]);
  const runs = useRef([]);
  const lightSlot = useRef(0);
  const [labels, setLabels] = useState([]);
  const [banner, setBanner] = useState(null);
  const show = useMatchStore((s) => s.showcase);

  useEffect(() => () => gpu.dispose(), [gpu]);

  /* ── una sequenza in esecuzione ── */
  function start(name, args, { wait = 0, onEnd } = {}) {
    const def = SEQUENCES[name];
    if (!def) { onEnd?.(); return; }
    const S = cineSpeed();
    const calm = reducedMotion();
    const run = { id: ++runSeq, name, t: -wait / S, S, cues: [], anims: [], objs: [], lightsUsed: [], suppress: [], after: [], onEnd, done: false };
    const toClock = (t) => CINE.clock + (t - run.t) * S;
    const api = {
      args,
      fast: S < 1,
      /* tavolo per telefono (camera dall'alto, tavolo stretto): le regie lo usano per stringere i cerchi */
      phone: isPhone(),
      knightScale: layout.knightScale,
      impact: () => {},
      at: (t, fn) => run.cues.push({ t, fn }),
      env: (ch, peak, o = {}) => {
        if (ch === 'slow' && S < 1) return;
        // meno movimento: niente scosse, aberrazione e sfocatura radiale, lampi più morbidi
        if (calm && (ch === 'shake' || ch === 'aberr' || ch === 'radial' || ch === 'push' || ch === 'roll' || ch === 'zoom')) return;
        const k = calm && ch === 'flash' ? 0.4 : S < 1 && (ch === 'shake' || ch === 'aberr' || ch === 'radial') ? 0.6 : 1;
        envelope(ch, peak * k, {
          at: toClock(o.at ?? Math.max(0, run.t)), attack: (o.attack ?? 0.12) * S, hold: (o.hold ?? 0) * S, release: (o.release ?? 0.5) * S, punch: o.punch,
        });
      },
      flash: (color, peak, release = 0.3) => { CINE.flashColor.set(color); api.env('flash', peak, { attack: 0.01, release, punch: true }); },
      focus: (v) => CINE.focusTarget.copy(v),
      emit: (o) => gpu.emit(o),
      add: (fx) => {
        root.current?.add(fx.obj);
        run.objs.push({ fx, t0: run.t });
        return fx;
      },
      anim: (fn) => run.anims.push({ fn, t0: Math.max(0, run.t) }),
      light: ({ pos, color = '#ffffff', peak = 5, attack = 0.1, hold = 0, release = 0.5, punch = false }) => {
        const L = lights.current[lightSlot.current++ % LIGHTS];
        const h = { pos: pos.clone() };
        if (!L) return h;
        L.color.set(color);
        L.userData = { h, peak, a: attack, hold, r: release, t0: run.t, run: run.id, punch };
        return h;
      },
      sound: (name2, o) => play(name2, o),
      synth: (name2, o = {}) => synth(name2, o.at ?? 0, o),
      label: (l) => {
        /* frase lunga al posto del nome: il nome va in grande, la frase sotto */
        if (l.title?.length > 22 && l.sub && l.sub.length < l.title.length) l = { ...l, title: l.sub, sub: l.title };
        /* Leggendaria: nome e spiegazione stanno già nel titolo grande, niente scritta doppia sotto */
        if (run.banner && !l.small && l.title === run.banner.title) { setBanner((b) => (b?.id === run.id ? { ...b, text: l.sub } : b)); run.banner.text = l.sub; return; }
        if (!l.small) run.label = l;
        const id = `${run.id}-${Math.random()}`;
        setLabels((ls) => [...ls, { ...l, id, run: run.id, pos: l.pos.clone() }]);
        setTimeout(() => setLabels((ls) => ls.filter((x) => x.id !== id)), (l.small ? 1300 : 2000));
      },
      banner: (b) => {
        const id = run.id;
        const same = run.label?.title === b.title;       // la scritta è già uscita: il titolo grande la sostituisce
        if (same) setLabels((ls) => ls.filter((x) => x.run !== id));
        run.banner = { ...b, id, text: run.banner?.text ?? (same ? run.label.sub : undefined) };
        setBanner(run.banner);
        setTimeout(() => setBanner((x) => (x?.id === id ? null : x)), 1800 * S);
      },
      onFinish: (fn) => run.after.push(fn),
      /* carte in mano che questa mossa distrugge (Sottrai giocata contro di te) */
      doomed: useMatchStore.getState().doomed,
      suppress: (p, buff) => { const k = `${p}:${buff}`; suppressedStains.add(k); run.suppress.push(k); },
      knight: (p) => new THREE.Vector3(...layout.knight[p]),
      deckPos: (p) => new THREE.Vector3(...layout.knightDeck[p]),
      handPos: (p) => (p === 1 ? new THREE.Vector3(0, layout.hand.y, layout.hand.z) : new THREE.Vector3(...layout.oppFan)),
      showcasePos: () => new THREE.Vector3(...layout.showcase.position),
      terrainPos: (p) => new THREE.Vector3(...layout.terrain[p]),
      cameraPos: () => camera.position.clone(),
    };
    run.api = api;
    run.dur = name === 'attack' ? ATTACK_DUR : name in CINE_FX ? CINE_FX[name] : (CINE_CARDS[name]?.dur ?? 1.5);
    /* le battute iniziali (a tempo 0) partono subito, le altre quando arriva il loro momento */
    const runDef = () => { CINE.running++; run.started = true; def(api); };
    if (wait > 0) run.pending = runDef; else runDef();
    runs.current.push(run);
    return run;
  }

  function finish(run, skipped = false) {
    if (run.done) return;
    run.done = true;
    if (run.started) CINE.running = Math.max(0, CINE.running - 1);
    for (const o of run.objs) { root.current?.remove(o.fx.obj); o.fx.dispose(); }
    for (const k of run.suppress) suppressedStains.delete(k);
    for (const L of lights.current) if (L.userData?.run === run.id) { L.intensity = 0; L.userData = null; }
    run.onEnd?.(skipped);
    for (const fn of run.after) fn();
  }

  /* ── carta giocata o Cavaliere che entra ── */
  useEffect(() => {
    if (!show) return undefined;
    const store = useMatchStore.getState();
    if (show.dest === 'attack') {
      const run = start('attack', { ...show }, {
        wait: 0.02,
        onEnd: () => { resetMotion(1); resetMotion(2); store.showDone(show.id); },
      });
      run.api.impact = () => store.attackImpact(show.id);
      store.showStarted(show.id);
      return () => { if (!run.done) finish(run, true); };
    }
    if (show.dest === 'fx') {
      const list = show.list.filter((ev) => SEQUENCES[ev.key]);
      let left = list.length;
      if (!left) { store.showDone(show.id); return undefined; }
      const own = list.map((ev) => start(ev.key, { by: ev.by, target: ev.target, n: ev.n, target_card: ev.target_card }, { onEnd: () => { if (--left === 0) store.showDone(show.id); } }));
      store.showStarted(show.id);
      return () => { for (const r of own) if (!r.done) finish(r, true); };
    }
    const id = show.card?.catalogId;
    const c = cineFor(id);
    if (!c) return undefined;
    if (show.dest === 'entrance' && c.kind === 'entrance') {
      const run = start(id, { p: show.by, card: show.card }, {
        onEnd: () => {
          landedKnights.add(show.card.id);
          useMatchStore.getState().entranceDone(show.id, show.card.id);
        },
      });
      /* il fumo prepara l'arrivo, poi si apre quando il Cavaliere si posa */
      const spot = { rarity: rarityOf(show.card), center: run.api.knight(show.by), w: PC_W * layout.knightScale, h: PC_H * layout.knightScale };
      raritySmoke(run.api, { ...spot, power: 0.55 });
      run.api.at(run.dur * 0.55, () => raritySmoke(run.api, spot));
      useMatchStore.getState().showStarted(show.id);
      return () => { if (!run.done) finish(run, true); };
    }
    if (show.dest !== 'entrance' && c.kind === 'play') {
      const run = start(id, { by: show.by, card: show.card, fx: show.fx ?? [], terrain: show.dest === 'terrain' }, { wait: PLAY_ANIM.in, onEnd: () => useMatchStore.getState().effectDone(show.id) });
      run.api.at(0, () => {
        const S = layout.showcase;
        raritySmoke(run.api, { rarity: rarityOf(show.card), center: run.api.showcasePos().add(new THREE.Vector3(0, -0.06, -0.06)), w: PC_W * S.scale, h: PC_H * S.scale, tilt: S.tilt, flat: false, power: 0.8 });
      });
      return () => { /* la sequenza finisce da sola: la carta può già essere in volo verso gli scarti */ void run; };
    }
    return undefined;
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── clic: salta le sequenze in corso ── */
  useEffect(() => {
    const el = gl.domElement;
    const onDown = () => {
      const active = runs.current.filter((r) => !r.done && r.started && r.name !== 'attack' && !(r.name in CINE_FX));   // l'attacco è breve: non si salta per sbaglio
      if (!active.length) return;
      skipCine();
      for (const r of active) finish(r, true);
      setBanner(null);
    };
    el.addEventListener('pointerdown', onDown);
    return () => el.removeEventListener('pointerdown', onDown);
  }, [gl]);

  /* priorità −1: i canali sono aggiornati prima della camera e degli altri componenti */
  useFrame((_, dtReal) => {
    const sdt = stepCine(dtReal);
    gsap.globalTimeline.timeScale(CINE.timeScale);
    const px = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / gl.getPixelRatio();
    gpu.update(sdt, px * gl.getPixelRatio());
    for (const run of runs.current) {
      if (run.done) continue;
      const dt = sdt / run.S;
      run.t += dt;
      if (run.pending && run.t >= 0) { const f = run.pending; run.pending = null; run.t = 0; f(); }
      if (!run.started) continue;
      for (const c of run.cues) if (!c.fired && run.t >= c.t) { c.fired = true; c.fn(); }
      for (const a of run.anims) if (!a.off) a.off = a.fn(run.t - a.t0, dt) === false;
      for (const o of run.objs) if (!o.off) {
        const alive = o.fx.update(run.t - o.t0, dt);
        if (alive === false) { o.off = true; o.fx.obj.visible = false; }
      }
      if (run.t >= run.dur) finish(run);
    }
    runs.current = runs.current.filter((r) => !r.done);
    /* luci della regia */
    for (const L of lights.current) {
      const u = L.userData;
      if (!u) continue;
      const run = runs.current.find((r) => r.id === u.run);
      if (!run) { L.intensity = 0; L.userData = null; continue; }
      const x = run.t - u.t0;
      let v;
      if (x < u.a) v = u.punch ? Math.sqrt(x / u.a) : x / u.a;
      else if (x < u.a + u.hold) v = 1;
      else v = Math.max(0, 1 - (x - u.a - u.hold) / u.r);
      if (u.punch && x >= u.a + u.hold) v = v * v;
      L.intensity = u.peak * v;
      L.position.copy(u.h.pos);
      if (x > u.a + u.hold + u.r) { L.intensity = 0; L.userData = null; }
    }
  }, -1);

  return (
    <>
      <group ref={root} />
      <primitive object={gpu.group} />
      {Array.from({ length: LIGHTS }, (_, i) => (
        <pointLight key={i} ref={(l) => { if (l) lights.current[i] = l; }} intensity={0} distance={5} decay={1.6} />
      ))}
      {labels.map((l) => (
        <Html key={l.id} position={[l.pos.x, 0.85, l.pos.z]} center style={{ pointerEvents: 'none' }} zIndexRange={[9, 0]}>
          <div className={`fate-z cine-label${l.small ? ' cine-label-sm' : ''}`} style={{ '--c': l.color }}>
            <div className="cine-label-title">{l.icon && <GameIcon name={l.icon} tone={l.color} size={l.small ? 16 : 22} />}{l.title}</div>
            {l.sub && <div className="cine-label-sub">{l.sub}</div>}
          </div>
        </Html>
      ))}
      {banner && (
        <Html key={banner.id} fullscreen style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="fate-z cine-banner" style={{ '--c': banner.color }}>
            <div className="cine-banner-title">{banner.title}</div>
            <div className="cine-banner-rule" />
            <div className="cine-banner-sub">{banner.sub}</div>
            {banner.text && <div className="cine-banner-text">{banner.text}</div>}
          </div>
        </Html>
      )}
    </>
  );
}
