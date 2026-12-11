/**
 * Effetti v2 delle 80 carte (docs/CARTE-EFFETTI-v2.md): un test per ogni carta.
 * Le carte vengono dal catalogo vero (cardFromCatalog), i Cavalieri si possono ritoccare.
 */
import { describe, it, expect } from 'vitest';
import {
  createBattle, drawKnight, drawWeapons, drawSingle, equip, attack, endTurn, removeDeadKnight,
  cardFromCatalog, getEffectiveStats, equipCost, equipBlockReason, attackBlockReason, activateTerrain, aiNextAction, discard,
} from '../index';
import { startBattle, fallenKnights, passTurn, beginTurn, replaceFallen, STARTER_DEF } from '../../fate/logic/battleFlow';
import { CARD_CATALOG } from '../../game/data/cardCatalog';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng0 = seeded(9);
/** rng fisso: ritorna sempre `v` (per mancati e dadi) */
const fixed = (v) => () => v;

let n = 0;
const C = (id, over = {}) => {
  const c = cardFromCatalog(id, rng0);
  if (c.type === undefined || id.startsWith('K')) {
    Object.assign(c, over);
    for (const s of ['atk', 'def', 'pa']) {
      const B = `base${s[0].toUpperCase()}${s.slice(1)}`;
      if (over[s] != null && over[B] == null) c[B] = over[s];
    }
    if (over.def != null) c.maxDef = c.baseDef;
  } else Object.assign(c, over);
  return c;
};
const plainK = (atk, def, pa = 4) => ({ id: `pk${n++}`, name: `K${n}`, atk, def, pa, baseAtk: atk, baseDef: def, basePa: pa, maxDef: def });
const filler = (k) => Array.from({ length: k }, () => ({ id: `f${n++}`, type: 'arma', name: 'Arma', bonus: 1, cu: 1 }));

/** Duello con Cavalieri già schierati. k1/k2: catalogId (con ritocchi) o Cavaliere semplice. */
function duel({ k1 = plainK(5, 10), k2 = plainK(5, 10), h1 = [], h2 = [], terrain = null, owner = 1, deck1 = [], deck2 = [] } = {}) {
  let s = createBattle({
    p1: { knights: [plainK(3, 6), k1], equipment: [...filler(10), ...[...deck1].reverse()] },
    p2: { knights: [plainK(3, 6), k2], equipment: [...filler(10), ...[...deck2].reverse()] },
  }, { rng: seeded(1), firstTurn: 1 });
  s.p1.weaponDeck = [...filler(10), ...[...deck1].reverse()];
  s.p2.weaponDeck = [...filler(10), ...[...deck2].reverse()];
  s.p1.weaponsLeft = s.p1.weaponDeck.length;
  s.p2.weaponsLeft = s.p2.weaponDeck.length;
  s = drawKnight(s, 1).state;
  s = drawKnight(s, 2).state;
  s.p1.weaponSlots = [...h1.map((x) => (typeof x === 'string' ? C(x) : x)), null, null, null].slice(0, 3);
  s.p2.weaponSlots = [...h2.map((x) => (typeof x === 'string' ? C(x) : x)), null, null, null].slice(0, 3);
  if (terrain) activateTerrain(s, owner, C(terrain), []);
  return s;
}
const K = (id, over) => C(id, over);
const fxKeys = (r) => r.events.filter((e) => e.type === 'fx').map((e) => e.key);
/** passa il turno due volte (torna a chi giocava) */
const round = (s) => endTurn(endTurn(s, s.turn).state, s.turn === 1 ? 2 : 1).state;

/* ═══════ Regole generali ═══════ */
describe('regole v2', () => {
  it('chi inizia schiera il primo Cavaliere con +2 DEF', () => {
    const k = () => [plainK(4, 8), plainK(4, 8)];
    for (let seed = 1; seed < 8; seed++) {
      const r = startBattle({ p1: { knights: k(), equipment: filler(20) }, p2: { knights: k(), equipment: filler(20) } }, { rng: seeded(seed) });
      const first = r.state.turn;
      expect(r.state[first === 1 ? 'p1' : 'p2'].activeCard.def).toBe(8 + STARTER_DEF);
      expect(r.state[first === 1 ? 'p2' : 'p1'].activeCard.def).toBe(8);
    }
  });

  it('ogni carta del catalogo ha un testo; oggetti e terreni hanno una chiave unica', () => {
    expect(CARD_CATALOG).toHaveLength(80);
    for (const c of CARD_CATALOG) expect(c.desc, c.catalogId).toBeTruthy();
    const items = CARD_CATALOG.filter((c) => c.type === 'item').map((c) => c.itemId);
    const terrains = CARD_CATALOG.filter((c) => c.type === 'terrain').map((c) => c.terrainId);
    expect(new Set(items).size).toBe(25);
    expect(new Set(terrains).size).toBe(18);
  });

  it('le cadute fuori dagli attacchi si vedono con fallenKnights e si risolvono', () => {
    let s = duel({ k2: plainK(3, 2), h1: ['I064'] });
    s = equip(s, 1, 0).state;
    s = endTurn(s, 1).state;                 // tossina: −2 → 0
    expect(fallenKnights(s)).toEqual([2]);
    s = replaceFallen(s, 2).state;
    expect(fallenKnights(s)).toEqual([]);
    expect(s.p2.activeCard.def).toBe(6);
  });
});

