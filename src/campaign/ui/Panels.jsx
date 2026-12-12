/**
 * campaign/ui/Panels.jsx — Barra delle risorse, scheda del territorio scelto e diario della campagna.
 */
import GameIcon from '../../components/GameIcon';
import * as E from '../engine';
import * as C from '../config';
import { placeName, factionLabel, ResAmount, RewardList, GarrisonPips, GoldButton, PLAYER_COLOR, TYPE_ICON, FORT_ICON } from './common';
import { t, getLang } from '../../i18n';

/* ═══════ Risorse ═══════ */
export function ResourceBar({ s, gold, chestReady, chestFull, onChest, compact = false }) {
  const owned = E.ownedCount(s);
  return (
    <div className={compact ? 'flex items-center gap-3 text-sm text-white' : 'grid gap-3'}>
      <div className={compact ? 'flex items-center gap-3' : 'grid grid-cols-2 gap-2'}>
        {[
          ['stendardi', `${s.res.stendardi}/${C.BANNERS.max}`],
          ['ferro', s.res.ferro],
          ['reliquie', s.res.reliquie],
          ['oro', gold ?? '—'],
        ].map(([res, n]) => (compact
          ? <ResAmount key={res} res={res} n={n} size={15} />
          : (
            <div key={res} className="rounded-lg border border-fantasy-border bg-black/30 px-3 py-2" title={t(`campaign.res.${res}Hint`)}>
              <div className="text-[0.625rem] uppercase tracking-widest text-fantasy-silver">{t(`campaign.res.${res}`)}</div>
              <ResAmount res={res} n={n} size={18} className="text-lg font-semibold text-white" />
            </div>
          )))}
      </div>
      {!compact && (
        <>
          <div>
            <div className="flex items-baseline justify-between text-xs text-fantasy-silver">
              <span>{t('campaign.progress', { n: owned, total: E.TERRITORIES.length })}</span>
              {s.cycle > 0 && <span className="text-fantasy-gold">{t('campaign.legendaryBadge', { n: s.cycle })}</span>}
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/40">
              <span className="block h-full transition-[width] duration-700" style={{ width: `${(owned / E.TERRITORIES.length) * 100}%`, background: PLAYER_COLOR[s.faction] }} />
            </div>
          </div>
          {chestReady && (
            <GoldButton onClick={onChest} disabled={chestFull} className="w-full inline-flex items-center justify-center gap-2" title={chestFull ? t('campaign.chest.full') : undefined}>
              <GameIcon name="chest" size={18} />{chestFull ? t('campaign.chest.full') : t('campaign.chest.cta', { n: C.BANNERS.dailyChest })}
            </GoldButton>
          )}
        </>
      )}
    </div>
  );
}

