/**
 * campaign/store.js — Stato della campagna della mappa per la pagina e per il tavolo.
 *
 * Salvataggio a due livelli:
 *  - locale (localStorage, una chiave per utente): immediato, letto in modo sincrono dal tavolo
 *    (/fate), dalla campanella e dalle vittorie normali; per chi non ha fatto l'accesso è l'unico;
 *  - Supabase (campaign/remote.js, tabelle di supabase/campaign.sql): ogni salvataggio locale viene
 *    spedito poco dopo; all'apertura vince la copia più recente, così la campagna segue l'account.
 *    Al primo accesso con il server vuoto, la campagna locale (anche quella da ospite) viene migrata.
 *  Se il server non risponde (o le tabelle non ci sono) si continua in locale e si riprova dopo.
 *
 * I premi che appartengono al profilo (oro, pacchetti, carte) vanno in una coda (`payouts`):
 * flush() li accredita su Supabase e li toglie dalla coda solo se la scrittura riesce.
 */
import { create } from 'zustand';
import * as E from './engine';
import { grantPayout, randomCardOf } from '../services/campaignRewards';
import { fetchRemote, pushRemote } from './remote';

const KEY = (userId) => `aw.campaign.v1.${userId ?? 'anon'}`;
const PUSH_DELAY = 800;

function readSave(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(userId)) ?? 'null');
    if (!raw || !E.isValidState(raw.s)) return null;
    return raw;
  } catch { return null; }
}
/** Scrive in locale e, per un utente con l'accesso, programma l'invio al server */
function writeSave(userId, data, { synced = false } = {}) {
  const savedAt = Date.now();
  let prevSynced = data.syncedAt;
  if (prevSynced == null) { try { prevSynced = JSON.parse(localStorage.getItem(KEY(userId)) ?? 'null')?.syncedAt; } catch { /* niente */ } }
  const out = { ...data, savedAt, syncedAt: synced ? savedAt : prevSynced ?? 0 };
  try { localStorage.setItem(KEY(userId), JSON.stringify(out)); } catch { /* storage pieno o disattivato */ }
  if (userId && !synced) schedulePush(userId);
}

/* ═══════ Invio al server (rimandato e raggruppato) ═══════ */
const pushTimers = new Map();
function schedulePush(userId) {
  clearTimeout(pushTimers.get(userId));
  pushTimers.set(userId, setTimeout(() => { pushTimers.delete(userId); pushNow(userId); }, PUSH_DELAY));
}
async function pushNow(userId, deleted = false) {
  const saved = readSave(userId);
  const sentAt = saved?.savedAt ?? Date.now();
  const r = await pushRemote(userId, deleted ? null : saved?.s ?? null);
  if (!r.ok || deleted) return r.ok;
  /* segna come spedito solo se nel frattempo non c'è stato un altro salvataggio */
  const now = readSave(userId);
  if (now && now.savedAt === sentAt) {
    try { localStorage.setItem(KEY(userId), JSON.stringify({ ...now, syncedAt: sentAt })); } catch { /* niente */ }
  }
  return true;
}
const isDirty = (saved) => !!saved && (saved.savedAt ?? 0) > (saved.syncedAt ?? 0);

/** Premio del profilo da una ricompensa della campagna (le carte si estraggono subito) */
function payoutOf(rewards, rng = Math.random) {
  const cards = (rewards.cards ?? []).map((c) => randomCardOf(c.rarity, rng)).filter(Boolean);
  const p = { id: `p-${Date.now().toString(36)}-${Math.floor(rng() * 1e6)}`, oro: rewards.oro ?? 0, packs: rewards.packs ?? [], cards };
  return p.oro || p.packs.length || p.cards.length ? p : null;
}

let flushing = false;

