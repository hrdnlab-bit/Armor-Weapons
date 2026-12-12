import { describe, it, expect } from 'vitest';
import { createMatch, dispatch, pendingFall } from '../../logic/match';
import { createPlayer, randomCatalogDeck } from '../../logic/players';
import { viewForGuest, matchFromView, moveForGuest, moveFromWire, cleanIntent, packGraves, unpack } from '../wire';
import { makeCode, parseCode } from '../code';

const wire = (x) => JSON.parse(JSON.stringify(x));      // come se passasse dalla rete
const newMatch = (seed) => createMatch({
  p1: createPlayer({ id: 'host', name: 'Tu', kind: 'human', deck: randomCatalogDeck() }),
  p2: createPlayer({ id: 'guest', name: 'Ospite', kind: 'remote', deck: randomCatalogDeck() }),
  seed,
}).match;

/** Una mossa qualunque ma valida per chi è di turno */
function anyMove(match, rand) {
  const turn = match.battle.turn;
  const options = [0, 1, 2].map((slot) => ({ type: 'play', slot })).concat({ type: 'attack' }).sort(() => rand() - 0.5);
  for (const cmd of [...options, { type: 'endTurn' }]) {
    const res = dispatch(match, turn, cmd);
    if (res.ok) return { actor: turn, cmd, res };
  }
  throw new Error('nessuna mossa valida');
}

describe('partita vista dall\'ospite', () => {
  it('è girata: l\'ospite è il giocatore 1', () => {
    const match = newMatch(7);
    const g = matchFromView(wire(viewForGuest(match, 'Anna')), 'Tu');
    expect(g.players[1].name).toBe('Tu');
    expect(g.players[2]).toMatchObject({ name: 'Anna', kind: 'remote' });
    expect(g.battle.turn).toBe(match.battle.turn === 1 ? 2 : 1);
    expect(g.battle.p1.activeCard).toEqual(wire(match.battle.p2.activeCard));
    expect(g.battle.p1.weaponSlots).toEqual(wire(match.battle.p2.weaponSlots));
    expect(g.battle.p2.deck).toHaveLength(match.battle.p1.deck.length);
    expect(g.battle.p2.weaponDeck).toHaveLength(match.battle.p1.weaponDeck.length);
  });

  it('non rivela la mano dell\'avversario né l\'ordine dei mazzi', () => {
    const match = newMatch(11);
    const view = viewForGuest(match, 'Anna');
    for (const c of view.battle.p2.weaponSlots) if (c) expect(c.catalogId).toBeUndefined();
    expect(typeof view.battle.p1.deck).toBe('number');
    expect(typeof view.battle.p2.weaponDeck).toBe('number');
  });

  it('segue partite intere mossa per mossa, anche con cadute e fine partita', () => {
    let seed = 3;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let over = 0;
    for (let n = 1; n <= 12; n++) {
      let match = newMatch(n * 101);
      for (let i = 0; i < 600 && match.status === 'playing'; i++) {
        const fall = pendingFall(match);
        const move = fall
          ? { actor: 0, cmd: { type: 'resolveFall', target: fall }, res: dispatch(match, 0, { type: 'resolveFall', target: fall }) }
          : anyMove(match, rand);
        expect(move.res.ok).toBe(true);
        const sent = wire(moveForGuest(move, 'Anna'));
        for (const ev of sent.res.events ?? []) {
          if (ev.type === 'weaponDraw' && ev.playerNum === 2 && ev.card) expect(ev.card.catalogId).toBeUndefined();
        }
        const got = moveFromWire(sent, 'Tu');
        match = move.res.match;
        if (fall) expect(got.cmd.target).toBe(fall === 1 ? 2 : 1); else expect(got.actor).toBe(move.actor === 1 ? 2 : 1);
        expect(got.res.card?.name).toBe(move.res.card?.name);
        expect(got.res.damage).toEqual(move.res.damage);
        expect(got.res.match.battle.p1.activeCard).toEqual(match.battle.p2.activeCard ? wire(match.battle.p2.activeCard) : match.battle.p2.activeCard);
        expect(got.res.match.battle.p2.activeCard?.def).toBe(match.battle.p1.activeCard?.def);
        expect(got.res.match.falling).toBe(pendingFall(match) ? 3 - pendingFall(match) : null);
      }
      if (match.status === 'over') {
        over++;
        const g = matchFromView(wire(viewForGuest(match, 'Anna')), 'Tu');
        expect([match.outcome, g.outcome].sort()).toEqual(match.outcome === 'draw' ? ['draw', 'draw'] : ['loss', 'win']);
      }
    }
    expect(over).toBeGreaterThan(0);
  });

  it('gli scarti arrivano dal lato giusto e con i nomi locali', () => {
    const match = newMatch(5);
    const card = match.battle.p1.weaponSlots.find(Boolean);
    const g = unpack(wire(packGraves({ 1: [card], 2: [] })));
    expect(g[1]).toEqual([]);
    expect(g[2][0].name).toBe(card.name);
  });
});

describe('mosse chieste dall\'ospite', () => {
  it('passano solo quelle permesse', () => {
    expect(cleanIntent({ type: 'play', slot: 2, extra: 1 })).toEqual({ type: 'play', slot: 2 });
    expect(cleanIntent({ type: 'endTurn' })).toEqual({ type: 'endTurn' });
    for (const bad of [null, {}, { type: 'play', slot: 9 }, { type: 'play', slot: '0' }, { type: 'resolveFall', target: 1 }, { type: 'drawKnight' }]) {
      expect(cleanIntent(bad)).toBeNull();
    }
  });
});

describe('codice della stanza', () => {
  it('sono 6 caratteri leggibili e si accetta scritto in modo sporco', () => {
    for (let i = 0; i < 200; i++) expect(parseCode(makeCode())).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(parseCode(' ab3-k9z ')).toBe('AB3K9Z');
    expect(parseCode('ABC')).toBeNull();
    expect(parseCode('ABCDE0')).toBeNull();
    expect(parseCode(null)).toBeNull();
  });
});
