/**
 * pack/BoosterOpening.jsx — Apertura di una busta: 1 carta (bustina singola) o 5 carte (buste a tema e miste).
 * La scena 3D è in pack/BoosterScene.jsx.
 *
 * Con 5 carte, dalla busta esce il mazzetto; le carte vanno ognuna al suo posto e si girano dalla meno rara
 * alla più rara (Epiche e Leggendarie tremano prima). Un clic gira una carta in anticipo, «Salta» le gira tutte;
 * alla fine un clic le ingrandisce.
 *
 * Le carte si salvano nella collezione con «Riscatta»; se il salvataggio fallisce la finestra resta aperta e si
 * può riprovare. `packId`: pacchetto già in possesso (Lobby), che viene segnato come aperto dopo il salvataggio.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { effectiveOdds, generatePack } from '../../services/packOdds';
import { addCardsToCollection } from '../../services/collection';
import { redeemPack } from '../../services/packs';
import { useAuth } from '../../context/AuthContext';
import { getFxSettings, reducedMotion } from '../../fate/scene/cine/settings';
import { BOOSTER_SOUND } from './chestSounds';
import { t } from '../../i18n';

const BoosterScene = lazy(() => import('./BoosterScene'));
/* durata di ogni fase animata (ms) e fase successiva */
const TIMES = { enter: 1300, cut: 1500, extract: 2000, flip: 2300, spread: 1000 };
const NEXT_ONE = { enter: 'idle', cut: 'extract', extract: 'flip', flip: 'done' };
const NEXT_MANY = { enter: 'idle', cut: 'extract', extract: 'spread', spread: 'reveal' };
/* per rarità: attesa prima di girarsi e pausa dopo (ms) */
const RANK = { comune: 0, rara: 1, epica: 2, leggendaria: 3 };
const TENSE = [0, 0, 750, 1200];
const HOLD = [480, 700, 1300, 1900];
const rankOf = (c) => RANK[c.rarity?.id] ?? 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const GOLD_BTN = { background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#140c04' };

/** `pack`: { tier, typeFilter, count, front, accent, name } — vedi services/shopPacks.js */
export default function BoosterOpening({ pack, packId = null, allowCancel = false, onClose, onCardsAdded }) {
  const { user } = useAuth();
  const [cards] = useState(() => generatePack(pack.tier, pack.typeFilter, Math.random, pack.count));
  const odds = useMemo(() => effectiveOdds(pack.tier, pack.typeFilter), [pack]);
  const many = cards.length > 1;
  const [phase, setPhase] = useState('wait');
  const [flat, setFlat] = useState(false);          // senza 3D: si mostra l'elenco delle carte
  const [states, setStates] = useState(() => cards.map(() => 'down'));
  const live = useRef(states);
  const quiet = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = useRef(false);
  const shake = useAnimationControls();
  const best = Math.max(...cards.map(rankOf));
  const legendary = best === 3;

  useEffect(() => {
    if (!TIMES[phase]) return undefined;
    const id = setTimeout(() => setPhase((many ? NEXT_MANY : NEXT_ONE)[phase]), TIMES[phase]);
    return () => clearTimeout(id);
  }, [phase, many]);
  /* senza 3D (errore o attesa troppo lunga) le carte si possono riscattare lo stesso */
  const ready = useCallback((err) => {
    if (err) setFlat(true);
    setPhase((p) => (p === 'wait' ? (err ? 'done' : 'enter') : p));
  }, []);
  useEffect(() => {
    if (phase !== 'wait') return undefined;
    const id = setTimeout(() => ready(true), 15000);
    return () => clearTimeout(id);
  }, [phase, ready]);

  const jolt = useCallback((big) => shake.start({ x: [0, -8, 7, -5, 3, 0], y: [0, 5, -4, 2, 0], transition: { duration: big ? 0.6 : 0.4 } }), [shake]);
  const onEvent = useCallback((name, i) => {
    if (name === 'burst') {
      if (quiet.current) return;
      const r = rankOf(cards[i]);
      BOOSTER_SOUND.card(r);
      if (r >= 2) jolt(r === 3);
      return;
    }
    if (name === 'rise' && many) { BOOSTER_SOUND.deck(cards.length); return; }
    BOOSTER_SOUND[name]?.(legendary);
    if (name === 'reveal') jolt(legendary);
  }, [cards, many, legendary, jolt]);

  const put = useCallback((i, s) => { live.current = live.current.map((x, j) => (j === i ? s : x)); setStates(live.current); }, []);
  /** gira una carta: Epiche e Leggendarie prima tremano */
  const turn = useCallback(async (i) => {
    if (live.current[i] !== 'down') return;
    const r = rankOf(cards[i]);
    if (TENSE[r]) {
      put(i, 'tense');
      BOOSTER_SOUND.tense();
      await wait(TENSE[r]);
      if (live.current[i] !== 'tense') return;
    }
    if (!quiet.current) BOOSTER_SOUND.turn(r);
    put(i, 'up');
  }, [cards, put]);

  /* rivelazione: dalla meno rara alla più rara */
  useEffect(() => {
    if (phase !== 'reveal') return undefined;
    let on = true;
    const pace = getFxSettings().fast || reducedMotion() ? 0.55 : 1;
    (async () => {
      const order = cards.map((_, i) => i).sort((a, b) => rankOf(cards[a]) - rankOf(cards[b]) || a - b);
      for (const i of order) {
        while (on && live.current[i] === 'tense') await wait(60);
        if (!on) return;
        if (live.current[i] === 'up') continue;
        await turn(i);
        await wait(HOLD[rankOf(cards[i])] * pace);
      }
      /* le carte girate a mano finiscono il loro giro prima del riepilogo */
      await wait(300);
      if (on) setPhase('done');
    })();
    return () => { on = false; };
  }, [phase, cards, turn]);

  const onClick = useCallback((i) => {
    if (i >= 0) { turn(i); return; }
    setPhase((p) => (p === 'idle' ? 'cut' : p));
  }, [turn]);
  const skip = useCallback(() => {
    quiet.current = true;
    live.current = cards.map(() => 'up');
    setStates(live.current);
    BOOSTER_SOUND.turn(best);
    setPhase('done');
  }, [cards, best]);

  const claim = async () => {
    if (saving) return;
    if (!user) { onClose?.(); return; }
    setSaving(true);
    setFailed(false);
    try {
      if (!saved.current) {
        const rows = await addCardsToCollection(user.id, cards.map((c) => ({ catalogId: c.catalogId })));
        if (!rows?.length) throw new Error('carte non salvate');
        saved.current = true;
      }
      if (packId) await redeemPack(user.id, packId);
      onCardsAdded?.(cards);
      onClose?.();
    } catch (err) {
      console.error('Busta:', err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const opening = many && (phase === 'extract' || phase === 'spread' || phase === 'reveal');
  return (
    <motion.div
      className="fixed inset-0 z-[200] overflow-hidden" role="dialog" aria-modal="true" aria-label={pack.name}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ background: `radial-gradient(ellipse at 50% 46%, color-mix(in srgb, ${pack.accent} 22%, #0d0814) 0%, #0d0814 56%, #030204 100%)` }}
    >
      <motion.div className="absolute inset-0" animate={shake} style={{ cursor: phase === 'idle' || (many && phase === 'done') ? 'pointer' : 'default' }}>
        <Suspense fallback={null}>
          <BoosterScene phase={phase} cards={cards} states={states} front={pack.front} accent={pack.accent} odds={odds} onReady={ready} onEvent={onEvent} onClick={onClick} />
        </Suspense>
      </motion.div>
      {flat && many && (
        <ul className="absolute inset-x-0 top-[22%] px-6 text-center space-y-2">
          {cards.map((c, i) => <li key={i} className="font-display text-white">{c.name} <span className="text-sm text-[#c9c2d4]">· {c.rarity?.label}</span></li>)}
        </ul>
      )}
      <div className="absolute inset-x-0 bottom-[4%] flex flex-col items-center gap-3 px-4 text-center pointer-events-none">
        {phase === 'idle' && (
          <motion.div className="pointer-events-auto flex flex-col items-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <button type="button" onClick={() => onClick(-1)} className="px-7 py-3 rounded-xl font-display font-bold tracking-wider text-sm" style={{ ...GOLD_BTN, boxShadow: '0 0 30px rgba(201,168,76,0.35)' }}>
              {t('booster.cut')}
            </button>
            {allowCancel && <button type="button" onClick={onClose} className="text-gray-400 text-xs hover:text-white transition font-display">{t('pack.cancel')}</button>}
          </motion.div>
        )}
        {opening && (
          <button type="button" onClick={skip} className="pointer-events-auto px-5 py-2 rounded-lg border border-fantasy-gold/40 text-fantasy-gold-light text-xs font-display tracking-widest uppercase hover:bg-fantasy-gold/10 transition">
            {t('pack.skip')}
          </button>
        )}
        {phase === 'done' && (
          <motion.div className="pointer-events-auto w-full max-w-sm" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
            {many ? (
              <p className="text-xs mb-2.5 text-[#c9c2d4]" style={{ textShadow: '0 1px 6px #000' }}>{!flat && t('booster.zoom')}</p>
            ) : (
              <>
                <p className="font-display font-bold text-xl" style={{ color: legendary ? '#ffd36a' : '#d3b0ff', textShadow: '0 2px 10px #000' }}>{cards[0].name}</p>
                <p className="text-sm mt-0.5 mb-3 text-[#c9c2d4]">{cards[0].rarity?.label}</p>
              </>
            )}
            {failed && <p role="alert" className="mb-2 text-sm text-[#ff9c8a]">{t(many ? 'booster.saveErrorN' : 'booster.saveError')}</p>}
            <button
              type="button" onClick={claim} disabled={saving}
              className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider transition disabled:opacity-50" style={GOLD_BTN}
            >
              {saving ? t('pack.saving') : failed ? t('booster.retry') : t('pack.claim')}
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
