import { describe, it, expect } from 'vitest';
import * as E from '../engine';
import * as C from '../config';
import { enemyDeck, battleMods } from '../battle';
import { createBattle, drawKnight, equip, endTurn } from '../../engine/battle';
import { cardFromCatalog } from '../../engine/data/cards';
import { isValidDeck } from '../../fate/logic/players';

const D0 = new Date(2026, 11, 9, 10);
const day = (n) => new Date(2026, 11, 9 + n, 10);
const rng = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();

/** Vince tante volte quante serve per conquistare `id` (Stendardi regalati per il test) */
function conquer(s, id) {
  let st = s;
  while (!st.owned[id]) {
    st = { ...st, res: { ...st.res, stendardi: 10 } };
    const a = E.startAttack(st, id, { now: D0 });
    expect(a.ok, a.reason).toBe(true);
    st = E.resolveBattle(a.state, 'win', { now: D0 }).state;
  }
  return st;
}

describe('territori della campagna', () => {
  it('sono 40: 18 villaggi, 12 terre contese, 8 fortezze, 2 capitali', () => {
    const count = {};
    for (const t of E.TERRITORIES) count[t.type] = (count[t.type] ?? 0) + 1;
    expect(E.TERRITORIES.length).toBe(40);
    expect(count).toEqual({ village: 18, contested: 12, fortress: 8, capital: 2 });
  });
  it('hanno celle, nomi IT/EN e vicini simmetrici; la mappa è tutta collegata', () => {
    for (const t of E.TERRITORIES) {
      expect(t.cells.length).toBeGreaterThan(2);
      expect(t.name.it && t.name.en).toBeTruthy();
      for (const n of t.neighbors) expect(E.territory(n).neighbors).toContain(t.id);
    }
    const dist = E.distancesFrom('cavalieri');
    expect(Object.keys(dist).length).toBe(40);
  });
  it('capitali: Cavalieri a ovest, Non Morti a est', () => {
    expect(E.capitalOf('cavalieri').anchor.x).toBeLessThan(E.capitalOf('non_morti').anchor.x);
  });
});

