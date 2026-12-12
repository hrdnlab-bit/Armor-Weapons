/*
 * ChestOpening.jsx — Forziere Iniziale: le prime 30 carte di chi si è appena registrato.
 *
 * Stesso forziere premium del Negozio (pack/PackChest3D.jsx) e stessa sequenza: cade dall'alto, si tocca,
 * il lucchetto salta, il coperchio si spalanca, le carte coperte escono una alla volta e si mettono in cerchio
 * attorno al forziere, poi si girano una dopo l'altra. Toccando una carta girata si legge il suo nome.
 *
 * Contenuto: esattamente un mazzo valido, 5 Cavalieri + 25 carte = 30 (services/starterChest.js).
 * `preview` (solo sviluppo, /lobby?forziere=prova): mostra un mazzo di prova e non salva niente.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CARD_CATALOG } from '../game/data/cardCatalog';
import backUrl from '../assets/dorso_carta.png';
import { play } from '../fate/audio/fateAudio';
import { getFxSettings, reducedMotion } from '../fate/scene/cine/settings';
import { claimStarterChest } from '../services/starterChest';
import { useAuth } from '../context/AuthContext';
import CardArt, { NoArtIcon } from './CardArt';
import { CHEST_SOUND, dropWhoosh } from './pack/chestSounds';
import { DECK_TOTAL, KNIGHTS_PER_PLAYER, EQUIP_DECK_SIZE } from '../engine/rules';
import TypeEmblem from './TypeEmblem';
import { t } from '../i18n';
import { uiScale } from '../services/uiScale';

/* la scena 3D (three + R3F) si carica solo quando serve */
const PackChest3D = lazy(() => import('./pack/PackChest3D'));

const SITE = { site: true };   // suoni del sito: volume fisso, non seguono le impostazioni del gioco
const sfx = (name, opts) => { try { play(name, { ...SITE, ...opts }); } catch { /* audio non disponibile */ } };
const RARITY = {
  leggendaria: { border: '#e0b84c', glow: '#ffd700', order: 0 },
  epica: { border: '#9b6fd0', glow: '#a855f7', order: 1 },
  rara: { border: '#3a72c8', glow: '#3b82f6', order: 2 },
  comune: { border: '#6a6a80', glow: '#9ca3af', order: 3 },
};
const TYPE_ORDER = { knight: 0, weapon: 1, shield: 2, item: 3, terrain: 4 };
const BY_ID = new Map(CARD_CATALOG.map((c) => [c.catalogId, c]));
const OUT_GAP = 0.15;          // secondi fra una carta e la successiva all'uscita
const FLY = 0.85;              // durata del volo di una carta
const FLIP_GAP = 0.09;         // secondi fra una carta girata e la successiva
const TOP = 62;                // spazio per il titolo
const BOTTOM = 138;            // spazio per testo e pulsante
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quick = () => getFxSettings().fast || reducedMotion();

const big = (W, H) => ({ x: W / 2, y: H * 0.53, h: Math.min(H * 0.8, W * 1.28) });
const ringCenter = (H) => (TOP + H - BOTTOM) / 2;
const small = (W, H) => ({ x: W / 2, y: ringCenter(H) + H * 0.02, h: Math.min(H * 0.4, W * 0.56) });

