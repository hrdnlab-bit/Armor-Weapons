/**
 * campaign/engine.js — Regole della campagna della mappa (pure: stato in ingresso, stato nuovo in uscita).
 *
 * Nessuna funzione modifica lo stato che riceve. Niente React, niente rete: la pagina (pages/Mappa.jsx)
 * e lo store (campaign/store.js) chiamano queste funzioni e salvano il risultato.
 * Tutti i numeri sono in campaign/config.js.
 *
 * Stato:
 *   {
 *     version, faction: 'cavalieri'|'non_morti', cycle: 0 (1+ = campagna leggendaria),
 *     owned: { [id]: true }, garrison: { [id]: punti rimasti },
 *     res: { stendardi, ferro, reliquie },       // l'oro va nel profilo: qui solo il totale guadagnato
 *     forts: { [territoryId]: 'torre'|'forgia'|'cappella'|'mercato' },
 *     activeForts: [fortId…],                     // scelte per la prossima battaglia (max 3)
 *     day: 'AAAA-MM-GG' ultimo giorno contato, chestDay: giorno dell'ultima cassa aperta,
 *     tutorial: 0…5 (5 = finito), freeAttack: true finché non si usa il primo attacco gratis,
 *     battle: null | { territoryId, nonce, cost, difficulty, rule, boss, startedAt },
 *     diary: [{ at, kind, id?, … }], stats: { wins, losses, conquered, oro }
 *   }
 */
import DATA from './data/territories.json';
import * as C from './config';

const clone = (o) => JSON.parse(JSON.stringify(o));

/* ═══════ Territori ═══════ */
export const TERRITORIES = DATA.territories;
export const BY_ID = new Map(TERRITORIES.map((t) => [t.id, t]));
export const MAP_DATA = DATA;
export const territory = (id) => BY_ID.get(id);

/** Capitale di una fazione */
export const capitalOf = (faction) => TERRITORIES.find((t) => t.type === 'capital' && t.faction === faction);

/** Distanza (in territori) di ogni territorio dalla capitale della fazione */
export function distancesFrom(faction) {
  const start = capitalOf(faction).id;
  const dist = { [start]: 0 };
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    for (const n of BY_ID.get(id).neighbors) {
      if (dist[n] === undefined) { dist[n] = dist[id] + 1; queue.push(n); }
    }
  }
  return dist;
}
const DIST_CACHE = {};
const distOf = (faction, id) => (DIST_CACHE[faction] ??= distancesFrom(faction))[id] ?? 99;