describe('campagna: conquista', () => {
  it('si parte dalla propria capitale e si attaccano solo i vicini', () => {
    const s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const home = E.capitalOf('cavalieri').id;
    expect(Object.keys(s.owned)).toEqual([home]);
    expect(E.attackable(s).sort()).toEqual([...E.territory(home).neighbors].sort());
    const far = E.capitalOf('non_morti').id;
    expect(E.attackBlockReason(s, far)).toBe('not-adjacent');
    expect(E.attackBlockReason(s, home)).toBe('owned');
  });

  it('primo attacco gratis e facile, poi costa gli Stendardi del tipo', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const target = E.recommended(s);
    expect(E.territory(target).type).toBe('village');
    expect(E.costOf(s, target)).toBe(0);
    expect(E.difficultyFor(s, target)).toBe('facile');
    const a = E.startAttack(s, target, { now: D0 });
    expect(a.state.res.stendardi).toBe(C.BANNERS.start);
    s = E.resolveBattle(a.state, 'win', { now: D0 }).state;
    expect(s.owned[target]).toBe(true);
    const next = E.recommended(s);
    expect(E.costOf(s, next)).toBe(C.TERRITORY_TYPES[E.territory(next).type].cost);
  });

  it('se il primo attacco gratis va male, il prossimo resta gratis', () => {
    const s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const id = E.recommended(s);
    const r = E.resolveBattle(E.startAttack(s, id, { now: D0 }).state, 'loss', { now: D0 });
    expect(r.result.lost).toBe(0);
    expect(r.state.freeAttack).toBe(true);
    expect(E.costOf(r.state, id)).toBe(0);
  });

  it('ogni vittoria toglie 1 guarnigione; a 0 il territorio è conquistato con la ricompensa', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    s = { ...s, freeAttack: false, res: { ...s.res, stendardi: 10 } };
    const fort = E.attackable(s).find((id) => E.territory(id).type === 'fortress');
    expect(fort).toBeTruthy();
    expect(s.garrison[fort]).toBe(3);
    let r = E.resolveBattle(E.startAttack(s, fort, { now: D0 }).state, 'win', { now: D0 });
    expect(r.result).toMatchObject({ won: true, conquered: false, garrisonBefore: 3, garrisonAfter: 2 });
    expect(r.state.res.stendardi).toBe(7);
    r = E.resolveBattle(E.startAttack(r.state, fort, { now: D0 }).state, 'win', { now: D0 });
    r = E.resolveBattle(E.startAttack(r.state, fort, { now: D0 }).state, 'win', { now: D0 });
    expect(r.result.conquered).toBe(true);
    expect(r.result.rewards).toMatchObject({ oro: 100, ferro: 10, reliquie: 2 });
    expect(r.result.rewards.packs).toEqual([{ type: 'standard' }]);
    expect(r.state.res.reliquie).toBe(2);
    expect(r.state.res.ferro).toBe(10);
  });

  it('sconfitta: lo Stendardo è perso, la guarnigione resta indebolita', () => {
    let s = E.createCampaign({ faction: 'non_morti', now: D0 });
    s = { ...s, freeAttack: false, res: { ...s.res, stendardi: 10 } };
    const id = E.attackable(s).find((x) => E.territory(x).type !== 'village') ?? E.attackable(s)[0];
    const g = s.garrison[id];
    let r = E.resolveBattle(E.startAttack(s, id, { now: D0 }).state, 'win', { now: D0 });
    if (r.result.conquered) return;
    const before = r.state.res.stendardi;
    r = E.resolveBattle(E.startAttack(r.state, id, { now: D0 }).state, 'loss', { now: D0 });
    expect(r.result.won).toBe(false);
    expect(r.result.lost).toBe(C.TERRITORY_TYPES[E.territory(id).type].cost);
    expect(r.state.res.stendardi).toBe(before - r.result.lost);
    expect(r.state.garrison[id]).toBe(g - 1);
  });

  it('senza Stendardi non si attacca; annullare restituisce il costo', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    s = { ...s, freeAttack: false, res: { ...s.res, stendardi: 0 } };
    expect(E.attackBlockReason(s, E.attackable(s)[0])).toBe('banners');
    s = { ...s, res: { ...s.res, stendardi: 3 } };
    const a = E.startAttack(s, E.attackable(s)[0], { now: D0 });
    expect(E.attackBlockReason(a.state, E.attackable(s)[1])).toBe('busy');
    expect(E.cancelAttack(a.state).res.stendardi).toBe(3);
  });

  it('la difficoltà cresce con la distanza dalla capitale', () => {
    const s = { ...E.createCampaign({ faction: 'cavalieri', now: D0 }), freeAttack: false };
    const villages = E.TERRITORIES.filter((t) => t.type === 'village');
    const levels = new Set(villages.map((t) => E.difficultyFor(s, t.id)));
    expect(levels.has('facile')).toBe(true);
    expect(levels.size).toBeGreaterThan(1);
  });

  it('ultima battaglia della capitale con il boss; tutta la mappa → campagna leggendaria', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const dist = E.distancesFrom('cavalieri');
    const order = E.TERRITORIES.map((t) => t.id).filter((id) => !s.owned[id]).sort((a, b) => dist[a] - dist[b]);
    const enemyCap = E.capitalOf('non_morti').id;
    for (const id of order) {
      if (id === enemyCap) {
        s = { ...s, res: { ...s.res, stendardi: 10 }, garrison: { ...s.garrison, [id]: 1 } };
        expect(E.startAttack(s, id, { now: D0 }).battle.boss).toBe(true);
      }
      s = conquer(s, id);
    }
    expect(E.isComplete(s)).toBe(true);
    const leg = E.startLegendary(s, D0);
    expect(leg.cycle).toBe(1);
    expect(E.ownedCount(leg)).toBe(1);
    expect(leg.res.reliquie).toBe(s.res.reliquie);
    const v = E.attackable(leg).find((id) => E.territory(id).type === 'village');
    expect(E.rewardOf(leg, v).oro).toBe(45);
    expect(E.difficultyFor(leg, v)).not.toBe('facile');
  });
});

