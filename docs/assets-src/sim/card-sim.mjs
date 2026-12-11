/**
 * Simulazione carta per carta (effetti v2): IA contro IA con il motore vero e mazzi casuali dalle 80 carte.
 * Per ogni carta: percentuale di vittorie dei mazzi che la contengono (i pareggi valgono mezza vittoria).
 *
 * Uso: npx vite-node docs/assets-src/sim/card-sim.mjs [partite] [seme]
 * Uscita: tabella ordinata e riepilogo (turni fermi senza PA, vittorie di chi inizia, durata).
 */
import { drawKnight, drawWeapons, drawSingle, discard, equip, attack, aiNextAction } from '../../../src/engine/battle.js';
import { cardFromCatalog, shuffle } from '../../../src/engine/data/cards.js';
import { equipCost } from '../../../src/engine/rules.js';
import { startBattle, passTurn, replaceFallen, fallenKnights } from '../../../src/fate/logic/battleFlow.js';
import { CARD_CATALOG } from '../../../src/game/data/cardCatalog.js';

const N = Number(process.argv[2] ?? 4000);
const SEED = Number(process.argv[3] ?? 1);
const NO_STARTER = process.argv.includes('nostarter');
const SECOND_DEF = process.argv.includes('second2');     // variante: +2 DEF a chi gioca per secondo
const FIRST_REFILL2 = process.argv.includes('refill2');    // variante: chi inizia pesca 2 carte invece di 3 nel primo turno
const NO_FIRST_ATTACK = process.argv.includes('nofirstatk'); // variante: chi inizia non attacca nel primo turno   // confronto: senza il +2 DEF a chi inizia
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const byType = (t) => CARD_CATALOG.filter((c) => c.type === t).map((c) => c.catalogId);
const POOL = { knight: byType('knight'), weapon: byType('weapon'), shield: byType('shield'), item: byType('item'), terrain: byType('terrain') };
const pickN = (rng, arr, n) => Array.from({ length: n }, () => arr[Math.floor(rng() * arr.length)]);

function sideDeck(rng) {
  const knights = pickN(rng, POOL.knight, 5);
  const eq = [...pickN(rng, POOL.weapon, 8), ...pickN(rng, POOL.shield, 8), ...pickN(rng, POOL.item, 6), ...pickN(rng, POOL.terrain, 3)];
  return {
    ids: new Set([...knights, ...eq]),
    side: { knights: knights.map((id) => cardFromCatalog(id, rng)), equipment: shuffle(eq.map((id) => cardFromCatalog(id, rng)), rng) },
  };
}

