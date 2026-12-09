/**
 * campaign/ui/Aftermath.jsx — Dopo la battaglia: cosa hai fatto, conquistato o perso.
 * Vittoria: la guarnigione scende (pallino che si spegne), conquista con l'onda di colore sulla mappa,
 * le ricompense arrivano una alla volta. Sconfitta: lo Stendardo perso, la guarnigione rimasta, un consiglio.
 */
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import GameIcon from '../../components/GameIcon';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { TERRITORY_TYPES } from '../config';
import * as E from '../engine';
import { placeName, rewardItems, GoldButton, Modal, PlaceArt } from './common';
import { play } from '../../fate/audio/fateAudio';
import { t } from '../../i18n';

const NAME = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.name]));
const SITE = { site: true };

export default function Aftermath({ result, s, onClose, onNext }) {
  const won = result.won;
  const total = TERRITORY_TYPES[result.type].garrison;
  const [pips, setPips] = useState(result.garrisonBefore);
  const items = useMemo(() => {
    const r = { ...result.rewards, cards: result.cards ?? [] };
    return rewardItems(r).map((it) => (it.key.startsWith('card') ? { ...it, text: t('campaign.reward.card.named', { name: NAME.get(r.cards[Number(it.key.slice(4))]) }) } : it));
  }, [result]);
  const [shown, setShown] = useState(0);
  /* consiglio: quello del luogo se ha una regola, altrimenti uno generale */
  const tip = useMemo(() => {
    const rule = E.territory(result.territoryId).rule;
    if (rule) return t(`campaign.tipsRule.${rule}`);
    const list = t('campaign.tips');
    return list[Math.floor(Math.random() * list.length)];
  }, [result.territoryId]);
  const complete = E.isComplete(s);

  useEffect(() => {
    if (!won) { play('defeat', SITE); return undefined; }
    const timers = [setTimeout(() => setPips(result.garrisonAfter), 700)];
    items.forEach((_, i) => timers.push(setTimeout(() => { setShown(i + 1); play('coins', { ...SITE, volume: 0.5 }); }, 1300 + i * 480)));
    return () => timers.forEach(clearTimeout);
  }, [won, items, result.garrisonAfter]);

  const title = !won ? t('campaign.after.lossTitle') : result.conquered ? t('campaign.after.conquerTitle', { place: placeName(result.territoryId) }) : t('campaign.after.winTitle');
  return (
    <Modal onClose={onClose} labelledBy="cmp-after-title">
      <div className="relative h-28 overflow-hidden rounded-t-2xl">
        <PlaceArt id={result.territoryId} className={`absolute inset-0 h-full w-full ${won ? '' : 'grayscale'}`} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#110d0a] to-transparent" />
      </div>
      <div className="px-5 pb-5 -mt-6 relative text-center">
        <motion.h2
          id="cmp-after-title" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }}
          className={`font-display text-2xl sm:text-3xl font-bold ${won ? 'text-fantasy-gold' : 'text-red-300'}`}
        >
          {title}
        </motion.h2>

        <div className="mt-4 flex items-center justify-center gap-2">
          {Array.from({ length: total }, (_, i) => (
            <motion.span
              key={i}
              animate={{ scale: i === pips && won && pips < result.garrisonBefore ? [1.4, 1] : 1 }}
              className="h-4 w-4 rounded-full border-2 border-[#e8c46a] transition-colors duration-500"
              style={{ background: i < pips ? '#c2453b' : 'transparent' }}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-white">
          {!won ? (result.lost === 0 ? t('campaign.after.lossFree') : t('campaign.after.lossBody', { count: result.lost, left: result.garrisonAfter, place: placeName(result.territoryId) }))
            : result.conquered ? t('campaign.after.conquerBody')
              : t('campaign.after.winBody', { count: result.garrisonAfter, place: placeName(result.territoryId) })}
        </p>

        {won && items.length > 0 && (
          <ul className="mt-4 grid gap-2 text-left">
            {items.map((it, i) => (
              <motion.li
                key={it.key}
                initial={{ opacity: 0, x: -24 }} animate={i < shown ? { opacity: 1, x: 0 } : { opacity: 0, x: -24 }}
                className="flex items-center gap-3 rounded-lg border border-fantasy-gold/25 bg-black/40 px-3 py-2 text-sm text-white"
              >
                <GameIcon name={it.icon.name} size={22} tone={it.icon.tone} />{it.text}
              </motion.li>
            ))}
          </ul>
        )}
        {won && result.rewards?.packs?.length > 0 && shown >= items.length && <p className="mt-2 text-xs text-fantasy-silver">{t('campaign.after.packHint')}</p>}
        {won && result.conquered && shown >= items.length && <p className="mt-2 text-xs text-fantasy-silver">{t('campaign.after.fortHint')}</p>}

        {!won && (
          <div className="mt-4 rounded-lg border border-amber-400/25 bg-amber-950/20 p-3 text-left text-sm text-white/90">
            <span className="cmp-h">{t('campaign.after.tipTitle')}</span>
            <p className="mt-1">{tip}</p>
          </div>
        )}

        {complete && (
          <div className="mt-4 rounded-lg border border-fantasy-gold/50 bg-fantasy-gold/10 p-3 text-sm text-white">{t('campaign.after.complete')}</div>
        )}

        <div className="mt-5 flex flex-col sm:flex-row gap-2 justify-center">
          <GoldButton onClick={onClose}>{t('campaign.after.continue')}</GoldButton>
          {!won && onNext && <GoldButton kind="ghost" onClick={onNext}>{t('campaign.after.retry')}</GoldButton>}
        </div>
      </div>
    </Modal>
  );
}
