/**
 * services/deckTools.js — Logica pura del Deck Builder (testata in services/__tests__).
 *
 *  - fillDeck: completa un mazzo tenendo tutte le carte scelte a mano;
 *  - removeOne: toglie una sola copia di una carta da una lista;
 *  - selezione del mazzo "pronto per la partita", salvata nel browser per utente
 *    (la legge /fate per preselezionarlo).
 */

import { EQUIP_DECK_SIZE, EQUIP_DECK_MIX, KNIGHTS_PER_PLAYER } from '../engine/rules';
import { CARD_CATALOG } from '../game/data/cardCatalog';

export const DECK_RULES = { knights: KNIGHTS_PER_PLAYER, cards: EQUIP_DECK_SIZE, maxCopies: 5 };

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const countOf = (list) => list.reduce((m, id) => { m[id] = (m[id] ?? 0) + 1; return m; }, {});

/**
 * Riempie gli slot mancanti con carte casuali, senza toccare quelle già scelte.
 * Usa solo carte possedute (owned[id]) e al massimo `maxCopies` copie per carta
 * (contando anche quelle già nel mazzo).
 * @param {object} p
 * @param {string[]} p.knights   cavalieri già scelti
 * @param {string[]} p.cards     equipaggiamento già scelto
 * @param {Object<string,number>} p.owned  copie possedute per catalogId
 * @param {Array<{catalogId:string,type:string}>} p.catalog
 * @returns {{knights:string[], cards:string[], complete:boolean, added:number}}
 */
/** Quote per tipo del catalogo (weapon/shield/item/terrain), dalle regole del motore */
export const DECK_MIX = { weapon: EQUIP_DECK_MIX.arma, shield: EQUIP_DECK_MIX.scudo, item: EQUIP_DECK_MIX.oggetto, terrain: EQUIP_DECK_MIX.terreno };

export function fillDeck({ knights = [], cards = [], owned = {}, catalog = [], rng = Math.random, rules = DECK_RULES, mix = DECK_MIX }) {
  const used = countOf([...knights, ...cards]);
  const pool = (isKnight) => {
    const out = [];
    for (const c of catalog) {
      if ((c.type === 'knight') !== isKnight) continue;
      const room = Math.min(owned[c.catalogId] ?? 0, rules.maxCopies) - (used[c.catalogId] ?? 0);
      for (let i = 0; i < room; i++) out.push(c.catalogId);
    }
    return shuffle(out, rng);
  };
  const nextKnights = [...knights];
  const nextCards = [...cards];
  for (const id of pool(true)) {
    if (nextKnights.length >= rules.knights) break;
    nextKnights.push(id);
  }
  /* equipaggiamento bilanciato: prima le quote per tipo (8 armi, 8 scudi, 6 oggetti, 3 terreni),
     contando anche le carte già scelte; se di un tipo non se ne hanno abbastanza, si completa con il resto */
  const typeOf = new Map(catalog.map((c) => [c.catalogId, c.type]));
  const rest = pool(false);
  const have = countOf(nextCards.map((id) => typeOf.get(id)));
  const taken = new Array(rest.length).fill(false);
  for (const [type, want] of Object.entries(mix)) {
    rest.forEach((id, k) => {
      if (taken[k] || nextCards.length >= rules.cards || (have[type] ?? 0) >= want || typeOf.get(id) !== type) return;
      taken[k] = true;
      nextCards.push(id);
      have[type] = (have[type] ?? 0) + 1;
    });
  }
  rest.forEach((id, k) => {
    if (taken[k] || nextCards.length >= rules.cards) return;
    taken[k] = true;
    nextCards.push(id);
  });
  return {
    knights: nextKnights,
    cards: nextCards,
    complete: nextKnights.length >= rules.knights && nextCards.length >= rules.cards,
    added: (nextKnights.length - knights.length) + (nextCards.length - cards.length),
  };
}

const RARITY_RANK = { leggendaria: 3, epica: 2, rara: 1, comune: 0 };

/**
 * Porta un mazzo dentro i limiti (es. un mazzo salvato quando il limite era più alto).
 * Niente si cancella: si tolgono solo le carte in più, così:
 *  - le quote per tipo (armi, scudi, oggetti, terreni) restano nelle stesse proporzioni;
 *  - dentro ogni tipo si tolgono prima le copie in eccesso, poi le carte meno rare,
 *    a parità quelle scelte per ultime;
 *  - i Cavalieri oltre il quinto con lo stesso criterio.
 * L'ordine delle carte rimaste non cambia.
 * @returns {{knights:string[], cards:string[], trimmed:number}}
 */