function play(seed) {
  const rng = mulberry(seed * 7919 + SEED);
  const a = sideDeck(rng);
  const b = sideDeck(rng);
  let s = startBattle({ p1: a.side, p2: b.side }, { rng }).state;
  const first = s.turn;
  if (FIRST_REFILL2) {
    const pl = s[first === 1 ? 'p1' : 'p2'];
    if (!pl.hasDrawnWeapon) { const d = drawWeapons(s, first); if (d.ok) s = d.state; }
    const q = s[first === 1 ? 'p1' : 'p2'];
    const i = q.weaponSlots.findIndex(Boolean);
    if (i !== -1) { q.weaponDeck.push(q.weaponSlots[i]); q.weaponsLeft++; q.weaponSlots[i] = null; }
  }
  if (SECOND_DEF) { const k2 = s[first === 1 ? 'p2' : 'p1'].activeCard; k2.def += 2; k2.baseDef += 2; k2.maxDef = k2.baseDef; }
  if (NO_STARTER || SECOND_DEF) { const k = s[first === 1 ? 'p1' : 'p2'].activeCard; k.def -= 2; k.baseDef -= 2; k.maxDef = k.baseDef; }
  const st = { ownTurns: 0, idle: 0, played: 0 };
  let playedThisTurn = 0;
  let guard = 0;
  while (!s.gameOver && guard++ < 4000) {
    const f = fallenKnights(s)[0];
    if (f) { s = replaceFallen(s, f).state; continue; }
    const p = s.turn;
    const me = s[p === 1 ? 'p1' : 'p2'];
    const act = aiNextAction(s, p);
    let r;
    if (act.type === 'drawKnight') r = drawKnight(s, p);
    else if (act.type === 'drawWeapons') r = drawWeapons(s, p);
    else if (act.type === 'discard') { r = discard(s, p, act.slotIdx); if (r.ok && r.willRedraw) { const r2 = drawSingle(r.state, p, act.slotIdx); if (r2.ok) r = r2; } }
    else if (act.type === 'equip') {
      r = equip(s, p, act.slotIdx, { rng });
      if (r.ok) { playedThisTurn++; st.played++; }
      if (r.ok && r.extraDraw) { const r2 = drawSingle(r.state, p, act.slotIdx); if (r2.ok) r = { ...r, state: r2.state }; }
    } else if (act.type === 'attack') r = attack(s, p, { rng });
    else {
      const k = me.activeCard;
      const left = me.weaponSlots.filter(Boolean);
      if (k && left.length && !playedThisTurn && left.every((c) => equipCost(me, c, s, p) > k.pa)) st.idle++;
      st.ownTurns++;
      playedThisTurn = 0;
      r = passTurn(s, p);
    }
    if (!r?.ok) { st.ownTurns++; playedThisTurn = 0; r = passTurn(s, p); }
    s = r.state;
  }
  return { ...st, outcome: s.gameOver ? s.outcome : 'draw', first, ids: [a.ids, b.ids], turns: st.ownTurns };
}

const per = new Map(CARD_CATALOG.map((c) => [c.catalogId, { games: 0, score: 0 }]));
const tot = { games: 0, firstWins: 0, decided: 0, draws: 0, idle: 0, ownTurns: 0, played: 0, turns: 0 };
for (let i = 1; i <= N; i++) {
  const g = play(i);
  tot.games++; tot.idle += g.idle; tot.ownTurns += g.ownTurns; tot.played += g.played; tot.turns += g.turns;
  const score = { 1: g.outcome === 'win' ? 1 : g.outcome === 'loss' ? 0 : 0.5 };
  score[2] = 1 - score[1];
  if (g.outcome === 'draw') tot.draws++;
  else { tot.decided++; if ((g.outcome === 'win') === (g.first === 1)) tot.firstWins++; }
  [1, 2].forEach((p) => g.ids[p - 1].forEach((id) => { const e = per.get(id); e.games++; e.score += score[p]; }));
}
const rows = CARD_CATALOG.map((c) => {
  const e = per.get(c.catalogId);
  return { id: c.catalogId, name: c.name, rarity: c.rarity.id, games: e.games, win: e.games ? (e.score / e.games) * 100 : 0 };
}).sort((x, y) => y.win - x.win);
for (const r of rows) {
  const flag = r.win > 55 ? '  ▲ fuori' : r.win < 45 ? '  ▼ fuori' : '';
  console.log(`${r.id}  ${r.win.toFixed(1).padStart(5)}%  (${String(r.games).padStart(5)})  ${r.name} [${r.rarity}]${flag}`);
}
console.log(JSON.stringify({
  partite: tot.games,
  turniMediPerGiocatore: +(tot.turns / tot.games / 2).toFixed(1),
  turniFermiSenzaPA: `${((tot.idle / tot.ownTurns) * 100).toFixed(1)}%`,
  cartePerTurno: +(tot.played / tot.ownTurns).toFixed(2),
  vinceChiInizia: `${((tot.firstWins / Math.max(1, tot.decided)) * 100).toFixed(1)}%`,
  pareggi: tot.draws,
  fuoriFascia: rows.filter((r) => r.win > 55 || r.win < 45).map((r) => `${r.id} ${r.win.toFixed(1)}`),
}));
