/**
 * Simulazione IA contro IA (motore vero, src/engine) per misurare quanto spesso si resta senza PA.
 * Uso: npx vite-node docs/assets-src/sim/pa-sim.mjs [partite]
 * Varianti: "attuale" = carte come oggi; "v2" = le 4 carte PA della proposta CARTE-EFFETTI-v2.
 */
import { createBattle, drawKnight, drawWeapons, drawSingle, discard, equip, attack, removeDeadKnight, endTurn, aiNextAction } from '../../../src/engine/battle.js';
import { cardFromCatalog, shuffle } from '../../../src/engine/data/cards.js';
import { CARD_CATALOG } from '../../../src/game/data/cardCatalog.js';
import { equipCost, PA_CAP, DEF_CAP, ATK_CAP } from '../../../src/engine/rules.js';

const N = Number(process.argv[2] ?? 2000);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const byType = (t) => CARD_CATALOG.filter((c) => c.type === t).map((c) => c.catalogId);
const POOL = { knight: byType('knight'), weapon: byType('weapon'), shield: byType('shield'), item: byType('item'), terrain: byType('terrain') };
const pickN = (rng, arr, n) => Array.from({ length: n }, () => arr[Math.floor(rng() * arr.length)]);

/* v2: le carte che ridanno PA (vedi docs/CARTE-EFFETTI-v2.md) */
const V2 = {
  I038: { cu: 0, fx: (k) => { k.pa = Math.min(PA_CAP, k.pa + 2); } },                                   // Sidro Guerriero
  I061: { cu: 1, fx: (k) => { k.pa = Math.min(PA_CAP, k.pa + 2); k.def = Math.min(DEF_CAP, k.def + 1); } }, // Nettare degli Dei
  I068: { cu: 0, fx: (k) => { k.def = Math.max(1, k.def - 4); k.pa = Math.min(PA_CAP, k.pa + 3); } },      // Rito del Martire
};
let OPT = {};
function sideDeck(rng, variant) {
  const ids = [...pickN(rng, POOL.weapon, 8), ...pickN(rng, POOL.shield, 8), ...pickN(rng, POOL.item, 6), ...pickN(rng, POOL.terrain, 3)];
  const equipment = shuffle(ids.map((id) => {
    const c = cardFromCatalog(id, rng);
    if (variant === 'v2' && V2[id]) { c.itemId = 'v2'; c.cu = V2[id].cu; }
    if (variant === 'v2' && id === 'T078') c.itemId = 'bruma';     // Bruma Guaritrice: +1 PA a entrambi a ogni turno
    if (OPT.full && id === 'W016') c.firstFree = true;      // Spada di Ferro Nero: gratis se è la prima arma
    if (OPT.full && id === 'S027') c.cu = 0;              // Scudo di Legno Marcio: costa 0
    if (OPT.full && id === 'W022') c.killPa = 2;          // Falce Animica: se uccidi questo turno +2 PA
    if (OPT.costCap != null && c.cu > OPT.costCap) c.cu = OPT.costCap;
    if (OPT.extraPaCards && c.type === 'oggetto' && rng() < OPT.extraPaCards) { c.itemId = 'v2'; c.catalogId = 'I038'; c.cu = 0; }
    return c;
  }), rng);
  return { knights: pickN(rng, POOL.knight, 5).map((id) => { const k = cardFromCatalog(id, rng); if (OPT.full && (OPT.regenKnights ?? ['K002']).includes(id)) k.regenPa = 1; if (OPT.knightPa) { k.pa = Math.min(PA_CAP, k.pa + OPT.knightPa); k.basePa = k.pa; } return k; }), equipment };
}