/* ═══════ Cavalieri ═══════ */
describe('Cavalieri', () => {
  it('K000 Gothmog: ogni colpo a segno toglie 2 PA al nemico', () => {
    const s = duel({ k1: K('K000'), k2: plainK(3, 12, 3) });
    const r = attack(s, 1);
    expect(r.state.p2.activeCard.pa).toBe(1);
    expect(fxKeys(r)).toContain('scourge');
  });

  it('K001 Kull: quando cade il nemico perde 2 DEF', () => {
    const s = duel({ k1: plainK(9, 10), k2: K('K001') });
    const r = attack(s, 1);
    expect(r.knightDied).toBe(true);
    expect(r.state.p1.activeCard.def).toBe(8);
  });

  it('K002 Vanguard: +1 PA all\'inizio di ogni suo turno (max 5)', () => {
    let s = duel({ k1: K('K002') });
    expect(s.p1.activeCard.pa).toBe(3);
    s = round(s);
    expect(s.p1.activeCard.pa).toBe(4);
    s = round(round(s));
    expect(s.p1.activeCard.pa).toBe(5);
  });

  it('K003 Draken: +2 ATK ogni colpo a cui sopravvive (max +4)', () => {
    let s = duel({ k1: plainK(1, 15), k2: K('K003', { def: 15 }) });
    for (let i = 0; i < 4; i++) { s = attack(s, 1).state; s = round(s); }
    expect(s.p2.activeCard.atk).toBe(6 + 4);
  });

  it('K004 Tark: il primo Scudo di ogni turno costa 1 PA in meno', () => {
    const s = duel({ k1: K('K004'), h1: ['S029', 'S029'] });
    expect(equipCost(s.p1, s.p1.weaponSlots[0], s, 1)).toBe(1);
    const st = equip(s, 1, 0).state;
    expect(st.p1.activeCard.pa).toBe(2);
    expect(equipCost(st.p1, st.p1.weaponSlots[1], st, 1)).toBe(2);
  });

  it('K005 Gorluk: chi viene colpito non può usare Scudi nel suo turno dopo', () => {
    let s = duel({ k1: K('K005'), k2: plainK(3, 14), h2: ['S028'] });
    s = attack(s, 1).state;
    s = endTurn(s, 1).state;
    expect(equipBlockReason(s, 2, 0)).toBe('no-shield');
    s = round(s);
    expect(equipBlockReason(s, 2, 0)).toBe(null);
  });

  it('K006 Azrael: immune agli Oggetti che accecano o tolgono ATK', () => {
    for (const id of ['I039', 'I048', 'I062', 'I063']) {
      const s = duel({ k2: K('K006'), h1: [id] });
      const r = equip(s, 1, 0);
      expect(r.state.p2.activeCard.atk, id).toBe(6);
      expect(r.state.p2.buffs.some((b) => b.id === 'noAttack'), id).toBe(false);
      expect(fxKeys(r), id).toContain('immune');
    }
  });

  it('K007 Morbus: il nemico perde 1 DEF all\'inizio di ogni suo turno', () => {
    let s = duel({ k1: K('K007'), k2: plainK(3, 10) });
    s = endTurn(s, 1).state;
    expect(s.p2.activeCard.def).toBe(9);
    s = round(s);
    expect(s.p2.activeCard.def).toBe(8);
  });

  it('K008 Vornik: +2 danni se il nemico ha DEF minore del suo ATK', () => {
    expect(attack(duel({ k1: K('K008'), k2: plainK(3, 7) }), 1).damage).toBe(10);
    expect(attack(duel({ k1: K('K008'), k2: plainK(3, 12) }), 1).damage).toBe(8);
  });

  it('K009 Zarak: la prima volta che cadrebbe resta a 1 DEF', () => {
    let s = duel({ k1: plainK(12, 10), k2: K('K009') });
    const r = attack(s, 1);
    expect(r.knightDied).toBe(false);
    expect(r.state.p2.activeCard.def).toBe(1);
    s = round(r.state);
    expect(attack(s, 1).knightDied).toBe(true);
  });

  it('K010 Ragnar: all\'ingresso il nemico ha −2 ATK per 2 turni', () => {
    let s = createBattle({
      p1: { knights: [K('K010')], equipment: filler(10) },
      p2: { knights: [plainK(6, 10)], equipment: filler(10) },
    }, { rng: seeded(1) });
    s = drawKnight(s, 2).state;
    const r = drawKnight(s, 1);
    expect(r.state.p2.activeCard.atk).toBe(4);
    expect(fxKeys(r)).toContain('terror');
    s = endTurn(r.state, 1).state;           // 1° turno nemico
    expect(s.p2.activeCard.atk).toBe(4);
    s = round(s);                            // 2° turno nemico
    expect(s.p2.activeCard.atk).toBe(4);
    s = endTurn(s, 2).state;                 // finito il 2°: torna l'ATK
    expect(s.p2.activeCard.atk).toBe(6);
  });

  it('K011 Kaelen: se manca 1 PA lo paga con 2 DEF', () => {
    const s = duel({ k1: K('K011', { pa: 1 }), h1: ['W023'] });   // costo 3: manca 2 → no
    expect(equipBlockReason(s, 1, 0)).toBe('no-pa');
    const s2 = duel({ k1: K('K011', { pa: 1 }), h1: ['W017'] });  // costo 2: manca 1 → sì
    const r = equip(s2, 1, 0);
    expect(r.ok).toBe(true);
    expect(r.state.p1.activeCard).toMatchObject({ pa: 0, def: 6 });
  });

  it('K012 Sardeth: ogni Arma gli dà +1 ATK in più', () => {
    const r = equip(duel({ k1: K('K012'), h1: ['W017'] }), 1, 0);
    expect(r.state.p1.activeCard.atk).toBe(13);
  });

  it('K013 Velkan: il primo attacco distrugge una carta negli slot nemici', () => {
    let s = duel({ k1: K('K013'), k2: plainK(3, 15), h2: ['W015', 'W016'] });
    const r = attack(s, 1, { rng: fixed(0) });
    expect(r.state.p2.weaponSlots.filter(Boolean)).toHaveLength(1);
    s = round(r.state);
    expect(attack(s, 1).state.p2.weaponSlots.filter(Boolean)).toHaveLength(1);
  });

  it('K014 Mortharion: il primo colpo che subisce in campo è ridotto di 2, una volta sola', () => {
    const s = duel({ k1: plainK(8, 10), k2: K('K014') });
    s.p1.buffs.push({ id: 'furia', turns: 1 });
    const a = attack(s, 1);
    expect(a.damage).toBe(6);
    expect(attack(a.state, 1).damage).toBe(8);
    const next = round(a.state);
    expect(attack(next, 1).damage).toBe(8);
  });
});

