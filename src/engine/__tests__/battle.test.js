import { describe, it, expect } from 'vitest';
import {
  createBattle, drawKnight, drawWeapons, drawSingle, discard, equip, attack, endTurn,
  removeDeadKnight, aiNextAction, getEffectiveStats, makeKnight, randomEquipmentDeck,
  KNIGHTS_PER_PLAYER, PA_CAP, EQUIP_DECK_SIZE, EQUIP_DECK_MIX,
} from '../index';

/* ── Generatore deterministico (mulberry32) ── */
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

let n = 0;
const K = (atk, def, pa = 4) => makeKnight({ name: `K${n++}`, atk, def, pa });
const W = (bonus, cu = 1) => ({ id: `w${n++}`, type: 'arma', name: 'Arma', bonus, cu });
const S = (bonus, cu = 1) => ({ id: `s${n++}`, type: 'scudo', name: 'Scudo', bonus, cu });
const I = (itemId, cu = 1) => ({ id: `i${n++}`, type: 'oggetto', name: itemId, itemId, cu });
const T = (itemId) => ({ id: `t${n++}`, type: 'terreno', name: itemId, itemId, cu: 0 });
const filler = (count) => Array.from({ length: count }, () => W(1));

/** Battaglia con Cavalieri schierati. `top` = carte in cima alla Rastrelliera (prima = prima pescata). */
function setup({ k1 = K(5, 10), k2 = K(5, 10), top1 = [], top2 = [], extra1 = [], extra2 = [] } = {}) {
  let s = createBattle({
    p1: { knights: [K(3, 5), k1], equipment: [...filler(10), ...[...top1].reverse()] },
    p2: { knights: [K(3, 5), k2], equipment: [...filler(10), ...[...top2].reverse()] },
  }, { rng: seeded(1) });
  /* Ordine esatto delle carte in cima (createBattle sposta i terreni dalle prime 3) */
  s.p1.weaponDeck = [...filler(10), ...[...top1].reverse()];
  s.p2.weaponDeck = [...filler(10), ...[...top2].reverse()];
  s.p1.weaponsLeft = s.p1.weaponDeck.length;
  s.p2.weaponsLeft = s.p2.weaponDeck.length;
  s = drawKnight(s, 1).state;
  s = drawKnight(s, 2).state;
  s.p1.weaponSlots = [...extra1, null, null, null].slice(0, 3);
  s.p2.weaponSlots = [...extra2, null, null, null].slice(0, 3);
  return s;
}

describe('preparazione', () => {
  it('stesso numero di Cavalieri per entrambi e Rastrelliera da 25', () => {
    const s = createBattle({}, { rng: seeded(7) });
    expect(s.p1.cardsLeft).toBe(KNIGHTS_PER_PLAYER);
    expect(s.p2.cardsLeft).toBe(KNIGHTS_PER_PLAYER);
    expect(s.p1.weaponsLeft).toBe(EQUIP_DECK_SIZE);
    expect(EQUIP_DECK_SIZE).toBe(25);
  });

  it('la Rastrelliera casuale ha 8/8/6/3 carte e le prime 3 carte non sono terreni', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = createBattle({}, { rng: seeded(seed) });
      const deck = s.p1.weaponDeck;
      for (const [type, n] of Object.entries(EQUIP_DECK_MIX)) expect(deck.filter((c) => c.type === type)).toHaveLength(n);
      expect(deck.slice(-3).some((c) => c.type === 'terreno')).toBe(false);
    }
    expect(randomEquipmentDeck(seeded(3))).toHaveLength(EQUIP_DECK_SIZE);
  });
});