/* ═══════ Date ═══════ */
/** Giorno locale 'AAAA-MM-GG' */
export function dayKey(now = new Date()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysBetween(a, b) {
  if (!a || !b) return 0;
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function log(s, entry, now) {
  s.diary.unshift({ at: new Date(now).toISOString(), ...entry });
  if (s.diary.length > C.DIARY_MAX) s.diary.length = C.DIARY_MAX;
}

/* ═══════ Nuova campagna ═══════ */
export function createCampaign({ faction, now = new Date(), cycle = 0, keep = null } = {}) {
  if (!C.FACTION_IDS.includes(faction)) throw new Error(`fazione non valida: ${faction}`);
  const home = capitalOf(faction).id;
  const garrison = {};
  for (const t of TERRITORIES) if (t.id !== home) garrison[t.id] = C.TERRITORY_TYPES[t.type].garrison;
  const s = {
    version: C.STORAGE_VERSION, faction, cycle,
    owned: { [home]: true }, garrison,
    res: keep?.res ? clone(keep.res) : { stendardi: C.BANNERS.start, ferro: 0, reliquie: 0 },
    forts: {}, activeForts: [],
    day: dayKey(now), chestDay: null,
    tutorial: keep ? C.TUTORIAL_STEPS : 0,
    freeAttack: !keep && C.FIRST_ATTACK_FREE,
    battle: null,
    diary: [],
    stats: keep?.stats ? clone(keep.stats) : { wins: 0, losses: 0, conquered: 0, oro: 0 },
  };
  log(s, { kind: cycle > 0 ? 'legendary' : 'start', id: home }, now);
  return s;
}

/* ═══════ Chi si può attaccare ═══════ */
export const isOwned = (s, id) => !!s.owned[id];

/** Territori non tuoi che confinano con almeno uno tuo */
export function attackable(s) {
  const out = new Set();
  for (const id of Object.keys(s.owned)) {
    for (const n of BY_ID.get(id).neighbors) if (!s.owned[n]) out.add(n);
  }
  return [...out].sort();
}

export const costOf = (s, id) => (s.freeAttack ? 0 : C.TERRITORY_TYPES[territory(id).type].cost);

/** Livello dell'IA: base del tipo, +1 ogni DISTANCE_PER_STEP dalla capitale, +1 in leggendaria */
export function difficultyFor(s, id) {
  const t = territory(id);
  if (s.freeAttack) return 'facile';
  const steps = C.DIFFICULTY_STEPS;
  let i = steps.indexOf(C.TERRITORY_TYPES[t.type].difficulty);
  i += Math.floor(distOf(s.faction, id) / C.DISTANCE_PER_STEP);
  if (s.cycle > 0) i += C.LEGENDARY.difficultyStep;
  return steps[Math.min(steps.length - 1, Math.max(0, i))];
}

/** Il territorio consigliato: il più facile fra quelli attaccabili (tipo, guarnigione, distanza) */
export function recommended(s) {
  const order = { village: 0, contested: 1, fortress: 2, capital: 3 };
  const list = attackable(s);
  list.sort((a, b) => {
    const ta = territory(a); const tb = territory(b);
    return order[ta.type] - order[tb.type]
      || s.garrison[a] - s.garrison[b]
      || distOf(s.faction, a) - distOf(s.faction, b)
      || a.localeCompare(b);
  });
  return list[0] ?? null;
}

/** È l'ultima battaglia della capitale nemica? (c'è il boss) */
export const isCapitalFinal = (s, id) => territory(id).type === 'capital' && s.garrison[id] === 1;

/** Moltiplicatore delle ricompense (campagna leggendaria +50%) */
const mult = (s) => (s.cycle > 0 ? C.LEGENDARY.rewardMult : 1);
function scaled(reward, k) {
  const out = {};
  for (const [key, v] of Object.entries(reward)) out[key] = typeof v === 'number' ? Math.round(v * k) : clone(v);
  return out;
}
/** Ricompensa della conquista di un territorio */
export const rewardOf = (s, id) => scaled(C.TERRITORY_TYPES[territory(id).type].reward, mult(s));

/**
 * Perché non si può attaccare `id` (null = si può).
 * 'owned' | 'not-adjacent' | 'banners' | 'busy' | 'unknown'
 */
export function attackBlockReason(s, id) {
  if (!BY_ID.has(id)) return 'unknown';
  if (s.owned[id]) return 'owned';
  if (s.battle) return 'busy';
  if (!attackable(s).includes(id)) return 'not-adjacent';
  if (s.res.stendardi < costOf(s, id)) return 'banners';
  return null;
}

/* ═══════ Battaglia ═══════ */
/**
 * Avvia l'attacco: paga gli Stendardi e prepara la battaglia (le fortificazioni scelte valgono per questa).
 * @returns {{ ok, state, reason?, battle? }}
 */
export function startAttack(s, id, { now = new Date(), nonce } = {}) {
  const reason = attackBlockReason(s, id);
  if (reason) return { ok: false, state: s, reason };
  const n = clone(s);
  const cost = costOf(s, id);
  const t = territory(id);
  n.res.stendardi -= cost;
  const boss = t.rule === 'cattedrale' || isCapitalFinal(s, id);
  n.battle = {
    territoryId: id, nonce: nonce ?? `b-${Date.now().toString(36)}`, cost, free: s.freeAttack,
    difficulty: difficultyFor(s, id), rule: t.rule, boss,
    forts: [...s.activeForts], startedAt: new Date(now).toISOString(),
  };
  n.freeAttack = false;
  log(n, { kind: 'attack', id, cost }, now);
  return { ok: true, state: n, battle: n.battle };
}

/** Annulla l'attacco prima di giocarlo (torna alla mappa dal briefing dopo aver pagato): restituisce gli Stendardi */
export function cancelAttack(s) {
  if (!s.battle) return s;
  const n = clone(s);
  n.res.stendardi = Math.min(C.BANNERS.max + n.battle.cost, n.res.stendardi + n.battle.cost);
  if (n.battle.free) n.freeAttack = true;
  n.diary = n.diary.filter((d, i) => !(i === 0 && d.kind === 'attack'));
  n.battle = null;
  return n;
}

/**
 * Esito della battaglia in corso.
 * Vittoria: −1 guarnigione; a 0 il territorio è tuo e arriva la ricompensa.
 * Sconfitta (o abbandono, o pareggio): lo Stendardo è perso, la guarnigione resta indebolita com'era.
 * @returns {{ state, result: { won, conquered, territoryId, garrisonBefore, garrisonAfter, rewards, lost } }}
 */
export function resolveBattle(s, outcome, { now = new Date() } = {}) {
  if (!s.battle) return { state: s, result: null };
  const n = clone(s);
  const id = n.battle.territoryId;
  const t = territory(id);
  const before = n.garrison[id] ?? 0;
  const won = outcome === 'win';
  let conquered = false;
  let rewards = {};
  if (won) {
    n.garrison[id] = Math.max(0, before - 1);
    n.stats.wins += 1;
    if (n.garrison[id] === 0) {
      conquered = true;
      n.owned[id] = true;
      delete n.garrison[id];
      n.stats.conquered += 1;
      rewards = rewardOf(s, id);
      log(n, { kind: 'conquer', id, rewards }, now);
    } else {
      rewards = scaled(C.GARRISON_HIT_REWARD, mult(s));
      log(n, { kind: 'hit', id, left: n.garrison[id], rewards }, now);
    }
    applyRewards(n, rewards);
  } else {
    n.stats.losses += 1;
    /* il primo attacco gratis resta gratis finché non si vince: il tutorial non deve punire */
    if (n.battle.free) n.freeAttack = true;
    log(n, { kind: 'loss', id, cost: n.battle.cost, left: before }, now);
  }
  n.battle = null;
  if (conquered && isComplete(n)) log(n, { kind: 'complete' }, now);
  return {
    state: n,
    result: {
      won, conquered, territoryId: id, type: t.type,
      garrisonBefore: before, garrisonAfter: won ? Math.max(0, before - 1) : before,
      rewards, lost: won ? 0 : s.battle.cost,
    },
  };
}

/** Somma le ricompense numeriche alle risorse (l'oro resta da accreditare al profilo) */
function applyRewards(n, r) {
  if (r.stendardi) n.res.stendardi = Math.min(C.BANNERS.max, n.res.stendardi + r.stendardi);
  if (r.ferro) n.res.ferro += r.ferro;
  if (r.reliquie) n.res.reliquie += r.reliquie;
  if (r.oro) n.stats.oro += r.oro;
}

/* ═══════ Giorni: produzione e cassa ═══════ */
/** Produzione di un giorno dei territori posseduti */
export function dailyProduction(s) {
  let ferro = 0;
  let oro = 0;
  for (const id of Object.keys(s.owned)) {
    const p = C.TERRITORY_TYPES[territory(id).type].production;
    ferro += p.ferro;
    oro += p.oro;
    if (s.forts[id] === 'mercato') oro += C.FORTIFICATIONS.mercato.goldPerDay;
  }
  return { ferro, oro };
}

/**
 * Passa ai giorni nuovi: per ogni giorno trascorso (massimo 7, per non accumulare all'infinito)
 * i territori producono Ferro e Oro.
 * @returns {{ state, produced: { ferro, oro, days } }}
 */
export function dailyTick(s, now = new Date()) {
  const today = dayKey(now);
  const days = Math.min(7, Math.max(0, daysBetween(s.day, today)));
  if (!days) return { state: s, produced: { ferro: 0, oro: 0, days: 0 } };
  const n = clone(s);
  const p = dailyProduction(s);
  const produced = { ferro: p.ferro * days, oro: p.oro * days, days };
  n.res.ferro += produced.ferro;
  n.stats.oro += produced.oro;
  n.day = today;
  if (produced.ferro || produced.oro) log(n, { kind: 'production', ...produced }, now);
  return { state: n, produced };
}

/** La cassa di Stendardi del giorno è da aprire? (aspetta se sei al tetto) */
export const chestReady = (s, now = new Date()) => s.chestDay !== dayKey(now);
export const chestBlocked = (s) => s.res.stendardi >= C.BANNERS.max;

/** Apre la cassa del giorno: +3 Stendardi fino al tetto di 10 */
export function openChest(s, now = new Date()) {
  if (!chestReady(s, now)) return { ok: false, state: s, reason: 'opened' };
  if (chestBlocked(s)) return { ok: false, state: s, reason: 'full' };
  const n = clone(s);
  const gained = Math.min(C.BANNERS.dailyChest, C.BANNERS.max - n.res.stendardi);
  n.res.stendardi += gained;
  n.chestDay = dayKey(now);
  log(n, { kind: 'chest', gained }, now);
  return { ok: true, state: n, gained };
}

/** +1 Stendardo per una vittoria in partita normale (fuori dalla mappa) */
export function addNormalWin(s, now = new Date()) {
  if (s.res.stendardi >= C.BANNERS.max) return { state: s, gained: 0 };
  const n = clone(s);
  const gained = Math.min(C.BANNERS.perNormalWin, C.BANNERS.max - n.res.stendardi);
  n.res.stendardi += gained;
  log(n, { kind: 'normalWin', gained }, now);
  return { state: n, gained };
}

/* ═══════ Fortificazioni ═══════ */
export function fortifyBlockReason(s, id, fortId) {
  if (!C.FORTIFICATIONS[fortId]) return 'unknown';
  if (!s.owned[id]) return 'not-owned';
  if (s.forts[id]) return 'built';
  if (s.res.ferro < C.FORTIFICATIONS[fortId].cost) return 'iron';
  return null;
}
export function fortify(s, id, fortId, now = new Date()) {
  const reason = fortifyBlockReason(s, id, fortId);
  if (reason) return { ok: false, state: s, reason };
  const n = clone(s);
  n.res.ferro -= C.FORTIFICATIONS[fortId].cost;
  n.forts[id] = fortId;
  log(n, { kind: 'fortify', id, fort: fortId }, now);
  return { ok: true, state: n };
}
/** Tipi di fortificazione costruiti (almeno una volta) */
export const builtFortTypes = (s) => [...new Set(Object.values(s.forts))].filter((f) => f !== 'mercato');

/** Sceglie le fortificazioni attive (max 3, solo costruite; il Mercato non serve in battaglia) */
export function setActiveForts(s, list) {
  const ok = builtFortTypes(s);
  const n = clone(s);
  n.activeForts = [...new Set(list)].filter((f) => ok.includes(f)).slice(0, C.MAX_ACTIVE_FORTIFICATIONS);
  return n;
}

/* ═══════ Reliquie ═══════ */
export const relicCost = (rarity) => C.RELIC_COST[rarity] ?? Infinity;
export function spendRelics(s, rarity, now = new Date(), cardId = null) {
  const cost = relicCost(rarity);
  if (s.res.reliquie < cost) return { ok: false, state: s, reason: 'relics' };
  const n = clone(s);
  n.res.reliquie -= cost;
  log(n, { kind: 'craft', rarity, card: cardId }, now);
  return { ok: true, state: n };
}

/* ═══════ Fine campagna ═══════ */
export const isComplete = (s) => TERRITORIES.every((t) => s.owned[t.id]);
export const ownedCount = (s) => Object.keys(s.owned).length;

/** Campagna leggendaria: si ricomincia con IA più forte e premi +50%, tenendo risorse e statistiche */
export function startLegendary(s, now = new Date()) {
  return createCampaign({ faction: s.faction, now, cycle: s.cycle + 1, keep: s });
}

/* ═══════ Tutorial ═══════ */
export const advanceTutorial = (s) => ({ ...s, tutorial: Math.min(C.TUTORIAL_STEPS, s.tutorial + 1) });
export const skipTutorial = (s) => ({ ...s, tutorial: C.TUTORIAL_STEPS });

/* ═══════ Salvataggio ═══════ */
/** Stato caricato valido? (versione e campi principali) */
export function isValidState(s) {
  return !!s && s.version === C.STORAGE_VERSION && C.FACTION_IDS.includes(s.faction)
    && s.owned && s.garrison && s.res && Array.isArray(s.diary);
}
