/**
 * services/packOdds.js — Pacchetti: tabelle di rarità, estrazione delle carte e probabilità mostrate nel Negozio.
 *
 * Standard: 90% Comune · 7% Rara · 2% Epica · 1% Leggendaria
 * Bustina singola (1 carta): 80% Epica · 20% Leggendaria
 * Premium:  80% Rara · 15% Epica · 5% Leggendaria (niente comuni)
 * Se un pacchetto a tema non ha carte di una rarità estratta, si pesca una carta qualsiasi del tema:
 * `effectiveOdds` tiene conto di questo, così le percentuali mostrate sono quelle vere.
 */
import { CARD_CATALOG, RARITIES } from '../game/data/cardCatalog';

export const PACK_SIZE = 5;
export const RARITY_ORDER = ['comune', 'rara', 'epica', 'leggendaria'];

export const PACK_RATES = {
  standard: { comune: 90, rara: 7, epica: 2, leggendaria: 1 },
  premium: { rara: 80, epica: 15, leggendaria: 5 },
  single: { epica: 80, leggendaria: 20 },          // bustina singola: una carta sola
};

const poolFor = (typeFilter) => (typeFilter ? CARD_CATALOG.filter((c) => c.type === typeFilter) : CARD_CATALOG);

function rollRarity(tier, rng) {
  const rates = PACK_RATES[tier] ?? PACK_RATES.standard;
  let r = rng() * 100;
  for (const id of RARITY_ORDER) {
    if (!rates[id]) continue;
    if (r < rates[id]) return id;
    r -= rates[id];
  }
  return RARITY_ORDER.filter((id) => rates[id]).pop();
}

/** `size` carte casuali: 5 per un pacchetto, 1 per la bustina singola (`typeFilter` = knight | weapon | shield | item | terrain | null per il misto) */
export function generatePack(tier, typeFilter, rng = Math.random, size = PACK_SIZE) {
  const pool = poolFor(typeFilter);
  const cards = [];
  for (let i = 0; i < size; i++) {
    const rarity = rollRarity(tier, rng);
    const eligible = pool.filter((c) => c.rarity.id === rarity);
    const list = eligible.length ? eligible : pool;
    const pick = list[Math.floor(rng() * list.length)];
    cards.push({ ...pick, rarity: pick.rarity });
  }
  return cards;
}

/**
 * Probabilità reali per carta, in percentuale, ordinate da Comune a Leggendaria:
 * [{ id, label, color, pct }]. Le rarità assenti dal tema finiscono sulle carte del tema
 * in proporzione a quante ce ne sono per rarità.
 */
export function effectiveOdds(tier, typeFilter) {
  const rates = PACK_RATES[tier] ?? PACK_RATES.standard;
  const pool = poolFor(typeFilter);
  const count = Object.fromEntries(RARITY_ORDER.map((id) => [id, pool.filter((c) => c.rarity.id === id).length]));
  const missing = RARITY_ORDER.reduce((s, id) => s + (rates[id] && !count[id] ? rates[id] : 0), 0);
  return RARITY_ORDER.map((id) => {
    const base = count[id] ? rates[id] ?? 0 : 0;
    const spill = pool.length ? (missing * count[id]) / pool.length : 0;
    const r = RARITIES.find((x) => x.id === id);
    return { id, label: r?.label ?? id, color: r?.color ?? '#999', pct: base + spill };
  }).filter((o) => o.pct > 0.0001);
}

/** Percentuale leggibile: 90 → "90%", 0.4 → "0,4%" (con la virgola in italiano) */
export function fmtPct(p, lang = 'it') {
  const v = p >= 10 ? Math.round(p) : Math.round(p * 10) / 10;
  return `${v.toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB')}%`;
}

/* ── Offerta del giorno: un pacchetto scontato, uguale per tutti nello stesso giorno ── */
export const DEAL_DISCOUNT = 0.3;

/** `packs`: elenco dei pacchetti in vendita; `date`: giorno (locale) */
export function dealOfTheDay(packs, date = new Date()) {
  const key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  let h = key;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  const pack = packs[Math.abs(h) % packs.length];
  const price = Math.max(5, Math.round((pack.price * (1 - DEAL_DISCOUNT)) / 5) * 5);
  return { pack, price };
}

/** Millisecondi fino alla mezzanotte locale (quando cambia l'offerta) */
export function msToMidnight(now = new Date()) {
  const m = new Date(now);
  m.setHours(24, 0, 0, 0);
  return m - now;
}
