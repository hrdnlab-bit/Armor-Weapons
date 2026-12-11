import { describe, it, expect } from 'vitest';
import {
  RUN_CONFIG, createRun, availableNodes, chooseNode, buildBattleSides, resolveBattle,
  chooseReward, chooseEventOption, currentEvent, buyOffer, removeCard, healAtShop,
  upgradeCard, canUpgrade, gameCardFromRack, campRest, campTrain, leaveNode,
  serializeRun, deserializeRun, starterSelection, autoSelectCards, aliveKnights, catalogCard,
  createBattle, EVENTS,
} from '../index';

const KNIGHTS = ['K000', 'K001', 'K002', 'K003', 'K004'];
const CARDS = [
  'W015', 'W016', 'W017', 'W018', 'W019', 'W020', 'W021',
  'S027', 'S028', 'S029', 'S030', 'S031', 'S032',
  'I037', 'I038', 'I039', 'I040', 'I041',
  'T050', 'T051',
];

const newRun = (seed = 42) => createRun({ knights: KNIGHTS, cards: CARDS, seed }).run;

/** Porta la run su un nodo del tipo voluto (modificando la mappa della copia di test) */
function goTo(run, type) {
  const r = JSON.parse(JSON.stringify(run));
  const id = availableNodes(r)[0];
  r.map.nodes[id].type = type;
  return chooseNode(r, id).run;
}

/** Stato finale di battaglia: vittoria con i Cavalieri del giocatore indicati e le loro DEF */
function battleEnd(outcome, knights) {
  const [active, ...deck] = knights;
  return { outcome, p1: { deck, activeCard: active ?? null, hiddenOriginalCard: null } };
}

describe('creazione della run', () => {
  it('richiede 5 Cavalieri e 20 carte', () => {
    expect(createRun({ knights: KNIGHTS.slice(0, 4), cards: CARDS }).reason).toBe('knights-count');
    expect(createRun({ knights: KNIGHTS, cards: CARDS.slice(0, 19) }).reason).toBe('cards-count');
    expect(createRun({ knights: ['W015', ...KNIGHTS.slice(1)], cards: CARDS }).reason).toBe('invalid-knight');
    expect(createRun({ knights: KNIGHTS, cards: [...CARDS.slice(1), 'K005'] }).reason).toBe('invalid-card');
    const run = newRun();
    expect(run.knights).toHaveLength(5);
    expect(run.rack).toHaveLength(RUN_CONFIG.startingCards);
    expect(run.knights.every((k) => k.alive && k.def === k.baseDef)).toBe(true);
  });

  it('mappa di 3 atti: prima riga battaglie, ultima riga accampamenti, poi il boss', () => {
    const run = newRun();
    expect(run.map.acts).toHaveLength(3);
    for (const act of run.map.acts) {
      expect(act.rows).toHaveLength(RUN_CONFIG.rowsPerAct);
      expect(act.rows[0].every((id) => run.map.nodes[id].type === 'battle')).toBe(true);
      expect(act.rows.at(-1).every((id) => run.map.nodes[id].next[0] === act.bossId)).toBe(true);
      expect(run.map.nodes[act.bossId].type).toBe('boss');
      const types = act.rows.flat().map((id) => run.map.nodes[id].type);
      expect(types).toContain('shop');
      expect(types).toContain('elite');
      /* Ogni nodo (tranne la prima riga) è raggiungibile da quella precedente */
      for (let r = 1; r < act.rows.length; r++) {
        for (const id of act.rows[r]) {
          expect(act.rows[r - 1].some((p) => run.map.nodes[p].next.includes(id))).toBe(true);
        }
      }
    }
  });

  it('stesso seme = stessa mappa', () => {
    expect(JSON.stringify(newRun(7).map)).toBe(JSON.stringify(newRun(7).map));
    expect(JSON.stringify(newRun(7).map)).not.toBe(JSON.stringify(newRun(8).map));
  });

  it('selezione iniziale casuale e scelta automatica di 20 carte', () => {
    const sel = starterSelection(3);
    expect(createRun({ ...sel, seed: 1 }).ok).toBe(true);
    const picked = autoSelectCards([...CARDS, 'T052', 'T053', 'T054', 'W022', 'W023']);
    expect(picked).toHaveLength(20);
    expect(picked.filter((id) => catalogCard(id).type === 'terrain').length).toBeLessThanOrEqual(3);
  });
});

