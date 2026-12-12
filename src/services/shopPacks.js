/**
 * services/shopPacks.js — I prodotti del Negozio (monete di gioco):
 *   bustina singola  1 carta Epica o Leggendaria
 *   buste standard   5 carte di un tipo, probabilità standard
 *   buste premium    5 carte di un tipo (o miste), probabilità premium
 *   forzieri        10 carte di tutti i tipi: comune (standard) e leggendario (premium)
 *
 * `front` = grafica della busta in public/fate/models/busta/<front>.webp (e <front>-480.webp per il Negozio);
 * `accent` = colore del tipo di carta. Nomi e testi: i18n `shop.*` e `booster.*`.
 */
import { PACK_SIZE } from './packOdds';

export const CHEST_SIZE = 10;
export const PACK_TYPES = ['knight', 'weapon', 'shield', 'item', 'terrain'];
export const PRICE = { standard: 100, premium: 400, mix: 500, single: 300, chest: 180, legendaryChest: 900 };

const FILE = { knight: 'cavalieri', weapon: 'armi', shield: 'scudi', item: 'oggetti', terrain: 'terreni' };
const COLOR = { knight: '#9e2b25', weapon: '#b8c4cc', shield: '#b06a3b', item: '#3f9a5c', terrain: '#2f8f8f' };
const GOLD = '#c9a84c';

const themed = (tier, prefix) => PACK_TYPES.map((type) => ({
  id: `${prefix}-${type}`, kind: 'booster', tier, typeFilter: type, count: PACK_SIZE, price: PRICE[tier], front: `${prefix}-${FILE[type]}`, accent: COLOR[type],
}));
export const STANDARD_PACKS = themed('standard', 'std');
export const PREMIUM_PACKS = themed('premium', 'prm');
export const MIX_PACK = { id: 'prm-mix', kind: 'booster', tier: 'premium', typeFilter: null, count: PACK_SIZE, price: PRICE.mix, front: 'prm-mix', accent: GOLD };
export const SINGLE_PACK = { id: 'single', kind: 'booster', tier: 'single', typeFilter: null, count: 1, price: PRICE.single, front: 'fronte', accent: '#7a3cff' };
export const CHESTS = [
  { id: 'chest-common', kind: 'chest', tier: 'standard', typeFilter: null, count: CHEST_SIZE, price: PRICE.chest, accent: '#b08a4a' },
  { id: 'chest-legendary', kind: 'chest', tier: 'premium', typeFilter: null, count: CHEST_SIZE, price: PRICE.legendaryChest, accent: GOLD },
];

/** Busta dei pacchetti già in possesso (Lobby, tabella user_packs): 5 carte di tutti i tipi */
export const ownedPacks = {
  premium: MIX_PACK,
  standard: { ...MIX_PACK, id: 'std-mix', tier: 'standard', front: 'std-mix', accent: '#8d9098' },
};
