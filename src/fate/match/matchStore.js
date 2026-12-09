/**
 * fate/match/matchStore.js — Stato della partita singola di /fate.
 *
 * Ogni mossa è un comando applicato da logic/match.js (`dispatch`). Il giocatore umano
 * manda comandi dall'interfaccia, l'IA li sceglie con `aiCommand`: in futuro un giocatore
 * remoto li riceverà dalla rete passando dallo stesso `dispatchAs`.
 *
 * La logica non aspetta mai le animazioni: lo stato cambia subito, la scena interpola.
 * Le pause (IA che pensa, Cavaliere che cade, carta mostrata al centro) sono timer
 * annullabili, ripresi dopo un ricaricamento della pagina.
 */
import { create } from 'zustand';
import {
  createMatch, dispatch, aiCommand, pendingFall, deserializeMatch, controllerOf,
} from '../logic/match';
import { createPlayer, createAiOpponent, randomCatalogDeck, isValidDeck } from '../logic/players';
import { pKey } from '../../engine';
import { play, playDeal } from '../audio/fateAudio';
import { MATCH_TIMING, PLAY_ANIM } from '../config';

import { t } from '../../i18n';

const L = (k, vars) => t(`game.log.${k}`, vars);
/* riga del registro: se l'attore è il giocatore locale (giocatore 1) usa la seconda persona */
const LA = (k, num, vars) => (num === 1 ? t(`game.logYou.${k}`, vars) : L(k, vars));