describe('mappa', () => {
  it('si parte dalla prima riga e si può andare solo sui nodi collegati', () => {
    const run = newRun();
    expect(availableNodes(run)).toEqual(run.map.acts[0].rows[0]);
    expect(chooseNode(run, run.map.acts[0].rows[1][0]).reason).toBe('unreachable');
    const r2 = chooseNode(run, availableNodes(run)[0]).run;
    expect(r2.screen).toBe('battle');
    expect(availableNodes(r2)).toEqual([]);   // in battaglia non ci si muove
  });
});

describe('battaglie', () => {
  it('il nemico ha sempre 5 Cavalieri; il giocatore entra con la DEF attuale', () => {
    let run = goTo(newRun(), 'battle');
    expect(run.pending.enemy.knights).toHaveLength(5);
    run.knights[0].def = 3;
    const sides = buildBattleSides(run);
    expect(sides.p2.knights).toHaveLength(5);
    expect(sides.p1.equipment).toHaveLength(20);
    /* il primo Cavaliere della lista è l'ultimo dell'array (il motore pesca dalla fine) */
    expect(sides.p1.knights.at(-1).id).toBe(run.knights[0].uid);
    expect(sides.p1.knights.at(-1).def).toBe(3);
    const battle = createBattle(sides);
    expect(battle.p1.cardsLeft).toBe(5);
    expect(battle.p2.cardsLeft).toBe(5);
  });

  it('con meno Cavalieri vivi il nemico ne ha comunque 5', () => {
    let run = goTo(newRun(), 'battle');
    run.knights[1].alive = false;
    run.knights[2].alive = false;
    const sides = buildBattleSides(run);
    expect(sides.p1.knights).toHaveLength(3);
    expect(sides.p2.knights).toHaveLength(5);
  });

  it('vittoria: i danni restano, i buff no, i caduti sono vite perse, 1 carta su 3', () => {
    const run = goTo(newRun(), 'battle');
    const [k0, k1, k2, k3, k4] = run.knights;
    const end = battleEnd('win', [
      { id: k0.uid, def: k0.baseDef - 2 },      // ferito: −2
      { id: k1.uid, def: k1.baseDef + 6 },      // scudi: il bonus non resta
      { id: k3.uid, def: k3.baseDef },
      { id: k4.uid, def: 0 },                   // a 0 per Sangue ma vivo → 1
    ]);                                          // k2 non c'è: caduto
    const res = resolveBattle(run, end);
    expect(res.ok).toBe(true);
    const r = res.run;
    expect(r.knights[0].def).toBe(k0.baseDef - 2);
    expect(r.knights[1].def).toBe(k1.baseDef);
    expect(r.knights[2].alive).toBe(false);
    expect(r.knights[4].def).toBe(1);
    expect(aliveKnights(r)).toHaveLength(4);
    expect(r.screen).toBe('reward');
    expect(r.pending.options).toHaveLength(3);
    expect(r.gold).toBeGreaterThan(run.gold);

    const after = chooseReward(r, 1).run;
    expect(after.rack).toHaveLength(21);
    expect(after.obtained).toEqual([r.pending.options[1]]);
    expect(after.screen).toBe('map');
    expect(availableNodes(after)).toEqual(r.map.nodes[r.position].next);
  });

  it('Riflesso attivo a fine battaglia: conta il Cavaliere originale', () => {
    const run = goTo(newRun(), 'battle');
    const k0 = run.knights[0];
    const end = {
      outcome: 'win',
      p1: { deck: [], activeCard: { id: 'clone', def: 4 }, hiddenOriginalCard: { id: k0.uid, def: k0.baseDef } },
    };
    const r = resolveBattle(run, end).run;
    expect(r.knights[0].alive).toBe(true);
    expect(r.knights[0].def).toBe(Math.min(4, k0.baseDef));
  });

  it('sconfitta: run finita', () => {
    const run = goTo(newRun(), 'battle');
    const r = resolveBattle(run, battleEnd('loss', [])).run;
    expect(r.status).toBe('lost');
    expect(r.screen).toBe('end');
    expect(aliveKnights(r)).toHaveLength(0);
  });

  it('battaglia non finita: rifiutata', () => {
    const run = goTo(newRun(), 'battle');
    expect(resolveBattle(run, { outcome: null }).ok).toBe(false);
  });

  it('boss: nuovo atto; boss del 3° atto: run vinta', () => {
    let run = newRun();
    for (let act = 1; act <= 3; act++) {
      run = JSON.parse(JSON.stringify(run));
      run.position = run.map.acts[act - 1].rows.at(-1)[0];
      run.screen = 'map';
      run = chooseNode(run, run.map.acts[act - 1].bossId).run;
      expect(run.pending.enemy.kind).toBe('boss');
      const alive = aliveKnights(run).map((k) => ({ id: k.uid, def: k.def }));
      run = resolveBattle(run, battleEnd('win', alive)).run;
      if (act < 3) {
        run = chooseReward(run, null).run;
        expect(run.act).toBe(act + 1);
        expect(availableNodes(run)).toEqual(run.map.acts[act].rows[0]);
      }
    }
    expect(run.status).toBe('won');
    expect(run.screen).toBe('end');
    expect(run.stats.bosses).toBe(3);
  });
});

