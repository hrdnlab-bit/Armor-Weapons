/*
 * PackOpening.jsx — Apertura del forziere comune (modello standard) o leggendario (modello premium): `count` carte.
 *
 *  1. fall    — il forziere cade dall'alto e rompe il pavimento; sealed — aspetta (tocca il forziere o il pulsante)
 *  2. break   — colpi dall'interno, il lucchetto si spezza e cade
 *  3. open    — il coperchio si spalanca sulle cerniere: luce, scintille, polvere
 *  4. emerge  — le carte escono dal forziere una alla volta, coperte, e si mettono in cerchio attorno
 *  5. reveal  — si girano dalla meno rara alla più rara; le Epiche e le Leggendarie prima
 *               tremano e si accendono (attesa), poi esplodono: scintille, braci, fumo, anelli,
 *               per le Leggendarie anche una colonna di luce e lo schermo che vibra
 *  6. done    — riepilogo e «Riscatta»
 * «Salta» gira tutto subito; un clic su una carta coperta la gira in anticipo.
 * La scena 3D è in pack/PackChest3D.jsx, le particelle sopra le carte in pack/FxCanvas.jsx.
 * Salvataggio: user_collection via Supabase (come prima).
 */
import { lazy, Suspense, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import { generatePack } from '../services/packOdds';
import { CHEST_SIZE } from '../services/shopPacks';
import { uiScale } from '../services/uiScale';
import backUrl from '../assets/dorso_carta.png';
import { play } from '../fate/audio/fateAudio';
import { addCardsToCollection } from '../services/collection';
import { useAuth } from '../context/AuthContext';
import CardArt, { NoArtIcon } from './CardArt';
import TypeEmblem from './TypeEmblem';
import FxCanvas from './pack/FxCanvas';
import { t } from '../i18n';
import { CHEST_SOUND, dropWhoosh } from './pack/chestSounds';
import { getFxSettings, reducedMotion } from '../fate/scene/cine/settings';

const PackChest3D = lazy(() => import('./pack/PackChest3D'));
/** dove sta il forziere: grande al centro, poi più piccolo in mezzo al cerchio di carte */
const packFrame = (W, H) => ({ x: W / 2, y: H * 0.53, h: Math.min(H * 0.8, W * 1.28) });
const CENTER = 0.465;
const ringFrame = (W, H) => ({ x: W / 2, y: H * (CENTER + 0.03), h: Math.min(H * 0.48, W * 0.74) });
/** dieci carte su schermi larghi: metà a sinistra e metà a destra del forziere, su due file; si riempiono a turno */
function sideLayout(W, H, n) {
  const inner = H * 0.19; const gap = H * 0.022; const half = n / 2; const top = Math.ceil(half / 2);
  const w = Math.min(H * 0.205, (W * 0.5 - inner - gap * top - 16) / top, 230 * uiScale(W, H)); const h = (w * 4) / 3;
  const slots = Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / 2); const up = k < top; const col = up ? k : k - top; const row = up ? top : half - top;
    const x = inner + gap + w / 2 + (col + (top - row) / 2) * (w + gap);
    return { x: i % 2 ? x : -x, y: (up ? -0.5 : 0.5) * (h + gap) };
  });
  return { w, cx: W / 2, cy: H * 0.45, slots };
}
/** il cerchio: misura delle carte, raggi e posto di ognuna (la prima in alto, poi in senso orario) */
function ringLayout(W, H, n) {
  if (n > 6 && W > H * 1.2) return sideLayout(W, H, n);
  const full = n > 6; const cap = 150 * uiScale(W, H);
  const w = full ? Math.min(H * 0.158, W * 0.19, cap) : Math.min(H * 0.152, W * 0.235, cap);
  const rx = Math.min(W * 0.5 - w * 0.5 - 12, H * 0.47); const ry = Math.min(H * 0.295, H * CENTER - w * 0.667 - 58);
  return { w, cx: W / 2, cy: H * CENTER, slots: Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { x: Math.cos(a) * rx, y: Math.sin(a) * ry }; }) };
}
/** volo a spirale dalla bocca del forziere al posto nel cerchio (spostamenti rispetto al posto finale) */
function spiral(layout, i) {
  const end = layout.slots[i]; const N = 16; const xs = []; const ys = []; const times = [];
  for (let k = 0; k <= N; k++) {
    const u = k / N; const e = 1 - (1 - u) ** 2.6; const d = -(1 - e) * 2.3; const c = Math.cos(d); const s = Math.sin(d);
    const p = { x: end.x * c - end.y * s, y: end.x * s + end.y * c };
    const r = e * (1 + 0.16 * Math.sin(Math.PI * u)); const lift = Math.sin(Math.min(1, u * 2.2) * Math.PI) * -0.09 * layout.cy;
    xs.push(p.x * r - end.x); ys.push(p.y * r + lift - end.y); times.push(u);
  }
  return { xs, ys, times };
}
function useSize() {
  const [s, set] = useState(() => ({ W: window.innerWidth, H: window.innerHeight }));
  useEffect(() => { const f = () => set({ W: window.innerWidth, H: window.innerHeight }); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return s;
}
const SITE = { site: true };
const sfx = (name, opts) => { try { play(name, { ...SITE, ...opts }); } catch { /* audio non disponibile */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* "Animazioni rapide" o "meno movimento" del sistema: pause più corte (le carte volano comunque per intero) */
const pace = () => (getFxSettings().fast || reducedMotion() ? 0.55 : 1);
const paced = (ms) => wait(ms * pace());

/* ── Rarità ───────────────────────────────────────── */
const RARITY = {
  comune: { rank: 0, border: '#6a6a80', glow: 'rgba(150,150,170,0.35)', fx: 'dust', tension: 0, hold: 0.55 },
  rara: { rank: 1, border: '#3a72c8', glow: 'rgba(70,140,230,0.55)', fx: 'glint', tension: 0.25, hold: 0.85 },
  epica: { rank: 2, border: '#9b6fd0', glow: 'rgba(168,85,247,0.6)', fx: 'arcane', tension: 0.75, hold: 1.25 },
  leggendaria: { rank: 3, border: '#e0b84c', glow: 'rgba(255,200,80,0.7)', fx: 'regal', tension: 1.25, hold: 1.9 },
};
const rar = (c) => RARITY[c.rarity?.id] ?? RARITY.comune;
const outGap = (n) => (n > 6 ? 0.3 : 0.46);      // secondi tra una carta e l'altra all'uscita dal forziere
const FLY = 0.95;                // durata del volo di una carta


/* ── Una carta: esce dal forziere, aspetta, trema (se rara), si gira ── */
function PackCard({ card, index, state, onClick, cardRef, layout, gap }) {
  const path = useMemo(() => spiral(layout, index), [layout, index]);
  const at = layout.slots[index];
  const r = rar(card);
  const special = r.rank >= 2;
  const legendary = r.rank === 3;
  const up = state === 'up';
  const tense = state === 'tense';
  return (
    <motion.button
      ref={cardRef}
      type="button"
      onClick={() => onClick(index)}
      aria-label={up ? `${card.name} · ${card.rarity?.label}` : t('pack.flip')}
      className="absolute aspect-[3/4] cursor-pointer"
      style={{ perspective: 900, width: layout.w, left: layout.cx + at.x - layout.w / 2, top: layout.cy + at.y - (layout.w * 2) / 3, zIndex: state === 'tense' ? 5 : 1 }}
      /* esce dalla bocca del forziere e raggiunge il suo posto con una spirale */
      initial={{ opacity: 0, x: path.xs[0], y: path.ys[0], scale: 0.12, rotate: -200 }}
      animate={{ opacity: [0, 1, 1], x: path.xs, y: path.ys, scale: [0.12, 1.16, 1], rotate: [-200, 8, 0] }}
      transition={{ delay: index * gap, duration: FLY, x: { delay: index * gap, duration: FLY, times: path.times, ease: 'linear' }, y: { delay: index * gap, duration: FLY, times: path.times, ease: 'linear' }, opacity: { delay: index * gap, duration: FLY, times: [0, 0.12, 1] }, scale: { delay: index * gap, duration: FLY, times: [0, 0.72, 1], ease: 'easeOut' }, rotate: { delay: index * gap, duration: FLY, times: [0, 0.8, 1], ease: 'easeOut' } }}
    >
      {/* alone della rarità: si accende durante l'attesa e resta acceso dopo */}
      <motion.span
        className="absolute -inset-[22%] rounded-[30%] pointer-events-none"
        style={{ background: `radial-gradient(circle, ${r.glow} 0%, transparent 68%)` }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={up
          ? { opacity: special ? [1, 0.85] : [0.9, 0.5], scale: special ? [1.5, 1.15] : [1.15, 1] }
          : tense ? { opacity: [0.2, 0.9, 0.4, 1], scale: [0.8, 1.05, 0.9, 1.15] } : { opacity: 0, scale: 0.6 }}
        transition={{ duration: tense ? r.tension : 0.7, ease: 'easeOut' }}
      />
      {/* raggi rotanti dietro alle Leggendarie */}
      {legendary && up && (
        <motion.span
          className="absolute -inset-[55%] pointer-events-none"
          style={{ background: 'conic-gradient(from 0deg, transparent 0 8%, rgba(255,215,0,0.35) 10%, transparent 12% 33%, rgba(255,215,0,0.3) 35%, transparent 37% 58%, rgba(255,215,0,0.35) 60%, transparent 62% 83%, rgba(255,215,0,0.3) 85%, transparent 87%)', maskImage: 'radial-gradient(circle, #000 25%, transparent 70%)', WebkitMaskImage: 'radial-gradient(circle, #000 25%, transparent 70%)' }}
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ opacity: [0, 1, 0.75], rotate: 90 }}
          transition={{ opacity: { duration: 1 }, rotate: { duration: 9, ease: 'linear', repeat: Infinity } }}
        />
      )}
      <motion.span
        className="absolute inset-0 block"
        style={{ transformStyle: 'preserve-3d' }}
        animate={up
          ? { rotateY: 180, y: 0, x: 0, rotate: 0, scale: special ? [1.25, 1] : [1.06, 1] }
          : tense ? { x: [0, -2, 2, -3, 3, -2, 2, 0], rotate: [0, -1, 1, -1.5, 1.5, 0], y: [0, -6, -10], scale: [1, 1.04, 1.08] } : {}}
        transition={up
          ? { rotateY: { duration: special ? 0.45 : 0.55, ease: [0.4, 0, 0.2, 1] }, scale: { duration: 0.6, ease: 'easeOut' } }
          : { duration: r.tension, ease: 'easeIn' }}
      >
        <span className="absolute inset-0 rounded-lg overflow-hidden border border-fantasy-gold/50 shadow-[0_10px_24px_rgba(0,0,0,0.7)]" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          <img src={backUrl} alt="" draggable={false} className="w-full h-full object-cover" />
          {tense && <motion.span className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 50%, ${r.glow}, transparent 70%)`, mixBlendMode: 'screen' }} animate={{ opacity: [0, 1, 0.6, 1] }} transition={{ duration: r.tension }} />}
        </span>
        <span
          className="absolute inset-0 rounded-lg overflow-hidden border-2"
          style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', borderColor: r.border, background: '#12121a', boxShadow: `0 0 ${special ? 30 : 12}px ${r.glow}` }}
        >
          <CardArt catalogId={card.catalogId} />
          <span className="relative h-full p-1.5 flex flex-col items-center justify-between text-center">
            <NoArtIcon catalogId={card.catalogId} className="flex flex-1 items-center"><TypeEmblem type={card.type} size={40} /></NoArtIcon>
            <span>
              <span className="block font-display font-semibold text-white text-[0.5625rem] sm:text-[0.6875rem] leading-tight" style={{ textShadow: '0 1px 3px #000' }}>{card.name}</span>
              <span className="block text-[0.5rem] sm:text-[0.625rem] font-bold mt-0.5" style={{ color: r.border }}>{card.rarity?.label}</span>
            </span>
          </span>
          {/* riflesso che attraversa la carta appena girata */}
          {up && (
            <motion.span
              className="absolute inset-0 pointer-events-none"
              style={{ background: `linear-gradient(105deg, transparent 30%, ${r.glow} 50%, transparent 70%)` }}
              initial={{ x: '-130%' }} animate={{ x: '140%' }} transition={{ delay: 0.25, duration: 0.8, ease: 'easeOut' }}
            />
          )}
        </span>
      </motion.span>
    </motion.button>
  );
}

/* ═══════════ Componente principale ═══════════ */
/** Il forziere è già pagato: niente «Annulla»; se il salvataggio fallisce la finestra resta aperta e si riprova */
export default function PackOpening({ packTier = 'standard', typeFilter = null, count = CHEST_SIZE, onClose, onCardsAdded, title }) {
  const { user } = useAuth();
  const [phase, setPhase] = useState('wait');     // wait | fall | sealed | break | open | emerge | done
  const size = useSize();
  const layout = useMemo(() => ringLayout(size.W, size.H, count), [size, count]);
  const gap = outGap(count);
  const [speed] = useState(pace);
  const [cards, setCards] = useState([]);
  const [states, setStates] = useState([]);       // 'down' | 'tense' | 'up' per carta
  const [column, setColumn] = useState(null);     // colonna di luce della Leggendaria { x, id }
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const fx = useRef(null);
  const cardEls = useRef([]);
  const live = useRef([]);                         // stato vero delle carte (per i timer)
  const deck = useRef([]);                         // le carte estratte (i timer non vedono lo stato)
  const alive = useRef(true);
  const skipped = useRef(false);
  const shake = useAnimationControls();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /* il forziere cade appena la scena è pronta (o comunque dopo 6 secondi) */
  const drop = useCallback(() => setPhase((p) => (p === 'wait' ? 'fall' : p)), []);
  useEffect(() => { const id = setTimeout(drop, 6000); return () => clearTimeout(id); }, [drop]);
  useEffect(() => {
    if (phase !== 'fall') return undefined;
    dropWhoosh();
    const id = setTimeout(() => setPhase('sealed'), 1500 * speed);
    return () => clearTimeout(id);
  }, [phase, speed]);
  const onEvent = useCallback((name, v) => {
    CHEST_SOUND[name]?.(v);
    if (name === 'impact') shake.start({ x: [0, -10, 9, -6, 4, 0], y: [0, 14, -9, 6, -3, 0], transition: { duration: 0.5 } });
    if (name === 'slam') shake.start({ y: [0, -8, 5, -2, 0], transition: { duration: 0.35 } });
  }, [shake]);

  const setCard = (i, s) => {
    live.current[i] = s;
    setStates([...live.current]);
  };

  /* la carta si gira: particelle, suono e scossa secondo la rarità */
  const reveal = useCallback((i, quiet = false) => {
    const card = deck.current[i];
    if (!card || live.current[i] === 'up') return;
    const r = rar(card);
    setCard(i, 'up');
    const el = cardEls.current[i];
    const box = el?.getBoundingClientRect();
    const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
    const y = box ? box.top + box.height / 2 : window.innerHeight / 3;
    fx.current?.burst(x, y, quiet ? 'dust' : r.fx);
    if (quiet) return;
    sfx('cardReveal');
    if (r.rank === 1) sfx('packRare', { delay: 0.05 });
    if (r.rank === 2) {
      sfx('packEpic', { delay: 0.02 });
      sfx('packWhoosh', { volume: 0.8 });
      shake.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.4 } });
    }
    if (r.rank === 3) {
      sfx('packBoom');
      sfx('packLegend', { delay: 0.05 });
      sfx('packWhoosh', { delay: 0.1 });
      setColumn({ x, id: Date.now() });
      shake.start({ x: [0, -14, 12, -10, 8, -5, 3, 0], y: [0, 6, -6, 4, -3, 2, 0], transition: { duration: 0.75 } });
    }
  }, [shake]);

  /* attesa (tremore e luce) prima di girare le carte più rare */
  const tenseThenReveal = useCallback(async (i) => {
    const card = deck.current[i];
    if (!card || live.current[i] !== 'down') return;
    const r = rar(card);
    if (r.tension > 0) {
      setCard(i, 'tense');
      if (r.rank >= 2) sfx('packWhoosh', { volume: 0.6 });
      await paced(r.tension * 1000);
      if (!alive.current) return;
    }
    reveal(i);
  }, [reveal]);

  const run = useCallback(async () => {
    if (phase !== 'sealed') return;
    const rolled = generatePack(packTier, typeFilter, Math.random, count);
    deck.current = rolled;
    setCards(rolled);
    live.current = rolled.map(() => 'down');
    setStates([...live.current]);
    /* 1 — il lucchetto sbatte tre volte, poi salta (i suoni arrivano da onEvent) */
    setPhase('break');
    await wait(1500 * speed);
    if (!alive.current) return;
    /* 2 — il coperchio si spalanca e batte sulle cerniere; esce la luce */
    setPhase('open');
    await wait(1650 * speed);
    if (!alive.current) return;
    /* 3 — le carte escono una alla volta e fanno cerchio intorno al forziere */
    setPhase('emerge');
    await wait((rolled.length * gap + 0.9) * 1000);
    if (!alive.current || skipped.current) return;
    /* 4 — rivelazione: dalla meno rara alla più rara */
    const order = rolled.map((c, i) => i).sort((a, b) => rar(rolled[a]).rank - rar(rolled[b]).rank || a - b);
    for (const i of order) {
      if (!alive.current || skipped.current) return;
      if (live.current[i] !== 'down') continue;
      await tenseThenReveal(i);
      await paced(rar(rolled[i]).hold * (count > 6 ? 700 : 1000));
    }
    if (!alive.current || skipped.current) return;
    await wait(400);
    sfx('armor');
    setPhase('done');
  }, [phase, packTier, typeFilter, count, gap, tenseThenReveal, speed]);

  const skip = useCallback(() => {
    skipped.current = true;
    deck.current.forEach((_, i) => { if (live.current[i] !== 'up') reveal(i, true); });
    sfx('cardReveal');
    setTimeout(() => { if (alive.current) setPhase('done'); }, 700);
  }, [reveal]);

  const onCardClick = useCallback((i) => {
    if (phase !== 'emerge' || live.current[i] !== 'down') return;
    tenseThenReveal(i);
  }, [phase, tenseThenReveal]);

  const saveAndClose = useCallback(async () => {
    if (!user || cards.length === 0) { onClose?.(); return; }
    setSaving(true);
    setFailed(false);
    try {
      const saved = await addCardsToCollection(user.id, cards.map((c) => ({ catalogId: c.catalogId })));
      if (!saved.length) throw new Error('carte non salvate');
      sfx('save');
      onCardsAdded?.(cards);
      onClose?.();
    } catch (err) {
      console.error('Forziere:', err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }, [user, cards, onClose, onCardsAdded]);

  const showCards = phase === 'emerge' || phase === 'done';
  const best = useMemo(() => cards.reduce((m, c) => Math.max(m, rar(c).rank), 0), [cards]);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[200] overflow-hidden"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        style={{ background: 'radial-gradient(ellipse at 50% 62%, #2a1b0f 0%, #0b0806 58%, #030202 100%)' }}
      >
        <motion.div className="absolute inset-0" animate={shake}>
          {/* forziere 3D: in basso al centro, scende quando escono le carte */}
          {/* la tela copre tutto lo schermo: coperchio, fumo e braci non hanno più bordi contro cui tagliarsi */}
          <div className="absolute inset-0">
            <Suspense fallback={null}>
              <PackChest3D kind={packTier === 'premium' ? 'premium' : 'standard'} frame={showCards ? ringFrame : packFrame} count={count} gap={phase === 'emerge' || phase === 'done' ? gap / speed : gap} pace={speed} onReady={drop} onEvent={onEvent} phase={phase === 'done' ? 'emerge' : phase} onClick={phase === 'sealed' ? run : undefined} style={{ cursor: phase === 'sealed' ? 'pointer' : 'default' }} />
            </Suspense>
          </div>

          {/* colonna di luce della Leggendaria */}
          <AnimatePresence>
            {column && (
              <motion.div
                key={column.id}
                className="absolute top-0 bottom-0 pointer-events-none"
                style={{ left: column.x - 90 * uiScale(), width: 180 * uiScale(), background: 'linear-gradient(90deg, transparent, rgba(255,214,120,0.55) 40%, rgba(255,250,220,0.85) 50%, rgba(255,214,120,0.55) 60%, transparent)', mixBlendMode: 'screen', transformOrigin: '50% 100%', zIndex: 25 }}
                initial={{ scaleY: 0, scaleX: 0.3, opacity: 0 }}
                animate={{ scaleY: 1, scaleX: [0.3, 1.2, 0.8], opacity: [0, 1, 0] }}
                transition={{ duration: 1.6, ease: 'easeOut' }}
                onAnimationComplete={() => setColumn(null)}
              />
            )}
          </AnimatePresence>
          {/* lampo a tutto schermo quando esce una Leggendaria */}
          <AnimatePresence>
            {column && <motion.div key={`f${column.id}`} className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 30%, rgba(255,230,160,0.5), transparent 60%)', zIndex: 24 }} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ duration: 0.9 }} />}
          </AnimatePresence>

          {/* titolo del pacchetto e invito */}
          <AnimatePresence>
            {phase === 'sealed' && (
              <motion.div className="absolute inset-x-0 top-[9%] text-center px-4 z-20" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                <p className="font-display font-bold text-2xl sm:text-3xl tracking-wide" style={{ color: '#e8c870', textShadow: '0 2px 14px #000' }}>{title}</p>
                <p className="text-xs uppercase tracking-[0.3em] text-[#a9a3b3] mt-2">{t('shop.contentsMix', { n: count })}</p>
                {typeFilter && <span className="flex justify-center mt-3"><TypeEmblem type={typeFilter} size={44} /></span>}
              </motion.div>
            )}
          </AnimatePresence>

          {/* le carte */}
          {showCards && (
            <div className="absolute inset-0 z-20 pointer-events-none [&>button]:pointer-events-auto">
              {cards.map((c, i) => (
                <PackCard key={i} card={c} index={i} state={states[i]} onClick={onCardClick} layout={layout} gap={gap} cardRef={(el) => { cardEls.current[i] = el; }} />
              ))}
            </div>
          )}
        </motion.div>

        <FxCanvas ref={fx} />

        {/* comandi */}
        <div className="absolute inset-x-0 bottom-[6%] flex flex-col items-center gap-3 px-4 z-40">
          {phase === 'sealed' && (
            <>
              <motion.button
                type="button" onClick={run}
                className="px-7 py-3 rounded-xl font-display font-bold tracking-wider text-sm"
                style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#140c04', boxShadow: '0 0 30px rgba(201,168,76,0.35)' }}
                animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 2.2, repeat: Infinity }}
              >
                {t('pack.seal')}
              </motion.button>
            </>
          )}
          {phase === 'emerge' && (
            <button type="button" onClick={skip} className="px-5 py-2 rounded-lg border border-fantasy-gold/40 text-fantasy-gold-light text-xs font-display tracking-widest uppercase hover:bg-fantasy-gold/10 transition">
              {t('pack.skip')}
            </button>
          )}
          {phase === 'done' && (
            <motion.div className="w-full max-w-sm text-center" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <h3 className="font-display font-bold text-xl mb-4" style={{ color: best === 3 ? '#ffd36a' : best === 2 ? '#c9a0ff' : '#f4e6c8', textShadow: '0 2px 10px #000' }}>
                {t('pack.got')}
              </h3>
              {failed && <p role="alert" className="mb-2 text-sm text-[#ff9c8a]">{t('booster.saveErrorN')}</p>}
              <button
                type="button" onClick={saveAndClose} disabled={saving}
                className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider transition disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#0a0a0f' }}
              >
                {saving ? t('pack.saving') : failed ? t('booster.retry') : t('pack.claim')}
              </button>
            </motion.div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
