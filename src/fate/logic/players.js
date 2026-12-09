/**
 * fate/logic/players.js — Il "giocatore" di una partita: umano, IA o (in futuro) remoto.
 *
 * Avversario e giocatore sono la stessa entità: cambia solo chi decide le mosse
 * (`kind`). Il mazzo è una lista di ID del catalogo, così è serializzabile e un
 * server potrà validarlo. L'avatar è il personaggio seduto al tavolo, fatto di slot
 * cosmetici che in futuro si sbloccano dal sito (pacchetti, ricompense).
 */
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { EQUIP_DECK_SIZE, EQUIP_DECK_BLOCKS, KNIGHTS_PER_PLAYER } from '../../engine/rules';
import { DIFFICULTIES, difficultyOf } from './difficulty';
import { t } from '../../i18n';

export const PLAYER_KINDS = ['human', 'ai', 'remote'];

/** Slot cosmetici dell'avatar. Ogni slot ha un oggetto di default sempre disponibile. */
export const COSMETIC_SLOTS = ['elmo', 'armatura', 'spallacci', 'mantello', 'guanti', 'stendardo'];

/**
 * Registro degli oggetti cosmetici (segnaposto procedurali; in futuro modelli GLB).
 * `unlock`: 'base' = sempre disponibile; altro = da sbloccare (pacchetti, eventi…).
 */
export const COSMETICS = {
  elmo: {
    'elmo-chiuso': { label: 'Elmo chiuso', unlock: 'base', color: '#3a3a44', crest: null },
    'elmo-corna': { label: 'Elmo con corna', unlock: 'pack', color: '#2e2a26', crest: 'horns' },
    'elmo-cresta': { label: 'Elmo crestato', unlock: 'pack', color: '#40343a', crest: 'plume' },
  },
  armatura: {
    'piastre-scure': { label: 'Piastre scure', unlock: 'base', color: '#34343e' },
    'cotta-brunita': { label: 'Cotta brunita', unlock: 'pack', color: '#4a3a2a' },
  },
  spallacci: {
    'spallacci-tondi': { label: 'Spallacci tondi', unlock: 'base', color: '#3a3a44' },
    'spallacci-chiodati': { label: 'Spallacci chiodati', unlock: 'pack', color: '#2a2a30', spikes: true },
  },
  mantello: {
    'mantello-vinaccia': { label: 'Mantello vinaccia', unlock: 'base', color: '#2a1420' },
    'mantello-cenere': { label: 'Mantello cenere', unlock: 'pack', color: '#2a2a2a' },
  },
  guanti: {
    'guanti-ferro': { label: 'Guanti di ferro', unlock: 'base', color: '#3a3a44' },
  },
  stendardo: {
    nessuno: { label: 'Nessuno', unlock: 'base', color: null },
    'stendardo-corvo': { label: 'Stendardo del corvo', unlock: 'pack', color: '#5a1010' },
  },
};

export const DEFAULT_AVATAR = {
  elmo: 'elmo-chiuso', armatura: 'piastre-scure', spallacci: 'spallacci-tondi',
  mantello: 'mantello-vinaccia', guanti: 'guanti-ferro', stendardo: 'nessuno',
};

/** Avatar completo: slot mancanti o sconosciuti tornano al default */
export function normalizeAvatar(avatar = {}) {
  const out = {};
  for (const slot of COSMETIC_SLOTS) {
    const id = avatar[slot];
    out[slot] = id && COSMETICS[slot][id] ? id : DEFAULT_AVATAR[slot];
  }
  return out;
}

export const cosmetic = (avatar, slot) => COSMETICS[slot][normalizeAvatar(avatar)[slot]];

/* ═══════ Mazzi ═══════ */
const ofType = (t) => CARD_CATALOG.filter((c) => c.type === t).map((c) => c.catalogId);
const POOL = {
  knight: ofType('knight'), weapon: ofType('weapon'), shield: ofType('shield'),
  item: ofType('item'), terrain: ofType('terrain'),
};
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const TYPE_POOL = { arma: 'weapon', scudo: 'shield', oggetto: 'item', terreno: 'terrain' };
const RARITY_OF = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.rarity?.id ?? 'comune']));
function pickWeighted(rng, arr, weights) {
  const w = arr.map((id) => weights[RARITY_OF.get(id)] ?? 1);
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; }
  return arr[arr.length - 1];
}

/**
 * Mazzo casuale dal catalogo: 5 Cavalieri diversi e EQUIP_DECK_SIZE carte a blocchi
 * (EQUIP_DECK_BLOCKS in engine/rules.js: armi, scudi, oggetti e terreni ben distribuiti).
 */
export function randomCatalogDeck(rng = Math.random, { rarityWeights } = {}) {
  /* con `rarityWeights` (per l'IA a difficoltà diverse) le carte rare escono più o meno spesso */
  const draw = (arr) => (rarityWeights ? pickWeighted(rng, arr, rarityWeights) : pick(rng, arr));
  const knights = [];
  while (knights.length < KNIGHTS_PER_PLAYER) {
    const k = draw(POOL.knight);
    if (!knights.includes(k)) knights.push(k);
  }
  const cards = [];
  for (const block of EQUIP_DECK_BLOCKS) {
    for (const t of block) cards.push(draw(POOL[TYPE_POOL[t]]));
  }
  return { knights, cards };
}

/** Un mazzo è valido se ha 5 Cavalieri e EQUIP_DECK_SIZE carte, tutti ID esistenti del tipo giusto */
export function isValidDeck(deck) {
  if (!deck || deck.knights?.length !== KNIGHTS_PER_PLAYER || deck.cards?.length !== EQUIP_DECK_SIZE) return false;
  const known = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.type]));
  return deck.knights.every((id) => known.get(id) === 'knight')
    && deck.cards.every((id) => known.has(id) && known.get(id) !== 'knight');
}

/**
 * Crea un giocatore della partita.
 * @param {object} p
 * @param {string} p.id        id utente (o 'ai-…' per l'IA)
 * @param {string} p.name
 * @param {'human'|'ai'|'remote'} p.kind
 * @param {{knights:string[], cards:string[]}} p.deck  ID del catalogo
 * @param {object} [p.avatar]  slot cosmetici
 */
export function createPlayer({ id, name, kind = 'human', deck, avatar } = {}) {
  if (!PLAYER_KINDS.includes(kind)) throw new Error(`kind non valido: ${kind}`);
  if (!isValidDeck(deck)) throw new Error('mazzo non valido');
  return {
    id: String(id ?? 'anon'), name: name || t('game.challenger'), kind,
    deck: { knights: [...deck.knights], cards: [...deck.cards] },
    avatar: normalizeAvatar(avatar),
  };
}

const AI_NAMES = t('game.aiNames');

/**
 * Avversario IA con mazzo casuale e avatar casuale tra gli oggetti cosmetici.
 * `difficulty` (facile | medio | difficile) decide come gioca e quanto è forte il mazzo.
 */
export function createAiOpponent(rng = Math.random, difficulty) {
  const d = difficultyOf(difficulty);
  const avatar = {};
  for (const slot of COSMETIC_SLOTS) avatar[slot] = pick(rng, Object.keys(COSMETICS[slot]));
  const p = createPlayer({
    id: `ai-${Math.floor(rng() * 1e9).toString(36)}`, name: pick(rng, AI_NAMES), kind: 'ai',
    deck: randomCatalogDeck(rng, { rarityWeights: d.rarityWeights }), avatar,
  });
  p.difficulty = d.id;
  return p;
}

export { DIFFICULTIES };