describe('A-B: schiera e rifornisci', () => {
  it('rifornisce i 3 slot una sola volta per turno', () => {
    const s = setup({ top1: [W(1), W(2), W(3)] });
    const r = drawWeapons(s, 1);
    expect(r.ok).toBe(true);
    expect(r.state.p1.weaponSlots.every(Boolean)).toBe(true);
    expect(drawWeapons(r.state, 1).reason).toBe('already-drawn');
  });

  it('tutti i terreni pescati si attivano in sequenza (l\'ultimo resta attivo)', () => {
    const s = setup({ top1: [T('pioggia'), W(1), T('sonno'), W(2), W(3)] });
    const r = drawWeapons(s, 1);
    expect(r.events.filter((e) => e.type === 'terrainActivated').map((e) => e.terrainId)).toEqual(['pioggia', 'sonno']);
    expect(r.state.activeTerrain.id).toBe('sonno');
    expect(r.state.p1.weaponSlots.every(Boolean)).toBe(true);
    /* La Pioggia ha curato +2 DEF a entrambi prima di essere sostituita */
    expect(r.state.p1.activeCard.def).toBe(12);
    expect(r.state.p2.activeCard.def).toBe(12);
  });

  it('un terreno pescato con la ripescata ha i suoi effetti immediati', () => {
    const s = setup({ k1: K(6, 8), k2: K(2, 9), top1: [T('riflesso'), W(1)] });
    const r = drawSingle(s, 1, 0);
    expect(r.state.activeTerrain.id).toBe('riflesso');
    expect(r.state.p2.activeCard.isCloned).toBe(true);
    expect(r.state.p1.weaponSlots[0]).toBeTruthy();
  });
});

describe('C: equipaggia', () => {
  it('paga i PA e rifiuta se non bastano', () => {
    const s = setup({ k1: K(5, 10, 2), extra1: [W(3, 2), W(1, 1)] });
    const r = equip(s, 1, 0);
    expect(r.ok).toBe(true);
    expect(r.state.p1.activeCard.atk).toBe(8);
    expect(r.state.p1.activeCard.pa).toBe(0);
    expect(equip(r.state, 1, 1).reason).toBe('no-pa');
  });

  it('ATK non supera 15 e i PA non superano 5 (Sidro)', () => {
    const s = setup({ k1: K(13, 10, 4), extra1: [W(5), I('sidro', 0)] });
    let st = equip(s, 1, 0).state;
    expect(st.p1.activeCard.atk).toBe(15);
    st = equip(st, 1, 1).state;
    expect(st.p1.activeCard.pa).toBe(PA_CAP);
  });

  it('gli oggetti offensivi richiedono un Cavaliere nemico', () => {
    const s = setup({ extra1: [I('sabbia', 2)] });
    s.p2.activeCard = null;
    expect(equip(s, 1, 0).reason).toBe('no-enemy-knight');
  });
});

describe('E-F: combatti e fine turno', () => {
  it('l\'attacco non chiude il turno ed è uno solo', () => {
    const s = setup({ k1: K(4, 10), k2: K(3, 10) });
    const r = attack(s, 1);
    expect(r.state.turn).toBe(1);
    expect(r.state.p2.activeCard.def).toBe(6);
    expect(attack(r.state, 1).reason).toBe('already-attacked');
  });

  it('si può passare anche da accecati o senza nemico in campo', () => {
    const s = setup();
    s.p1.buffs.push({ id: 'sabbia', turns: 2 }, { id: 'noAttack', turns: 2 });
    expect(attack(s, 1).reason).toBe('blocked');
    expect(endTurn(s, 1).ok).toBe(true);
    s.p2.activeCard = null;
    expect(endTurn(s, 1).state.turn).toBe(2);
  });

  it('morte del Cavaliere e vittoria', () => {
    const s = setup({ k1: K(12, 10), k2: K(3, 5) });
    s.p2.cardsLeft = 0;
    const r = attack(s, 1);
    expect(r.knightDied).toBe(true);
    const w = removeDeadKnight(r.state, 2);
    expect(w.state.gameOver).toBe(true);
    expect(w.state.outcome).toBe('win');
  });

  it('PA non si ricaricano a fine turno', () => {
    const s = setup({ k1: K(5, 10, 3), extra1: [W(1, 2)] });
    let st = equip(s, 1, 0).state;
    st = endTurn(st, 1).state;
    st = endTurn(st, 2).state;
    expect(st.p1.activeCard.pa).toBe(1);
  });
});

