/**
 * pack/BoosterOpening.jsx — Apertura della bustina singola: una carta Epica o Leggendaria.
 * La scena 3D è in pack/BoosterScene.jsx. La carta si salva nella collezione con «Riscatta»;
 * se il salvataggio fallisce la finestra resta aperta e si può riprovare.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { effectiveOdds, generatePack } from '../../services/packOdds';
import { addCardsToCollection } from '../../services/collection';
import { useAuth } from '../../context/AuthContext';
import { BOOSTER_SOUND } from './chestSounds';
import { t } from '../../i18n';

const BoosterScene = lazy(() => import('./BoosterScene'));
/* durata di ogni fase animata (ms) e fase successiva */
const TIMES = { enter: 1300, cut: 1500, extract: 2000, flip: 2300 };
const NEXT = { enter: 'idle', cut: 'extract', extract: 'flip', flip: 'done' };

export default function BoosterOpening({ onClose }) {
  const { user } = useAuth();
  const [card] = useState(() => generatePack('single', null, Math.random, 1)[0]);
  const odds = useMemo(() => effectiveOdds('single', null), []);
  const [phase, setPhase] = useState('wait');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = useRef(false);
  const shake = useAnimationControls();
  const legendary = card.rarity?.id === 'leggendaria';

  useEffect(() => {
    if (!TIMES[phase]) return undefined;
    const id = setTimeout(() => setPhase(NEXT[phase]), TIMES[phase]);
    return () => clearTimeout(id);
  }, [phase]);
  /* senza 3D (errore o attesa troppo lunga) la carta si può riscattare lo stesso */
  const ready = useCallback((err) => setPhase((p) => (p === 'wait' ? (err ? 'done' : 'enter') : p)), []);
  useEffect(() => { const id = setTimeout(() => ready(true), 15000); return () => clearTimeout(id); }, [ready]);
  const onEvent = useCallback((name) => {
    BOOSTER_SOUND[name]?.(legendary);
    if (name === 'reveal') shake.start({ x: [0, -8, 7, -5, 3, 0], y: [0, 5, -4, 2, 0], transition: { duration: legendary ? 0.6 : 0.4 } });
  }, [legendary, shake]);
  const cut = useCallback(() => setPhase((p) => (p === 'idle' ? 'cut' : p)), []);

  const claim = async () => {
    if (saving) return;
    if (!user || saved.current) { onClose?.(); return; }
    setSaving(true);
    setFailed(false);
    try {
      const rows = await addCardsToCollection(user.id, [{ catalogId: card.catalogId }]);
      if (!rows?.length) throw new Error('carta non salvata');
      saved.current = true;
      onClose?.();
    } catch (err) {
      console.error('Bustina singola:', err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[200] overflow-hidden" role="dialog" aria-modal="true" aria-label={t('booster.name')}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ background: 'radial-gradient(ellipse at 50% 46%, #231433 0%, #0d0814 52%, #030204 100%)' }}
    >
      <motion.div className="absolute inset-0" animate={shake} style={{ cursor: phase === 'idle' ? 'pointer' : 'default' }}>
        <Suspense fallback={null}>
          <BoosterScene phase={phase} card={card} odds={odds} onReady={ready} onEvent={onEvent} onClick={cut} />
        </Suspense>
      </motion.div>
      <div className="absolute inset-x-0 bottom-[4%] flex flex-col items-center gap-3 px-4 text-center pointer-events-none">
        {phase === 'idle' && (
          <motion.button
            type="button" onClick={cut} className="pointer-events-auto px-7 py-3 rounded-xl font-display font-bold tracking-wider text-sm"
            style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#140c04', boxShadow: '0 0 30px rgba(201,168,76,0.35)' }}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          >
            {t('booster.cut')}
          </motion.button>
        )}
        {phase === 'done' && (
          <motion.div className="pointer-events-auto w-full max-w-sm" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
            <p className="font-display font-bold text-xl" style={{ color: legendary ? '#ffd36a' : '#d3b0ff', textShadow: '0 2px 10px #000' }}>{card.name}</p>
            <p className="text-sm mt-0.5 mb-3 text-[#c9c2d4]">{card.rarity?.label}</p>
            {failed && <p role="alert" className="mb-2 text-sm text-[#ff9c8a]">{t('booster.saveError')}</p>}
            <button
              type="button" onClick={claim} disabled={saving}
              className="w-full py-3.5 rounded-xl font-display font-bold text-sm tracking-wider transition disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #c9a84c, #e4c96a)', color: '#0a0a0f' }}
            >
              {saving ? t('pack.saving') : failed ? t('booster.retry') : t('pack.claim')}
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
