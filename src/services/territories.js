/**
 * services/territories.js — Territori della mappa del regno (Task 5).
 *
 * I dati dei territori sono separati dall'immagine della mappa: la mappa disegna, questo
 * modulo dice di chi è ogni pezzo di terra.
 *
 * Forma dei dati (identica per il mock di oggi e per Supabase domani):
 *   {
 *     world:   { width, height },        // unità mondo = pixel della mappa a piena risoluzione
 *     hexSize: number,                   // raggio dell'esagono in unità mondo
 *     weekStart: 'YYYY-MM-DD',           // lunedì della settimana dei premi
 *     territories: [{
 *       id: 'T01',
 *       name: 'Ashvale',                 // nome proprio, uguale in IT e EN
 *       owner: 'cavalieri' | 'non_morti' | null,   // null = terra contesa, di nessuno
 *       reward: { gold, cards },         // premio settimanale alla fazione che la tiene
 *       cells: [{ q, r }],               // esagoni (coordinate assiali) che la compongono
 *     }]
 *   }
 *
 * Servizio:
 *   load()               → Promise dei dati
 *   subscribe(cb)        → cb(dati) a ogni cambiamento; restituisce la funzione per smettere
 *   source               → 'mock' oggi, 'supabase' quando ci sarà il backend
 *
 * Per il passaggio a Supabase: vedi supabase/territories.sql (non applicato).
 * Basterà un createSupabaseTerritoryService() con la stessa interfaccia: load() legge le due
 * tabelle, subscribe() usa i canali realtime sulla tabella territories.
 */
import { rectGrid, hexKey, hexToPixel, hexEdge, DIRS } from '../kingdom/hex';

export const FACTIONS = ['cavalieri', 'non_morti'];

/** Dimensioni del mondo: la mappa definitiva sarà 7680×4320 (16:9). */
export const WORLD = { width: 7680, height: 4320 };
export const HEX_SIZE = 150;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRE = ['Ash', 'Bram', 'Cor', 'Dun', 'Eld', 'Fen', 'Grim', 'Hal', 'Ire', 'Kael', 'Lor', 'Mor', 'Nor', 'Os', 'Rav', 'Sel', 'Thal', 'Vor', 'Wyn', 'Yr', 'Bel', 'Cal', 'Drav', 'Ul'];
const SUF = ['vale', 'hold', 'mark', 'fell', 'reach', 'wick', 'gard', 'ford', 'crest', 'moor', 'mere', 'thorn'];

function mondayOf(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = (d.getUTCDay() + 6) % 7; // 0 = lunedì
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

/**
 * Territori di prova, sempre uguali (seme fisso).
 * Cavalieri a ovest e sud-ovest, Non Morti a est e nord-est, terra contesa sulla diagonale:
 * la stessa disposizione chiesta nel prompt della mappa (docs/PROMPT-MAPPA.md).
 */
export function generateMockTerritories({ world = WORLD, hexSize = HEX_SIZE, seed = 7, cols = 8, rows = 6, now = new Date() } = {}) {
  const rng = mulberry32(seed);
  const cells = rectGrid(world.width, world.height, hexSize);

  // Semi su una griglia mossa a caso: territori di grandezza simile ma non regolari.
  const seeds = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      seeds.push({
        x: ((i + 0.5 + (rng() - 0.5) * 0.7) / cols) * world.width,
        y: ((j + 0.5 + (rng() - 0.5) * 0.7) / rows) * world.height,
        w: 0.85 + rng() * 0.3, // peso: territori un po' più grandi o più piccoli
      });
    }
  }

  const groups = seeds.map(() => []);
  for (const c of cells) {
    let best = 0;
    let bestD = Infinity;
    for (let s = 0; s < seeds.length; s++) {
      const dx = c.x - seeds[s].x;
      const dy = c.y - seeds[s].y;
      const d = Math.sqrt(dx * dx + dy * dy) / seeds[s].w;
      if (d < bestD) { bestD = d; best = s; }
    }
    groups[best].push({ q: c.q, r: c.r, x: c.x, y: c.y });
  }

  const used = new Set();
  const nameFor = () => {
    for (;;) {
      const n = PRE[Math.floor(rng() * PRE.length)] + SUF[Math.floor(rng() * SUF.length)];
      if (!used.has(n)) { used.add(n); return n; }
    }
  };

  const territories = groups
    .filter((g) => g.length > 0)
    .map((g, i) => {
      const cx = g.reduce((s, c) => s + c.x, 0) / g.length;
      const cy = g.reduce((s, c) => s + c.y, 0) / g.length;
      const tpos = 0.7 * (cx / world.width) + 0.3 * (1 - cy / world.height);
      const owner = tpos < 0.43 ? 'cavalieri' : tpos > 0.6 ? 'non_morti' : null;
      const gold = 60 + Math.round(rng() * 8) * 10 + (owner === null ? 60 : 0);
      const cards = owner === null ? 1 : rng() < 0.25 ? 1 : 0;
      return {
        id: `T${String(i + 1).padStart(2, '0')}`,
        name: nameFor(),
        owner,
        reward: { gold, cards },
        cells: g.map(({ q, r }) => ({ q, r })),
      };
    });

  return { world: { ...world }, hexSize, weekStart: mondayOf(now), territories };
}

