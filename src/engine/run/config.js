/**
 * engine/run/config.js — Parametri della run roguelike (docs/REGOLE.md §14).
 * Tutto ciò che è "da bilanciare" o "da confermare" sta qui, in un solo posto.
 */
import { EQUIP_DECK_SIZE } from '../rules';
import { t } from '../../i18n';

export const RUN_CONFIG = {
  version: 1,
  knights: 5,              // Cavalieri = vite
  startingCards: 20,       // Rastrelliera a inizio run
  maxRack: EQUIP_DECK_SIZE, // Rastrelliera massima (come un mazzo da partita)
  minRack: 10,             // sotto questo numero non si possono rimuovere carte
  acts: 3,
  rowsPerAct: 6,           // righe di nodi prima del boss
  cols: 3,
  startGold: 40,

  /** [DA CONFERMARE] Le carte ottenute nella run entrano nella collezione a fine run? */
  addRunCardsToCollection: false,

  gold: { battle: [12, 20], elite: [30, 40], boss: [55, 70] },
  prices: { comune: 30, rara: 50, epica: 80, leggendaria: 120 },
  shopOffers: 4,
  removeCost: 40,
  healCost: 25,
  healAmount: 5,
  maxUpgrades: { gear: 2, item: 1 },   // forgia: +1 bonus (armi/scudi), −1 CU (oggetti)

  /** Nemici: Rastrelliera = base + per atto + extra per tipo */
  enemyRack: { base: 20, perAct: 3, elite: 3, boss: 6 },

  /** Pesi dei tipi di nodo nelle righe intermedie */
  nodeWeights: { battle: 40, event: 20, shop: 10, forge: 10, camp: 10, elite: 15 },
};

/** Pesi di rarità per livello di difficoltà (0 = atto 1 battaglia … 4 = boss atto 3) */
export const RARITY_WEIGHTS = [
  { comune: 70, rara: 25, epica: 5, leggendaria: 0 },
  { comune: 50, rara: 35, epica: 13, leggendaria: 2 },
  { comune: 35, rara: 35, epica: 22, leggendaria: 8 },
  { comune: 20, rara: 35, epica: 30, leggendaria: 15 },
  { comune: 10, rara: 30, epica: 35, leggendaria: 25 },
];

// nomi delle icone incise (components/GameIcon)
const NODE_ICONS = { battle: 'swords', elite: 'skull', event: 'scroll', shop: 'pouch', forge: 'forge', camp: 'campfire', boss: 'crown' };
export const NODE_INFO = Object.fromEntries(
  Object.entries(NODE_ICONS).map(([k, icon]) => [k, { label: t(`run.nodes.${k}`), icon }]),
);