describe('campagna: risorse', () => {
  it('cassa giornaliera: +3 Stendardi, una al giorno, aspetta al tetto di 10', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const o = E.openChest(s, D0);
    expect(o.gained).toBe(3);
    expect(E.openChest(o.state, D0).reason).toBe('opened');
    s = { ...o.state, res: { ...o.state.res, stendardi: 10 } };
    expect(E.openChest(s, day(1)).reason).toBe('full');
    s = { ...s, res: { ...s.res, stendardi: 9 } };
    expect(E.openChest(s, day(1)).state.res.stendardi).toBe(10);
  });

  it('vittoria normale: +1 Stendardo, mai oltre 10', () => {
    const s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    expect(E.addNormalWin(s, D0).state.res.stendardi).toBe(C.BANNERS.start + 1);
    expect(E.addNormalWin({ ...s, res: { ...s.res, stendardi: 10 } }, D0).gained).toBe(0);
  });

  it('produzione giornaliera di Ferro e Oro (massimo 7 giorni)', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const v = E.attackable(s).find((id) => E.territory(id).type === 'village');
    s = conquer(s, v);
    const f = E.attackable(s).find((id) => E.territory(id).type === 'fortress') ?? E.attackable(conquer(s, E.attackable(s)[0]))[0];
    if (E.territory(f).type === 'fortress') s = conquer(s, f);
    const p = E.dailyProduction(s);
    const r = E.dailyTick(s, day(2));
    expect(r.produced.days).toBe(2);
    expect(r.produced.ferro).toBe(p.ferro * 2);
    expect(E.dailyTick(r.state, day(2)).produced.days).toBe(0);
    expect(E.dailyTick(s, day(30)).produced.days).toBe(7);
  });

  it('fortificazioni: una per territorio, pagate in Ferro, max 3 attive', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    const home = E.capitalOf('cavalieri').id;
    expect(E.fortifyBlockReason(s, home, 'torre')).toBe('iron');
    s = { ...s, res: { ...s.res, ferro: 100 } };
    s = E.fortify(s, home, 'torre', D0).state;
    expect(E.fortifyBlockReason(s, home, 'forgia')).toBe('built');
    expect(E.fortifyBlockReason(s, E.attackable(s)[0], 'forgia')).toBe('not-owned');
    expect(s.res.ferro).toBe(90);
    s = E.setActiveForts(s, ['torre', 'forgia']);
    expect(s.activeForts).toEqual(['torre']);
  });

  it('reliquie: 1 / 3 / 8 / 20 per rarità', () => {
    const s = { ...E.createCampaign({ faction: 'cavalieri', now: D0 }), res: { stendardi: 0, ferro: 0, reliquie: 8 } };
    expect(E.spendRelics(s, 'epica', D0).state.res.reliquie).toBe(0);
    expect(E.spendRelics(s, 'leggendaria', D0).ok).toBe(false);
  });
});

