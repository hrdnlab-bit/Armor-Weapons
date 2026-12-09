/**
 * fate/logic/fate.js — Run "al tavolo" (terza versione, /fate). Logica pura e serializzabile.
 *
 * Si appoggia alla run roguelike del motore (src/engine/run): stessi Cavalieri-vite, Rastrelliera,
 * nemici, ricompense, eventi, mercante, forgia, accampamento e risoluzione delle battaglie.
 * Cambia la mappa: ogni atto è una griglia di carte incontro coperte sul tavolo. La pedina si muove
 * tra carte adiacenti, ogni passo costa 1 cibo, e la carta su cui arriva si gira e apre l'incontro.
 * Nuovi incontri: prove di fortuna (carte esito mescolate), provviste.
 */
import {
  createRun, makeRng, makeEnemy, catalogCard, aliveKnights, randomCardId, resolveBattle,
  chooseReward, RUN_CONFIG, EVENTS, shuffle,
} from '../../engine';
import { TRIALS } from './trials';

export const FATE_CONFIG = {
  version: 1,
  cols: 5,
  rows: 5,
  holes: 5,               // carte mancanti nella griglia (percorsi più vari)
  startFood: 8,
  maxFood: 20,
  foodFound: [3, 5],      // provviste trovate
  starvationDamage: 1,    // senza cibo: ogni passo tutti i Cavalieri −1 DEF (minimo 1)
  shopFood: { amount: 3, price: 12 },
  tileWeights: { battle: 28, event: 14, fortune: 16, food: 10, shop: 6, forge: 6, camp: 8, elite: 8 },
};

export const TILE_INFO = {
  start: { label: 'Accampamento base', icon: '⛺' },
  battle: { label: 'Battaglia', icon: '⚔️' },
  elite: { label: 'Élite', icon: '💀' },
  boss: { label: 'Boss', icon: '👑' },
  event: { label: 'Incontro', icon: '📜' },
  fortune: { label: 'Prova di fortuna', icon: '🎲' },
  food: { label: 'Provviste', icon: '🍖' },
  shop: { label: 'Mercante', icon: '💰' },
  forge: { label: 'Forgia', icon: '🔨' },
  camp: { label: 'Bivacco', icon: '🔥' },
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const fail = (run, reason) => ({ run, ok: false, reason });
const randInt = (rng, n) => Math.floor(rng() * n);
const pick = (rng, arr) => arr[randInt(rng, arr.length)];

function weighted(rng, weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  let roll = rng() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) { roll -= w; if (roll < 0) return k; }
  return entries[entries.length - 1][0];
}

/** Esegue `fn(r, rng)` su una copia della run, salvando lo stato del generatore */
function withRun(run, fn) {
  const r = clone(run);
  const rng = makeRng(r.rngState);
  const res = fn(r, rng) ?? {};
  if (res.ok === false) return fail(run, res.reason);
  r.rngState = rng.getState();
  return { ...res, run: r, ok: true };
}

/* ═══════ Tabellone di un atto ═══════ */
const tileId = (act, r, c) => `f${act}r${r}c${c}`;

function neighbours(r, c, R, C) {
  return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => y >= 0 && y < R && x >= 0 && x < C);
}

/** Tutte le carte presenti raggiungibili dalla partenza? */
function connected(present, start, R, C) {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const [r, c] = stack.pop().split(',').map(Number);
    for (const [y, x] of neighbours(r, c, R, C)) {
      const k = `${y},${x}`;
      if (present.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); }
    }
  }
  return seen.size === present.size;
}

