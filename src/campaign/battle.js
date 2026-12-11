/**
 * campaign/battle.js — Prepara una battaglia della mappa per il tavolo di /fate.
 *
 * Dal territorio attaccato e dalle fortificazioni scelte costruisce:
 *  - l'avversario IA, con un mazzo a tema della fazione nemica (Cavalieri della sua fazione,
 *    trappole in necropoli, boss leggendario in cattedrale e nell'ultima battaglia della capitale);
 *  - i modificatori della battaglia (engine/battle.js createBattle → mods): regola del luogo e bonus.
 */
import { createPlayer, randomCatalogDeck, COSMETICS, COSMETIC_SLOTS } from '../fate/logic/players';
import { difficultyOf } from '../fate/logic/difficulty';
import { cardFromCatalog } from '../engine/data/cards';
import { CARD_CATALOG } from '../game/data/cardCatalog';
import * as C from './config';
import { territory } from './engine';
import { t, getLang } from '../i18n';

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const RARITY_OF = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.rarity?.id ?? 'comune']));

/** Mazzo dell'avversario: 5 Cavalieri della sua fazione + 25 carte del livello di difficoltà */
export function enemyDeck(battle, enemyFaction, rng = Math.random) {
  const d = difficultyOf(battle.difficulty);
  const base = randomCatalogDeck(rng, { rarityWeights: d.rarityWeights });
  /* Cavalieri della fazione, pesati per rarità come il resto del mazzo; all'IA facile niente
     leggendari (se la fazione ne ha abbastanza di altri) */
  let pool = [...C.FACTION_KNIGHTS[enemyFaction]];
  if (battle.difficulty === 'facile') {
    const plain = pool.filter((id) => RARITY_OF.get(id) !== 'leggendaria');
    if (plain.length >= 5) pool = plain;
  }
  const weights = d.rarityWeights ?? {};
  const knights = [];
  while (knights.length < 5 && pool.length) {
    const w = pool.map((id) => weights[RARITY_OF.get(id)] ?? 1);
    let r = rng() * w.reduce((a, b) => a + b, 0);
    let i = 0;
    for (; i < pool.length - 1; i++) { r -= w[i]; if (r <= 0) break; }
    knights.push(pool.splice(i, 1)[0]);
  }
  if (battle.boss) {
    const kind = battle.rule === 'cattedrale' ? 'cattedrale' : 'capital';
    const bossId = C.FACTION_BOSS[enemyFaction][kind];
    const i = knights.indexOf(bossId);
    if (i !== -1) knights.splice(i, 1);
    else knights.shift();
    knights.push(bossId);            // in fondo all'array = il primo a scendere in campo
  }
  let cards = base.cards;
  if (battle.rule === 'necropoli') {
    cards = cards.map((id) => {
      if (id[0] === 'I') return pick(rng, C.TRAP_CARDS.items);
      if (id[0] === 'T') return pick(rng, C.TRAP_CARDS.terrains);
      return id;
    });
  }
  return { knights, cards };
}

/** Modificatori della battaglia per createMatch: regola del luogo, boss, fortificazioni del giocatore */
export function battleMods(battle, rng = Math.random) {
  const mods = { p1: {}, p2: {} };
  const rule = C.PLACE_RULES[battle.rule];
  if (rule?.terrainCard) {
    mods.startTerrain = cardFromCatalog(rule.terrainCard, rng);
    mods.fixedTerrain = !!rule.fixed;
  }
  if (rule?.enemyKnightDef) mods.p2.knightDefBonus = rule.enemyKnightDef;
  if (battle.boss) {
    const b = battle.rule === 'cattedrale' ? C.PLACE_RULES.cattedrale : C.CAPITAL_BOSS;
    mods.p2.firstKnightDef = b.bossDef;
    mods.p2.firstKnightAtk = b.bossAtk;
  }
  for (const f of battle.forts ?? []) {
    if (f === 'forgia') mods.p1.equipDiscount = 1;
    if (f === 'cappella') mods.p1.firstKnightDef = 2;
  }
  return mods;
}

/** Avversario IA della battaglia: nome del difensore del territorio, mazzo a tema */
export function campaignOpponent(battle, playerFaction, rng = Math.random) {
  const enemy = C.enemyOf(playerFaction);
  const d = difficultyOf(battle.difficulty);
  const ter = territory(battle.territoryId);
  const avatar = {};
  for (const slot of COSMETIC_SLOTS) avatar[slot] = pick(rng, Object.keys(COSMETICS[slot]));
  const p = createPlayer({
    id: `ai-camp-${battle.territoryId}`,
    name: t(`campaign.defender.${enemy}`, { place: ter.name[getLang()] ?? ter.name.it }),
    kind: 'ai',
    deck: enemyDeck(battle, enemy, rng),
    avatar,
  });
  p.difficulty = d.id;
  return p;
}

/** Dati della campagna salvati nella partita (per il riquadro in battaglia e il ritorno alla mappa) */
export function matchCampaignInfo(battle) {
  return {
    territoryId: battle.territoryId, nonce: battle.nonce, rule: battle.rule, boss: battle.boss,
    forts: [...(battle.forts ?? [])], difficulty: battle.difficulty,
  };
}