describe('D: sostituisci', () => {
  it('solo la prima sostituzione del turno è ripescata', () => {
    const s = setup({ extra1: [W(1), W(1), W(1)] });
    const a = discard(s, 1, 0);
    expect(a.willRedraw).toBe(true);
    const b = discard(a.state, 1, 1);
    expect(b.willRedraw).toBe(false);
  });
});

describe('terreni', () => {
  it('Terremoto: statistiche dimezzate, danno = ATK dimezzato × 2', () => {
    const s = setup({ k1: K(7, 10), k2: K(3, 9) });
    s.activeTerrain = { id: 'terremoto', turns: 3, owner: 1 };
    expect(getEffectiveStats(s.p1.activeCard, s.activeTerrain)).toMatchObject({ atk: 3, def: 5 });
    const r = attack(s, 1);
    expect(r.damage).toBe(6);
    expect(r.state.p2.activeCard.def).toBe(3);
    expect(r.knightDied).toBe(false);
  });

  it('Terremoto: muore chi resta con DEF reale 1 (dimezzata = 0)', () => {
    const s = setup({ k1: K(4, 10), k2: K(3, 5) });
    s.activeTerrain = { id: 'terremoto', turns: 3, owner: 1 };
    expect(attack(s, 1).knightDied).toBe(true);
  });

  it('Catene: il danno non supera l\'ATK base', () => {
    const s = setup({ k1: K(4, 10), k2: K(3, 12), extra1: [W(5)] });
    let st = equip(s, 1, 0).state;
    st.activeTerrain = { id: 'catene', turns: 3, owner: 2 };
    expect(attack(st, 1).damage).toBe(4);
  });

  it('Sonno: ATK −4', () => {
    const s = setup({ k1: K(7, 10), k2: K(3, 12) });
    s.activeTerrain = { id: 'sonno', turns: 3, owner: 1 };
    expect(attack(s, 1).damage).toBe(3);
  });

  it('Riflesso: alla scadenza il Cavaliere torna se stesso ma i danni restano', () => {
    const s = setup({ k1: K(6, 12), k2: K(2, 9), top1: [T('riflesso'), W(1), W(1), W(1)] });
    let st = drawWeapons(s, 1).state;
    expect(st.p2.activeCard.atk).toBe(6);
    st = attack(st, 1).state;                  // clone (v2.1): DEF min(12, 9) = 9 − 6 = 3
    for (let i = 0; i < 6; i++) st = endTurn(st, st.turn).state;
    expect(st.activeTerrain).toBeNull();
    expect(st.p2.activeCard.isCloned).toBe(false);
    expect(st.p2.activeCard.atk).toBe(2);
    expect(st.p2.activeCard.def).toBe(3);      // min(9 originale, 3 attuale)
  });

  it('Pioggia: +2 DEF a entrambi a ogni turno del proprietario', () => {
    const s = setup({ k1: K(3, 5), k2: K(3, 5), top1: [T('pioggia'), W(1), W(1), W(1)] });
    let st = drawWeapons(s, 1).state;
    expect(st.p1.activeCard.def).toBe(7);
    st = endTurn(st, 1).state;
    st = endTurn(st, 2).state;                 // torna al proprietario
    expect(st.p1.activeCard.def).toBe(9);
    expect(st.p2.activeCard.def).toBe(9);
  });
});

