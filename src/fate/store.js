/**
 * fate/store.js — Stato della terza versione (/fate): run al tavolo + battaglia in corso.
 *
 * Principio anti-blocco: la logica non aspetta MAI le animazioni. Lo stato cambia subito
 * (motore puro), la scena 3D interpola verso il nuovo stato. Le uniche pause sono timer
 * (IA che "pensa", caduta di un Cavaliere), sempre annullabili e ripresi dopo un refresh.
 * Tutto si salva in localStorage: run e battaglia riprendono dopo un ricaricamento.
 */
import { create } from 'zustand';
import { buildBattleSides, pKey, other } from '../engine';
import * as fate from './logic/fate';
import * as flow from './logic/battleFlow';
import { TRIALS } from './logic/trials';

const AI_THINK_MS = 800;      // pausa dell'IA prima di ogni azione
const FALL_MS = 1100;         // tempo per mostrare la caduta di un Cavaliere
const LOG_MAX = 40;

const storageKey = (userId) => `aw.fate.v1.${userId ?? 'anon'}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ═══════ Frasi del mazziere (segnaposto: personaggio da definire) ═══════ */
const DEALER = {
  start: ['Siediti. Le carte sono già mescolate.', 'Un altro viaggio, un\'altra mano.'],
  battle: ['Sguaina le armi.', 'Ecco chi ti sbarra la strada.'],
  elite: ['Questi non sono predoni qualunque.', 'Attento: questi hanno già vinto altre volte.'],
  boss: ['Il signore di queste terre ti aspettava.', 'Fin qui sei arrivato. Vediamo se basta.'],
  event: ['Lungo la strada, un incontro.', 'Non tutto si risolve con la spada.'],
  fortune: ['Lasciamo decidere alla sorte.', 'Guarda bene le carte… poi scegli.'],
  food: ['Un po\' di fortuna, per una volta.'],
  shop: ['Un mercante. Le sue merci non sono gratis.'],
  forge: ['Il fuoco della forgia è ancora acceso.'],
  camp: ['Riposate, finché potete.'],
  win: ['La strada è libera. Per ora.', 'Ben giocato.'],
  loss: ['Le carte non mentono. La tua storia finisce qui.'],
  starving: ['La fame si fa sentire.'],
  act: ['Un nuovo tratto di strada. Le carte cambiano.'],
  victory: ['Hai battuto anche l\'ultimo. Rara impresa.'],
};
let lineIdx = 0;
const say = (k) => { const l = DEALER[k] ?? ['…']; return l[lineIdx++ % l.length]; };

/* ═══════ Registro della battaglia (eventi del motore → testo) ═══════ */
function describe(events) {
  const who = (n) => (n === 1 ? 'Tu' : 'Avversario');
  const out = [];
  for (const ev of events) {
    switch (ev.type) {
      case 'coin': out.push(`Moneta: inizia ${ev.firstTurn === 1 ? 'il Giocatore' : "l'Avversario"}`); break;
      case 'knightDraw': out.push(`${who(ev.playerNum)}: schiera ${ev.card.name}`); break;
      case 'equip': out.push(`${who(ev.playerNum)}: ${ev.card.name}`); break;
      case 'discardWeapon': out.push(`${who(ev.playerNum)}: distrugge una carta`); break;
      case 'terrainActivated': out.push(`Terreno: ${ev.card.name}`); break;
      case 'terrainExpired': if (!ev.replaced) out.push('Il terreno svanisce'); break;
      case 'attack': out.push(`${who(ev.playerNum)}: attacca, ${ev.damage} danni${ev.knightDied ? ' — Cavaliere abbattuto!' : ''}`); break;
      case 'endTurn': out.push(`Turno: ${ev.to === 1 ? 'tuo' : "dell'avversario"}`); break;
      case 'gameOver': out.push(ev.outcome === 'win' ? 'VITTORIA' : ev.outcome === 'loss' ? 'SCONFITTA' : 'PAREGGIO'); break;
      default: break;
    }
  }
  return out;
}

let aiToken = 0;   // invalida i turni IA vecchi (nuova battaglia, uscita dalla pagina)

const useFateStore = create((set, get) => {
  /** Salva run e battaglia */
  function persist() {
    const { userId, run, battle, fallen } = get();
    try {
      if (run) localStorage.setItem(storageKey(userId), JSON.stringify({ run, battle, fallen }));
      else localStorage.removeItem(storageKey(userId));
    } catch { /* spazio pieno o storage disattivato: si continua senza salvare */ }
  }

  /** Applica un risultato della run (azioni pure) */
  function applyRun(res, dealerKey) {
    if (!res?.ok) { set({ notice: reasonText(res?.reason) }); return res; }
    set({ run: res.run, notice: null, ...(dealerKey ? { dealerLine: say(dealerKey) } : {}) });
    persist();
    return res;
  }

  /** Applica un risultato della battaglia */
  function applyBattle(res, extra = {}) {
    if (!res?.ok) return res;
    const lines = describe(res.events ?? []);
    set((s) => ({
      battle: res.state,
      battleLog: lines.length ? [...s.battleLog, ...lines].slice(-LOG_MAX) : s.battleLog,
      ...extra,
    }));
    persist();
    return res;
  }

  /** Un Cavaliere è caduto: lo si mostra, poi lo si sostituisce (anche dopo un refresh) */
  async function handleFall(target) {
    set({ fallen: target });
    persist();
    const token = aiToken;
    await wait(FALL_MS);
    if (token !== aiToken || get().fallen !== target || !get().battle) return;
    applyBattle(flow.replaceFallen(get().battle, target), { fallen: null });
    checkFalls();
  }

  /** Cadute fuori dagli attacchi (veleni, terreni, spine): una alla volta */
  function checkFalls() {
    const b = get().battle;
    if (!b || b.gameOver || get().fallen) return;
    const f = flow.fallenKnights(b)[0];
    if (f) handleFall(f);
  }

  return {
    userId: null,
    run: null,
    battle: null,          // stato del motore durante una battaglia
    battleLog: [],
    fallen: null,          // giocatore il cui Cavaliere sta cadendo
    aiBusy: false,
    lastHit: null,         // { target, damage, id } per l'animazione del colpo
    dealerLine: say('start'),
    notice: null,          // messaggio d'errore leggibile

    /* ═══════ Caricamento ═══════ */
    load: (userId) => {
      aiToken++;
      let data = null;
      try { data = fate.deserializeFate(localStorage.getItem(storageKey(userId))); } catch { data = null; }
      set({
        userId, run: data?.run ?? null, battle: data?.battle ?? null, fallen: null,
        battleLog: [], aiBusy: false, lastHit: null, notice: null, dealerLine: say('start'),
      });
      /* Ripresa: Cavaliere che stava cadendo, turno dell'IA in corso */
      const st = get();
      if (st.battle && !st.battle.gameOver) {
        if (data?.fallen) applyBattle(flow.replaceFallen(st.battle, data.fallen));
        if (get().battle.turn === 2) get().runAI();
      }
    },

    unload: () => { aiToken++; set({ aiBusy: false }); },

    /* ═══════ Run ═══════ */
    newRun: (selection) => {
      const res = fate.createFateRun(selection);
      set({ battle: null, battleLog: [], fallen: null });
      return applyRun(res, 'start');
    },

    abandon: () => {
      aiToken++;
      set({ run: null, battle: null, battleLog: [], fallen: null, aiBusy: false, dealerLine: say('start') });
      persist();
    },

    move: (tileId) => {
      const res = fate.moveTo(get().run, tileId);
      if (!res.ok) return applyRun(res);
      const key = res.encounter ? res.tile.type : res.starving ? 'starving' : null;
      return applyRun(res, key);
    },

    /** Azione generica della run (mercante, forgia, eventi…): `fn(run, ...args)` */
    act: (fn, ...args) => applyRun(fn(get().run, ...args)),

    chooseReward: (index) => {
      const before = get().run.act;
      const res = applyRun(fate.fateChooseReward(get().run, index));
      if (res.ok && res.run.act !== before) set({ dealerLine: say('act') });
      return res;
    },

    /* ═══════ Battaglia ═══════ */
    enterBattle: () => {
      const { run, battle } = get();
      if (battle || run?.screen !== 'battle') return;
      aiToken++;
      const sides = buildBattleSides(run);
      const res = flow.startBattle(sides);
      set({ battleLog: [], fallen: null, lastHit: null });
      applyBattle(res);
      if (res.state.turn === 2) get().runAI();
    },

    canAct: () => {
      const { battle, fallen, aiBusy } = get();
      return !!battle && !battle.gameOver && battle.turn === 1 && !fallen && !aiBusy;
    },

    playCard: (slotIdx) => {
      if (!get().canAct()) return null;
      return applyBattle(flow.playCard(get().battle, 1, slotIdx));
    },

    discardCard: (slotIdx) => {
      if (!get().canAct()) return null;
      return applyBattle(flow.discardCard(get().battle, 1, slotIdx));
    },

    attack: () => {
      if (!get().canAct()) return null;
      const res = applyBattle(flow.strike(get().battle, 1), {});
      if (res?.ok) {
        set({ lastHit: { target: 2, damage: res.damage, id: Date.now() } });
        if (res.knightDied) handleFall(2);
      }
      checkFalls();
      return res;
    },

    endTurn: () => {
      if (!get().canAct()) return null;
      const res = applyBattle(flow.passTurn(get().battle, 1));
      checkFalls();
      if (res?.ok) get().runAI();
      return res;
    },

    /** Turno dell'IA: un'azione ogni AI_THINK_MS, si ferma se la battaglia cambia */
    runAI: async () => {
      const token = ++aiToken;
      set({ aiBusy: true });
      try {
        for (let i = 0; i < 40; i++) {
          await wait(AI_THINK_MS);
          if (token !== aiToken) return;
          while (get().fallen) {            // aspetta che la caduta sia risolta
            await wait(150);
            if (token !== aiToken) return;
          }
          const b = get().battle;
          if (!b || b.gameOver || b.turn !== 2) break;
          const res = flow.aiStep(b, 2);
          applyBattle(res);
          if (res.action?.type === 'attack') {
            set({ lastHit: { target: 1, damage: res.damage, id: Date.now() } });
            if (res.knightDied) handleFall(1);
          }
          checkFalls();
          if (res.done) break;
        }
      } finally {
        if (token === aiToken) set({ aiBusy: false });
      }
    },

    /** Fine battaglia: il risultato passa alla run */
    finishBattle: () => {
      const { battle, run } = get();
      if (!battle?.gameOver) return;
      aiToken++;
      const res = fate.fateResolveBattle(run, { outcome: battle.outcome, p1: battle.p1 });
      set({ battle: null, fallen: null, aiBusy: false });
      const key = res.ok && res.run.status === 'won' ? 'victory' : battle.outcome === 'win' ? 'win' : 'loss';
      applyRun(res, key);
    },
  };
});

const REASONS = {
  'no-gold': 'Oro insufficiente.',
  'food-full': 'Le bisacce sono piene.',
  'rack-full': 'Rastrelliera piena.',
  'rack-too-small': 'La Rastrelliera non può scendere sotto 10 carte.',
  'already-removed': 'Hai già rimosso una carta qui.',
  'full-health': 'Questo Cavaliere è già al massimo.',
  'cannot-upgrade': 'Questa carta non si può migliorare.',
  'not-allowed': 'Non puoi scegliere questa opzione.',
  'unreachable': 'Puoi muoverti solo sulle carte accanto alla pedina.',
};
const reasonText = (r) => (r ? REASONS[r] ?? `Azione non possibile (${r}).` : null);

export { TRIALS, pKey, other };
export default useFateStore;