/**
 * Indici calcolati una volta per i dati caricati:
 *   byCell  Map "q,r" → id territorio
 *   byId    Map id → territorio
 *   centers Map id → { x, y }  (baricentro, per etichette e "vai al territorio")
 *   borders path SVG dei confini fra territori diversi
 *   front   path SVG dei confini fra fazioni diverse (terra contesa compresa)
 *   totals  { cavalieri, non_morti, contested } con numero di territori e premi
 */
export function indexTerritories(data) {
  const { territories, hexSize } = data;
  const byCell = new Map();
  const byId = new Map();
  const centers = new Map();
  for (const t of territories) {
    byId.set(t.id, t);
    let sx = 0;
    let sy = 0;
    for (const c of t.cells) {
      byCell.set(hexKey(c.q, c.r), t.id);
      const p = hexToPixel(c.q, c.r, hexSize);
      sx += p.x;
      sy += p.y;
    }
    centers.set(t.id, { x: sx / t.cells.length, y: sy / t.cells.length });
  }

  let borders = '';
  let front = '';
  const seg = (a, b) => `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  for (const t of territories) {
    for (const c of t.cells) {
      const p = hexToPixel(c.q, c.r, hexSize);
      // Ogni lato una sola volta: solo le 3 direzioni "in avanti" (E, SE, SO).
      for (let d = 0; d < 3; d++) {
        const nid = byCell.get(hexKey(c.q + DIRS[d].q, c.r + DIRS[d].r));
        if (!nid || nid === t.id) continue;
        const [a, b] = hexEdge(p.x, p.y, hexSize, d);
        borders += seg(a, b);
        if (byId.get(nid).owner !== t.owner) front += seg(a, b);
      }
    }
  }

  const totals = { cavalieri: { count: 0, gold: 0, cards: 0 }, non_morti: { count: 0, gold: 0, cards: 0 }, contested: { count: 0, gold: 0, cards: 0 } };
  for (const t of territories) {
    const k = t.owner ?? 'contested';
    totals[k].count += 1;
    totals[k].gold += t.reward.gold;
    totals[k].cards += t.reward.cards;
  }

  return { byCell, byId, centers, borders, front, totals };
}

/** Servizio di prova: dati generati in memoria, con un piccolo ritardo come una rete vera. */
export function createMockTerritoryService({ latencyMs = 200, ...opts } = {}) {
  let data = null;
  const listeners = new Set();
  const snapshot = () => structuredClone(data);
  const notify = () => listeners.forEach((cb) => cb(snapshot()));
  return {
    source: 'mock',
    async load() {
      if (!data) data = generateMockTerritories(opts);
      if (latencyMs) await new Promise((r) => setTimeout(r, latencyMs));
      return snapshot();
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    /** Solo nel mock: cambia proprietario, per provare gli aggiornamenti in tempo reale. */
    async setOwner(id, owner) {
      if (!data) data = generateMockTerritories(opts);
      const t = data.territories.find((x) => x.id === id);
      if (!t) throw new Error(`territorio ${id} inesistente`);
      t.owner = owner;
      notify();
    },
  };
}

export const territoryService = createMockTerritoryService();