const useCampaign = create((set, get) => {
  const save = () => {
    const { userId, s, lastResult, payouts, production } = get();
    if (s) writeSave(userId, { s, lastResult, payouts, production });
    else {
      try { localStorage.removeItem(KEY(userId)); } catch { /* niente */ }
      if (userId) { clearTimeout(pushTimers.get(userId)); pushNow(userId, true); }
    }
  };
  /** Conta i giorni passati dall'ultima apertura (Ferro, oro dei Mercati) */
  const tick = (now) => {
    const { s } = get();
    if (!s) return;
    const r = E.dailyTick(s, now);
    if (r.produced.days) {
      set({ s: r.state, production: r.produced.ferro || r.produced.oro ? r.produced : get().production });
      if (r.produced.oro) queue({ oro: r.produced.oro });
      save();
    }
  };
  /** Applica una funzione dell'engine allo stato e salva */
  const apply = (next, extra = {}) => { set({ s: next, ...extra }); save(); };
  const queue = (rewards) => {
    const p = payoutOf(rewards);
    if (!p) return null;
    set({ payouts: [...get().payouts, p] });
    return p;
  };

  return {
    userId: null, loaded: false, s: null, lastResult: null, payouts: [], production: null,

    /** Carica la campagna dell'utente e conta i giorni passati (produzione) */
    load: (userId, now = new Date()) => {
      const saved = readSave(userId);
      set({ userId, loaded: true, s: saved?.s ?? null, lastResult: saved?.lastResult ?? null, payouts: saved?.payouts ?? [], production: saved?.production ?? null });
      tick(now);
      get().flush();
      if (userId) get().sync(now).then((r) => { if (import.meta.env.DEV) console.info('[campagna] sincronizzazione col server:', r); });
    },

    /**
     * Allinea con il server: vince la copia più recente. Se il server è vuoto, migra la campagna
     * locale (o quella giocata da ospite). Ritorna 'remote' | 'pushed' | 'same' | 'offline'.
     */
    sync: async (now = new Date()) => {
      const { userId } = get();
      if (!userId) return 'offline';
      const remote = await fetchRemote(userId);
      if (!remote.ok || get().userId !== userId) return 'offline';
      let local = readSave(userId);
      if (!remote.s) {
        if (!local?.s) {
          const guest = readSave(null);
          if (!guest?.s) return 'same';
          /* prima campagna dell'account: adotta quella giocata da ospite */
          writeSave(userId, { s: guest.s, lastResult: null, payouts: [], production: null }, { synced: true });
          set({ s: guest.s });
          local = readSave(userId);
          const ok = await pushNow(userId);
          if (ok) { try { localStorage.removeItem(KEY(null)); } catch { /* niente */ } }
          return ok ? 'pushed' : 'offline';
        }
        return (await pushNow(userId)) ? 'pushed' : 'offline';
      }
      const localNewer = local?.s && isDirty(local) && (local.savedAt ?? 0) > (remote.updatedAt ?? 0);
      if (localNewer) return (await pushNow(userId)) ? 'pushed' : 'offline';
      if (local?.s && !isDirty(local) && JSON.stringify(local.s) === JSON.stringify(remote.s)) return 'same';
      /* il server è più recente (altro dispositivo): lo adotta; coda dei premi e resoconto restano locali */
      writeSave(userId, { s: remote.s, lastResult: local?.lastResult ?? null, payouts: local?.payouts ?? [], production: local?.production ?? null }, { synced: true });
      set({ s: remote.s });
      tick(now);
      return 'remote';
    },

    /** Accredita oro, pacchetti e carte in coda al profilo */
    flush: async (onDone) => {
      const { userId, payouts } = get();
      if (flushing || !userId || !payouts.length) return;
      flushing = true;
      try {
        for (const p of payouts) {
          const ok = await grantPayout(userId, p);
          if (!ok) break;
          set({ payouts: get().payouts.filter((x) => x.id !== p.id) });
          save();
        }
      } finally { flushing = false; }
      onDone?.();
    },

    begin: (faction, now = new Date()) => apply(E.createCampaign({ faction, now }), { lastResult: null }),
    reset: () => { set({ s: null, lastResult: null }); save(); },

    nextTutorial: () => apply(E.advanceTutorial(get().s)),
    skipTutorial: () => apply(E.skipTutorial(get().s)),

    /** Paga e prepara l'attacco: ritorna la battaglia (o il motivo del rifiuto) */
    attack: (id, now = new Date()) => {
      const r = E.startAttack(get().s, id, { now });
      if (r.ok) apply(r.state, { lastResult: null });
      return r;
    },
    cancel: () => apply(E.cancelAttack(get().s)),

    /** Esito della battaglia in corso (una volta sola per `nonce`) */
    resolve: (outcome, nonce, now = new Date()) => {
      const { s } = get();
      if (!s?.battle || (nonce && s.battle.nonce !== nonce)) return null;
      const r = E.resolveBattle(s, outcome, { now });
      const payout = r.result.won ? queue(r.result.rewards) : null;
      const result = { ...r.result, cards: payout?.cards ?? [], nonce: s.battle.nonce, at: new Date(now).toISOString(), outcome };
      apply(r.state, { lastResult: result });
      get().flush();
      return result;
    },
    dismissResult: () => { set({ lastResult: null }); save(); },
    dismissProduction: () => { set({ production: null }); save(); },

    openChest: (now = new Date()) => {
      const r = E.openChest(get().s, now);
      if (r.ok) apply(r.state);
      return r;
    },
    fortify: (id, fortId, now = new Date()) => {
      const r = E.fortify(get().s, id, fortId, now);
      if (r.ok) apply(r.state);
      return r;
    },
    setActiveForts: (list) => apply(E.setActiveForts(get().s, list)),
    /** Spende le Reliquie per una carta: chi chiama la aggiunge alla collezione */
    craft: (rarity, cardId, now = new Date()) => {
      const r = E.spendRelics(get().s, rarity, now, cardId);
      if (r.ok) apply(r.state);
      return r;
    },
    startLegendary: (now = new Date()) => apply(E.startLegendary(get().s, now), { lastResult: null }),
  };
});

/**
 * +1 Stendardo per una vittoria in partita normale. Funziona anche se la mappa non è aperta:
 * legge e scrive direttamente il salvataggio dell'utente.
 */
export function creditNormalWin(userId, now = new Date()) {
  const st = useCampaign.getState();
  if (st.loaded && st.userId === userId && st.s) {
    const r = E.addNormalWin(st.s, now);
    if (r.gained) { useCampaign.setState({ s: r.state }); writeSave(userId, { ...readSave(userId), s: r.state }); }
    return r.gained;
  }
  const saved = readSave(userId);
  if (!saved?.s) return 0;
  const r = E.addNormalWin(saved.s, now);
  if (r.gained) writeSave(userId, { ...saved, s: r.state });
  return r.gained;
}

/** La cassa di Stendardi del giorno è pronta? (per la campanella delle notifiche) */
export function chestPending(userId, now = new Date()) {
  const st = useCampaign.getState();
  const s = st.loaded && st.userId === userId ? st.s : readSave(userId)?.s;
  return !!s && E.chestReady(s, now) && !E.chestBlocked(s);
}

/** Stato salvato senza caricare lo store (per /fate) */
export const readCampaign = (userId) => readSave(userId)?.s ?? null;

export default useCampaign;
