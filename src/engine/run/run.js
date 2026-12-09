/**
 * engine/run/run.js — Logica della run roguelike (pura, serializzabile, deterministica).
 *
 * Lo stato della run è un oggetto JSON semplice (si salva così com'è in localStorage).
 * Ogni azione: (run, ...args) → { run, ok, reason?, ...extra } senza modificare l'ingresso.
 * La casualità usa un generatore con seme salvato nella run (run.rngState):
 * stessa run + stesse scelte = stesso risultato, anche dopo un refresh.
 *
 * Regole: docs/REGOLE.md §14.
 */
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { cardFromCatalog, makeKnight, shuffle } from '../data/cards';
import { RUN_CONFIG, RARITY_WEIGHTS } from './config';
import { EVENTS } from './events';
import { t } from '../../i18n';

const clone = (o) => JSON.parse(JSON.stringify(o));
const fail = (run, reason) => ({ run, ok: false, reason });

/* ═══════ Generatore casuale con stato salvabile (mulberry32) ═══════ */
export function makeRng(state) {
  let a = state >>> 0;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.getState = () => a;
  return rng;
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

const randInt = (rng, n) => Math.floor(rng() * n);
const pick = (rng, arr) => arr[randInt(rng, arr.length)];
const between = (rng, [lo, hi]) => lo + randInt(rng, hi - lo + 1);
const uid = (rng, p) => p + Math.floor(rng() * 36 ** 8).toString(36).padStart(8, '0');

function weighted(rng, weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [k, w] of entries) {
    roll -= w;
    if (roll < 0) return k;
  }
  return entries[entries.length - 1][0];
}

/* ═══════ Catalogo ═══════ */
const BY_ID = new Map(CARD_CATALOG.map((c) => [c.catalogId, c]));
export const catalogCard = (id) => BY_ID.get(id) ?? null;
const rarityOf = (id) => catalogCard(id)?.rarity?.id ?? 'comune';
const EQUIPMENT_TYPES = ['weapon', 'shield', 'item', 'terrain'];
const TYPE_MIX = { weapon: 35, shield: 30, item: 22, terrain: 13 };

/** Carta casuale del catalogo di un tipo, con la rarità pesata sul livello `tier` */
function randomCatalogCard(rng, type, tier, exclude = []) {
  const pool = CARD_CATALOG.filter((c) => c.type === type && !exclude.includes(c.catalogId));
  const weights = { ...RARITY_WEIGHTS[Math.max(0, Math.min(RARITY_WEIGHTS.length - 1, tier))] };
  for (const r of Object.keys(weights)) if (!pool.some((c) => c.rarity.id === r)) weights[r] = 0;
  const rarity = weighted(rng, weights);
  return pick(rng, pool.filter((c) => c.rarity.id === rarity)).catalogId;
}

const randomEquipmentId = (rng, tier, exclude) =>
  randomCatalogCard(rng, weighted(rng, TYPE_MIX), tier, exclude);

/* ═══════ Cavalieri della run ═══════ */
function runKnight(rng, catalogId) {
  const c = catalogCard(catalogId);
  return {
    uid: uid(rng, 'k_'), catalogId, name: c.name,
    baseAtk: c.baseAtk, baseDef: c.baseDef, basePa: c.basePa,
    def: c.baseDef, alive: true,
  };
}

export const aliveKnights = (run) => run.knights.filter((k) => k.alive);

/** Danno fuori battaglia (eventi): non uccide, DEF minima 1 */
function hurt(k, n) { k.def = Math.max(1, k.def - n); }
function heal(k, n) { k.def = Math.min(k.baseDef, k.def + n); }

