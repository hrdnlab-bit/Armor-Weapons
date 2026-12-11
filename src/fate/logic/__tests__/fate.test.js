import { describe, it, expect } from 'vitest';
import {
  FATE_CONFIG, createFateRun, currentBoard, reachableTiles, moveTo, closeNotice, buyFood,
  currentTrial, trialAttempt, trialPick, trialDecline, trialContinue, fateResolveBattle,
  fateChooseReward, deserializeFate, generateBoard,
} from '../fate';
import { TRIALS } from '../trials';
import { startBattle, aiStep, replaceFallen, playCard, discardCard, strike, passTurn, beginTurn } from '../battleFlow';
import { buildBattleSides, makeRng, aliveKnights, leaveNode, chooseEventOption } from '../../../engine';

const KNIGHTS = ['K000', 'K001', 'K002', 'K003', 'K004'];
const CARDS = [
  'W015', 'W016', 'W017', 'W018', 'W019', 'W020', 'W021',
  'S027', 'S028', 'S029', 'S030', 'S031', 'S032',
  'I037', 'I038', 'I039', 'I040', 'I041', 'T050', 'T051',
];
const newRun = (seed = 5) => createFateRun({ knights: KNIGHTS, cards: CARDS, seed }).run;

/** Mette una carta del tipo voluto accanto alla pedina e ci va sopra */
function stepOn(run, type) {
  const r = JSON.parse(JSON.stringify(run));
  const id = reachableTiles(r)[0];
  Object.assign(r.map.nodes[id], { type, resolved: false, revealed: false });
  return moveTo(r, id);
}

describe('tabellone', () => {
  it('griglia collegata con partenza, boss e almeno mercante, élite e provviste', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { meta, nodes } = generateBoard(makeRng(seed), 1);
      expect(meta.tiles.length).toBe(FATE_CONFIG.rows * FATE_CONFIG.cols - FATE_CONFIG.holes);
      expect(nodes[meta.startId].type).toBe('start');
      expect(nodes[meta.bossId].type).toBe('boss');
      const types = meta.tiles.map((id) => nodes[id].type);
      for (const t of ['shop', 'elite', 'food']) expect(types).toContain(t);
      /* tutto raggiungibile dalla partenza */
      const seen = new Set([meta.startId]);
      const stack = [meta.startId];
      while (stack.length) for (const n of nodes[stack.pop()].next) if (!seen.has(n)) { seen.add(n); stack.push(n); }
      expect(seen.size).toBe(meta.tiles.length);
    }
  });

  it('la run parte dalla partenza dell\'atto 1 con il cibo iniziale', () => {
    const run = newRun();
    expect(run.mode).toBe('fate');
    expect(run.position).toBe(currentBoard(run).startId);
    expect(run.food).toBe(FATE_CONFIG.startFood);
    expect(run.map.acts).toHaveLength(3);
  });

  it('stesso seme = stesso tabellone', () => {
    expect(JSON.stringify(newRun(9).map)).toBe(JSON.stringify(newRun(9).map));
  });
});

describe('movimento e cibo', () => {
  it('ci si muove solo sulle carte adiacenti; ogni passo costa 1 cibo', () => {
    const run = newRun();
    const far = currentBoard(run).bossId;
    expect(moveTo(run, far).reason).toBe('unreachable');
    const r = stepOn(run, 'camp').run;
    expect(r.food).toBe(FATE_CONFIG.startFood - 1);
    expect(r.screen).toBe('camp');
    expect(r.map.nodes[r.position].revealed).toBe(true);
    expect(reachableTiles(r)).toEqual([]);   // dentro un incontro non ci si muove
  });

  it('su una carta già risolta non succede nulla, ma il passo costa cibo', () => {
    let r = stepOn(newRun(), 'camp').run;
    r = leaveNode(r).run;
    const back = r.map.acts[0].startId;
    const res = moveTo(r, back);
    expect(res.encounter).toBe(false);
    expect(res.run.screen).toBe('map');
    expect(res.run.food).toBe(r.food - 1);
  });

  it('senza cibo: fame, tutti −1 DEF ma nessuno muore', () => {
    const run = newRun();
    run.food = 0;
    run.knights.forEach((k) => { k.def = 1; });
    run.knights[0].def = 5;
    const res = stepOn(run, 'camp');
    expect(res.starving).toBe(true);
    expect(res.run.knights[0].def).toBe(4);
    expect(res.run.knights.every((k) => k.alive && k.def >= 1)).toBe(true);
  });

  it('provviste: cibo in più e avviso da chiudere', () => {
    const run = newRun();
    const res = stepOn(run, 'food');
    expect(res.run.screen).toBe('notice');
    expect(res.run.food).toBeGreaterThanOrEqual(FATE_CONFIG.startFood - 1 + FATE_CONFIG.foodFound[0]);
    expect(closeNotice(res.run).run.screen).toBe('map');
  });

  it('mercante: compra cibo', () => {
    const r = stepOn(newRun(), 'shop').run;
    r.gold = 100;
    const after = buyFood(r).run;
    expect(after.food).toBe(r.food + FATE_CONFIG.shopFood.amount);
    expect(after.gold).toBe(100 - FATE_CONFIG.shopFood.price);
  });

  it('evento del motore: si sceglie e si torna sul tabellone', () => {
    const r = stepOn(newRun(), 'event').run;
    expect(r.screen).toBe('event');
    const after = chooseEventOption(r, 0).run;
    expect(after.screen).toBe('map');
  });
});

