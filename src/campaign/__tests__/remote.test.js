import { describe, it, expect, beforeEach } from 'vitest';
import * as E from '../engine';
import { toRows, fromRows, ownedToArray, ownedFromArray, diaryToRow, pushRemote, fetchRemote, __setClient, __resetKnown } from '../remote';

const D0 = new Date('2026-12-09T10:00:00Z');

/* finto client Supabase in memoria (nessun accesso al DB vero) */
function fakeClient() {
  const db = { campaign_progress: [], campaign_resources: [], campaign_diary: [] };
  let seq = 1;
  const q = (table) => {
    const st = { filters: [], op: 'select' };
    const rows = () => db[table].filter((r) => st.filters.every(([k, v, inn]) => (inn ? v.includes(r[k]) : r[k] === v)));
    const run = () => {
      if (st.op === 'delete') { const del = new Set(rows()); db[table] = db[table].filter((r) => !del.has(r)); return { error: null }; }
      let out = rows();
      if (st.order) out = [...out].sort((a, b) => (a.at < b.at ? 1 : -1));
      if (st.single) return { data: out[0] ?? null, error: null };
      return { data: out, error: null };
    };
    const api = {
      select() { return api; }, eq(k, v) { st.filters.push([k, v]); return api; }, in(k, v) { st.filters.push([k, v, true]); return api; },
      order() { st.order = true; return api; }, limit() { return api; }, maybeSingle() { st.single = true; return api; },
      delete() { st.op = 'delete'; return api; },
      upsert(row) { db[table] = db[table].filter((r) => r.user_id !== row.user_id); db[table].push({ ...row, updated_at: new Date().toISOString() }); return Promise.resolve({ error: null }); },
      insert(list) { const added = list.map((r) => ({ ...r, id: seq++ })); db[table].push(...added); return { select: () => Promise.resolve({ data: added, error: null }) }; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    return api;
  };
  return { db, from: q };
}

describe('salvataggio su Supabase (conversioni)', () => {
  beforeEach(() => __resetKnown());

  it('owned: oggetto ⇄ text[]', () => {
    expect(ownedToArray({ V3: true, C1: true, X1: false })).toEqual(['C1', 'V3']);
    expect(ownedFromArray(['C1', 'V3'])).toEqual({ C1: true, V3: true });
  });

  it('stato → righe → stato è identico', () => {
    let s = E.createCampaign({ faction: 'cavalieri', now: D0 });
    s = E.resolveBattle(E.startAttack(s, E.recommended(s), { now: D0 }).state, 'win', { now: D0 }).state;
    const { progress, resources } = toRows('u1', s);
    expect(Array.isArray(progress.owned)).toBe(true);
    expect(progress.day).toBe('2026-12-09');
    const rows = s.diary.map((d, i) => ({ ...diaryToRow('u1', d), id: i + 1 }));
    const back = fromRows(progress, resources, rows);
    expect(back).toEqual(s);
  });

  it('push e fetch con un client finto; un attacco annullato sparisce dal diario', async () => {
    const c = fakeClient();
    __setClient(c);
    let s = E.createCampaign({ faction: 'non_morti', now: D0 });
    expect((await fetchRemote('u1')).s).toBe(null);
    const a = E.startAttack(s, E.recommended(s), { now: D0 }).state;
    expect((await pushRemote('u1', a)).ok).toBe(true);
    expect(c.db.campaign_diary.length).toBe(2);
    s = E.cancelAttack(a);
    await pushRemote('u1', s);
    expect(c.db.campaign_diary.length).toBe(1);
    const r = await fetchRemote('u1');
    expect(r.ok).toBe(true);
    expect(r.s).toEqual(s);
    await pushRemote('u1', null);
    expect(c.db.campaign_progress.length + c.db.campaign_diary.length).toBe(0);
  });
});