export function generateBoard(rng, act) {
  const { rows: R, cols: C, holes, tileWeights } = FATE_CONFIG;
  const start = `0,${Math.floor(C / 2)}`;
  const boss = `${R - 1},${Math.floor(C / 2)}`;
  const present = new Set();
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) present.add(`${r},${c}`);

  /* Buchi: si tolgono carte solo se il tabellone resta tutto collegato */
  let removed = 0;
  for (let tries = 0; removed < holes && tries < 200; tries++) {
    const k = `${randInt(rng, R)},${randInt(rng, C)}`;
    if (k === start || k === boss || !present.has(k)) continue;
    present.delete(k);
    if (connected(present, start, R, C)) removed++;
    else present.add(k);
  }

  const nodes = {};
  const tiles = [];
  for (const k of present) {
    const [r, c] = k.split(',').map(Number);
    let type;
    if (k === start) type = 'start';
    else if (k === boss) type = 'boss';
    else type = weighted(rng, r <= 1 ? { ...tileWeights, elite: 0 } : tileWeights);
    const id = tileId(act, r, c);
    nodes[id] = {
      id, act, row: r, col: c, type,
      next: neighbours(r, c, R, C).filter(([y, x]) => present.has(`${y},${x}`)).map(([y, x]) => tileId(act, y, x)),
      revealed: type === 'start', resolved: type === 'start',
    };
    tiles.push(id);
  }
  /* Almeno un Mercante, un'Élite e delle provviste per atto */
  const free = () => tiles.map((id) => nodes[id]).filter((n) => ['battle', 'event', 'fortune'].includes(n.type));
  for (const t of ['shop', 'elite', 'food']) {
    if (tiles.some((id) => nodes[id].type === t)) continue;
    const cands = free().filter((n) => t !== 'elite' || n.row >= 2);
    if (cands.length) pick(rng, cands).type = t;
  }
  const startId = tileId(act, ...start.split(',').map(Number));
  const bossId = tileId(act, ...boss.split(',').map(Number));
  return { meta: { act, rows: R, cols: C, startId, bossId, tiles }, nodes };
}

/* ═══════ Creazione ═══════ */
/** Come createRun del motore, ma con il tabellone a carte e il cibo */
export function createFateRun(opts) {
  const base = createRun(opts);
  if (!base.ok) return base;
  return withRun(base.run, (r, rng) => {
    r.mode = 'fate';
    r.fateVersion = FATE_CONFIG.version;
    r.food = FATE_CONFIG.startFood;
    r.map = { acts: [], nodes: {} };
    for (let a = 1; a <= RUN_CONFIG.acts; a++) {
      const { meta, nodes } = generateBoard(rng, a);
      r.map.acts.push(meta);
      Object.assign(r.map.nodes, nodes);
    }
    r.position = r.map.acts[0].startId;
    r.visited = [r.position];
    r.log = ['La compagnia si mette in cammino'];
  });
}

export const currentBoard = (run) => run.map.acts[run.act - 1];

/** Carte su cui la pedina può spostarsi adesso */
export function reachableTiles(run) {
  if (run.status !== 'active' || run.screen !== 'map') return [];
  return run.map.nodes[run.position]?.next ?? [];
}

/* ═══════ Aiuti per prove ed effetti ═══════ */
function helpers(r, rng) {
  const hurt = (k, n) => { k.def = Math.max(1, k.def - n); };
  return {
    rng,
    food: (n) => { r.food = Math.max(0, Math.min(FATE_CONFIG.maxFood, r.food + n)); },
    gold: (n) => { r.gold = Math.max(0, r.gold + n); },
    hurtFirst: (n) => { const k = aliveKnights(r)[0]; if (k) hurt(k, n); },
    hurtAll: (n) => aliveKnights(r).forEach((k) => hurt(k, n)),
    hurtHealthiest: (n) => { const k = [...aliveKnights(r)].sort((a, b) => b.def - a.def)[0]; if (k) hurt(k, n); },
    addRandomCard: (tierOffset = 0) => {
      if (r.rack.length >= RUN_CONFIG.maxRack) return null;
      const id = randomCardId(rng, r.act - 1 + tierOffset);
      r.rack.push({ uid: `c_${Math.floor(rng() * 36 ** 8).toString(36)}`, catalogId: id, upgrades: 0 });
      r.obtained.push(id);
      r.log.push(`Nuova carta: ${catalogCard(id).name}`);
      return id;
    },
  };
}