/* ═══════ Armi ═══════ */
describe('Armi', () => {
  it('W015 Pugnale: il nemico perde 1 DEF nei suoi prossimi 2 turni', () => {
    let s = equip(duel({ h1: ['W015'] }), 1, 0).state;
    expect(s.p1.activeCard.atk).toBe(6);
    s = endTurn(s, 1).state;
    expect(s.p2.activeCard.def).toBe(9);
    s = round(s);
    expect(s.p2.activeCard.def).toBe(8);
    s = round(s);
    expect(s.p2.activeCard.def).toBe(8);
  });

  it('W016 Spada di Ferro Nero: costa 0 PA se è la prima Arma', () => {
    let s = duel({ h1: ['W016', 'W016'] });
    expect(equipCost(s.p1, s.p1.weaponSlots[0], s, 1)).toBe(0);
    s = equip(s, 1, 0).state;
    expect(s.p1.activeCard.pa).toBe(4);
    expect(equipCost(s.p1, s.p1.weaponSlots[1], s, 1)).toBe(1);
  });

  it('W017 Mazza Chiodata: il prossimo Scudo nemico dà 2 DEF in meno', () => {
    let s = equip(duel({ k2: plainK(3, 5), h1: ['W017'], h2: ['S030'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    s = equip(s, 2, 0).state;
    expect(s.p2.activeCard.def).toBe(6);
  });

  it('W018 Ascia del Boia: +3 danni in questo turno contro DEF 4 o meno', () => {
    expect(attack(equip(duel({ k2: plainK(3, 4) }), 1, 0).state ?? duel(), 1).ok).toBe(true);
    const s = equip(duel({ k1: plainK(1, 10), k2: plainK(3, 4), h1: ['W018'] }), 1, 0).state;
    expect(attack(s, 1).damage).toBe(7);
    const far = equip(duel({ k1: plainK(1, 10), k2: plainK(3, 9), h1: ['W018'] }), 1, 0).state;
    expect(attack(far, 1).damage).toBe(4);
  });

  it('W019 Lama Sanguinaria: il colpo a segno cura di 2 DEF', () => {
    const s = equip(duel({ k1: plainK(3, 6), h1: ['W019'] }), 1, 0).state;
    expect(attack(s, 1).state.p1.activeCard.def).toBe(8);
  });

  it('W020 Spadone del Tormento: +4 ATK, il tuo Cavaliere perde 1 DEF', () => {
    const s = equip(duel({ h1: ['W020'] }), 1, 0).state;
    expect(s.p1.activeCard).toMatchObject({ atk: 9, def: 9 });
  });

  it('W021 Flagello di Catene: il nemico non può Rifornire nel prossimo turno', () => {
    let s = equip(duel({ h1: ['W021'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    expect(drawWeapons(s, 2).reason).toBe('bound');
    s = round(s);
    expect(drawWeapons(s, 2).ok).toBe(true);
  });

  it('W022 Falce Animica: se uccidi in questo turno, +2 PA', () => {
    const s = equip(duel({ k1: plainK(5, 10, 2), k2: plainK(3, 9), h1: ['W022'] }), 1, 0).state;
    const r = attack(s, 1);
    expect(r.knightDied).toBe(true);
    expect(r.state.p1.activeCard.pa).toBe(3);
  });

  it('W023 Martello: toglie fino a 3 DEF data dagli Scudi nemici', () => {
    let s = duel({ k2: plainK(3, 5), h2: ['S034'] });
    s = endTurn(s, 1).state;
    s = equip(s, 2, 0).state;                // +6 DEF da scudo → 11
    s = endTurn(s, 2).state;
    s.p1.weaponSlots[0] = C('W023');
    s = equip(s, 1, 0).state;
    expect(s.p2.activeCard.def).toBe(8);
  });

  it('W024 Lama Oscura del Void: annulla il terreno attivo', () => {
    const s = duel({ h1: ['W024'], terrain: 'T050', owner: 2 });
    const r = equip(s, 1, 0);
    expect(r.state.activeTerrain).toBeNull();
    expect(r.events.some((e) => e.type === 'terrainExpired' && e.voided)).toBe(true);
  });

  it('W025 Mazza Devastante Reale: il nemico perde 2 PA', () => {
    const s = equip(duel({ k2: plainK(3, 10, 3), h1: ['W025'] }), 1, 0).state;
    expect(s.p2.activeCard.pa).toBe(1);
  });

  it('W026 Spadone di Sangue Antico: +1 ATK per ogni tuo Cavaliere caduto', () => {
    const s = duel({ k1: plainK(2, 10), h1: ['W026'] });
    s.p1.knightsTotal = 5;
    s.p1.cardsLeft = 1;                      // 5 − 1 in mazzo − 1 in campo = 3 caduti
    expect(equip(s, 1, 0).state.p1.activeCard.atk).toBe(2 + 8 + 3);
  });
});

/* ═══════ Scudi ═══════ */
describe('Scudi', () => {
  it('S027 Scudo di Legno Marcio: costa 0 PA', () => {
    const s = duel({ h1: ['S027'] });
    expect(equipCost(s.p1, s.p1.weaponSlots[0], s, 1)).toBe(0);
    expect(equip(s, 1, 0).state.p1.activeCard.def).toBe(11);
  });

  it('S028 Scudo di Ferro: il prossimo colpo subito −1', () => {
    let s = equip(duel({ h1: ['S028'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    expect(attack(s, 2).damage).toBe(4);
  });

  it('S029 Baluardo: +1 DEF se non hai ancora attaccato', () => {
    expect(equip(duel({ k1: plainK(5, 5), h1: ['S029'] }), 1, 0).state.p1.activeCard.def).toBe(9);
    const hit = attack(duel({ k1: plainK(5, 5), h1: ['S029'] }), 1).state;
    expect(equip(hit, 1, 0).state.p1.activeCard.def).toBe(8);
  });

  it('S030 Scudo del Drago: annulla il prossimo Oggetto nemico contro di te', () => {
    let s = equip(duel({ h1: ['S030'], h2: ['I043', 'I043'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    let r = equip(s, 2, 0);
    expect(r.state.p1.activeCard.def).toBe(13);
    expect(fxKeys(r)).toContain('warded');
    r = equip(r.state, 2, 1);
    expect(r.state.p1.activeCard.def).toBe(9);
  });

  it('S031 Egida Oscura: per 2 turni nemici nessun colpo toglie più di 6', () => {
    let s = equip(duel({ k1: plainK(3, 15), k2: plainK(12, 10), h1: ['S031'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    expect(attack(s, 2).damage).toBe(6);
    s = round(s);
    expect(attack(s, 2).damage).toBe(6);
    s = round(s);
    expect(attack(s, 2).damage).toBe(12);
  });

  it('S032 Scudo Spinato: chi ti attacca subisce 2 danni (2 turni)', () => {
    let s = equip(duel({ h1: ['S032'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    expect(attack(s, 2).state.p2.activeCard.def).toBe(8);
  });

  it('S033 Barriera dell\'Abisso: il prossimo colpo subito è dimezzato', () => {
    let s = equip(duel({ k2: plainK(9, 10), h1: ['S033'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    expect(attack(s, 2).damage).toBe(4);
  });

  it('S034 Scudo del Dannato: +6 DEF, il tuo Cavaliere perde 1 ATK', () => {
    expect(equip(duel({ k1: plainK(5, 5), h1: ['S034'] }), 1, 0).state.p1.activeCard).toMatchObject({ atk: 4, def: 11 });
  });

  it('S035 Egida del Re Morto: se cade, il prossimo Cavaliere entra con +3 DEF', () => {
    let s = equip(duel({ k1: plainK(5, 1), k2: plainK(15, 10), h1: ['S035'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    const r = attack(s, 2);
    expect(r.knightDied).toBe(true);
    s = replaceFallen(r.state, 1).state;
    expect(s.p1.activeCard.def).toBe(6 + 3);
  });

  it('S036 Scudo Eterno: toglie le maledizioni (anche con la Difesa bloccata)', () => {
    let s = duel({ k1: plainK(6, 10), h1: ['S036'], h2: ['I043', 'I048'] });
    s = endTurn(s, 1).state;
    s = equip(s, 2, 0).state;
    s = equip(s, 2, 1).state;                // −3 ATK
    s = endTurn(s, 2).state;
    expect(s.p1.activeCard.atk).toBe(3);
    const r = equip(s, 1, 0);
    expect(r.ok).toBe(true);
    expect(r.state.p1.buffs).toHaveLength(0);
    expect(r.state.p1.activeCard.atk).toBe(6);
    expect(r.state.p1.activeCard.def).toBe(6 + 8);
  });
});

/* ═══════ Oggetti ═══════ */
describe('Oggetti', () => {
  const play = (id, opts = {}) => equip(duel({ h1: [id], ...opts }), 1, 0, opts.rng ? { rng: opts.rng } : undefined);

  it('I037 Ampolla di Cura: +4 DEF', () => expect(play('I037', { k1: plainK(5, 5) }).state.p1.activeCard.def).toBe(9));
  it('I038 Sidro Guerriero: +2 PA a costo 0', () => {
    const r = play('I038', { k1: plainK(5, 5, 1) });
    expect(r.state.p1.activeCard.pa).toBe(3);
  });
  it('I039 Sabbia negli Occhi: il nemico salta il prossimo attacco', () => {
    const s = endTurn(play('I039').state, 1).state;
    expect(attackBlockReason(s, 2)).toBe('blocked');
  });
  it('I040 Afferra Arma: toglie l\'ATK delle armi dell\'ultimo turno nemico', () => {
    let s = duel({ h1: ['I040'], h2: ['W017'] });
    s = endTurn(s, 1).state;
    s = equip(s, 2, 0).state;
    s = endTurn(s, 2).state;
    expect(equip(s, 1, 0).state.p2.activeCard.atk).toBe(5);
  });
  it('I041 Veleno Berserker: +3 ATK −2 DEF, l\'ATK extra svanisce dopo 2 turni', () => {
    let s = play('I041').state;
    expect(s.p1.activeCard).toMatchObject({ atk: 8, def: 8 });
    s = round(s);
    expect(s.p1.activeCard.atk).toBe(8);
    s = endTurn(s, 1).state;
    expect(s.p1.activeCard.atk).toBe(5);
  });
  it('I042 Lacrima di Angelo: DEF al valore base', () => {
    const s = duel({ k1: plainK(5, 12), h1: ['I042'] });
    s.p1.activeCard.def = 3;
    expect(equip(s, 1, 0).state.p1.activeCard.def).toBe(12);
  });
  it('I043 Sangue al Nemico: −4 DEF, niente cure per 2 turni', () => {
    let s = play('I043').state;
    expect(s.p2.activeCard.def).toBe(6);
    s = endTurn(s, 1).state;
    s.p2.weaponSlots[0] = C('I037');
    expect(equipBlockReason(s, 2, 0)).toBe('no-def-boost');
  });
  it('I044 Fortuna Liquida: peschi 1 carta', () => expect(play('I044').extraDraw).toBe(true));
  it('I045 Sacrificio: 11/11, PA 0, niente pesca', () => {
    const s = equip(duel({ h1: ['I045', 'W015', 'S028'] }), 1, 0).state;
    expect(s.p1.activeCard).toMatchObject({ atk: 11, def: 11, pa: 0 });
    expect(s.p1.weaponSlots.every((x) => !x)).toBe(true);
  });
  it('I046 Sottrai: distrugge tutti gli slot nemici e blocca il tuo attacco', () => {
    const r = equip(duel({ h1: ['I046'], h2: ['W015', 'W016', 'S027'] }), 1, 0);
    expect(r.state.p2.weaponSlots.every((x) => !x)).toBe(true);
    expect(attackBlockReason(r.state, 1)).toBe('blocked');
  });
  it('I047 Fiala di Nebbia: il prossimo attacco nemico manca al 50%', () => {
    let s = endTurn(play('I047').state, 1).state;
    const miss = attack(s, 2, { rng: fixed(0.1) });
    expect(miss.missed).toBe(true);
    expect(miss.damage).toBe(0);
    s = endTurn(play('I047').state, 1).state;
    expect(attack(s, 2, { rng: fixed(0.9) }).damage).toBe(5);
  });
  it('I048 Polvere Oscura: −3 ATK al nemico per 2 turni', () => {
    let s = play('I048').state;
    expect(s.p2.activeCard.atk).toBe(2);
    s = endTurn(round(endTurn(s, 1).state), 2).state;
    expect(s.p2.activeCard.atk).toBe(5);
  });
  it('I049 Essenza della Tomba: se cadi nel turno nemico torni con 3 DEF', () => {
    let s = equip(duel({ k1: plainK(5, 3), k2: plainK(9, 10), h1: ['I049'] }), 1, 0).state;
    s = endTurn(s, 1).state;
    const r = attack(s, 2);
    expect(r.knightDied).toBe(false);
    expect(r.state.p1.activeCard.def).toBe(3);
  });
  it('I060 Balsamo Infernale: +2 ora e +1 nei 2 turni dopo', () => {
    let s = equip(duel({ k1: plainK(5, 5), h1: ['I060'] }), 1, 0).state;
    expect(s.p1.activeCard.def).toBe(7);
    s = round(s);
    expect(s.p1.activeCard.def).toBe(8);
    s = round(s);
    expect(s.p1.activeCard.def).toBe(9);
    s = round(s);
    expect(s.p1.activeCard.def).toBe(9);
  });
  it('I061 Nettare degli Dei: +2 PA e +1 DEF', () => {
    expect(equip(duel({ k1: plainK(5, 5, 2), h1: ['I061'] }), 1, 0).state.p1.activeCard).toMatchObject({ pa: 3, def: 6 });
  });
  it('I062 Cenere Accecante: dimezza l\'ATK nemico per 2 turni', () => {
    const s = equip(duel({ k2: plainK(9, 10), h1: ['I062'] }), 1, 0).state;
    expect(s.p2.activeCard.atk).toBe(4);
  });
  it('I063 Uncino Predatore: ruba 2 ATK', () => {
    expect(play('I063').state.p1.activeCard.atk).toBe(7);
    expect(play('I063').state.p2.activeCard.atk).toBe(3);
  });
  it('I064 Tossina del Drago: −2 DEF a ognuno dei 3 turni nemici', () => {
    let s = play('I064').state;
    const defs = [];
    for (let i = 0; i < 4; i++) { s = endTurn(s, 1).state; defs.push(s.p2.activeCard.def); s = endTurn(s, 2).state; }
    expect(defs).toEqual([8, 6, 4, 4]);
  });
  it('I065 Lacrime del Crepuscolo: scambia ATK e DEF', () => {
    expect(equip(duel({ k1: plainK(3, 11), h1: ['I065'] }), 1, 0).state.p1.activeCard).toMatchObject({ atk: 11, def: 3 });
  });
  it('I066 Furia Sanguinaria: due attacchi in questo turno', () => {
    let s = play('I066').state;
    s = attack(s, 1).state;
    expect(attackBlockReason(s, 1)).toBe(null);
    s = attack(s, 1).state;
    expect(attackBlockReason(s, 1)).toBe('already-attacked');
  });
  it('I067 Dado del Destino: le quattro facce', () => {
    const face = (v) => equip(duel({ k1: plainK(5, 10, 2), h1: ['I067'] }), 1, 0, { rng: fixed(v) });
    expect(face(0.01).state.p1.activeCard.def).toBe(8);      // 1
    expect(face(0.2).extraDraw).toBe(true);                   // 2
    expect(face(0.6).state.p1.activeCard.atk).toBe(7);        // 4
    expect(face(0.99).state.p1.activeCard.pa).toBe(4);        // 6
  });
  it('I068 Rito del Martire: −4 DEF (minimo 1), +3 PA', () => {
    expect(equip(duel({ k1: plainK(5, 10, 1), h1: ['I068'] }), 1, 0).state.p1.activeCard).toMatchObject({ def: 6, pa: 4 });
    expect(equip(duel({ k1: plainK(5, 3, 1), h1: ['I068'] }), 1, 0).state.p1.activeCard.def).toBe(1);
  });
  it('I069 Mano Fantasma: ruba una carta dagli slot nemici', () => {
    const r = equip(duel({ h1: ['I069'], h2: ['W026'] }), 1, 0, { rng: fixed(0) });
    expect(r.state.p1.weaponSlots[0].catalogId).toBe('W026');
    expect(r.state.p2.weaponSlots.every((x) => !x)).toBe(true);
    expect(equipBlockReason(duel({ h1: ['I069'] }), 1, 0)).toBe('no-enemy-cards');
  });
  it('I070 Elisir della Tempesta: +3 DEF, il nemico perde 1 PA', () => {
    const s = equip(duel({ k1: plainK(5, 5), k2: plainK(5, 10, 3), h1: ['I070'] }), 1, 0).state;
    expect(s.p1.activeCard.def).toBe(8);
    expect(s.p2.activeCard.pa).toBe(2);
  });
  it('I071 Fumo Tossico: il prossimo Rifornimento nemico riempie solo 1 slot', () => {
    let s = play('I071').state;
    s = endTurn(s, 1).state;
    const r = drawWeapons(s, 2);
    expect(r.state.p2.weaponSlots.filter(Boolean)).toHaveLength(1);
  });
});

/* ═══════ Terreni ═══════ */
describe('Terreni', () => {
  it('T050 Terremoto: dimezza, danni ×2', () => expect(attack(duel({ k1: plainK(7, 10), terrain: 'T050' }), 1).damage).toBe(6));
  it('T051 Pioggia Divina: +2 DEF a entrambi', () => {
    const s = duel({ k1: plainK(5, 5), k2: plainK(5, 5), terrain: 'T051' });
    expect([s.p1.activeCard.def, s.p2.activeCard.def]).toEqual([7, 7]);
  });
  it('T052 Catene Infernali: niente oltre i valori base', () => {
    const s = equip(duel({ k1: plainK(4, 10), h1: ['W026'], terrain: 'T052' }), 1, 0).state;
    expect(attack(s, 1).damage).toBe(4);
  });
  it('T053 Sonno Profondo: −4 ATK', () => expect(attack(duel({ k1: plainK(7, 10), terrain: 'T053' }), 1).damage).toBe(3));
  it('T054 Riflesso Oscuro: il nemico diventa un clone (DEF e PA non salgono)', () => {
    const s = duel({ k1: plainK(9, 9), k2: plainK(2, 4), terrain: 'T054' });
    expect(s.p2.activeCard).toMatchObject({ atk: 9, def: 4, isCloned: true });
  });
  it('T055 Nebbia dei Morti: 25% di mancare', () => {
    expect(attack(duel({ terrain: 'T055' }), 1, { rng: fixed(0.2) }).missed).toBe(true);
    expect(attack(duel({ terrain: 'T055' }), 1, { rng: fixed(0.3) }).missed).toBe(false);
  });
  it('T056 Frattura Tellurica: +2 danni', () => expect(attack(duel({ terrain: 'T056' }), 1).damage).toBe(7));
  it('T057 Ghiaccio Perenne: nessuno può Rifornire', () => {
    const s = duel({ terrain: 'T057' });
    expect(drawWeapons(s, 1).reason).toBe('frozen');
  });
  it('T058 Fossa dell\'Oblio: Oggetti +1 PA a entrambi', () => {
    const s = duel({ h1: ['I037'], h2: ['I037'], terrain: 'T058' });
    expect(equipCost(s.p1, s.p1.weaponSlots[0], s, 1)).toBe(2);
    expect(equipCost(s.p2, s.p2.weaponSlots[0], s, 2)).toBe(2);
  });
  it('T059 Specchio dell\'Anima: metà dei danni torna all\'attaccante', () => {
    const r = attack(duel({ k1: plainK(7, 10), terrain: 'T059' }), 1);
    expect(r.state.p1.activeCard.def).toBe(7);
  });
  it('T072 Valanga Oscura: 4 danni a entrambi all\'arrivo', () => {
    const s = duel({ k1: plainK(5, 10), k2: plainK(5, 3), terrain: 'T072' });
    expect(s.p1.activeCard.def).toBe(6);
    expect(fallenKnights(s)).toEqual([2]);
  });
  it('T073 Fonte Sacra: solo il proprietario recupera 2 DEF a ogni suo turno', () => {
    let s = duel({ k1: plainK(5, 5), k2: plainK(5, 5), terrain: 'T073' });
    s = round(s);
    expect([s.p1.activeCard.def, s.p2.activeCard.def]).toEqual([7, 5]);
  });
  it('T074 Prigione di Spine: chi equipaggia un\'Arma perde 1 DEF', () => {
    expect(equip(duel({ h1: ['W016'], terrain: 'T074' }), 1, 0).state.p1.activeCard.def).toBe(9);
  });
  it('T075 Torpore Glaciale: equipaggiamenti dell\'avversario +1 PA', () => {
    const s = duel({ h1: ['W015'], h2: ['W015'], terrain: 'T075', owner: 1 });
    expect(equipCost(s.p1, s.p1.weaponSlots[0], s, 1)).toBe(1);
    expect(equipCost(s.p2, s.p2.weaponSlots[0], s, 2)).toBe(2);
  });
  it('T076 Ombra Gemella: si scambiano l\'ATK', () => {
    const s = duel({ k1: plainK(2, 10), k2: plainK(9, 15), terrain: 'T076' });
    expect(attack(s, 1).damage).toBe(9);
    expect(getEffectiveStats(s.p2.activeCard, s.activeTerrain, s.p1.activeCard).atk).toBe(2);
  });
  it('T077 Sabbie Mobili: chi non attacca perde 2 DEF', () => {
    const s = duel({ terrain: 'T077' });
    expect(endTurn(s, 1).state.p1.activeCard.def).toBe(8);
    expect(endTurn(attack(s, 1).state, 1).state.p1.activeCard.def).toBe(10);
  });
  it('T078 Bruma Guaritrice: +1 PA all\'inizio di ogni turno', () => {
    let s = duel({ k1: plainK(5, 10, 2), k2: plainK(5, 10, 2), terrain: 'T078' });
    s = endTurn(s, 1).state;
    expect(s.p2.activeCard.pa).toBe(3);
    s = endTurn(s, 2).state;
    expect(s.p1.activeCard.pa).toBe(3);
  });
  it('T079 Trappola del Ragno: l\'avversario usa solo 2 slot', () => {
    let s = duel({ h2: ['W015', 'W015', 'W015'], terrain: 'T079', owner: 1 });
    s = endTurn(s, 1).state;
    expect(equipBlockReason(s, 2, 2)).toBe('slot-locked');
    s.p2.weaponSlots = [null, null, null];
    s.p2.hasDrawnWeapon = false;
    expect(drawWeapons(s, 2).state.p2.weaponSlots.map(Boolean)).toEqual([true, true, false]);
  });
});

/* ═══════ IA con i mazzi veri ═══════ */
describe('IA con le 80 carte', () => {
  it('partite IA contro IA con mazzi casuali del catalogo arrivano alla fine', () => {
    const ids = (t) => CARD_CATALOG.filter((c) => c.type === t).map((c) => c.catalogId);
    const POOL = { knight: ids('knight'), eq: [...ids('weapon'), ...ids('shield'), ...ids('item'), ...ids('terrain')] };
    for (let seed = 1; seed <= 60; seed++) {
      const rng = seeded(seed);
      const pick = (arr, k) => Array.from({ length: k }, () => arr[Math.floor(rng() * arr.length)]);
      const side = () => ({ knights: pick(POOL.knight, 5).map((id) => cardFromCatalog(id, rng)), equipment: pick(POOL.eq, 25).map((id) => cardFromCatalog(id, rng)) });
      let s = startBattle({ p1: side(), p2: side() }, { rng }).state;
      let steps = 0;
      while (!s.gameOver && steps++ < 4000) {
        const f = fallenKnights(s)[0];
        if (f) { s = replaceFallen(s, f).state; continue; }
        const me = s.turn;
        const a = aiNextAction(s, me);
        let r;
        if (a.type === 'drawKnight') r = drawKnight(s, me);
        else if (a.type === 'drawWeapons') r = drawWeapons(s, me);
        else if (a.type === 'discard') { r = discard(s, me, a.slotIdx); if (r.willRedraw) r = { ...drawSingle(r.state, me, a.slotIdx), ok: true }; }
        else if (a.type === 'equip') { r = equip(s, me, a.slotIdx, { rng }); if (r.extraDraw) r = { ...drawSingle(r.state, me, a.slotIdx), ok: true }; }
        else if (a.type === 'attack') r = attack(s, me, { rng });
        else r = passTurn(s, me);
        expect(r.ok, `${seed} ${a.type} ${r.reason}`).toBe(true);
        s = r.state;
        if (s.p1.weaponsLeft === 0 && s.p2.weaponsLeft === 0 && steps > 3000) break;
      }
      expect(steps).toBeLessThan(4000);
    }
  });
});
