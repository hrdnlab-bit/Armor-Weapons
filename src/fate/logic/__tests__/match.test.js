import { describe, it, expect } from 'vitest';
import {
  createMatch, dispatch, aiCommand, pendingFall, commandBlockReason, rematch, deserializeMatch, activePlayer,
} from '../match';
import {
  createPlayer, createAiOpponent, randomCatalogDeck, isValidDeck, normalizeAvatar, DEFAULT_AVATAR, COSMETIC_SLOTS,
} from '../players';
import { makeRng } from '../../../engine/run/run';

const human = (seed = 1) => createPlayer({ id: 'u1', name: 'Tu', kind: 'human', deck: randomCatalogDeck(makeRng(seed)) });
const newMatch = (seed = 7) => createMatch({ p1: human(seed), p2: createAiOpponent(makeRng(seed + 100)), seed }).match;

/** Gioca la partita fino alla fine: entrambi i lati scelgono con l'IA, il sistema risolve le cadute */
function playOut(match, maxSteps = 3000) {
  let m = match;
  for (let i = 0; i < maxSteps && m.status === 'playing'; i++) {
    const fallen = pendingFall(m);
    if (fallen) { m = dispatch(m, 0, { type: 'resolveFall', target: fallen }).match; continue; }
    const p = activePlayer(m);
    const res = dispatch(m, p, aiCommand(m, p));
    m = res.ok ? res.match : dispatch(m, p, { type: 'endTurn' }).match;
  }
  return m;
}

describe('giocatori', () => {
  it('mazzi casuali dal catalogo validi', () => {
    for (let s = 1; s < 20; s++) expect(isValidDeck(randomCatalogDeck(makeRng(s)))).toBe(true);
  });
  it('rifiuta mazzi non validi', () => {
    expect(() => createPlayer({ id: 'x', deck: { knights: ['K000'], cards: [] } })).toThrow();
    expect(isValidDeck({ knights: ['W015', 'K001', 'K002', 'K003', 'K004'], cards: Array(25).fill('W015') })).toBe(false);
  });
  it('avatar: slot mancanti o sconosciuti tornano al default', () => {
    const a = normalizeAvatar({ elmo: 'elmo-corna', mantello: 'non-esiste' });
    expect(a.elmo).toBe('elmo-corna');
    expect(a.mantello).toBe(DEFAULT_AVATAR.mantello);
    expect(Object.keys(a)).toEqual(COSMETIC_SLOTS);
  });
  it('avversario IA: kind ai, mazzo valido', () => {
    const ai = createAiOpponent(makeRng(3));
    expect(ai.kind).toBe('ai');
    expect(isValidDeck(ai.deck)).toBe(true);
  });
});

describe('partita', () => {
  it('inizia con un Cavaliere per parte e la moneta', () => {
    const m = newMatch();
    expect(m.status).toBe('playing');
    expect(m.battle.p1.activeCard).toBeTruthy();
    expect(m.battle.p2.activeCard).toBeTruthy();
    expect([1, 2]).toContain(m.firstTurn);
  });

  it('stesso seme, stessi comandi → stessa partita (riproducibile)', () => {
    const a = playOut(newMatch(11));
    const b = playOut(newMatch(11));
    expect(a.history).toEqual(b.history);
    expect(a.outcome).toBe(b.outcome);
  });

  it('rifiuta comandi fuori turno o del sistema', () => {
    const m = newMatch(5);
    const notMe = m.battle.turn === 1 ? 2 : 1;
    expect(commandBlockReason(m, notMe, { type: 'attack' })).toBe('not-your-turn');
    expect(commandBlockReason(m, 1, { type: 'resolveFall', target: 2 })).toBe('system-only');
    expect(commandBlockReason(m, 1, { type: 'boh' })).toBe('unknown-command');
    expect(dispatch(m, notMe, { type: 'endTurn' }).ok).toBe(false);
  });

  it('cronologia: ogni comando accettato viene registrato', () => {
    const m = newMatch(9);
    const p = m.battle.turn;
    const r = dispatch(m, p, { type: 'endTurn' });
    expect(r.ok).toBe(true);
    expect(r.match.history).toEqual([{ actor: p, cmd: { type: 'endTurn' } }]);
    expect(r.match.battle.turn).not.toBe(p);
  });

  it('carta giocata: ritorna la carta e toglie i PA', () => {
    let m = newMatch(21);
    if (m.battle.turn === 2) m = dispatch(m, 2, { type: 'endTurn' }).match;
    const slots = m.battle.p1.weaponSlots;
    const idx = slots.findIndex((c, i) => c && commandBlockReason(m, 1, { type: 'play', slot: i }) === null);
    if (idx === -1) return;
    const paBefore = m.battle.p1.activeCard.pa;
    const r = dispatch(m, 1, { type: 'play', slot: idx });
    expect(r.ok).toBe(true);
    expect(r.card.id).toBe(slots[idx].id);
    expect(r.match.battle.p1.activeCard.pa).toBeLessThanOrEqual(paBefore);
  });

  it('IA contro IA: 25 partite arrivano sempre alla fine', () => {
    for (let s = 1; s <= 25; s++) {
      const m = playOut(newMatch(s * 13));
      expect(m.status).toBe('over');
      expect(['win', 'loss', 'draw']).toContain(m.outcome);
    }
  });

  it('rivincita: stessi giocatori, nuova battaglia', () => {
    const m = playOut(newMatch(4));
    const r = rematch(m, { seed: 99 }).match;
    expect(r.status).toBe('playing');
    expect(r.players[1].id).toBe(m.players[1].id);
    expect(r.history).toEqual([]);
  });

  it('salvataggio e ripresa', () => {
    const m = newMatch(8);
    expect(deserializeMatch(JSON.stringify(m))).toEqual(m);
    expect(deserializeMatch('{"version":0}')).toBeNull();
    expect(deserializeMatch('rotto')).toBeNull();
  });
});