/* ═══════ Movimento ═══════ */
export function moveTo(run, id) {
  if (run.status !== 'active') return fail(run, 'run-over');
  if (run.screen !== 'map') return fail(run, 'not-on-map');
  if (!reachableTiles(run).includes(id)) return fail(run, 'unreachable');

  return withRun(run, (r, rng) => {
    /* Ogni passo costa 1 cibo; senza cibo la compagnia patisce la fame */
    let starving = false;
    if (r.food > 0) r.food--;
    else {
      starving = true;
      aliveKnights(r).forEach((k) => { k.def = Math.max(1, k.def - FATE_CONFIG.starvationDamage); });
      r.log.push(`Fame: tutti i Cavalieri −${FATE_CONFIG.starvationDamage} DEF`);
    }
    r.position = id;
    if (!r.visited.includes(id)) r.visited.push(id);
    const tile = r.map.nodes[id];
    if (tile.resolved) return { tile, encounter: false, starving };

    tile.revealed = true;
    switch (tile.type) {
      case 'battle': case 'elite': case 'boss':
        r.screen = 'battle';
        r.pending = { nodeId: id, enemy: makeEnemy(rng, r.act, tile.type) };
        r.log.push(`${TILE_INFO[tile.type].label}: ${r.pending.enemy.name}`);
        break;
      case 'event':
        tile.resolved = true;
        r.screen = 'event';
        r.pending = { nodeId: id, eventId: pick(rng, EVENTS).id };
        break;
      case 'fortune':
        tile.resolved = true;
        r.screen = 'fortune';
        r.pending = { nodeId: id, trialId: pick(rng, TRIALS).id, stage: 'offer' };
        break;
      case 'food': {
        tile.resolved = true;
        const [lo, hi] = FATE_CONFIG.foodFound;
        const n = lo + randInt(rng, hi - lo + 1);
        helpers(r, rng).food(n);
        r.screen = 'notice';
        r.pending = { nodeId: id, title: 'Provviste', text: `Un carro abbandonato ai bordi della strada: +${n} cibo.` };
        r.log.push(`Provviste: +${n} cibo`);
        break;
      }
      case 'shop': {
        tile.resolved = true;
        const offers = [];
        for (let i = 0; i < RUN_CONFIG.shopOffers; i++) {
          let cid;
          do { cid = randomCardId(rng, r.act); } while (offers.some((o) => o.catalogId === cid));
          offers.push({ catalogId: cid, price: RUN_CONFIG.prices[catalogCard(cid).rarity.id], sold: false });
        }
        r.screen = 'shop';
        r.pending = { nodeId: id, offers, removed: false, foodBought: 0 };
        break;
      }
      case 'forge': tile.resolved = true; r.screen = 'forge'; r.pending = { nodeId: id }; break;
      case 'camp': tile.resolved = true; r.screen = 'camp'; r.pending = { nodeId: id }; break;
      default: tile.resolved = true; break;
    }
    return { tile, encounter: true, starving };
  });
}