describe('battaglie della mappa', () => {
  const battle = (rule, extra = {}) => ({ territoryId: 'V1', difficulty: 'medio', rule, boss: false, forts: [], ...extra });

  it('mazzo a tema: Cavalieri della fazione nemica, sempre valido', () => {
    for (const f of C.FACTION_IDS) {
      const d = enemyDeck(battle(null), f, rng);
      expect(isValidDeck(d)).toBe(true);
      for (const k of d.knights) expect(C.FACTION_KNIGHTS[f]).toContain(k);
    }
  });
  it('IA facile: niente Cavalieri leggendari nel mazzo nemico', () => {
    for (let i = 0; i < 30; i++) {
      for (const f of C.FACTION_IDS) {
        const d = enemyDeck(battle(null, { difficulty: 'facile' }), f, rng);
        expect(d.knights.some((k) => ['K012', 'K013', 'K014'].includes(k))).toBe(false);
      }
    }
  });
  it('necropoli: oggetti e terreni del nemico sono trappole', () => {
    const d = enemyDeck(battle('necropoli'), 'non_morti', rng);
    for (const id of d.cards) {
      if (id[0] === 'I') expect(C.TRAP_CARDS.items).toContain(id);
      if (id[0] === 'T') expect(C.TRAP_CARDS.terrains).toContain(id);
    }
  });
  it('cattedrale: il boss è il primo a scendere in campo, con +3 DEF e +2 ATK', () => {
    const b = battle('cattedrale', { boss: true });
    const d = enemyDeck(b, 'non_morti', rng);
    expect(d.knights.at(-1)).toBe(C.FACTION_BOSS.non_morti.cattedrale);
    const knights = d.knights.map((id) => cardFromCatalog(id, rng));
    const boss = knights.at(-1);
    let st = createBattle({ p2: { knights, equipment: [] } }, { rng, mods: battleMods(b, rng) });
    st = drawKnight(st, 2).state;
    expect(st.p2.activeCard.def).toBe(Math.min(15, boss.def + 3));
    expect(st.p2.activeCard.atk).toBe(Math.min(15, boss.atk + 2));
  });
  it('fortezza: +2 DEF a tutti i Cavalieri nemici', () => {
    const mods = battleMods(battle('fortezza'), rng);
    const knights = ['K000', 'K001'].map((id) => cardFromCatalog(id, rng));
    let st = createBattle({ p2: { knights: JSON.parse(JSON.stringify(knights)), equipment: [] } }, { rng, mods });
    st = drawKnight(st, 2).state;
    expect(st.p2.activeCard.def).toBe(knights[1].def + 2);
  });
  it('palude: Nebbia dei Morti attiva dall\'inizio e sempre di nuovo quando scade', () => {
    const mods = battleMods(battle('palude'), rng);
    let st = createBattle({}, { rng, mods, firstTurn: 1 });
    expect(st.activeTerrain.card.catalogId).toBe('T055');
    st = drawKnight(drawKnight(st, 1).state, 2).state;
    for (let i = 0; i < 8; i++) st = endTurn(st, st.turn).state;
    expect(st.activeTerrain?.card.catalogId).toBe('T055');
  });
  it('passo: Frattura Tellurica dal primo turno, poi scade', () => {
    const mods = battleMods(battle('passo'), rng);
    let st = createBattle({}, { rng, mods, firstTurn: 1 });
    expect(st.activeTerrain.id).toBe('terremoto');
    for (let i = 0; i < 8; i++) st = endTurn(st, st.turn).state;
    expect(st.activeTerrain).toBe(null);
  });
  it('Forgia: il primo equipaggiamento costa 1 PA in meno; Cappella: +2 DEF al primo Cavaliere', () => {
    const mods = battleMods(battle(null, { forts: ['forgia', 'cappella'] }), rng);
    const knight = cardFromCatalog('K001', rng);
    const sword = cardFromCatalog('W016', rng);
    let st = createBattle({ p1: { knights: [knight], equipment: [sword, cardFromCatalog('W016', rng)] } }, { rng, mods, firstTurn: 1 });
    st = drawKnight(st, 1).state;
    expect(st.p1.activeCard.def).toBe(knight.def + 2);
    st.p1.weaponSlots[0] = st.p1.weaponDeck.pop();
    const pa = st.p1.activeCard.pa;
    st = equip(st, 1, 0, { rng }).state;
    expect(st.p1.activeCard.pa).toBe(pa - Math.max(0, (sword.cu ?? 0) - 1));
    expect(st.p1.equipDiscount).toBe(0);
  });
});