export function trimDeck({ knights = [], cards = [] }, { catalog = CARD_CATALOG, rules = DECK_RULES } = {}) {
  const info = new Map(catalog.map((c) => [c.catalogId, c]));
  const rank = (list, ids) => {
    const seen = {};
    return ids.map((i) => {
      const id = list[i];
      const copy = seen[id] = (seen[id] ?? -1) + 1;
      return { i, copy, rarity: RARITY_RANK[info.get(id)?.rarity?.id] ?? 0 };
    }).sort((a, b) => a.copy - b.copy || b.rarity - a.rarity || a.i - b.i);
  };
  const pick = (list, ids, n) => rank(list, ids).slice(0, n).map((e) => e.i);

  const keepK = knights.length > rules.knights ? new Set(pick(knights, knights.map((_, i) => i), rules.knights)) : null;
  const nextKnights = keepK ? knights.filter((_, i) => keepK.has(i)) : knights;

  let nextCards = cards;
  if (cards.length > rules.cards) {
    const groups = new Map();
    cards.forEach((id, i) => {
      const t = info.get(id)?.type ?? id[0];
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(i);
    });
    /* quote per tipo col metodo dei resti più grandi */
    const quota = [...groups].map(([t, idx]) => {
      const exact = (idx.length * rules.cards) / cards.length;
      return { t, idx, n: Math.floor(exact), rest: exact - Math.floor(exact) };
    });
    let left = rules.cards - quota.reduce((s, q) => s + q.n, 0);
    for (const q of [...quota].sort((a, b) => b.rest - a.rest)) { if (left <= 0) break; q.n++; left--; }
    const keep = new Set(quota.flatMap((q) => pick(cards, q.idx, q.n)));
    nextCards = cards.filter((_, i) => keep.has(i));
  }
  return { knights: nextKnights, cards: nextCards, trimmed: (knights.length - nextKnights.length) + (cards.length - nextCards.length) };
}

/** Toglie una copia (la posizione `index` se data, altrimenti l'ultima copia di `id`) */
export function removeOne(list, id, index) {
  const i = index != null && list[index] === id ? index : list.lastIndexOf(id);
  return i < 0 ? list : list.filter((_, k) => k !== i);
}

/* ═══════ Mazzo selezionato per la partita ═══════ */
const selKey = (userId) => `aw.deck.selected.v1.${userId ?? 'anon'}`;

/**
 * Memorizza il mazzo pronto per la partita: id (se salvato) + copia delle carte,
 * così /fate lo trova anche prima che Supabase risponda.
 */
export function setSelectedDeck(userId, deck, storage = globalThis.localStorage) {
  try {
    if (!deck) { storage?.removeItem(selKey(userId)); return; }
    const snap = { id: deck.id ?? null, name: deck.name ?? '', knights: [...(deck.knights ?? [])], cards: [...(deck.cards ?? [])], at: Date.now() };
    storage?.setItem(selKey(userId), JSON.stringify(snap));
  } catch { /* storage non disponibile */ }
}

/** Mazzo selezionato ({ id, name, knights, cards }) o null */
export function getSelectedDeck(userId, storage = globalThis.localStorage) {
  try {
    const d = JSON.parse(storage?.getItem(selKey(userId)) ?? 'null');
    if (!d || !Array.isArray(d.knights) || !Array.isArray(d.cards)) return null;
    const t = trimDeck(d);
    return t.trimmed ? { ...d, knights: t.knights, cards: t.cards } : d;
  } catch { return null; }
}

/**
 * Mazzo con cui giocare: la versione aggiornata fra quelli salvati (stesso id),
 * altrimenti la copia memorizzata.
 */
export function resolveSelectedDeck(selected, savedDecks = []) {
  if (!selected) return null;
  const fresh = selected.id ? savedDecks.find((d) => d.id === selected.id) : null;
  return fresh ? { id: fresh.id, name: fresh.name, knights: fresh.knights ?? [], cards: fresh.cards ?? [] } : selected;
}
