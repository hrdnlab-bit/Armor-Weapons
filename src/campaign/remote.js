/**
 * campaign/remote.js — Salvataggio della campagna su Supabase (supabase/campaign.sql).
 *
 * Tre tabelle, una riga per utente nelle prime due:
 *   campaign_progress   fazione, territori (text[]), guarnigioni, fortificazioni, giorni (date)…
 *   campaign_resources  Stendardi, Ferro, Reliquie
 *   campaign_diary      una riga per voce del diario
 *
 * Conversioni rispetto allo stato del motore (engine.js):
 *   owned  { C1: true, V3: true }  ⇄  text[] ['C1', 'V3']
 *   day / chestDay  'AAAA-MM-GG'   ⇄  date (Postgres la restituisce già come 'AAAA-MM-GG')
 *   diary  [{ at, kind, id?, …resto }]  ⇄  righe { at, kind, territory, data }
 *
 * Tutte le funzioni sono "morbide": se Supabase non c'è, le tabelle non esistono ancora o la rete
 * cade, ritornano { ok: false } e il gioco continua sul salvataggio locale.
 */
import { supabase as defaultClient } from '../services/supabase';
import * as C from './config';
import { isValidState } from './engine';

let client = defaultClient;
/** Solo per i test: sostituisce il client Supabase */
export function __setClient(c) { client = c; }

/* ═══════ Conversioni ═══════ */
const DAY_RE = /^\d{4}-\d{2}-\d{2}/;
const toDay = (v) => (typeof v === 'string' && DAY_RE.test(v) ? v.slice(0, 10) : null);

export const ownedToArray = (owned) => Object.keys(owned ?? {}).filter((id) => owned[id]).sort();
export const ownedFromArray = (arr) => Object.fromEntries((arr ?? []).map((id) => [id, true]));

/** Chiave stabile di una voce del diario (per capire cosa c'è già sul server) */
export const diaryKey = (d) => `${new Date(d.at).toISOString()}|${d.kind}|${d.id ?? ''}`;

export function diaryToRow(userId, d) {
  const { at, kind, id, ...data } = d;
  return { user_id: userId, at, kind, territory: id ?? null, data };
}
export function diaryFromRow(r) {
  const e = { at: new Date(r.at).toISOString(), kind: r.kind, ...(r.data ?? {}) };
  if (r.territory) e.id = r.territory;
  return e;
}

/** Stato del motore → righe delle due tabelle */
export function toRows(userId, s) {
  return {
    progress: {
      user_id: userId,
      version: s.version,
      faction: s.faction,
      cycle: s.cycle ?? 0,
      owned: ownedToArray(s.owned),
      garrison: s.garrison ?? {},
      forts: s.forts ?? {},
      active_forts: (s.activeForts ?? []).slice(0, C.MAX_ACTIVE_FORTIFICATIONS),
      tutorial: Math.max(0, Math.min(C.TUTORIAL_STEPS, s.tutorial ?? 0)),
      free_attack: !!s.freeAttack,
      battle: s.battle ?? null,
      day: toDay(s.day),
      chest_day: toDay(s.chestDay),
      stats: s.stats ?? {},
    },
    resources: {
      user_id: userId,
      stendardi: Math.max(0, Math.min(C.BANNERS.max, s.res?.stendardi ?? 0)),
      ferro: Math.max(0, s.res?.ferro ?? 0),
      reliquie: Math.max(0, s.res?.reliquie ?? 0),
    },
  };
}

/** Righe del server → stato del motore (null se incompleto) */
export function fromRows(progress, resources, diaryRows = []) {
  if (!progress) return null;
  const s = {
    version: progress.version,
    faction: progress.faction,
    cycle: progress.cycle ?? 0,
    owned: ownedFromArray(progress.owned),
    garrison: progress.garrison ?? {},
    res: {
      stendardi: resources?.stendardi ?? C.BANNERS.start,
      ferro: resources?.ferro ?? 0,
      reliquie: resources?.reliquie ?? 0,
    },
    forts: progress.forts ?? {},
    activeForts: progress.active_forts ?? [],
    day: toDay(progress.day),
    chestDay: toDay(progress.chest_day),
    tutorial: progress.tutorial ?? 0,
    freeAttack: !!progress.free_attack,
    battle: progress.battle ?? null,
    diary: [...diaryRows].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, C.DIARY_MAX).map(diaryFromRow),
    stats: progress.stats ?? {},
  };
  return isValidState(s) ? s : null;
}