/** Chiude un avviso (es. provviste) */
export function closeNotice(run) {
  if (run.screen !== 'notice') return fail(run, 'no-notice');
  const r = clone(run);
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/* ═══════ Mercante: cibo ═══════ */
export function buyFood(run) {
  if (run.screen !== 'shop') return fail(run, 'not-in-shop');
  const { amount, price } = FATE_CONFIG.shopFood;
  if (run.gold < price) return fail(run, 'no-gold');
  if (run.food >= FATE_CONFIG.maxFood) return fail(run, 'food-full');
  const r = clone(run);
  r.gold -= price;
  r.food = Math.min(FATE_CONFIG.maxFood, r.food + amount);
  r.pending.foodBought = (r.pending.foodBought ?? 0) + 1;
  r.log.push(`Comprato cibo: +${amount}`);
  return { run: r, ok: true };
}

/* ═══════ Prove di fortuna ═══════ */
export const currentTrial = (run) =>
  run.screen === 'fortune' ? TRIALS.find((t) => t.id === run.pending?.trialId) ?? null : null;

const meets = (run, req) => !req || run.gold >= (req.gold ?? 0);
export const canAttempt = (run) => meets(run, currentTrial(run)?.requires);
export const canDecline = (run) => meets(run, currentTrial(run)?.decline.requires);

/** Accetta la prova: le carte esito vengono mescolate (coperte) */
export function trialAttempt(run) {
  const trial = currentTrial(run);
  if (!trial || run.pending.stage !== 'offer') return fail(run, 'no-trial');
  if (!canAttempt(run)) return fail(run, 'no-gold');
  return withRun(run, (r, rng) => {
    if (trial.pay?.gold) r.gold -= trial.pay.gold;
    r.pending.stage = 'pick';
    r.pending.cards = shuffle([...trial.deck], rng);
  });
}

/** Scegli una carta coperta: si applica l'esito */
export function trialPick(run, index) {
  const trial = currentTrial(run);
  if (!trial || run.pending.stage !== 'pick') return fail(run, 'no-trial');
  const outcome = run.pending.cards?.[index];
  if (!outcome) return fail(run, 'bad-index');
  return withRun(run, (r, rng) => {
    const o = trial.outcomes[outcome];
    o.apply(r, helpers(r, rng));
    r.pending.stage = 'result';
    r.pending.picked = index;
    r.pending.outcome = outcome;
    r.pending.text = o.text;
    r.log.push(`${trial.title}: ${o.text}`);
    return { outcome };
  });
}

/** Rinuncia alla prova */
export function trialDecline(run) {
  const trial = currentTrial(run);
  if (!trial || run.pending.stage !== 'offer') return fail(run, 'no-trial');
  if (!canDecline(run)) return fail(run, 'no-gold');
  return withRun(run, (r, rng) => {
    const msg = trial.decline.apply(r, helpers(r, rng)) ?? '';
    r.log.push(`${trial.title}: ${msg || trial.decline.label}`);
    r.screen = 'map';
    r.pending = null;
  });
}

export function trialContinue(run) {
  if (run.screen !== 'fortune' || run.pending?.stage !== 'result') return fail(run, 'no-result');
  const r = clone(run);
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/* ═══════ Battaglie e ricompense ═══════ */
/** Applica il risultato della battaglia (motore) e segna la carta come risolta in caso di vittoria */
export function fateResolveBattle(run, battle) {
  const res = resolveBattle(run, battle);
  if (!res.ok) return res;
  if (res.outcome !== 'lost') {
    const tile = res.run.map.nodes[run.pending.nodeId];
    if (tile) tile.resolved = true;
  }
  return res;
}

/** Ricompensa; dopo il boss si passa al tabellone dell'atto successivo, dalla partenza */
export function fateChooseReward(run, index) {
  const res = chooseReward(run, index);
  if (!res.ok) return res;
  const r = res.run;
  if (r.position === null && r.status === 'active') {
    r.position = currentBoard(r).startId;
    r.visited.push(r.position);
    r.food = Math.min(FATE_CONFIG.maxFood, r.food + 3);
    r.log.push('Nuovo atto: +3 cibo per il viaggio');
  }
  return res;
}

/* ═══════ Salvataggio ═══════ */
export function deserializeFate(text) {
  try {
    const data = typeof text === 'string' ? JSON.parse(text) : text;
    const run = data?.run;
    if (!run || run.mode !== 'fate' || run.fateVersion !== FATE_CONFIG.version || !run.map?.nodes) return null;
    return { run, battle: data.battle ?? null };
  } catch {
    return null;
  }
}
