import { describe, it, expect } from 'vitest';
import {
  fillDeck, removeOne, setSelectedDeck, getSelectedDeck, resolveSelectedDeck, DECK_RULES, trimDeck,
} from '../deckTools';
import { CARD_CATALOG } from '../../game/data/cardCatalog';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function seeded(seed = 7) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 2 ** 32; return s / 2 ** 32; };
}
const ownAll = (n) => Object.fromEntries(CARD_CATALOG.map((c) => [c.catalogId, n]));
const count = (list, id) => list.filter((x) => x === id).length;

describe('fillDeck', () => {
  it('tiene le carte scelte a mano e completa 5 + 25', () => {
    const knights = ['K012', 'K012'];
    const cards = ['W024', 'W024', 'W024', 'S030'];
    const r = fillDeck({ knights, cards, owned: ownAll(3), catalog: CARD_CATALOG, rng: seeded() });
    expect(r.complete).toBe(true);
    expect(r.knights).toHaveLength(DECK_RULES.knights);
    expect(r.cards).toHaveLength(DECK_RULES.cards);
    expect(r.knights.slice(0, 2)).toEqual(knights);
    expect(r.cards.slice(0, 4)).toEqual(cards);
    expect(r.added).toBe(3 + 21);
  });

  it('rispetta le copie possedute e il massimo di 5 copie', () => {
    const r = fillDeck({ knights: [], cards: ['W015', 'W015'], owned: ownAll(9), catalog: CARD_CATALOG, rng: seeded(3) });
    for (const id of new Set([...r.knights, ...r.cards])) {
      expect(count([...r.knights, ...r.cards], id)).toBeLessThanOrEqual(5);
    }
    const few = fillDeck({ knights: [], cards: [], owned: { K000: 2, W015: 1 }, catalog: CARD_CATALOG, rng: seeded() });
    expect(few.complete).toBe(false);
    expect(few.knights).toEqual(['K000', 'K000']);
    expect(few.cards).toEqual(['W015']);
  });

  it('non tocca un mazzo già completo', () => {
    const full = fillDeck({ owned: ownAll(5), catalog: CARD_CATALOG, rng: seeded() });
    const again = fillDeck({ knights: full.knights, cards: full.cards, owned: ownAll(5), catalog: CARD_CATALOG });
    expect(again.added).toBe(0);
    expect(again.cards).toEqual(full.cards);
  });
});

describe('removeOne', () => {
  it('toglie una sola copia', () => {
    expect(removeOne(['A', 'B', 'A'], 'A')).toEqual(['A', 'B']);
    expect(removeOne(['A', 'B', 'A'], 'A', 0)).toEqual(['B', 'A']);
    expect(removeOne(['A'], 'Z')).toEqual(['A']);
  });
});

describe('mazzo selezionato', () => {
  it('resta memorizzato per utente', () => {
    const st = memStorage();
    setSelectedDeck('u1', { id: 'd1', name: 'Uno', knights: ['K000'], cards: ['W015'] }, st);
    expect(getSelectedDeck('u1', st)).toMatchObject({ id: 'd1', name: 'Uno', knights: ['K000'], cards: ['W015'] });
    expect(getSelectedDeck('u2', st)).toBeNull();
    setSelectedDeck('u1', null, st);
    expect(getSelectedDeck('u1', st)).toBeNull();
  });

  it('preferisce la versione salvata più recente dello stesso mazzo', () => {
    const sel = { id: 'd1', name: 'Vecchio', knights: ['K000'], cards: [] };
    const saved = [{ id: 'd1', name: 'Nuovo', knights: ['K001'], cards: ['W016'] }];
    expect(resolveSelectedDeck(sel, saved)).toEqual({ id: 'd1', name: 'Nuovo', knights: ['K001'], cards: ['W016'] });
    expect(resolveSelectedDeck(sel, [])).toBe(sel);
    expect(resolveSelectedDeck(null, saved)).toBeNull();
  });
});

describe('mazzo bilanciato', () => {
  it('da zero: 5 Cavalieri + 8 armi, 8 scudi, 6 oggetti, 3 terreni', () => {
    for (let seed = 1; seed < 20; seed++) {
      const r = fillDeck({ owned: ownAll(3), catalog: CARD_CATALOG, rng: seeded(seed) });
      const type = (id) => CARD_CATALOG.find((c) => c.catalogId === id).type;
      const n = (t) => r.cards.filter((id) => type(id) === t).length;
      expect([r.knights.length, n('weapon'), n('shield'), n('item'), n('terrain')]).toEqual([5, 8, 8, 6, 3]);
    }
  });
});

describe('trimDeck', () => {
  it('un vecchio mazzo da 5 + 45 diventa 5 + 25 con le stesse proporzioni', () => {
    const w = ['W015', 'W016', 'W017'].flatMap((id) => Array(5).fill(id));
    const sh = ['S027', 'S028', 'S029'].flatMap((id) => Array(5).fill(id));
    const it = ['I037', 'I038'].flatMap((id) => Array(5).fill(id));
    const r = trimDeck({ knights: ['K000', 'K001', 'K002', 'K003', 'K004', 'K004'], cards: [...w, ...sh, ...it, ...Array(5).fill('T050')] }, { catalog: CARD_CATALOG });
    expect(r.knights).toEqual(['K000', 'K001', 'K002', 'K003', 'K004']);
    expect(r.cards).toHaveLength(DECK_RULES.cards);
    expect(DECK_RULES.knights + DECK_RULES.cards).toBe(30);
    expect(r.cards.filter((id) => id[0] === 'W')).toHaveLength(8);
    expect(r.cards.filter((id) => id[0] === 'S')).toHaveLength(8);
    /* nessuna carta sparisce del tutto: si tolgono prima le copie in eccesso */
    for (const id of ['W015', 'W016', 'W017', 'S027', 'S028', 'S029', 'I037', 'I038']) expect(count(r.cards, id)).toBeGreaterThan(0);
    expect(r.trimmed).toBe(21);
  });
  it('a parità di copie tiene le carte più rare', () => {
    const rare = CARD_CATALOG.find((c) => c.type === 'weapon' && c.rarity?.id === 'leggendaria').catalogId;
    const commons = CARD_CATALOG.filter((c) => c.type === 'weapon' && c.rarity?.id === 'comune').map((c) => c.catalogId);
    const cards = [...commons, ...commons, ...commons, ...commons, ...commons, ...commons, ...commons, ...commons, rare].slice(-30);
    const r = trimDeck({ knights: [], cards }, { catalog: CARD_CATALOG });
    expect(r.cards).toContain(rare);
  });
  it('non tocca un mazzo già nei limiti', () => {
    const d = { knights: ['K000'], cards: ['W015', 'S027'] };
    expect(trimDeck(d)).toEqual({ ...d, trimmed: 0 });
  });
  it('il mazzo selezionato salvato nel browser torna già ridotto', () => {
    const st = memStorage();
    setSelectedDeck('u', { id: 'x', name: 'Vecchio', knights: ['K000', 'K001', 'K002', 'K003', 'K004'], cards: Array(45).fill('W015') }, st);
    expect(getSelectedDeck('u', st).cards).toHaveLength(25);
  });
});
