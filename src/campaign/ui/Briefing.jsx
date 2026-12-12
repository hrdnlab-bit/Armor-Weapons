/**
 * campaign/ui/Briefing.jsx — Prima della battaglia: cosa stai per fare.
 * Luogo, guarnigione, regola, mazzo nemico a tema, costo, ricompensa, fortificazioni da portare.
 * "In battaglia" paga gli Stendardi e siede al tavolo; "Torna alla mappa" non costa nulla.
 */
import { useEffect, useState } from 'react';
import GameIcon from '../../components/GameIcon';
import { getUserDecks } from '../../services/decks';
import { getSelectedDeck, resolveSelectedDeck } from '../../services/deckTools';
import { isValidDeck } from '../../fate/logic/players';
import { difficultyOf } from '../../fate/logic/difficulty';
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import * as E from '../engine';
import * as C from '../config';
import { placeName, factionLabel, PlaceArt, RewardList, GarrisonPips, GoldButton, Modal, ResAmount, FORT_ICON } from './common';
import { t } from '../../i18n';

const NAME = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.name]));

export default function Briefing({ s, id, userId, onCancel, onConfirm, onToggleFort }) {
  const ter = E.territory(id);
  const type = C.TERRITORY_TYPES[ter.type];
  const cost = E.costOf(s, id);
  const diff = difficultyOf(E.difficultyFor(s, id));
  const left = s.garrison[id];
  const boss = ter.rule === 'cattedrale' || E.isCapitalFinal(s, id);
  const enemy = C.enemyOf(s.faction);
  const blocked = E.attackBlockReason(s, id);
  const built = E.builtFortTypes(s);
  const [deck, setDeck] = useState(undefined);   // undefined = carico, null = casuale

  useEffect(() => {
    let alive = true;
    getUserDecks(userId).then((d) => {
      const sel = resolveSelectedDeck(getSelectedDeck(userId), d ?? []);
      if (alive) setDeck(sel && isValidDeck(sel) ? sel : null);
    }).catch(() => alive && setDeck(null));
    return () => { alive = false; };
  }, [userId]);

  const bossId = boss ? C.FACTION_BOSS[enemy][ter.rule === 'cattedrale' ? 'cattedrale' : 'capital'] : null;

  return (
    <Modal onClose={onCancel} labelledBy="cmp-brief-title" wide>
      <div className="relative h-40 sm:h-48 overflow-hidden rounded-t-2xl">
        <PlaceArt id={id} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#110d0a] via-[#110d0a]/40 to-transparent" />
        <div className="absolute left-5 bottom-3 right-5">
          <p className="text-[0.6875rem] uppercase tracking-[0.25em] text-fantasy-gold">{t('campaign.briefing.kicker')} · {t(`campaign.type.${ter.type}`)}</p>
          <h2 id="cmp-brief-title" className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow">{placeName(id)}</h2>
        </div>
      </div>

      <div className="p-5 grid gap-4 sm:grid-cols-2">
        <section>
          <h3 className="cmp-h">{t('campaign.briefing.garrison')}</h3>
          <div className="mt-1 flex items-center gap-2"><GarrisonPips left={left} total={type.garrison} size={12} />
            <span className="text-sm text-white">{t('campaign.briefing.winsNeeded', { count: left })}</span>
          </div>
          <p className="text-xs text-fantasy-silver mt-1">{t('campaign.briefing.garrisonHint')}</p>
        </section>

        <section>
          <h3 className="cmp-h">{t('campaign.briefing.enemy')}</h3>
          <p className="text-sm text-white mt-1">{t('campaign.briefing.enemyDeck', { faction: factionLabel(enemy) })}</p>
          <p className="text-xs text-fantasy-silver mt-0.5">{t('campaign.briefing.ai', { level: diff.label })} — {diff.desc}</p>
        </section>

        <section className="sm:col-span-2 rounded-lg border border-amber-400/25 bg-amber-950/20 p-3">
          <h3 className="cmp-h">{t('campaign.briefing.rule')}</h3>
          {ter.rule ? (
            <>
              <p className="text-sm font-semibold text-[#ffd9a8] mt-1">{t(`campaign.rule.${ter.rule}.name`)}</p>
              <p className="text-sm text-white/90">{t(`campaign.rule.${ter.rule}.desc`)}</p>
            </>
          ) : <p className="text-sm text-white/80 mt-1">{t('campaign.rule.none')}</p>}
          {boss && <p className="text-sm text-red-300 mt-2">{t('campaign.briefing.boss', { name: NAME.get(bossId) })}</p>}
        </section>

        <section>
          <h3 className="cmp-h">{t('campaign.briefing.cost')}</h3>
          <div className="mt-1 flex items-center gap-2 text-sm text-white">
            {cost === 0 ? <span className="text-emerald-300 font-semibold">{t('campaign.briefing.free')}</span> : <ResAmount res="stendardi" n={cost} />}
            <span className="text-fantasy-silver text-xs">{t('campaign.briefing.youHave', { n: s.res.stendardi })}</span>
          </div>
          <p className="text-xs text-fantasy-silver mt-1">{t('campaign.briefing.costHint')}</p>
        </section>

        <section>
          <h3 className="cmp-h">{t('campaign.briefing.reward')}</h3>
          <RewardList reward={E.rewardOf(s, id)} className="mt-1" />
          {left > 1 && <p className="text-xs text-fantasy-silver mt-1">{t('campaign.briefing.hitReward', { n: Math.round(C.GARRISON_HIT_REWARD.oro * (s.cycle > 0 ? C.LEGENDARY.rewardMult : 1)) })}</p>}
        </section>

        <section className="sm:col-span-2">
          <h3 className="cmp-h">{t('campaign.briefing.bonus', { max: C.MAX_ACTIVE_FORTIFICATIONS })}</h3>
          {built.length === 0 ? (
            <p className="text-xs text-fantasy-silver mt-1">{t('campaign.briefing.noForts')}</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {built.map((f) => {
                const on = s.activeForts.includes(f);
                return (
                  <button
                    key={f} type="button" aria-pressed={on} onClick={() => onToggleFort(f)}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs text-left transition ${on ? 'border-emerald-400/70 bg-emerald-900/30 text-white' : 'border-fantasy-border text-fantasy-silver hover:text-white'}`}
                  >
                    <GameIcon name={FORT_ICON[f]} size={16} tone={on ? 'emerald' : 'silver'} />
                    <span><b className="font-semibold">{t(`campaign.fort.${f}.name`)}</b><br />{t(`campaign.fort.${f}.effect`)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="sm:col-span-2 text-xs text-fantasy-silver">
          {deck === undefined ? t('campaign.briefing.deckLoading')
            : deck ? t('campaign.briefing.deck', { name: deck.name || t('deck.unnamed') }) : t('campaign.briefing.deckRandom')}
        </section>
      </div>

      <div className="sticky bottom-0 flex flex-col-reverse sm:flex-row gap-2 justify-end border-t border-white/5 bg-[#110d0a] px-5 py-3">
        <GoldButton kind="ghost" onClick={onCancel}>{t('campaign.briefing.back')}</GoldButton>
        <GoldButton
          disabled={!!blocked || deck === undefined}
          onClick={() => onConfirm(deck ? { knights: deck.knights, cards: deck.cards, name: deck.name } : null)}
          title={blocked ? t(`campaign.block.${blocked}`) : undefined}
        >
          {t('campaign.briefing.go')}
        </GoldButton>
      </div>
      {blocked && <p className="px-5 pb-3 text-right text-xs text-red-300">{t(`campaign.block.${blocked}`)}</p>}
    </Modal>
  );
}