describe('nodi speciali', () => {
  it('mercante: compra, rimuovi (1 volta) e cura', () => {
    let run = goTo(newRun(), 'shop');
    run.gold = 500;
    run.knights[0].def = 2;
    const price = run.pending.offers[0].price;
    run = buyOffer(run, 0).run;
    expect(run.gold).toBe(500 - price);
    expect(run.rack).toHaveLength(21);
    expect(buyOffer(run, 0).reason).toBe('bad-index');
    run = removeCard(run, run.rack[0].uid).run;
    expect(run.rack).toHaveLength(20);
    expect(removeCard(run, run.rack[0].uid).reason).toBe('already-removed');
    run = healAtShop(run, run.knights[0].uid).run;
    expect(run.knights[0].def).toBe(Math.min(run.knights[0].baseDef, 2 + RUN_CONFIG.healAmount));
    run = leaveNode(run).run;
    expect(run.screen).toBe('map');
  });

  it('mercante senza oro: rifiuta', () => {
    const run = goTo(newRun(), 'shop');
    run.gold = 0;
    expect(buyOffer(run, 0).reason).toBe('no-gold');
  });

  it('forgia: +1 bonus alle armi, −1 CU agli oggetti', () => {
    let run = goTo(newRun(), 'forge');
    const weapon = run.rack.find((c) => c.catalogId === 'W017');      // Mazza Chiodata +2, CU 2
    run = upgradeCard(run, weapon.uid).run;
    const card = gameCardFromRack(run.rack.find((c) => c.uid === weapon.uid));
    expect(card.bonus).toBe(3);
    expect(card.name).toContain('+');
    expect(run.screen).toBe('map');
    expect(canUpgrade({ catalogId: 'T050', upgrades: 0 })).toBe(false);
  });

  it('accampamento: riposo cura metà della DEF base, addestramento +1 ATK', () => {
    let run = goTo(newRun(), 'camp');
    run.knights[0].def = 1;
    const rested = campRest(run).run;
    expect(rested.knights[0].def).toBe(Math.min(run.knights[0].baseDef, 1 + Math.ceil(run.knights[0].baseDef / 2)));
    const trained = campTrain(run, run.knights[1].uid).run;
    expect(trained.knights[1].baseAtk).toBe(run.knights[1].baseAtk + 1);
    expect(buildBattleSides(goTo({ ...trained, screen: 'map' }, 'battle')).p1.knights.at(-2).atk)
      .toBe(trained.knights[1].baseAtk);
  });

  it('eventi: ogni opzione si applica e torna alla mappa; il danno non uccide', () => {
    for (const ev of EVENTS) {
      ev.options.forEach((opt, i) => {
        let run = goTo(newRun(), 'event');
        run.pending.eventId = ev.id;
        run.gold = 100;
        run.knights.forEach((k) => { k.def = 1; });
        expect(currentEvent(run).id).toBe(ev.id);
        const res = chooseEventOption(run, i);
        expect(res.ok).toBe(true);
        expect(res.run.screen).toBe('map');
        expect(res.run.knights.every((k) => k.alive && k.def >= 1)).toBe(true);
      });
    }
  });
});

describe('salvataggio', () => {
  it('serializza e ripristina la run (stessa sequenza casuale dopo il ripristino)', () => {
    const run = newRun();
    const restored = deserializeRun(serializeRun(run));
    expect(restored).toEqual(run);
    const a = chooseNode(run, availableNodes(run)[0]).run;
    const b = chooseNode(restored, availableNodes(restored)[0]).run;
    expect(a.pending.enemy).toEqual(b.pending.enemy);
  });

  it('dati non validi o di un\'altra versione: null', () => {
    expect(deserializeRun('{rotto')).toBeNull();
    expect(deserializeRun(JSON.stringify({ ...newRun(), version: 999 }))).toBeNull();
  });
});
