/**
 * campaign/ui/BannerChest.jsx — Cassa giornaliera degli Stendardi, con lo stesso forziere dei pacchetti (components/pack/PackChest3D.jsx).
 * Cade dall'alto; si tocca: il lucchetto salta, il coperchio si spalanca e gli Stendardi volano fuori uno alla volta.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { play } from '../../fate/audio/fateAudio';
import { CHEST_SOUND, dropWhoosh } from '../../components/pack/chestSounds';
import GameIcon from '../../components/GameIcon';
import { BANNERS } from '../config';
import { t } from '../../i18n';

const PackChest3D = lazy(() => import('../../components/pack/PackChest3D'));
const SITE = { site: true };
/* dove sta il forziere: intero al centro, poi più piccolo in alto per lasciare posto agli Stendardi.
   La tela è a tutto schermo, quindi coperchio, luce e scintille non si tagliano più */
const fit = (W, H) => Math.min(H * 0.72, W * 1.28);
const big = (W, H) => ({ x: W / 2, y: H * 0.55, h: fit(W, H) });
const small = (W, H) => ({ x: W / 2, y: H * 0.5, h: fit(W, H) * 0.74 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default function BannerChest({ onOpen, onClose, current }) {
  const [phase, setPhase] = useState('wait');   // wait → fall → sealed → break → open → emerge → done
  const [gained, setGained] = useState(0);

  const drop = useCallback(() => setPhase((p) => (p === 'wait' ? 'fall' : p)), []);
  useEffect(() => { const id = setTimeout(drop, 6000); return () => clearTimeout(id); }, [drop]);
  useEffect(() => {
    if (phase !== 'fall') return undefined;
    dropWhoosh();
    const id = setTimeout(() => setPhase('sealed'), 1500);
    return () => clearTimeout(id);
  }, [phase]);
  const onEvent = useCallback((name, v) => CHEST_SOUND[name]?.(v), []);

  const open = useCallback(async () => {
    if (phase !== 'sealed') return;
    setPhase('break');
    await wait(1500);
    setPhase('open');
    const r = onOpen();
    setGained(r?.gained ?? 0);
    await wait(1600);
    setPhase('emerge');
    play('chestReveal', SITE);
    await wait(900 + (r?.gained ?? 0) * 260);
    setPhase('done');
  }, [phase, onOpen]);

  const revealing = phase === 'emerge' || phase === 'done';
  return (
    <motion.div className="fixed inset-0 z-[200] flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 60%, #1e140c 0%, #0a0706 55%, #030202 100%)' }} />
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(circle at 50% 62%, rgba(255,120,90,0.32) 0%, transparent 45%)' }}
        animate={{ opacity: phase === 'sealed' ? 0.25 : 1 }} transition={{ duration: 0.8 }}
      />
      <motion.div
        className="absolute inset-0"
        onClick={open}
        role={phase === 'sealed' ? 'button' : undefined}
        aria-label={phase === 'sealed' ? t('campaign.chest.tap') : undefined}
      >
        <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-fantasy-gold font-display">{t('campaign.chest.loading')}</div>}>
          <PackChest3D kind="standard" frame={revealing ? small : big} count={gained} gap={0.26} onReady={drop} onEvent={onEvent} phase={phase === 'done' ? 'emerge' : phase} style={{ cursor: phase === 'sealed' ? 'pointer' : 'default' }} />
        </Suspense>
      </motion.div>

      <div className="relative z-10 flex flex-col items-center text-center px-4 pointer-events-none self-start mt-[9vh]">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-fantasy-gold">{t('campaign.chest.title')}</h2>
        <p className="text-fantasy-silver text-sm mt-2 max-w-md">
          {phase === 'sealed' || phase === 'wait' || phase === 'fall' ? t('campaign.chest.tap') : revealing ? t('campaign.chest.got', { count: gained }) : t('campaign.chest.opening')}
        </p>
      </div>

      {revealing && (
        <div className="absolute z-10 bottom-[9vh] left-0 right-0 flex flex-col items-center gap-5">
          <div className="flex gap-3">
            {Array.from({ length: gained }, (_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 120, scale: 0.3 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: i * 0.26, type: 'spring', stiffness: 140, damping: 13 }}
                className="flex h-20 w-16 items-center justify-center rounded-lg border-2 border-red-400/70 bg-[#2a0c0a] shadow-[0_0_24px_#c2453b99]"
              >
                <GameIcon name="banner" size={44} tone="crimson" />
              </motion.div>
            ))}
          </div>
          <p className="text-sm text-white">{t('campaign.chest.total', { n: current, max: BANNERS.max })}</p>
          {phase === 'done' && (
            <button type="button" onClick={onClose} className="pointer-events-auto rounded-md border border-fantasy-gold/70 bg-gradient-to-b from-[#6a4a1a] to-[#3a2810] px-6 py-2 font-display font-semibold text-[#f6e7c4]">
              {t('campaign.chest.close')}
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