function play(seed, variant) {
  const rng = mulberry(seed);
  let s = createBattle({ p1: sideDeck(rng, variant), p2: sideDeck(rng, variant) }, { rng, firstTurn: 1 + (seed % 2) });
  const st = { turns: 0, starved: 0, ownTurns: 0, unplayed: 0, idle: 0, played: 0, zeroPa: 0 };
  let playedThisTurn = 0;
  let guard = 0;
  let turnStarted = true;
  while (!s.gameOver && guard++ < 3000) {
    const p = s.turn; const me = s[p === 1 ? 'p1' : 'p2'];
    if (turnStarted) { st.ownTurns++; turnStarted = false; }
    const a = aiNextAction(s, p);
    let r;
    if (a.type === 'drawKnight') r = drawKnight(s, p);
    else if (a.type === 'drawWeapons') r = drawWeapons(s, p);
    else if (a.type === 'discard') { r = discard(s, p, a.slotIdx); if (r.ok && r.willRedraw) { const r2 = drawSingle(r.state, p, a.slotIdx); if (r2.ok) r = { ...r2 }; } }
    else if (a.type === 'equip') {
      const card = me.weaponSlots[a.slotIdx];
      if (card?.firstFree && !me.activeCard.hadWeapon) card.cu = 0;
      r = equip(s, p, a.slotIdx, { rng });
      if (r.ok && card.type === 'arma') r.state[p === 1 ? 'p1' : 'p2'].activeCard.hadWeapon = true;
      if (r.ok && card.killPa) r.state[p === 1 ? 'p1' : 'p2'].activeCard.killPa = card.killPa;
      if (r.ok) { playedThisTurn++; st.played++; }
      if (r.ok && variant === 'v2' && V2[card.catalogId]) V2[card.catalogId].fx(r.state[p === 1 ? 'p1' : 'p2'].activeCard);
      if (r.ok && r.extraDraw) { const r2 = drawSingle(r.state, p, a.slotIdx); if (r2.ok) r = { ...r, state: r2.state }; }
    } else if (a.type === 'attack') {
      r = attack(s, p);
      if (r.ok && r.knightDied) { const kn = r.state[p === 1 ? 'p1' : 'p2'].activeCard; if (kn?.killPa) kn.pa = Math.min(PA_CAP, kn.pa + kn.killPa); s = r.state; r = removeDeadKnight(s, p === 1 ? 2 : 1); }
    } else {
      /* fine turno: era "senza PA"? carte negli slot che non può pagare */
      const k = me.activeCard;
      const left = me.weaponSlots.filter(Boolean);
      if (k && left.length && left.every((c) => equipCost(me, c) > k.pa)) { st.starved++; if (!playedThisTurn) st.idle++; }
      if (k && k.pa === 0) st.zeroPa++;
      playedThisTurn = 0;
      st.unplayed += left.length;
      r = endTurn(s, p);
      if (r.ok) {
        st.turns++; turnStarted = true;
        { const kn = r.state[r.state.turn === 1 ? 'p1' : 'p2'].activeCard; if (kn?.regenPa) kn.pa = Math.min(PA_CAP, kn.pa + kn.regenPa); if (kn) kn.killPa = 0; }
        if (OPT.regen) { const kn = r.state[r.state.turn === 1 ? 'p1' : 'p2'].activeCard; if (kn) kn.pa = Math.min(PA_CAP, kn.pa + OPT.regen); }
        if (variant === 'v2' && r.state.activeTerrain?.id === 'bruma') for (const kk of ['p1', 'p2']) { const kn = r.state[kk].activeCard; if (kn) kn.pa = Math.min(PA_CAP, kn.pa + 1); }
      }
    }
    if (!r?.ok) { r = endTurn(s, p); if (r.ok) { st.turns++; turnStarted = true; } }
    s = r.state;
  }
  return { ...st, outcome: s.outcome, first: 1 + (seed % 2) };
}

const RUNS = [['v2', { full: true, regenKnights: ['K002', 'K004', 'K007', 'K011'] }], ['v2', { full: true, extraPaCards: 0.2, regenKnights: ['K002', 'K004', 'K007', 'K011'] }]];
for (const [variant, opt] of RUNS) { OPT = opt;
  const tot = { games: 0, turns: 0, starved: 0, ownTurns: 0, firstWins: 0, draws: 0, idle: 0, played: 0, zeroPa: 0 };
  for (let i = 1; i <= N; i++) {
    const g = play(i, variant);
    tot.games++; tot.turns += g.turns; tot.starved += g.starved; tot.ownTurns += g.ownTurns; tot.idle += g.idle; tot.played += g.played; tot.zeroPa += g.zeroPa;
    if (g.outcome === 'draw' || !g.outcome) tot.draws++;
    else if ((g.outcome === 'win') === (g.first === 1)) tot.firstWins++;
  }
  console.log(JSON.stringify({
    variant: variant + ' ' + JSON.stringify(opt), partite: tot.games,
    turniMedi: +(tot.turns / tot.games).toFixed(1),
    turniSenzaPA: `${((tot.starved / tot.ownTurns) * 100).toFixed(1)}%`,
    vinceChiIniziaPct: +((tot.firstWins / (tot.games - tot.draws)) * 100).toFixed(1),
    pareggi: tot.draws,
    turniFermiSenzaGiocare: `${((tot.idle / tot.ownTurns) * 100).toFixed(1)}%`,
    turniConPA0: `${((tot.zeroPa / tot.ownTurns) * 100).toFixed(1)}%`,
    carteGiocatePerTurno: +(tot.played / tot.ownTurns).toFixed(2),
  }));
}