/* ═══════ Mappa ═══════ */
function generateAct(rng, act) {
  const { rowsPerAct: R, cols: C, nodeWeights } = RUN_CONFIG;
  const nodes = {};
  const rows = [];
  const id = (r, c) => `a${act}r${r}c${c}`;
  const bossId = `a${act}boss`;

  for (let r = 0; r < R; r++) {
    rows.push([]);
    for (let c = 0; c < C; c++) {
      let type;
      if (r === 0) type = 'battle';
      else if (r === R - 1) type = 'camp';
      else type = weighted(rng, r >= 2 ? nodeWeights : { ...nodeWeights, elite: 0 });
      nodes[id(r, c)] = { id: id(r, c), act, row: r, col: c, type, next: [] };
      rows[r].push(id(r, c));
    }
  }
  /* Almeno un Mercante e un'Élite per atto */
  const middle = Object.values(nodes).filter((n) => n.row >= 2 && n.row <= R - 2);
  for (const t of ['shop', 'elite']) {
    if (!middle.some((n) => n.type === t)) {
      const candidates = middle.filter((n) => n.type === 'battle' || n.type === 'event');
      pick(rng, candidates.length ? candidates : middle).type = t;
    }
  }
  /* Collegamenti: sempre in verticale, a volte anche in diagonale */
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const n = nodes[id(r, c)];
      if (r === R - 1) { n.next = [bossId]; continue; }
      n.next.push(id(r + 1, c));
      if (rng() < 0.55) {
        const nc = c + (rng() < 0.5 ? -1 : 1);
        if (nc >= 0 && nc < C) n.next.push(id(r + 1, nc));
      }
    }
  }
  nodes[bossId] = { id: bossId, act, row: R, col: Math.floor(C / 2), type: 'boss', next: [] };
  return { act, rows, bossId, nodes };
}

function generateMap(rng) {
  const map = { acts: [], nodes: {} };
  for (let a = 1; a <= RUN_CONFIG.acts; a++) {
    const { act, rows, bossId, nodes } = generateAct(rng, a);
    map.acts.push({ act, rows, bossId });
    Object.assign(map.nodes, nodes);
  }
  return map;
}

/** Nodi raggiungibili adesso */
export function availableNodes(run) {
  if (run.status !== 'active' || run.screen !== 'map') return [];
  if (!run.position) return run.map.acts[run.act - 1].rows[0];
  return run.map.nodes[run.position]?.next ?? [];
}

/* ═══════ Nemici (sempre 5 Cavalieri: la difficoltà viene da mazzo e carte) ═══════ */
const ENEMY_NAMES = t('run.enemies');   // { battle: [...], elite: [...], boss: [...] } nella lingua attuale

export function enemyTier(act, kind) {
  return act - 1 + (kind === 'elite' ? 1 : 0) + (kind === 'boss' ? 2 : 0);
}

export function makeEnemy(rng, act, kind) {
  const tier = enemyTier(act, kind);
  const knights = Array.from({ length: RUN_CONFIG.knights }, () => randomCatalogCard(rng, 'knight', tier));
  const { base, perAct, elite, boss } = RUN_CONFIG.enemyRack;
  const size = base + perAct * (act - 1) + (kind === 'elite' ? elite : 0) + (kind === 'boss' ? boss : 0);
  const cards = Array.from({ length: size }, () => randomEquipmentId(rng, tier));
  const name = kind === 'boss' ? ENEMY_NAMES.boss[act - 1] ?? pick(rng, ENEMY_NAMES.boss) : pick(rng, ENEMY_NAMES[kind]);
  return { name, kind, act, tier, knights, cards };
}

/* ═══════ Creazione della run ═══════ */
/**
 * @param {{ knights: string[], cards: string[], seed?: number, deckName?: string }} opts
 *   knights: 5 catalogId di Cavalieri; cards: 20 catalogId di carte (non Cavalieri)
 */
