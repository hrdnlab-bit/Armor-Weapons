/** Casi segnalati da Manuel durante il playtest del 12 dicembre 2026 */
import { describe, it, expect } from 'vitest';
import { createMatch, dispatch } from '../match';
import { createPlayer, randomCatalogDeck } from '../players';
import { cardFromCatalog, getEffectiveStats } from '../../../engine';

const table = (seed = 7, me = 'K005', foe = 'K002') => {
  const p = (id) => createPlayer({ id, name: id, kind: 'human', deck: randomCatalogDeck() });
  const m = createMatch({ p1: p('a'), p2: p('b'), seed }).match;
  Object.assign(m.battle, { turn: 1, activeTerrain: null, hasAttacked: false });
  m.battle.p1.buffs = []; m.battle.p2.buffs = [];
  m.battle.p1.activeCard = cardFromCatalog(me); m.battle.p2.activeCard = cardFromCatalog(foe);
  m.battle.p1.activeCard.pa = 4;
  return m;
};
const hand = (m, id, slot = 0) => { m.battle.p1.weaponSlots[slot] = cardFromCatalog(id); return m; };
const run = (m, actor, cmd) => { const r = dispatch(m, actor, cmd); expect(r.ok, r.reason).toBe(true); return r; };

describe('Spada di Ferro Nero', () => {
  it('dà +2 ATK, e il colpo che segue fa 2 danni in più', () => {
    const m = hand(table(), 'W016');
    m.battle.p2.activeCard.def = 15;
    const before = m.battle.p1.activeCard.atk;
    const bare = run(m, 1, { type: 'attack' }).damage;
    const r = run(m, 1, { type: 'play', slot: 0 });
    expect(r.match.battle.p1.activeCard.atk).toBe(before + 2);
    expect(run(r.match, 1, { type: 'attack' }).damage).toBe(bare + 2);
  });
  it('con le Catene Infernali il bonus c\'è ma resta tappato al valore base finché dura il terreno', () => {
    const m = hand(table(), 'W016');
    m.battle.activeTerrain = { id: 'catene', card: cardFromCatalog('T052'), turns: 3, owner: 2 };
    const b = run(m, 1, { type: 'play', slot: 0 }).match.battle;
    expect(b.p1.activeCard.atk).toBe(b.p1.activeCard.baseAtk + 2);
    expect(getEffectiveStats(b.p1.activeCard, b.activeTerrain).atk).toBe(b.p1.activeCard.baseAtk);
    expect(getEffectiveStats(b.p1.activeCard, null).atk).toBe(b.p1.activeCard.baseAtk + 2);
  });
});

describe('Sabbia negli Occhi', () => {
  it('il nemico non attacca nel suo prossimo turno, poi torna a farlo', () => {
    let m = run(hand(table(), 'I039'), 1, { type: 'play', slot: 0 }).match;
    m = run(m, 1, { type: 'endTurn' }).match;
    expect(dispatch(m, 2, { type: 'attack' }).ok).toBe(false);
    m = run(m, 2, { type: 'endTurn' }).match;
    m = run(m, 1, { type: 'endTurn' }).match;
    expect(dispatch(m, 2, { type: 'attack' }).ok).toBe(true);
  });
  it('vale anche se il Cavaliere accecato cade e ne entra un altro', () => {
    const m0 = hand(table(), 'I039');
    m0.battle.p2.activeCard.def = 1;
    m0.battle.p2.deck = ['K001', 'K003', 'K004'].map((id) => cardFromCatalog(id));
    m0.battle.p2.cardsLeft = 3;
    let m = run(m0, 1, { type: 'play', slot: 0 }).match;
    m = run(m, 1, { type: 'attack' }).match;
    m = run(m, 0, { type: 'resolveFall', target: 2 }).match;
    expect(m.battle.p2.activeCard.catalogId).toBe('K004');
    m = run(m, 1, { type: 'endTurn' }).match;
    expect(dispatch(m, 2, { type: 'attack' }).ok).toBe(false);
    m = run(m, 2, { type: 'endTurn' }).match;
    expect(m.battle.p2.buffs.some((b) => b.id === 'noAttack')).toBe(false);
  });
  it('Azrael il Silente resta immune anche quando entra al posto del caduto', () => {
    const m0 = hand(table(), 'I039');
    m0.battle.p2.activeCard.def = 1;
    m0.battle.p2.deck = [cardFromCatalog('K006')];
    m0.battle.p2.cardsLeft = 1;
    let m = run(m0, 1, { type: 'play', slot: 0 }).match;
    m = run(m, 1, { type: 'attack' }).match;
    m = run(m, 0, { type: 'resolveFall', target: 2 }).match;
    m = run(m, 1, { type: 'endTurn' }).match;
    expect(dispatch(m, 2, { type: 'attack' }).ok).toBe(true);
  });
});

describe('Fortuna Liquida', () => {
  it('pesca una carta nello stesso posto', () => {
    const m = hand(table(), 'I044', 1);
    m.battle.p1.weaponDeck.push(cardFromCatalog('W017')); m.battle.p1.weaponsLeft = m.battle.p1.weaponDeck.length;
    const r = run(m, 1, { type: 'play', slot: 1 });
    expect(r.match.battle.p1.weaponSlots[1]?.catalogId).toBe('W017');
    expect(r.events.some((e) => e.key?.startsWith('nodraw'))).toBe(false);
  });
  it('a Rastrelliera vuota lo dice, invece di sembrare rotta', () => {
    const m = hand(table(), 'I044');
    m.battle.p1.weaponDeck = []; m.battle.p1.weaponsLeft = 0;
    expect(run(m, 1, { type: 'play', slot: 0 }).events.some((e) => e.key === 'nodraw')).toBe(true);
  });
});