/* ═══════ Lettura e scrittura ═══════ */
/** Voci del diario già sul server, per utente: chiave → id della riga */
const known = new Map();

/**
 * Legge la campagna dal server.
 * @returns {Promise<{ ok: boolean, s?: object|null, updatedAt?: number }>}
 *   ok:false = server non raggiungibile o tabelle assenti; ok:true con s:null = nessuna campagna salvata
 */
export async function fetchRemote(userId) {
  if (!client || !userId) return { ok: false };
  try {
    const [p, r, d] = await Promise.all([
      client.from('campaign_progress').select('*').eq('user_id', userId).maybeSingle(),
      client.from('campaign_resources').select('*').eq('user_id', userId).maybeSingle(),
      client.from('campaign_diary').select('id, at, kind, territory, data').eq('user_id', userId)
        .order('at', { ascending: false }).limit(C.DIARY_MAX * 2),
    ]);
    if (p.error || r.error || d.error) return { ok: false };
    const rows = d.data ?? [];
    known.set(userId, new Map(rows.map((row) => [diaryKey(diaryFromRow(row)), row.id])));
    if (!p.data) return { ok: true, s: null };
    const updatedAt = Math.max(Date.parse(p.data.updated_at) || 0, Date.parse(r.data?.updated_at) || 0);
    return { ok: true, s: fromRows(p.data, r.data, rows), updatedAt };
  } catch {
    return { ok: false };
  }
}

/**
 * Scrive la campagna sul server (s null = cancella la campagna).
 * Il diario si allinea: nuove voci inserite, voci sparite (attacco annullato, oltre il limite) tolte.
 * @returns {Promise<{ ok: boolean }>}
 */
export async function pushRemote(userId, s) {
  if (!client || !userId) return { ok: false };
  try {
    if (!s) {
      const res = await Promise.all([
        client.from('campaign_diary').delete().eq('user_id', userId),
        client.from('campaign_resources').delete().eq('user_id', userId),
        client.from('campaign_progress').delete().eq('user_id', userId),
      ]);
      if (res.some((x) => x.error)) return { ok: false };
      known.set(userId, new Map());
      return { ok: true };
    }
    const { progress, resources } = toRows(userId, s);
    const [p, r] = await Promise.all([
      client.from('campaign_progress').upsert(progress, { onConflict: 'user_id' }),
      client.from('campaign_resources').upsert(resources, { onConflict: 'user_id' }),
    ]);
    if (p.error || r.error) return { ok: false };

    const mine = known.get(userId) ?? new Map();
    const local = new Map(s.diary.map((e) => [diaryKey(e), e]));
    const toInsert = [...local].filter(([k]) => !mine.has(k)).map(([, e]) => diaryToRow(userId, e));
    const toDelete = [...mine].filter(([k]) => !local.has(k)).map(([, id]) => id).filter((id) => id != null);
    if (toInsert.length) {
      const ins = await client.from('campaign_diary').insert(toInsert).select('id, at, kind, territory, data');
      if (ins.error) return { ok: false };
      for (const row of ins.data ?? []) mine.set(diaryKey(diaryFromRow(row)), row.id);
    }
    if (toDelete.length) {
      const del = await client.from('campaign_diary').delete().eq('user_id', userId).in('id', toDelete);
      if (!del.error) for (const [k, id] of [...mine]) if (toDelete.includes(id)) mine.delete(k);
    }
    known.set(userId, mine);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Solo per i test */
export function __resetKnown() { known.clear(); }