export function createRun({ knights, cards, seed, deckName = '' } = {}) {
  if (!Array.isArray(knights) || knights.length !== RUN_CONFIG.knights) return fail(null, 'knights-count');
  if (knights.some((id) => catalogCard(id)?.type !== 'knight')) return fail(null, 'invalid-knight');
  if (!Array.isArray(cards) || cards.length !== RUN_CONFIG.startingCards) return fail(null, 'cards-count');
  if (cards.some((id) => !EQUIPMENT_TYPES.includes(catalogCard(id)?.type))) return fail(null, 'invalid-card');

  const s = (seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
  const rng = makeRng(s);
  const run = {
    version: RUN_CONFIG.version,
    id: uid(rng, 'run_'),
    seed: s,
    deckName,
    status: 'active',             // 'active' | 'won' | 'lost'
    screen: 'map',                // 'map' | 'battle' | 'reward' | 'event' | 'shop' | 'forge' | 'camp' | 'end'
    act: 1,
    position: null,               // nodo corrente (null = inizio atto)
    visited: [],
    map: generateMap(rng),
    knights: knights.map((id) => runKnight(rng, id)),
    rack: cards.map((id) => ({ uid: uid(rng, 'c_'), catalogId: id, upgrades: 0 })),
    gold: RUN_CONFIG.startGold,
    pending: null,
    obtained: [],                 // carte ottenute durante la run (per la collezione, se abilitato)
    stats: { battles: 0, elites: 0, bosses: 0, knightsLost: 0 },
    log: [t('run.log.start')],
  };
  run.rngState = rng.getState();
  return { run, ok: true };
}

/** Scelta automatica di N carte da un mazzo: prima le più rare, max 3 terreni */
export function autoSelectCards(cardIds, n = RUN_CONFIG.startingCards) {
  const order = { leggendaria: 0, epica: 1, rara: 2, comune: 3 };
  const sorted = cardIds
    .map((id, i) => ({ id, i }))
    .filter(({ id }) => EQUIPMENT_TYPES.includes(catalogCard(id)?.type))
    .sort((a, b) => order[rarityOf(a.id)] - order[rarityOf(b.id)] || a.i - b.i);
  const out = [];
  const skipped = [];
  let terrains = 0;
  for (const { id } of sorted) {
    if (out.length >= n) break;
    if (catalogCard(id).type === 'terrain' && terrains >= 3) { skipped.push(id); continue; }
    if (catalogCard(id).type === 'terrain') terrains++;
    out.push(id);
  }
  /* Se mancano carte, si usano anche i terreni scartati */
  while (out.length < n && skipped.length) out.push(skipped.shift());
  return out;
}

/** Selezione iniziale casuale (per chi non ha ancora un mazzo salvato) */
export function starterSelection(seed = Math.floor(Math.random() * 2 ** 32)) {
  const rng = makeRng(seed);
  const knights = Array.from({ length: RUN_CONFIG.knights }, () => randomCatalogCard(rng, 'knight', 0));
  const cards = Array.from({ length: RUN_CONFIG.startingCards }, () => randomEquipmentId(rng, 0));
  return { knights, cards };
}

/* ═══════ Movimento sulla mappa ═══════ */
export function chooseNode(run, nodeId) {
  if (run.status !== 'active') return fail(run, 'run-over');
  if (run.screen !== 'map') return fail(run, 'not-on-map');
  if (!availableNodes(run).includes(nodeId)) return fail(run, 'unreachable');

  return withRun(run, (r, rng) => {
    const node = r.map.nodes[nodeId];
    r.position = nodeId;
    r.visited.push(nodeId);
    switch (node.type) {
      case 'battle': case 'elite': case 'boss':
        r.screen = 'battle';
        r.pending = { nodeId, enemy: makeEnemy(rng, r.act, node.type) };
        r.log.push(t('run.log.actEnemy', { act: r.act, name: r.pending.enemy.name }));
        break;
      case 'event': {
        const ev = pick(rng, EVENTS);
        r.screen = 'event';
        r.pending = { nodeId, eventId: ev.id };
        break;
      }
      case 'shop': {
        const tier = r.act - 1;
        const offers = [];
        for (let i = 0; i < RUN_CONFIG.shopOffers; i++) {
          const id = randomEquipmentId(rng, tier + 1, offers.map((o) => o.catalogId));
          offers.push({ catalogId: id, price: RUN_CONFIG.prices[rarityOf(id)], sold: false });
        }
        r.screen = 'shop';
        r.pending = { nodeId, offers, removed: false };
        break;
      }
      case 'forge': r.screen = 'forge'; r.pending = { nodeId }; break;
      case 'camp': r.screen = 'camp'; r.pending = { nodeId }; break;
      default: return { ok: false, reason: 'bad-node' };
    }
    return { node };
  });
}

/** Torna alla mappa (lascia mercante, forgia, ecc.) */
export function leaveNode(run) {
  if (!['shop', 'forge', 'camp', 'event'].includes(run.screen)) return fail(run, 'cannot-leave');
  const r = clone(run);
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/* ═══════ Battaglia ═══════ */
/** Carta di gioco da una carta della Rastrelliera (con i miglioramenti della forgia) */
export function gameCardFromRack(rc) {
  const card = cardFromCatalog(rc.catalogId);
  if (!card) return null;
  card.id = rc.uid;
  const up = rc.upgrades ?? 0;
  if (up > 0) {
    if (card.type === 'arma' || card.type === 'scudo') card.bonus += up;
    if (card.type === 'oggetto') card.cu = Math.max(0, card.cu - up);
    card.name = `${card.name} ${'+'.repeat(up)}`;
  }
  return card;
}

/**
 * Mazzi per il motore di battaglia: { p1, p2 } con { knights, equipment }.
 * I Cavalieri del giocatore entrano con la DEF attuale (i danni restano tra le battaglie).
 */
export function buildBattleSides(run, rng = Math.random) {
  if (run.screen !== 'battle' || !run.pending?.enemy) return null;
  const toGameKnight = (k) => {
    const g = makeKnight({ name: k.name, atk: k.baseAtk, def: k.baseDef, pa: k.basePa }, rng);
    return { ...g, id: k.uid, catalogId: k.catalogId, def: k.def };
  };
  /* Il motore pesca dalla fine dell'array: il primo Cavaliere della lista entra per primo */
  const p1Knights = aliveKnights(run).map(toGameKnight).reverse();
  const p1Equip = shuffle(run.rack.map(gameCardFromRack).filter(Boolean), rng);
  const { enemy } = run.pending;
  const p2Knights = enemy.knights.map((id) => cardFromCatalog(id, rng));
  const p2Equip = shuffle(enemy.cards.map((id) => cardFromCatalog(id, rng)).filter(Boolean), rng);
  return { p1: { knights: p1Knights, equipment: p1Equip }, p2: { knights: p2Knights, equipment: p2Equip }, enemy };
}

/**
 * Applica il risultato di una battaglia finita.
 * `battle`: stato finale del motore ({ outcome, p1: { deck, activeCard, hiddenOriginalCard } }).
 * - Sconfitta o pareggio: tutti i Cavalieri sono caduti → run persa.
 * - Vittoria: i danni restano (DEF = min(DEF iniziale, DEF finale), minimo 1), i buff si azzerano,
 *   i Cavalieri caduti sono vite perse; si sceglie 1 carta su 3.
 */
export function resolveBattle(run, battle) {
  if (run.screen !== 'battle') return fail(run, 'no-battle');
  if (!battle?.outcome) return fail(run, 'battle-not-finished');

  return withRun(run, (r, rng) => {
    const { kind } = r.pending.enemy;
    const node = r.map.nodes[r.pending.nodeId];

    /* DEF finali dei Cavalieri sopravvissuti */
    const finalDef = new Map();
    for (const k of battle.p1?.deck ?? []) finalDef.set(k.id, k.def);
    const active = battle.p1?.activeCard;
    if (active) {
      const orig = battle.p1.hiddenOriginalCard;   // Riflesso attivo: conta il Cavaliere originale
      if (orig) finalDef.set(orig.id, Math.min(orig.def, active.def));
      else finalDef.set(active.id, active.def);
    }
    const lostNow = [];
    for (const k of r.knights) {
      if (!k.alive) continue;
      if (battle.outcome === 'win' && finalDef.has(k.uid)) {
        k.def = Math.max(1, Math.min(k.baseDef, k.def, finalDef.get(k.uid)));
      } else {
        k.alive = false;
        lostNow.push(k.name);
      }
    }
    r.stats.knightsLost += lostNow.length;
    if (lostNow.length) r.log.push(t('run.log.fallen', { names: lostNow.join(', ') }));

    if (battle.outcome !== 'win' || aliveKnights(r).length === 0) {
      r.status = 'lost';
      r.screen = 'end';
      r.pending = null;
      r.log.push(node.type === 'boss' ? t('run.log.lostBoss') : t('run.log.lostEnemy'));
      return { outcome: 'lost' };
    }

    r.stats.battles++;
    if (kind === 'elite') r.stats.elites++;
    if (kind === 'boss') r.stats.bosses++;
    const gold = between(rng, RUN_CONFIG.gold[kind]);
    r.gold += gold;

    if (kind === 'boss' && r.act >= RUN_CONFIG.acts) {
      r.status = 'won';
      r.screen = 'end';
      r.pending = null;
      r.log.push(t('run.log.won'));
      return { outcome: 'won', gold };
    }

    const tier = enemyTier(r.act, kind);
    const options = [];
    for (let i = 0; i < 3; i++) options.push(randomEquipmentId(rng, tier, options));
    r.screen = 'reward';
    r.pending = { nodeId: node.id, kind, gold, options };
    r.log.push(t('run.log.victory', { gold }));
    return { outcome: 'win', gold };
  });
}

/** Ricompensa: prendi una delle 3 carte (indice) oppure salta (null) */
export function chooseReward(run, index) {
  if (run.screen !== 'reward') return fail(run, 'no-reward');
  const id = index == null ? null : run.pending.options[index];
  if (index != null && !id) return fail(run, 'bad-index');
  if (id && run.rack.length >= RUN_CONFIG.maxRack) return fail(run, 'rack-full');

  return withRun(run, (r, rng) => {
    if (id) {
      r.rack.push({ uid: uid(rng, 'c_'), catalogId: id, upgrades: 0 });
      r.obtained.push(id);
      r.log.push(t('run.log.newCard', { name: catalogCard(id).name }));
    }
    const wasBoss = r.pending.kind === 'boss';
    r.pending = null;
    r.screen = 'map';
    if (wasBoss) {
      r.act++;
      r.position = null;
      r.log.push(t('run.log.newAct', { act: r.act }));
    }
  });
}

/* ═══════ Evento ═══════ */
export const currentEvent = (run) =>
  run.screen === 'event' ? EVENTS.find((e) => e.id === run.pending?.eventId) ?? null : null;

export function chooseEventOption(run, index) {
  const ev = currentEvent(run);
  if (!ev) return fail(run, 'no-event');
  const opt = ev.options[index];
  if (!opt) return fail(run, 'bad-index');
  if (opt.can && !opt.can(run)) return fail(run, 'not-allowed');

  return withRun(run, (r, rng) => {
    const helpers = {
      rng, hurt, heal, aliveKnights,
      addCard: (catalogId) => {
        if (r.rack.length >= RUN_CONFIG.maxRack) return false;
        r.rack.push({ uid: uid(rng, 'c_'), catalogId, upgrades: 0 });
        r.obtained.push(catalogId);
        return true;
      },
      randomCard: (tier, type) => (type ? randomCatalogCard(rng, type, tier) : randomEquipmentId(rng, tier)),
      catalogCard,
      canUpgrade,
    };
    const message = opt.apply(r, helpers) ?? '';
    r.log.push(t('run.log.event', { title: ev.title, msg: message || opt.label }));
    r.screen = 'map';
    r.pending = null;
    return { message };
  });
}

/* ═══════ Mercante ═══════ */
export function buyOffer(run, index) {
  if (run.screen !== 'shop') return fail(run, 'not-in-shop');
  const offer = run.pending.offers[index];
  if (!offer || offer.sold) return fail(run, 'bad-index');
  if (run.gold < offer.price) return fail(run, 'no-gold');
  if (run.rack.length >= RUN_CONFIG.maxRack) return fail(run, 'rack-full');
  return withRun(run, (r, rng) => {
    const o = r.pending.offers[index];
    o.sold = true;
    r.gold -= o.price;
    r.rack.push({ uid: uid(rng, 'c_'), catalogId: o.catalogId, upgrades: 0 });
    r.obtained.push(o.catalogId);
    r.log.push(t('run.log.bought', { name: catalogCard(o.catalogId).name }));
  });
}

export function removeCard(run, rackUid) {
  if (run.screen !== 'shop') return fail(run, 'not-in-shop');
  if (run.pending.removed) return fail(run, 'already-removed');
  if (run.gold < RUN_CONFIG.removeCost) return fail(run, 'no-gold');
  if (run.rack.length <= RUN_CONFIG.minRack) return fail(run, 'rack-too-small');
  const idx = run.rack.findIndex((c) => c.uid === rackUid);
  if (idx === -1) return fail(run, 'no-card');
  const r = clone(run);
  const [c] = r.rack.splice(idx, 1);
  r.gold -= RUN_CONFIG.removeCost;
  r.pending.removed = true;
  r.log.push(t('run.log.removed', { name: catalogCard(c.catalogId).name }));
  return { run: r, ok: true };
}

export function healAtShop(run, knightUid) {
  if (run.screen !== 'shop') return fail(run, 'not-in-shop');
  if (run.gold < RUN_CONFIG.healCost) return fail(run, 'no-gold');
  const k = run.knights.find((x) => x.uid === knightUid);
  if (!k || !k.alive) return fail(run, 'no-knight');
  if (k.def >= k.baseDef) return fail(run, 'full-health');
  const r = clone(run);
  const kk = r.knights.find((x) => x.uid === knightUid);
  heal(kk, RUN_CONFIG.healAmount);
  r.gold -= RUN_CONFIG.healCost;
  r.log.push(t('run.log.healed', { name: kk.name, def: kk.def }));
  return { run: r, ok: true };
}

/* ═══════ Forgia ═══════ */
export function canUpgrade(rc) {
  const type = catalogCard(rc.catalogId)?.type;
  if (type === 'weapon' || type === 'shield') return (rc.upgrades ?? 0) < RUN_CONFIG.maxUpgrades.gear;
  if (type === 'item') return (rc.upgrades ?? 0) < RUN_CONFIG.maxUpgrades.item && (catalogCard(rc.catalogId).cu ?? 0) > 0;
  return false;
}

export function upgradeCard(run, rackUid) {
  if (run.screen !== 'forge') return fail(run, 'not-in-forge');
  const rc = run.rack.find((c) => c.uid === rackUid);
  if (!rc) return fail(run, 'no-card');
  if (!canUpgrade(rc)) return fail(run, 'cannot-upgrade');
  const r = clone(run);
  const c = r.rack.find((x) => x.uid === rackUid);
  c.upgrades = (c.upgrades ?? 0) + 1;
  r.log.push(t('run.log.forged', { name: gameCardFromRack(c).name }));
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/* ═══════ Accampamento ═══════ */
/** Riposo: ogni Cavaliere vivo recupera metà della DEF base (fino al massimo) */
export function campRest(run) {
  if (run.screen !== 'camp') return fail(run, 'not-in-camp');
  const r = clone(run);
  for (const k of aliveKnights(r)) heal(k, Math.ceil(k.baseDef / 2));
  r.log.push(t('run.log.rest'));
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/** Addestramento: un Cavaliere guadagna +1 ATK base per il resto della run */
export function campTrain(run, knightUid) {
  if (run.screen !== 'camp') return fail(run, 'not-in-camp');
  const k = run.knights.find((x) => x.uid === knightUid);
  if (!k || !k.alive) return fail(run, 'no-knight');
  const r = clone(run);
  const kk = r.knights.find((x) => x.uid === knightUid);
  kk.baseAtk = Math.min(15, kk.baseAtk + 1);
  r.log.push(t('run.log.trained', { name: kk.name, atk: kk.baseAtk }));
  r.screen = 'map';
  r.pending = null;
  return { run: r, ok: true };
}

/* ═══════ Salvataggio ═══════ */
export const serializeRun = (run) => JSON.stringify(run);

export function deserializeRun(text) {
  try {
    const run = typeof text === 'string' ? JSON.parse(text) : text;
    if (!run || run.version !== RUN_CONFIG.version || !run.map?.nodes || !Array.isArray(run.knights)) return null;
    return run;
  } catch {
    return null;
  }
}

/** Carta casuale del catalogo (per altre modalità di gioco): tipo a caso se `type` manca */
export function randomCardId(rng, tier, type) {
  return type ? randomCatalogCard(rng, type, tier) : randomEquipmentId(rng, tier);
}