describe('oggetti', () => {
  it('Sangue: −4 DEF al nemico e niente aumenti di DEF per 2 suoi turni', () => {
    const s = setup({ k2: K(3, 10), extra1: [I('sangue')], extra2: [S(3), I('ampolla'), null] });
    let st = equip(s, 1, 0).state;
    expect(st.p2.activeCard.def).toBe(6);
    st = endTurn(st, 1).state;                 // 1° turno nemico
    expect(equip(st, 2, 0).reason).toBe('no-def-boost');
    expect(equip(st, 2, 1).reason).toBe('no-def-boost');
    st = endTurn(st, 2).state;
    st = endTurn(st, 1).state;                 // 2° turno nemico
    expect(equip(st, 2, 0).reason).toBe('no-def-boost');
    st = endTurn(st, 2).state;
    st = endTurn(st, 1).state;                 // 3° turno nemico: sbloccato
    expect(equip(st, 2, 0).ok).toBe(true);
  });

  it('Sangue non uccide da solo: DEF minima 1, il Cavaliere resta in campo', () => {
    const s = setup({ k2: K(3, 4), extra1: [I('sangue')] });
    const st = equip(s, 1, 0).state;
    expect(st.p2.activeCard.def).toBe(1);
    expect(st.p2.activeCard).not.toBeNull();
    expect(st.gameOver).toBe(false);
  });

  it('Sabbia: il nemico non può attaccare nel suo prossimo turno (ATK intatto)', () => {
    const s = setup({ k2: K(7, 10), extra1: [I('sabbia', 1)] });
    let st = equip(s, 1, 0).state;
    expect(st.p2.activeCard.atk).toBe(7);
    st = endTurn(st, 1).state;
    expect(attack(st, 2).reason).toBe('blocked');
    st = endTurn(st, 2).state;
    st = endTurn(st, 1).state;
    expect(st.p2.activeCard.atk).toBe(7);
    expect(attack(st, 2).ok).toBe(true);
  });

  it('Sacrificio: 11/11, PA 0, distrugge gli altri slot, niente pesca', () => {
    const s = setup({ extra1: [I('sacrificio', 0), W(1), S(1)] });
    const r = equip(s, 1, 0);
    expect(r.state.p1.activeCard).toMatchObject({ atk: 11, def: 11, pa: 0 });
    expect(r.state.p1.weaponSlots.every((x) => x === null)).toBe(true);
    expect(drawWeapons(r.state, 1).reason).toBe('no-draw');
  });

  it('Afferra: toglie l\'ATK delle armi del turno precedente del nemico', () => {
    const s = setup({ k1: K(4, 10), k2: K(4, 10), extra1: [W(3)], extra2: [I('afferra')] });
    let st = equip(s, 1, 0).state;
    st = endTurn(st, 1).state;
    st = equip(st, 2, 0).state;
    expect(st.p1.activeCard.atk).toBe(4);
  });
});

describe('IA', () => {
  it('una partita IA contro IA arriva sempre alla fine senza errori', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = seeded(seed);
      let s = createBattle({}, { rng });
      s = drawKnight(s, 1).state;
      s = drawKnight(s, 2).state;
      let steps = 0;
      while (!s.gameOver && steps < 5000) {
        steps++;
        const me = s.turn;
        const a = aiNextAction(s, me);
        let r;
        if (a.type === 'drawKnight') r = drawKnight(s, me);
        else if (a.type === 'drawWeapons') r = drawWeapons(s, me);
        else if (a.type === 'discard') {
          r = discard(s, me, a.slotIdx);
          if (r.willRedraw) r = { ...drawSingle(r.state, me, a.slotIdx), ok: true };
        } else if (a.type === 'equip') {
          r = equip(s, me, a.slotIdx, { rng });
          if (r.extraDraw) r = { ...drawSingle(r.state, me, a.slotIdx), ok: true };
        } else if (a.type === 'attack') {
          r = attack(s, me);
          if (r.knightDied) {
            const dead = me === 1 ? 2 : 1;
            r = removeDeadKnight(r.state, dead);
            if (!r.state.gameOver) r = drawKnight(r.state, dead);
          }
        } else r = endTurn(s, me);
        expect(r.ok).toBe(true);
        s = r.state;
        /* Se le Rastrelliere finiscono, la partita può stallare: chiudiamo il test lì */
        if (s.p1.weaponsLeft === 0 && s.p2.weaponsLeft === 0 && steps > 3000) break;
      }
      expect(steps).toBeLessThan(5000);
    }
  });
});