describe('prove di fortuna', () => {
  it('ogni prova: si accetta, le carte si mescolano, l\'esito si applica', () => {
    for (const trial of TRIALS) {
      let r = stepOn(newRun(), 'fortune').run;
      r.pending.trialId = trial.id;
      r.gold = 100;
      r.knights.forEach((k) => { k.def = 1; });
      expect(currentTrial(r).id).toBe(trial.id);
      r = trialAttempt(r).run;
      expect(r.pending.stage).toBe('pick');
      expect([...r.pending.cards].sort()).toEqual([...trial.deck].sort());
      const res = trialPick(r, 2);
      expect(res.ok).toBe(true);
      expect(res.run.pending.stage).toBe('result');
      expect(res.run.pending.outcome).toBe(r.pending.cards[2]);
      expect(res.run.knights.every((k) => k.alive && k.def >= 1)).toBe(true);
      expect(trialContinue(res.run).run.screen).toBe('map');
    }
  });

  it('puntata senza oro: non si può accettare', () => {
    const r = stepOn(newRun(), 'fortune').run;
    r.pending.trialId = 'dadi';
    r.gold = 5;
    expect(trialAttempt(r).reason).toBe('no-gold');
    expect(trialDecline(r).run.screen).toBe('map');
  });

  it('rinuncia: si applica l\'alternativa', () => {
    const r = stepOn(newRun(), 'fortune').run;
    r.pending.trialId = 'ponte';
    const after = trialDecline(r).run;
    expect(after.food).toBe(Math.max(0, r.food - 2));
  });
});

describe('battaglia al tavolo', () => {
  it('una battaglia IA contro IA arriva sempre alla fine (senza blocchi)', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = makeRng(seed);
      const r = stepOn(newRun(seed), 'battle').run;
      const sides = buildBattleSides(r, rng);
      let { state } = startBattle(sides, { rng });
      expect(state.p1.activeCard).not.toBeNull();
      expect(state.p2.activeCard).not.toBeNull();
      expect(state.p2.cardsLeft).toBe(4);
      let steps = 0;
      while (!state.gameOver && steps < 3000) {
        const p = state.turn;
        const res = aiStep(state, p, { rng });
        state = res.state;
        if (res.knightDied) state = replaceFallen(state, p === 1 ? 2 : 1).state;
        steps++;
      }
      expect(state.gameOver).toBe(true);
      expect(['win', 'loss', 'draw']).toContain(state.outcome);

      const done = fateResolveBattle(r, state);
      expect(done.ok).toBe(true);
      if (state.outcome === 'win') {
        expect(done.run.screen).toBe('reward');
        expect(done.run.map.nodes[r.pending.nodeId].resolved).toBe(true);
      } else {
        expect(done.run.status).toBe('lost');
      }
    }
  });

  it('azioni del giocatore: scarto con ripescata, attacco, fine turno', () => {
    const rng = makeRng(3);
    const r = stepOn(newRun(3), 'battle').run;
    let st = startBattle(buildBattleSides(r, rng), { rng }).state;
    if (st.turn === 2) { st = passTurn(st, 2).state; }
    if (!st.p1.weaponSlots.some(Boolean)) st = beginTurn(st, 1).state;
    const slot = st.p1.weaponSlots.findIndex(Boolean);
    const left = st.p1.weaponsLeft;
    const d = discardCard(st, 1, slot);
    expect(d.ok).toBe(true);
    expect(d.state.p1.weaponsLeft).toBeLessThan(left);
    const a = strike(d.state, 1);
    expect(a.ok).toBe(true);
    expect(strike(a.state, 1).ok).toBe(false);        // un attacco per turno
    const e = passTurn(a.state, 1);
    expect(e.state.turn).toBe(2);
    expect(playCard(e.state, 1, 0).ok).toBe(false);   // non è il tuo turno
  });

  it('boss: ricompensa e poi tabellone dell\'atto successivo, dalla partenza', () => {
    const run = newRun();
    const r = JSON.parse(JSON.stringify(run));
    const near = reachableTiles(r)[0];
    Object.assign(r.map.nodes[near], { type: 'boss', resolved: false });
    let x = moveTo(r, near).run;
    expect(x.pending.enemy.kind).toBe('boss');
    const alive = aliveKnights(x).map((k) => ({ id: k.uid, def: k.def }));
    x = fateResolveBattle(x, { outcome: 'win', p1: { deck: alive.slice(1), activeCard: alive[0] } }).run;
    x = fateChooseReward(x, 0).run;
    expect(x.act).toBe(2);
    expect(x.position).toBe(x.map.acts[1].startId);
    expect(reachableTiles(x).length).toBeGreaterThan(0);
  });
});

describe('salvataggio', () => {
  it('run e battaglia si ripristinano; dati non validi → null', () => {
    const run = newRun();
    const data = deserializeFate(JSON.stringify({ run, battle: { turn: 1 } }));
    expect(data.run).toEqual(run);
    expect(data.battle).toEqual({ turn: 1 });
    expect(deserializeFate('nope')).toBeNull();
    expect(deserializeFate(JSON.stringify({ run: { ...run, mode: 'map' } }))).toBeNull();
  });
});