/* n posti su un ovale squadrato, distanziati secondo la misura delle carte (così non si toccano) */
function oval(n, rx, ry, w, h) {
  const N = 720; const pts = []; const len = [0];
  for (let k = 0; k <= N; k++) {
    const a = -Math.PI / 2 + (k / N) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a);
    pts.push({ x: rx * Math.sign(c) * Math.abs(c) ** 0.72, y: ry * Math.sign(s) * Math.abs(s) ** 0.72 });
    if (k) len.push(len[k - 1] + Math.max(Math.abs(pts[k].x - pts[k - 1].x) / w, Math.abs(pts[k].y - pts[k - 1].y) / h));
  }
  let k = 0;
  return Array.from({ length: n }, (_, i) => { const at = (i / n) * len[N]; while (len[k + 1] < at) k += 1; return pts[k]; });
}
const clear = (slots, w, h) => slots.every((a, i) => slots.every((b, j) => j <= i || Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h));
/** le carte più grandi che stanno in uno o due cerchi attorno al forziere senza coprirsi */
function ringLayout(W, H, n) {
  const cy = ringCenter(H); const hole = small(W, H).h;
  for (let w = Math.min(112 * uiScale(W, H), W * 0.2); w > 26; w -= 1) {
    const h = (w * 4) / 3; const g = Math.max(4, w * 0.08);
    const rx = Math.min(W / 2 - w / 2 - 8, 660 * uiScale(W, H)); const ry = (H - TOP - BOTTOM) / 2 - h / 2;
    for (const rings of [1, 2]) {
      const ix = rx - (rings - 1) * (w + g); const iy = ry - (rings - 1) * (h + g);
      if (ix - w / 2 < hole * 0.3 || iy - h / 2 < hole * 0.26) continue;
      const inner = rings === 1 ? 0 : Math.round((n * (ix / w + iy / h)) / ((ix + rx) / w + (iy + ry) / h));
      const slots = [...oval(n - inner, rx, ry, w + g, h + g), ...(inner ? oval(inner, ix, iy, w + g, h + g) : [])];
      if (clear(slots, w + 1, h + 1)) return { w, cx: W / 2, cy, slots };
    }
  }
  return { w: 26, cx: W / 2, cy, slots: oval(n, W / 2 - 22, (H - TOP - BOTTOM) / 2 - 18, 26, 35) };
}
/** volo a spirale dalla bocca del forziere al posto nel cerchio */
function spiral(end) {
  const N = 12; const R = Math.hypot(end.x, end.y); const a1 = Math.atan2(end.y, end.x); const xs = []; const ys = [];
  for (let k = 0; k <= N; k++) {
    const u = k / N; const e = 1 - (1 - u) ** 2.6; const a = a1 - (1 - e) * 1.9;
    xs.push(Math.cos(a) * R * e - end.x); ys.push(Math.sin(a) * R * e - Math.sin(Math.min(1, u * 2) * Math.PI) * 34 - end.y);
  }
  return { xs, ys };
}
function useSize() {
  const [s, set] = useState(() => ({ W: window.innerWidth, H: window.innerHeight }));
  useEffect(() => { const f = () => set({ W: window.innerWidth, H: window.innerHeight }); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return s;
}

/* ── Una carta: esce coperta dal forziere, raggiunge il cerchio, poi si gira ── */
function RingCard({ card, qty, index, slot, layout, up, picked, onPick }) {
  const r = RARITY[card.rarity?.id] ?? RARITY.comune;
  const special = r.order <= 2;
  const path = useMemo(() => spiral(slot), [slot]);
  const fly = { delay: index * OUT_GAP, duration: FLY };
  const label = `${card.name} · ${card.rarity?.label ?? ''}${qty > 1 ? ` · ×${qty}` : ''}`;
  return (
    <motion.button
      type="button" onClick={() => up && onPick(index)} aria-label={up ? label : undefined} tabIndex={up ? 0 : -1}
      className="absolute aspect-[3/4] pointer-events-auto"
      style={{ perspective: 700, width: layout.w, left: layout.cx + slot.x - layout.w / 2, top: layout.cy + slot.y - (layout.w * 2) / 3, zIndex: picked ? 5 : 1 }}
      initial={{ opacity: 0, x: path.xs[0], y: path.ys[0], scale: 0.2, rotate: -160 }}
      animate={{ opacity: 1, x: path.xs, y: path.ys, scale: [0.2, 1.15, 1], rotate: [-160, 6, 0] }}
      transition={{ opacity: { delay: fly.delay, duration: 0.1 }, x: { ...fly, ease: 'linear' }, y: { ...fly, ease: 'linear' }, scale: { ...fly, times: [0, 0.75, 1] }, rotate: { ...fly, times: [0, 0.8, 1], ease: 'easeOut' } }}
    >
      <motion.span
        className="absolute inset-0 block" style={{ transformStyle: 'preserve-3d' }}
        animate={{ rotateY: up ? 180 : 0, scale: picked ? 1.22 : 1 }} transition={{ rotateY: { duration: 0.5, ease: [0.4, 0, 0.2, 1] }, scale: { duration: 0.2 } }}
      >
        <span className="absolute inset-0 overflow-hidden rounded-md border border-fantasy-gold/50 shadow-[0_6px_16px_rgba(0,0,0,0.7)]" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          <img src={backUrl} alt="" draggable={false} className="h-full w-full object-cover" />
        </span>
        <span
          className="absolute inset-0 overflow-hidden rounded-md border-2"
          style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', borderColor: r.border, background: '#12101a', boxShadow: `0 0 ${special ? 20 : 8}px ${r.glow}${special ? 'aa' : '44'}` }}
        >
          <CardArt catalogId={card.catalogId} />
          <span className="relative flex h-full flex-col items-center justify-between p-1 text-center">
            <NoArtIcon catalogId={card.catalogId} className="flex flex-1 items-center"><TypeEmblem type={card.type} size={layout.w * 0.4} /></NoArtIcon>
            {layout.w >= 74 && <span className="block font-display font-semibold text-white" style={{ fontSize: Math.max(9, layout.w * 0.1), lineHeight: 1.1, textShadow: '0 1px 3px #000' }}>{card.name}</span>}
          </span>
          {qty > 1 && <span className="absolute right-0.5 top-0.5 rounded bg-black/75 px-1 text-[0.625rem] font-bold text-[#f4e6c8]">×{qty}</span>}
        </span>
      </motion.span>
    </motion.button>
  );
}

/* ══════════════════════════════════════════════════════
 * ChestOpening — Props: onClose, onCardsAdded, preview
 * ══════════════════════════════════════════════════════ */
export default function ChestOpening({ onClose, onCardsAdded, preview = null }) {
  const { user } = useAuth();
  const [phase, setPhase] = useState('wait');        // wait → fall → sealed → break → open → emerge → flip → done
  const [cards, setCards] = useState([]);            // [{ catalogId, quantity }]
  const [upTo, setUpTo] = useState(0);               // quante carte sono girate
  const [picked, setPicked] = useState(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);
  const { W, H } = useSize();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const drop = useCallback(() => setPhase((p) => (p === 'wait' ? 'fall' : p)), []);
  useEffect(() => { const id = setTimeout(drop, 8000); return () => clearTimeout(id); }, [drop]);
  useEffect(() => {
    if (phase !== 'fall') return undefined;
    dropWhoosh();
    const id = setTimeout(() => setPhase('sealed'), 1500);
    return () => clearTimeout(id);
  }, [phase]);
  /* con tante carte il suono di ognuna è più leggero di quello dei pacchetti */
  const onEvent = useCallback((name, v) => {
    if (name !== 'card') CHEST_SOUND[name]?.(v);
    else { sfx('deal', { volume: 0.6 }); if (v % 5 === 0) sfx('packCard', { volume: 0.8 }); }
  }, []);

  const shown = useMemo(() => cards
    .map((c) => ({ card: BY_ID.get(c.catalogId), qty: c.quantity }))
    .filter((x) => x.card)
    .sort((a, b) => (TYPE_ORDER[a.card.type] - TYPE_ORDER[b.card.type])
      || ((RARITY[a.card.rarity?.id]?.order ?? 3) - (RARITY[b.card.rarity?.id]?.order ?? 3))), [cards]);
  const n = shown.length;
  const layout = useMemo(() => ringLayout(W, H, n || 1), [W, H, n]);

  const handleOpen = useCallback(async () => {
    if (phase !== 'sealed' || !user) return;
    /* in parallelo con l'animazione */
    const claim = (preview ? Promise.resolve(preview) : claimStarterChest(user.id)).catch((e) => { console.error('Forziere iniziale:', e); setFailed(true); return []; });
    setPhase('break');
    await wait(1500);
    if (!alive.current) return;
    setPhase('open');
    const [got] = await Promise.all([claim, wait(1600)]);
    if (!alive.current) return;
    setCards(got ?? []);
    setPhase(got?.length ? 'emerge' : 'done');
  }, [phase, user, preview]);

  /* dopo l'ultima carta nel cerchio si girano una alla volta, nell'ordine del cerchio */
  useEffect(() => {
    if (phase !== 'emerge' || !n) return undefined;
    const id = setTimeout(() => setPhase('flip'), ((n - 1) * OUT_GAP + FLY + 0.35) * 1000);
    return () => clearTimeout(id);
  }, [phase, n]);
  useEffect(() => {
    if (phase !== 'flip') return undefined;
    if (quick()) { sfx('cardReveal'); setUpTo(n); }
    if (upTo >= n || quick()) { const id = setTimeout(() => { sfx('packSparkle', { volume: 0.7 }); setPhase('done'); }, 600); return () => clearTimeout(id); }
    const id = setTimeout(() => { if (upTo % 2 === 0) sfx('cardReveal', { volume: 0.7 }); setUpTo(upTo + 1); }, FLIP_GAP * 1000);
    return () => clearTimeout(id);
  }, [phase, upTo, n]);

  const handleClose = useCallback(() => {
    sfx('click');
    onCardsAdded?.(cards);
    onClose?.();
  }, [onClose, onCardsAdded, cards]);

  const total = cards.reduce((s, c) => s + c.quantity, 0);
  const ring = n > 0 && ['emerge', 'flip', 'done'].includes(phase);
  const sel = picked != null ? shown[picked] : null;

  return (
    <motion.div
      className="fixed inset-0 z-[200] overflow-hidden" role="dialog" aria-modal="true" aria-label={t('chest.contents')}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
    >
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 60%, #1e140c 0%, #0a0706 55%, #030202 100%)' }} />
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <PackChest3D
            kind="premium" phase={['flip', 'done'].includes(phase) ? 'emerge' : phase} frame={ring ? small : big} count={n} gap={OUT_GAP}
            onReady={drop} onEvent={onEvent} onClick={handleOpen} style={{ cursor: phase === 'sealed' ? 'pointer' : 'default' }}
          />
        </Suspense>
      </div>

      <div className="absolute inset-0 pointer-events-none">
        {/* ombra dietro ai testi in basso: il pavimento illuminato è chiaro */}
        <div className="absolute inset-x-0 bottom-0 h-52" style={{ background: 'linear-gradient(to top, rgba(3,2,2,0.92) 35%, transparent)' }} />
        {ring && (
          <motion.h2 className="absolute inset-x-0 top-4 text-center font-display font-bold text-xl sm:text-2xl text-fantasy-gold tracking-wider" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            {t('chest.contents')}
          </motion.h2>
        )}
        {ring && shown.map(({ card, qty }, i) => (
          <RingCard key={card.catalogId} card={card} qty={qty} index={i} slot={layout.slots[i]} layout={layout} up={phase === 'done' || i < upTo} picked={picked === i} onPick={(k) => setPicked((p) => (p === k ? null : k))} />
        ))}

        <AnimatePresence>
          {phase === 'sealed' && (
            <motion.div key="hint" className="absolute inset-x-0 bottom-[7%] flex flex-col items-center px-4 text-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <button
                type="button" onClick={handleOpen} className="pointer-events-auto px-7 py-3 rounded-xl font-display font-bold tracking-wider text-sm"
                style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#140c04', boxShadow: '0 0 30px rgba(201,168,76,0.35)' }}
              >
                {t('chest.tap')}
              </button>
              <p className="text-[#d9cfbd] text-sm mt-3">{t('chest.sub', { n: DECK_TOTAL })}</p>
            </motion.div>
          )}
          {phase === 'done' && (
            <motion.div key="done" className="absolute inset-x-0 bottom-4 flex flex-col items-center px-4 text-center" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
              <p className="mb-3 flex min-h-10 max-w-xl items-center justify-center text-sm text-[#d9cfbd]" aria-live="polite">
                {sel ? <span><strong className="font-display text-base text-white">{sel.card.name}</strong> · {sel.card.rarity?.label}{sel.qty > 1 && ` · ×${sel.qty}`}</span>
                  : total > 0 ? t('chest.added', { total, k: KNIGHTS_PER_PLAYER, c: EQUIP_DECK_SIZE }) : t(failed ? 'chest.failed' : 'chest.already')}
              </p>
              <button
                type="button" onClick={handleClose}
                className="pointer-events-auto px-10 py-3 rounded-xl font-display font-bold text-sm tracking-wider transition hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#0a0a0f', boxShadow: '0 0 24px rgba(201,168,76,0.35)' }}
              >
                {t('chest.continue')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