/* ═══════ Territorio scelto ═══════ */
export function TerritoryCard({ s, id, onBrief, onFortify, onFocus }) {
  const ter = E.territory(id);
  const owned = E.isOwned(s, id);
  const type = C.TERRITORY_TYPES[ter.type];
  const attackable = E.attackable(s).includes(id);
  const reason = E.attackBlockReason(s, id);
  const fort = s.forts[id];
  return (
    <div>
      <div className="flex items-start gap-3">
        <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: owned ? PLAYER_COLOR[s.faction] : '#8a7a68' }}>
          <GameIcon name={TYPE_ICON[ter.type]} size={20} tone={owned ? PLAYER_COLOR[s.faction] : 'silver'} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-white leading-tight">{placeName(id)}</h2>
          <p className="text-xs text-fantasy-silver">{t(`campaign.type.${ter.type}`)}{ter.rule ? ` · ${t(`campaign.rule.${ter.rule}.name`)}` : ''}</p>
        </div>
      </div>

      {owned ? (
        <div className="mt-3 grid gap-2 text-sm">
          <p style={{ color: PLAYER_COLOR[s.faction] }}>{t('campaign.card.yours', { faction: factionLabel(s.faction) })}</p>
          {(type.production.ferro > 0 || type.production.oro > 0) && (
            <p className="text-fantasy-silver text-xs">{t('campaign.card.produces')} <ResAmount res="ferro" n={type.production.ferro} size={13} />{type.production.oro > 0 && <> · <ResAmount res="oro" n={type.production.oro} size={13} /></>} {t('campaign.card.perDay')}</p>
          )}
          <div className="mt-1">
            <h3 className="cmp-h">{t('campaign.card.fortification')}</h3>
            {fort ? (
              <p className="mt-1 inline-flex items-center gap-2 text-white"><GameIcon name={FORT_ICON[fort]} size={18} tone="emerald" />{t(`campaign.fort.${fort}.name`)} — <span className="text-xs text-fantasy-silver">{t(`campaign.fort.${fort}.effect`)}</span></p>
            ) : (
              <div className="mt-2 grid gap-1.5">
                {C.FORTIFICATION_IDS.map((f) => {
                  const why = E.fortifyBlockReason(s, id, f);
                  return (
                    <button
                      key={f} type="button" disabled={!!why} onClick={() => onFortify(id, f)}
                      className="flex items-center gap-2 rounded-md border border-fantasy-border bg-black/30 px-2.5 py-1.5 text-left text-xs text-white transition hover:border-emerald-400/60 disabled:opacity-45 disabled:hover:border-fantasy-border"
                    >
                      <GameIcon name={FORT_ICON[f]} size={18} tone="emerald" />
                      <span className="flex-1"><b>{t(`campaign.fort.${f}.name`)}</b> — {t(`campaign.fort.${f}.effect`)}</span>
                      <ResAmount res="ferro" n={C.FORTIFICATIONS[f].cost} size={13} />
                    </button>
                  );
                })}
                <p className="text-[0.6875rem] text-fantasy-silver">{t('campaign.card.fortHint', { max: C.MAX_ACTIVE_FORTIFICATIONS })}</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 grid gap-2 text-sm">
          <div className="flex items-center gap-2"><GarrisonPips left={s.garrison[id]} total={type.garrison} />
            <span className="text-xs text-fantasy-silver">{t('campaign.card.garrison', { left: s.garrison[id], total: type.garrison })}</span>
          </div>
          {ter.rule && <p className="text-xs text-[#ffd9a8]">{t(`campaign.rule.${ter.rule}.desc`)}</p>}
          <div className="flex items-center gap-2 text-xs text-fantasy-silver">{t('campaign.card.cost')} {E.costOf(s, id) === 0 ? <b className="text-emerald-300">{t('campaign.briefing.free')}</b> : <ResAmount res="stendardi" n={E.costOf(s, id)} size={13} className="text-white" />}</div>
          <div><span className="text-xs text-fantasy-silver">{t('campaign.card.reward')}</span><RewardList reward={E.rewardOf(s, id)} className="mt-0.5 text-xs" /></div>
          {attackable
            ? <GoldButton onClick={() => onBrief(id)} disabled={reason === 'busy'} className="mt-1 w-full">{t('campaign.card.prepare')}</GoldButton>
            : <p className="text-xs text-fantasy-silver italic">{t('campaign.block.not-adjacent')}</p>}
          {reason === 'banners' && <p className="text-xs text-red-300">{t('campaign.block.banners')}</p>}
        </div>
      )}
      <button type="button" onClick={() => onFocus(id)} className="mt-3 text-xs text-fantasy-gold hover:underline">{t('campaign.card.center')}</button>
    </div>
  );
}

/* ═══════ Diario ═══════ */
function when(iso) {
  const d = new Date(iso);
  return d.toLocaleString(getLang() === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
const DIARY_ICON = { start: 'banner', legendary: 'crown', attack: 'swords', conquer: 'crown', hit: 'swords', loss: 'skull', production: 'ingot', chest: 'chest', normalWin: 'trophy', fortify: 'tower', craft: 'relic', complete: 'trophy' };

export function Diary({ s }) {
  if (!s.diary.length) return <p className="text-sm text-fantasy-silver">{t('campaign.diary.empty')}</p>;
  return (
    <ol className="grid gap-2">
      {s.diary.map((d, i) => (
        <li key={`${d.at}-${i}`} className="flex gap-2 text-sm">
          <GameIcon name={DIARY_ICON[d.kind] ?? 'scroll'} size={16} tone={d.kind === 'loss' ? 'crimson' : d.kind === 'conquer' ? 'gold' : 'silver'} />
          <div className="min-w-0">
            <p className="text-white/90 leading-snug">{t(`campaign.diary.${d.kind}`, {
              place: d.id ? placeName(d.id) : '', count: d.cost ?? d.gained ?? d.left ?? 0, left: d.left, ferro: d.ferro, oro: d.oro, days: d.days,
              fort: d.fort ? t(`campaign.fort.${d.fort}.name`) : '', rarity: d.rarity ? t(`campaign.rarity.${d.rarity}`) : '',
            })}</p>
            <p className="text-[0.625rem] text-fantasy-silver">{when(d.at)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
