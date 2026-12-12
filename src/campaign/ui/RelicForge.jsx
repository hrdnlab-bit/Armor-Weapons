/**
 * campaign/ui/RelicForge.jsx — In Collezione: spendi le Reliquie della campagna per creare una carta a scelta.
 * Costo per rarità in campaign/config.js (RELIC_COST): Comune 1, Rara 3, Epica 8, Leggendaria 20.
 */
import { useMemo, useState } from 'react';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import CardArt from '../../components/CardArt';
import { addCardsToCollection } from '../../services/collection';
import { RELIC_COST } from '../config';
import useCampaign from '../store';
import { Modal, GoldButton, ResAmount } from './common';
import { t } from '../../i18n';

const RARITIES = ['comune', 'rara', 'epica', 'leggendaria'];

export default function RelicForge({ userId, owned, onCrafted, onClose }) {
  const s = useCampaign((x) => x.s);
  const craft = useCampaign((x) => x.craft);
  const [rarity, setRarity] = useState('comune');
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const relics = s?.res.reliquie ?? 0;
  const cards = useMemo(() => CARD_CATALOG.filter((c) => c.rarity?.id === rarity), [rarity]);
  const cost = RELIC_COST[rarity];

  const create = async () => {
    if (!pick || busy) return;
    setBusy(true);
    const r = craft(rarity, pick.catalogId);
    if (r.ok) {
      await addCardsToCollection(userId, [{ catalogId: pick.catalogId, quantity: 1 }]);
      onCrafted?.(pick.catalogId);
      setDone(pick);
      setPick(null);
    }
    setBusy(false);
  };

  return (
    <Modal onClose={onClose} labelledBy="relic-title" wide>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="relic-title" className="font-display text-2xl font-bold text-white">{t('campaign.forge.title')}</h2>
            <p className="text-sm text-fantasy-silver mt-1">{t('campaign.forge.lead')}</p>
          </div>
          <ResAmount res="reliquie" n={relics} size={22} className="text-xl font-semibold text-white" />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {RARITIES.map((r) => (
            <button
              key={r} type="button" onClick={() => { setRarity(r); setPick(null); }} aria-pressed={rarity === r}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${rarity === r ? 'border-fantasy-gold/70 bg-fantasy-gold/15 text-white' : 'border-fantasy-border text-fantasy-silver hover:text-white'}`}
            >
              {t(`campaign.rarity.${r}`)} · <ResAmount res="reliquie" n={RELIC_COST[r]} size={12} />
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-[46dvh] overflow-y-auto pr-1">
          {cards.map((c) => (
            <button
              key={c.catalogId} type="button" onClick={() => setPick(c)}
              className={`relative aspect-[3/4] overflow-hidden rounded-lg border-2 bg-[#12101a] text-left transition ${pick?.catalogId === c.catalogId ? 'border-fantasy-gold shadow-[0_0_18px_#c9a84c88]' : 'border-white/10 hover:border-white/30'}`}
              title={c.name}
            >
              <CardArt catalogId={c.catalogId} />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1.5 pb-1 pt-4 text-[0.625rem] leading-tight text-white">{c.name}</span>
              {(owned?.[c.catalogId] ?? 0) > 0 && <span className="absolute right-1 top-1 rounded bg-black/70 px-1 text-[0.625rem] text-white">×{owned[c.catalogId]}</span>}
            </button>
          ))}
        </div>

        {done && <p className="mt-3 text-sm text-emerald-300" role="status">{t('campaign.forge.done', { name: done.name })}</p>}
        <div className="mt-4 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <GoldButton kind="ghost" onClick={onClose}>{t('campaign.close')}</GoldButton>
          <GoldButton onClick={create} disabled={!pick || relics < cost || busy || !userId}>
            {pick ? t('campaign.forge.create', { name: pick.name, n: cost }) : t('campaign.forge.choose')}
          </GoldButton>
        </div>
        {relics < cost && <p className="mt-2 text-right text-xs text-fantasy-silver">{t('campaign.forge.notEnough', { n: cost - relics })}</p>}
      </div>
    </Modal>
  );
}
