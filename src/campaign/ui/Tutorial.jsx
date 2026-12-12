/**
 * campaign/ui/Tutorial.jsx — Primo ingresso nella Mappa.
 *
 * FactionPick: scegli da che parte stare (Cavalieri a ovest, Non Morti a est).
 * Tutorial: 5 passi raccontati dal narratore della tua fazione; l'ultimo porta al primo attacco,
 * gratis e contro l'IA facile.
 */
import { motion, AnimatePresence } from 'framer-motion';
import GameIcon from '../../components/GameIcon';
import { TUTORIAL_STEPS, BANNERS } from '../config';
import * as E from '../engine';
import { PLAYER_COLOR, placeName, GoldButton } from './common';
import { t } from '../../i18n';

export function FactionPick({ onPick }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="w-full max-w-3xl text-center">
        <p className="text-[0.6875rem] uppercase tracking-[0.3em] text-fantasy-gold">{t('campaign.pick.kicker')}</p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2">{t('campaign.pick.title')}</h2>
        <p className="text-fantasy-silver text-sm mt-2 max-w-xl mx-auto">{t('campaign.pick.lead')}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {['cavalieri', 'non_morti'].map((f) => (
            <button
              key={f} type="button" onClick={() => onPick(f)}
              className="group rounded-2xl border bg-[#120d0a]/90 p-5 text-left transition hover:-translate-y-0.5"
              style={{ borderColor: `${PLAYER_COLOR[f]}66`, boxShadow: `0 0 0 0 ${PLAYER_COLOR[f]}` }}
            >
              <div className="flex items-center gap-3">
                <GameIcon name={f === 'cavalieri' ? 'shield' : 'skull'} size={36} tone={PLAYER_COLOR[f]} />
                <div>
                  <div className="font-display text-xl font-bold" style={{ color: PLAYER_COLOR[f] }}>{t(`campaign.faction.${f}.name`)}</div>
                  <div className="text-xs text-fantasy-silver">{t(`campaign.faction.${f}.where`, { capital: placeName(E.capitalOf(f).id) })}</div>
                </div>
              </div>
              <p className="mt-3 text-sm text-white/85">{t(`campaign.faction.${f}.pitch`)}</p>
              <span className="mt-4 inline-block rounded-md border px-3 py-1.5 text-sm font-display font-semibold transition group-hover:bg-white/5" style={{ borderColor: `${PLAYER_COLOR[f]}99`, color: PLAYER_COLOR[f] }}>
                {t('campaign.pick.cta')}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Tutorial({ s, onNext, onSkip, onFinish }) {
  const step = s.tutorial;                       // 0…4
  const f = s.faction;
  const rec = E.recommended(s);
  const vars = { capital: placeName(E.capitalOf(f).id), enemy: placeName(E.capitalOf(f === 'cavalieri' ? 'non_morti' : 'cavalieri').id), place: placeName(rec), max: BANNERS.max, daily: BANNERS.dailyChest };
  const last = step === TUTORIAL_STEPS - 1;
  return (
    /* sotto i 1024 px c'è la barra Territorio/Diario in basso: il riquadro le sta sopra, altrimenti copre Avanti */
    <div className="pointer-events-none absolute inset-x-0 bottom-[3.75rem] lg:bottom-0 z-30 flex justify-center p-3 sm:p-5">
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
          className="pointer-events-auto w-full max-w-xl rounded-2xl border bg-[#120d0a]/95 p-4 sm:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.7)]"
          style={{ borderColor: `${PLAYER_COLOR[f]}66` }}
          role="dialog" aria-live="polite"
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 flex h-12 w-12 items-center justify-center rounded-full border" style={{ borderColor: PLAYER_COLOR[f] }}>
              <GameIcon name={f === 'cavalieri' ? 'helm' : 'skull'} size={28} tone={PLAYER_COLOR[f]} />
            </div>
            <div className="min-w-0">
              <p className="text-[0.6875rem] uppercase tracking-[0.2em]" style={{ color: PLAYER_COLOR[f] }}>
                {t(`campaign.narrator.${f}`)} · {t('campaign.tutorial.step', { n: step + 1, total: TUTORIAL_STEPS })}
              </p>
              <h3 className="font-display text-lg font-bold text-white mt-0.5">{t(`campaign.tutorial.${f}.${step}.title`, vars)}</h3>
              <p className="text-sm text-white/85 mt-1 leading-relaxed">{t(`campaign.tutorial.${f}.${step}.body`, vars)}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <button type="button" onClick={onSkip} className="min-h-11 lg:min-h-0 text-xs text-fantasy-silver hover:text-white underline-offset-2 hover:underline">{t('campaign.tutorial.skip')}</button>
            <div className="flex items-center gap-3">
              <span className="flex gap-1">{Array.from({ length: TUTORIAL_STEPS }, (_, i) => <span key={i} className="h-1.5 w-4 rounded-full" style={{ background: i <= step ? PLAYER_COLOR[f] : '#ffffff22' }} />)}</span>
              {last
                ? <GoldButton onClick={onFinish}>{t('campaign.tutorial.attack', vars)}</GoldButton>
                : <GoldButton onClick={onNext}>{t('campaign.tutorial.next')}</GoldButton>}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