const LOG_MAX = 50;
const GRAVE_MAX = 8;
const storageKey = (userId) => `aw.fate.match.v1.${userId ?? 'anon'}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const reasonText = (r) => {
  if (!r) return null;
  const txt = t(`game.reasons.${r}`);
  return txt.startsWith('game.reasons.') ? t('game.notPossible', { reason: r }) : txt;
};

/* ═══════ Registro (eventi del motore → testo) ═══════ */
function describe(events, names) {
  const who = (n) => names[n] ?? `G${n}`;
  const out = [];
  for (const ev of events) {
    switch (ev.type) {
      case 'coin': out.push(LA('coin', ev.firstTurn, { name: who(ev.firstTurn) })); break;
      case 'knightDraw': out.push(LA('knight', ev.playerNum, { name: who(ev.playerNum), card: ev.card.name })); break;
      case 'equip': out.push(LA('equip', ev.playerNum, { name: who(ev.playerNum), card: ev.card.name })); break;
      case 'discardWeapon': out.push(LA('discard', ev.playerNum, { name: who(ev.playerNum) })); break;
      case 'terrainActivated': out.push(L('terrain', { card: ev.card.name })); break;
      case 'terrainExpired': if (!ev.replaced) out.push(L('terrainGone')); break;
      case 'attack': out.push(LA('attack', ev.playerNum, { name: who(ev.playerNum), dmg: ev.damage }) + (ev.knightDied ? L('felled') : '')); break;
      case 'endTurn': out.push(LA('turn', ev.to, { name: who(ev.to) })); break;
      case 'gameOver': out.push(ev.outcome === 'win' ? LA('wins', 1, { name: who(1) }) : ev.outcome === 'loss' ? L('wins', { name: who(2) }) : L('draw')); break;
      default: break;
    }
  }
  return out;
}

const SOUND_FOR = { arma: 'weapon', scudo: 'shield', oggetto: 'item', terreno: 'terrain' };
const sound = (name, opts) => { try { play(name, opts); } catch { /* audio non disponibile */ } };
const handCount = (m, p) => (m?.battle?.[p === 1 ? 'p1' : 'p2']?.weaponSlots ?? []).filter(Boolean).length;

/** Carte arrivate in mano dopo un comando (3 a inizio turno, +1/+2 dagli effetti) */
function dealSounds(before, after) {
  const mine = handCount(after, 1) - handCount(before, 1);
  const theirs = handCount(after, 2) - handCount(before, 2);
  try {
    if (mine > 0) playDeal(mine);
    if (theirs > 0) setTimeout(() => playDeal(theirs, 0.13), mine > 0 ? 350 : 0);
  } catch { /* audio non disponibile */ }
}

let token = 0;            // sessione della partita: invalida timer vecchi (nuova partita, uscita)
let aiToken = 0;          // invalida i turni IA vecchi
let showcaseTimer = null;  // sicurezza: se la scena non chiude l'animazione, la coda avanza da sola
let showSeq = 0;
let playQueue = [];         // carte da mostrare in sequenza: { id, card, by, effectType, dest: 'grave'|'terrain', from }
let idleWaiters = [];
const SHOW_TOTAL_MS = (PLAY_ANIM.in + PLAY_ANIM.hold + PLAY_ANIM.out) * 1000;

const useMatchStore = create((set, get) => {
  function persist() {
    const { userId, match, graves, log } = get();
    try {
      if (match) localStorage.setItem(storageKey(userId), JSON.stringify({ match, graves, log: log.slice(-20) }));
      else localStorage.removeItem(storageKey(userId));
    } catch { /* storage pieno o disattivato */ }
  }

  const names = () => {
    const m = get().match;
    return m ? { 1: m.players[1].name, 2: m.players[2].name } : {};
  };

  /* ── Coda delle carte giocate: una alla volta (la scena anima, poi chiama showDone) ── */
  function queueState() {
    return {
      inFlight: playQueue.filter((q) => q.dest === 'grave').map((q) => q.card),
      terrainPending: playQueue.filter((q) => q.dest === 'terrain').length,
    };
  }
  function nextShow() {
    clearTimeout(showcaseTimer);
    const item = playQueue[0];
    if (!item) {
      set({ showcase: null, ...queueState() });
      const w = idleWaiters; idleWaiters = [];
      w.forEach((r) => r());
      return;
    }
    set({ showcase: item, ...queueState() });
    showcaseTimer = setTimeout(() => finishShow(item.id), SHOW_TOTAL_MS + 1500);
  }
  function finishShow(id) {
    if (playQueue[0]?.id !== id) return;
    const done = playQueue.shift();
    if (done.dest === 'terrain') set({ landedTerrain: done.terrain });
    nextShow();
  }
  /** Mette in coda una carta da mostrare; parte subito se la coda era vuota */
  function showcase(card, by, effectType, dest = 'grave', extra = {}) {
    playQueue.push({ id: ++showSeq, card, by, effectType, dest, ...extra });
    if (playQueue.length === 1) nextShow();
    else set(queueState());
  }
  function clearShows() {
    clearTimeout(showcaseTimer);
    playQueue = [];
    const w = idleWaiters; idleWaiters = [];
    w.forEach((r) => r());
  }
  /** Promessa risolta quando nessuna carta è più in animazione */
  const showsIdle = () => (playQueue.length ? new Promise((r) => idleWaiters.push(r)) : Promise.resolve());

  /** Cavaliere a 0 DEF: si mostra la caduta, poi il sistema lo rimpiazza */
  async function handleFall(target) {
    set({ fallen: target });
    const t = token;
    await wait(MATCH_TIMING.fall);
    if (t !== token || get().fallen !== target || !get().match) return;
    apply(0, { type: 'resolveFall', target });
    set({ fallen: null });
    persist();
  }

  /** Applica un comando e aggiorna effetti, suoni, registro. Ritorna il risultato. */
  function apply(actor, cmd) {
    const before = get().match;
    const res = dispatch(before, actor, cmd);
    if (!res.ok) return res;
    const lines = describe(res.events, names());
    const patch = { match: res.match, notice: null };
    if (lines.length) patch.log = [...get().log, ...lines].slice(-LOG_MAX);

    if (cmd.type === 'play' && res.card) {
      const g = { ...get().graves };
      if (res.card.type !== 'terreno') g[actor] = [...g[actor], res.card].slice(-GRAVE_MAX);
      patch.graves = g;
      if (res.card.type !== 'terreno') showcase(res.card, actor, res.effectType);
      sound('place');
      const layer = res.card.type === 'terreno' && res.card.itemId === 'terremoto' ? 'quake' : SOUND_FOR[res.card.type];
      if (layer) sound(layer, { delay: 0.12 });
    }
    if (cmd.type === 'discard' && res.card) {
      const g = { ...get().graves };
      g[actor] = [...g[actor], res.card].slice(-GRAVE_MAX);
      patch.graves = g;
      sound('discard');
    }
    /* terreni attivati (pescati da chiunque): stessa sequenza → mostrato al centro → slot Terreno */
    for (const ev of res.events) {
      if (ev.type !== 'terrainActivated') continue;
      const active = res.match.battle.activeTerrain;
      showcase(ev.card, ev.playerNum, 'terrain', 'terrain', {
        from: 'deck',
        terrain: { card: ev.card, owner: ev.playerNum, turns: active?.card?.itemId === ev.card.itemId ? active.turns : 3 },
      });
    }
    if (cmd.type === 'attack') {
      patch.lastHit = { target: actor === 1 ? 2 : 1, damage: res.damage, id: Date.now() };
      sound(res.damage >= 5 ? 'hitHeavy' : 'hit');
      if (res.knightDied) sound('fall', { delay: 0.3 });
    }
    if (cmd.type === 'endTurn') sound('turn');
    if (cmd.type === 'resolveFall' || cmd.type === 'drawKnight') sound('place', { volume: 0.8 });
    dealSounds(before, res.match);
    set(patch);
    persist();
    if (res.knightDied) handleFall(cmd.type === 'attack' ? (actor === 1 ? 2 : 1) : pendingFall(res.match));
    if (res.match.status === 'over' && before.status !== 'over') sound(res.match.outcome === 'win' ? 'coins' : 'defeat', { delay: 0.6 });
    return res;
  }

  /** Avvia il controllore del giocatore di turno, se non è umano */
  function kick() {
    const m = get().match;
    if (!m || m.status !== 'playing') return;
    if (controllerOf(m, m.battle.turn) === 'ai') get().runAI();
  }

  return {
    userId: null,
    match: null,
    graves: { 1: [], 2: [] },   // carte usate o distrutte (pila degli scarti, a faccia in su)
    log: [],
    fallen: null,
    aiBusy: false,
    lastHit: null,
    showcase: null,             // carta in animazione adesso (testa della coda)
    inFlight: [],               // carte dirette agli scarti ma non ancora arrivate (gli scarti le nascondono)
    terrainPending: 0,          // terreni in volo verso lo slot
    landedTerrain: null,        // ultimo terreno arrivato nello slot (si vede finché il nuovo è in volo)
    notice: null,
    preview: null,              // carta sotto il mouse: { url, title }

    /** La scena ha finito l'animazione della carta `id` */
    showDone: (id) => finishShow(id),
    /** La scena ha preso in carico l'animazione: da qui la chiude lei (anche se viene smontata) */
    showStarted: (id) => { if (playQueue[0]?.id === id) clearTimeout(showcaseTimer); },
    coin: null,                 // lancio della moneta iniziale: { first, id }

    /** Anteprima della carta sotto il mouse. Spegnerla (null) vale solo per la carta che l'ha accesa:
        passando da una carta all'altra l'uscita dalla prima arriva dopo l'entrata nella seconda. */
    setPreview: (preview, owner) => set((s) => {
      if (preview) return { preview: { ...preview, owner } };
      return !owner || s.preview?.owner === owner ? { preview: null } : {};
    }),

    load: (userId) => {
      token++;
      clearShows();
      let data = null;
      try { data = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null'); } catch { data = null; }
      const match = deserializeMatch(data?.match ? JSON.stringify(data.match) : null);
      set({
        userId, match, graves: match ? data.graves ?? { 1: [], 2: [] } : { 1: [], 2: [] },
        log: match ? data.log ?? [] : [], fallen: null, aiBusy: false, lastHit: null,
        showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null, notice: null, preview: null, coin: null,
      });
      if (match && match.status === 'playing') {
        const f = pendingFall(match);
        if (f) { apply(0, { type: 'resolveFall', target: f }); persist(); }
        kick();
      }
    },

    unload: () => { token++; clearShows(); set({ aiBusy: false, preview: null, showcase: null, inFlight: [], terrainPending: 0 }); },

    /**
     * Nuova partita. `deck`: { knights, cards } (ID del catalogo) o niente per un mazzo casuale; `difficulty`: livello dell'IA.
     * Battaglie della mappa: `opponent` (giocatore IA già pronto), `mods` (regole della battaglia), `campaign` (dati del territorio).
     */
    start: ({ deck, deckName, playerName, difficulty, opponent, mods, campaign } = {}) => {
      token++;
      clearShows();
      const seed = Math.floor(Math.random() * 2 ** 32);
      const myDeck = isValidDeck(deck) ? deck : randomCatalogDeck();
      const p1 = createPlayer({ id: get().userId, name: playerName || t('game.you'), kind: 'human', deck: myDeck });
      const p2 = opponent ?? createAiOpponent(Math.random, difficulty);
      const { match, events } = createMatch({ p1, p2, seed, mods, campaign });
      set({
        match, graves: { 1: [], 2: [] }, log: describe(events, { 1: p1.name, 2: p2.name }), fallen: null,
        aiBusy: false, lastHit: null, showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null, notice: null, preview: null,
        coin: { first: match.firstTurn, id: Date.now() }, deckName: deckName ?? null,
      });
      sound('shuffle');
      sound('coins', { delay: 0.9, volume: 0.6 });
      try { playDeal(handCount(match, 1), 0.11); } catch { /* audio non disponibile */ }
      persist();
      setTimeout(() => set((s) => (s.coin?.first === match.firstTurn ? { coin: null } : {})), 2200);
      if (controllerOf(match, match.battle.turn) === 'ai') setTimeout(kick, 1600);
    },

    /** Rivincita con un nuovo avversario e lo stesso mazzo */
    rematch: () => {
      const m = get().match;
      get().start({ deck: m?.players[1].deck, playerName: m?.players[1].name, difficulty: m?.players[2]?.difficulty });
    },

    leave: () => {
      token++;
      clearShows();
      set({ inFlight: [], terrainPending: 0, landedTerrain: null, match: null, graves: { 1: [], 2: [] }, log: [], fallen: null, aiBusy: false, showcase: null, preview: null });
      persist();
    },

    /** Il giocatore umano può agire adesso? */
    canAct: () => {
      const { match, fallen, aiBusy } = get();
      return !!match && match.status === 'playing' && controllerOf(match, match.battle.turn) === 'human'
        && !fallen && !aiBusy;
    },

    /** Motivo leggibile per cui un comando del giocatore umano non è possibile (null se ok) */
    blockReason: (cmd) => {
      const { match } = get();
      if (!match) return 'game-over';
      const me = match.battle.turn;
      const res = dispatch(match, me, cmd);
      return res.ok ? null : res.reason;
    },

    /** Comando dal giocatore umano (dall'interfaccia) */
    command: (cmd) => {
      const { match } = get();
      if (!get().canAct()) return null;
      const res = apply(match.battle.turn, cmd);
      if (!res.ok) { set({ notice: reasonText(res.reason) }); sound('deny'); return res; }
      if (cmd.type === 'endTurn') kick();
      return res;
    },

    /** Turno dell'IA: un comando alla volta, con pause di lettura */
    runAI: async () => {
      const t = ++aiToken;
      const session = token;
      set({ aiBusy: true });
      try {
        for (let i = 0; i < 60; i++) {
          /* l'IA aspetta che le carte giocate abbiano finito la loro sequenza, poi "pensa" */
          const animating = playQueue.length > 0;
          await showsIdle();
          if (t !== aiToken || session !== token) return;
          await wait(animating ? MATCH_TIMING.aiThink * 0.6 : MATCH_TIMING.aiThink);
          if (t !== aiToken || session !== token) return;
          while (get().fallen) {
            await wait(150);
            if (t !== aiToken || session !== token) return;
          }
          const m = get().match;
          if (!m || m.status !== 'playing' || controllerOf(m, m.battle.turn) !== 'ai') break;
          const p = m.battle.turn;
          let res = apply(p, aiCommand(m, p));
          if (!res.ok) res = apply(p, { type: 'endTurn' });
          if (!res.ok || res.match.battle.turn !== p) break;
        }
      } finally {
        if (t === aiToken) set({ aiBusy: false });
      }
    },
  };
});

export { pKey };
export default useMatchStore;
