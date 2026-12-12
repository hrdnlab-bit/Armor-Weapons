/**
 * campaign/ui/common.jsx — Pezzi condivisi dalla pagina Mappa: icone delle risorse, nomi, arte dei luoghi.
 */
import { useState } from 'react';
import GameIcon from '../../components/GameIcon';
import { artPath } from '../../services/cardArt';
import { territory } from '../engine';
import { t, getLang } from '../../i18n';

export const PLAYER_COLOR = { cavalieri: '#d9ae52', non_morti: '#a274e0' };

export const RES_ICON = {
  stendardi: { name: 'banner', tone: 'crimson' },
  ferro: { name: 'ingot', tone: 'silver' },
  reliquie: { name: 'relic', tone: 'emerald' },
  oro: { name: 'coin', tone: 'gold' },
};
export const TYPE_ICON = { village: 'campfire', contested: 'swords', fortress: 'tower', capital: 'crown' };
export const FORT_ICON = { torre: 'tower', forgia: 'forge', cappella: 'chapel', mercato: 'stall' };

export const placeName = (id) => {
  const ter = typeof id === 'string' ? territory(id) : id;
  return ter ? ter.name[getLang()] ?? ter.name.it : '';
};
export const factionLabel = (f) => t(`campaign.faction.${f}.name`);

export function ResIcon({ res, size = 16 }) {
  const i = RES_ICON[res];
  return <GameIcon name={i.name} size={size} tone={i.tone} />;
}

/** Numero con icona: "🎌 3" */
export function ResAmount({ res, n, size = 16, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`} title={t(`campaign.res.${res}`)}>
      <ResIcon res={res} size={size} />{n}
    </span>
  );
}

/** Ricompensa come elenco di voci (per briefing, pannello e resoconto) */
export function rewardItems(r = {}) {
  const out = [];
  for (const res of ['oro', 'ferro', 'stendardi', 'reliquie']) {
    if (r[res]) out.push({ key: res, icon: RES_ICON[res], text: t(`campaign.reward.${res}`, { n: r[res] }) });
  }
  for (const [i, p] of (r.packs ?? []).entries()) {
    out.push({ key: `pack${i}`, icon: { name: 'cards', tone: p.type === 'premium' ? 'crimson' : 'gold' }, text: t(`campaign.reward.pack.${p.type}`) });
  }
  for (const [i, c] of (r.cards ?? []).entries()) {
    out.push({ key: `card${i}`, icon: { name: 'sparkle', tone: 'gold' }, text: t(`campaign.reward.card.${typeof c === 'string' ? 'named' : c.rarity}`, { name: c }) });
  }
  return out;
}

export function RewardList({ reward, className = '' }) {
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-1 text-sm text-white ${className}`}>
      {rewardItems(reward).map((it) => (
        <li key={it.key} className="inline-flex items-center gap-1"><GameIcon name={it.icon.name} size={15} tone={it.icon.tone} />{it.text}</li>
      ))}
    </ul>
  );
}

/** Pallini della guarnigione: pieni i punti rimasti, vuoti quelli già tolti */
export function GarrisonPips({ left, total, size = 10 }) {
  return (
    <span className="inline-flex gap-1" aria-label={t('campaign.garrisonAria', { left, total })}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="rounded-full border"
          style={{ width: size, height: size, borderColor: '#e8c46a', background: i < left ? '#c2453b' : 'transparent', boxShadow: i < left ? '0 0 6px #c2453b88' : 'none' }}
        />
      ))}
    </span>
  );
}

/**
 * Immagine del luogo. Le immagini definitive andranno in public/campaign/places/<luogo>.webp
 * (prompt in docs/PROMPT-LUOGHI.md); finché mancano si usa l'arte di una carta Terreno.
 */
const PLACE_KEY = (ter) => ter.rule === 'palude' ? 'palude' : ter.rule === 'necropoli' ? 'necropoli' : ter.rule === 'cattedrale' ? 'cattedrale'
  : ter.rule === 'passo' ? 'passo' : ter.type === 'capital' ? 'capitale' : ter.type === 'fortress' ? 'fortezza' : ter.type === 'contested' ? 'terra-contesa' : 'villaggio';
const FALLBACK_ART = {
  villaggio: 'T073', 'terra-contesa': 'T077', fortezza: 'T074', capitale: 'T054',
  palude: 'T055', passo: 'T056', necropoli: 'T058', cattedrale: 'T051',
};
export function PlaceArt({ id, className = '' }) {
  const ter = territory(id);
  const key = PLACE_KEY(ter);
  const [failed, setFailed] = useState(false);
  const src = failed ? artPath(FALLBACK_ART[key]) : `/campaign/places/${key}.webp`;
  return (
    <img
      src={src} alt="" draggable={false}
      onError={() => { if (!failed) setFailed(true); }}
      className={`object-cover ${className}`}
    />
  );
}

/** Pulsante dorato del pannello */
export function GoldButton({ children, onClick, disabled, kind = 'primary', className = '', ...rest }) {
  const look = kind === 'primary'
    ? 'border-fantasy-gold/70 bg-gradient-to-b from-[#6a4a1a] to-[#3a2810] text-[#f6e7c4] hover:brightness-110'
    : kind === 'danger'
      ? 'border-red-400/50 bg-red-950/50 text-red-200 hover:bg-red-900/50'
      : 'border-fantasy-border bg-black/40 text-fantasy-silver hover:text-white hover:border-fantasy-gold/50';
  return (
    <button
      type="button" onClick={onClick} disabled={disabled}
      className={`rounded-md border px-3 py-2 max-lg:min-h-11 text-sm font-semibold font-display tracking-wide transition disabled:opacity-40 disabled:cursor-not-allowed ${look} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Finestra modale con velo scuro */
export function Modal({ children, onClose, labelledBy, wide = false }) {
  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] aw-fade" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-fantasy-gold/30 bg-[#110d0a]/97 shadow-[0_30px_90px_rgba(0,0,0,0.8)] aw-pop`}>
        {children}
      </div>
    </div>
  );
}
