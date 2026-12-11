import { describe, it, expect } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_IDS, rewardFor, difficultyOf } from '../difficulty';
import { createMatch, dispatch, aiCommand, pendingFall, activePlayer } from '../match';
import { createPlayer, createAiOpponent, randomCatalogDeck, isValidDeck } from '../players';
import { makeRng } from '../../../engine/run/run';
import { CARD_CATALOG } from '../../../game/data/cardCatalog';

const RARITY = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.rarity?.id]));
const human = (seed) => createPlayer({ id: 'u1', name: 'Tu', kind: 'human', deck: randomCatalogDeck(makeRng(seed)) });

/** p1 gioca da Medio, p2 al livello dato; ritorna l'esito per p1 */
function duel(level, seed) {
  const p2 = createAiOpponent(makeRng(seed + 500), level);
  let m = createMatch({ p1: human(seed), p2, seed }).match;
  m.players[1].difficulty = 'medio';
  const rng = makeRng(seed + 900);
  for (let i = 0; i < 4000 && m.status === 'playing'; i++) {
    const fallen = pendingFall(m);
    if (fallen) { m = dispatch(m, 0, { type: 'resolveFall', target: fallen }).match; continue; }
    const p = activePlayer(m);
    const res = dispatch(m, p, aiCommand(m, p, rng));
    m = res.ok ? res.match : dispatch(m, p, { type: 'endTurn' }).match;
  }
  return m;
}

describe('difficoltà IA', () => {
  it('tre livelli; un id sconosciuto diventa Medio', () => {
    expect(DIFFICULTY_IDS).toEqual(['facile', 'medio', 'difficile']);
    expect(difficultyOf('boh').id).toBe('medio');
  });

  it('ricompense: base ×1 / ×1,5 / ×2, la sconfitta costa meno ai livelli alti', () => {
    expect(rewardFor('facile', 'win')).toMatchObject({ gold: 5, elo: 3, win: true });
    expect(rewardFor('medio', 'win')).toMatchObject({ gold: 8, elo: 5 });
    expect(rewardFor('difficile', 'win')).toMatchObject({ gold: 10, elo: 6 });
    expect(rewardFor('facile', 'loss').elo).toBe(-5);
    expect(rewardFor('medio', 'abandon')).toMatchObject({ gold: 0, elo: -4, loss: true });
    expect(rewardFor('difficile', 'loss').elo).toBe(-3);
    expect(rewardFor('difficile', 'draw')).toMatchObject({ gold: 0, elo: 0, win: false, loss: false });
  });

  it('il mazzo dell\'IA è valido e più raro ai livelli alti', () => {
    const rareShare = (level) => {
      let rare = 0; let all = 0;
      for (let s = 1; s <= 40; s++) {
        const ai = createAiOpponent(makeRng(s), level);
        expect(ai.difficulty).toBe(level);
        expect(isValidDeck(ai.deck)).toBe(true);
        for (const id of ai.deck.cards) { all++; if (['epica', 'leggendaria'].includes(RARITY.get(id))) rare++; }
      }
      return rare / all;
    };
    const f = rareShare('facile'); const m = rareShare('medio'); const d = rareShare('difficile');
    expect(f).toBeLessThan(m);
    expect(m).toBeLessThan(d);
  });

  it('i livelli giocano davvero in modo diverso: contro un Medio, il Difficile vince più del Facile', () => {
    const p2Wins = (level) => {
      let w = 0;
      for (let s = 1; s <= 60; s++) if (duel(level, s).outcome === 'loss') w++;
      return w;
    };
    const easy = p2Wins('facile');
    const hard = p2Wins('difficile');
    expect(hard).toBeGreaterThan(easy);
  }, 60000);

  it('ogni livello ha descrizione e moltiplicatore', () => {
    for (const id of DIFFICULTY_IDS) {
      expect(DIFFICULTIES[id].label).toBeTruthy();
      expect(DIFFICULTIES[id].desc).toBeTruthy();
      expect(DIFFICULTIES[id].mult).toBeGreaterThan(0);
    }
  });
});
