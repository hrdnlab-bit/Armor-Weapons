/**
 * fate/match/matchStore.js — Stato della partita singola di /fate.
 *
 * Ogni mossa è un comando applicato da logic/match.js (`dispatch`). Il giocatore umano
 * manda comandi dall'interfaccia, l'IA li sceglie con `aiCommand`, l'amico in una stanza online
 * li manda dalla rete (online/room.js, collegata qui con `setNet`).
 *
 * La logica non aspetta mai le animazioni: `match` cambia subito. Quello che si VEDE (ATK, DEF, PA,
 * maledizioni, Cavaliere in campo) è `shown`: una copia della battaglia che si aggiorna solo quando
 * l'animazione che ha causato il cambiamento è finita. Carte, attacchi, veleni e ingressi passano
 * tutti dalla stessa coda, una animazione alla volta.
 * Le pause (IA che pensa, Cavaliere che cade, carta mostrata al centro) sono timer
 * annullabili, ripresi dopo un ricaricamento della pagina.
 */
import { create } from 'zustand';
import {
  createMatch, dispatch, aiCommand, pendingFall, deserializeMatch, controllerOf,
} from '../logic/match';
import { createPlayer, createAiOpponent, randomCatalogDeck, isValidDeck } from '../logic/players';
import { pKey, getEffectiveStats } from '../../engine';
import { play, playDeal } from '../audio/fateAudio';
import { MATCH_TIMING, PLAY_ANIM } from '../config';
import { cineFor, cineDuration, CINE_FX, fxDuration, attackDuration } from '../scene/cine/timing';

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
/**
 * `battles`: stati della battaglia [dopo, prima] per dare il nome al Cavaliere bersaglio degli effetti
 * (se il Cavaliere è appena caduto si usa quello di prima).
 */
function describe(events, names, battles = []) {
  const who = (n) => names[n] ?? `G${n}`;
  const knightName = (n) => {
    for (const b of battles) { const k = b?.[n === 1 ? 'p1' : 'p2']?.activeCard; if (k) return k.name; }
    return who(n);
  };
  const out = [];
  for (const ev of events) {
    switch (ev.type) {
      case 'coin': out.push(LA('coin', ev.firstTurn, { name: who(ev.firstTurn) })); break;
      case 'knightDraw': out.push(LA('knight', ev.playerNum, { name: who(ev.playerNum), card: ev.card.name })); break;
      case 'equip': out.push(LA('equip', ev.playerNum, { name: who(ev.playerNum), card: ev.card.name })); break;
      case 'discardWeapon': out.push(LA('discard', ev.playerNum, { name: who(ev.playerNum) })); break;
      case 'terrainActivated': out.push(L('terrain', { card: ev.card.name })); break;
      case 'terrainExpired': if (!ev.replaced) out.push(L('terrainGone')); break;
      case 'attack': if (!ev.missed) out.push(LA('attack', ev.playerNum, { name: who(ev.playerNum), dmg: ev.damage }) + (ev.knightDied ? L('felled') : '')); break;
      case 'knightDeath':
        if (!events.some((e) => e.type === 'attack' && e.knightDied && e.enemyNum === ev.playerNum)) out.push(L('fell', { k: ev.name ?? knightName(ev.playerNum) }));
        break;
      case 'fx': {
        const vars = { card: ev.card ?? '', k: knightName(ev.target), n: ev.n ?? 0, m: ev.m ?? 0, turns: ev.turns ?? 0, roll: ev.roll ?? '', terrain: ev.terrain ?? '', tc: ev.target_card ?? '' };
        const line = t(`game.fx.${ev.key}`, vars);
        if (!line.startsWith('game.fx.')) out.push(line);
        break;
      }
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

/**
 * Distribuzione: un suono per ogni carta, allo stesso ritmo dell'animazione della mano
 * (MatchScene usa DEAL_GAP per far partire le carte una dopo l'altra). Prima le carte del
 * giocatore, poi, dopo una piccola pausa, quelle dell'avversario.
 */
export const DEAL_GAP = 0.22;
const DEAL_PAUSE = 0.25;
function dealCards(mine, theirs, delay = 0) {
  try {
    if (mine > 0) playDeal(mine, DEAL_GAP, delay);
    if (theirs > 0) playDeal(theirs, DEAL_GAP, delay + (mine > 0 ? mine * DEAL_GAP + DEAL_PAUSE : 0), 0.8);
  } catch { /* audio non disponibile */ }
  return (mine * DEAL_GAP) + (theirs > 0 ? DEAL_PAUSE + theirs * DEAL_GAP : 0);
}
/** Carte arrivate in mano dopo un comando (3 a inizio turno, +1/+2 dagli effetti) */
function dealSounds(before, after) {
  dealCards(Math.max(0, handCount(after, 1) - handCount(before, 1)), Math.max(0, handCount(after, 2) - handCount(before, 2)));
}
/** Pausa tra il mescolare e la prima carta della distribuzione iniziale (secondi) */
export const INTRO_DEAL_DELAY = 0.55;

/* Stanza online (fate/online/room.js) oppure null. Host: il motore gira qui e ogni mossa viene raccontata
   all'ospite. Ospite: niente motore, le mosse si chiedono e arrivano già applicate (applyRemote). */
let net = null;
export const setNet = (n) => { net = n; };

/** Cavaliere caduto da rimpiazzare: all'ospite lo dice l'host (`falling`) */
const fallOf = (match) => (match.falling !== undefined ? match.falling : pendingFall(match));

/** La battaglia da mostrare: quella vera, oppure quella di prima finché l'animazione non è finita */
export const shownBattle = (s) => s.shown ?? s.match?.battle;

/**
 * Avviso quando una carta tua ha funzionato ma non si vede: il bonus di un'Arma o di uno Scudo nascosto
 * dal terreno (Catene Infernali e simili) o dal tetto, oppure una pesca senza più carte nel mazzo.
 */
function noteFor(b, res) {
  const no = res.events.find((e) => e.type === 'fx' && e.key?.startsWith('nodraw') && e.by === 1);
  if (no) return t(`game.fx.${no.key}`, { card: no.card ?? '' });
  const stat = { arma: 'atk', scudo: 'def' }[res.card?.type];
  const a = res.match.battle;
  const [k0, k1] = [b.p1.activeCard, a.p1.activeCard];
  if (!stat || !k0 || !k1 || k0.id !== k1.id) return null;
  const raw = k1[stat] - k0[stat];
  const seen = getEffectiveStats(k1, a.activeTerrain, a.p2.activeCard)[stat] - getEffectiveStats(k0, b.activeTerrain, b.p2.activeCard)[stat];
  if (raw > 0 && seen < raw && a.activeTerrain) return t('game.hiddenBonus', { n: raw, stat: t(`stats.${stat}`), terrain: a.activeTerrain.card?.name ?? '' });
  return null;
}

let token = 0;            // sessione della partita: invalida timer vecchi (nuova partita, uscita)
let aiToken = 0;          // invalida i turni IA vecchi
let showcaseTimer = null;  // sicurezza: se la scena non chiude l'animazione, la coda avanza da sola
let showSeq = 0;
let noteSeq = 0;
let playQueue = [];         // carte da mostrare in sequenza: { id, card, by, effectType, dest: 'grave'|'terrain', from }
let idleWaiters = [];
const SHOW_TOTAL_MS = (PLAY_ANIM.in + PLAY_ANIM.hold + PLAY_ANIM.out) * 1000;

const useMatchStore = create((set, get) => {
  function persist() {
    if (net) { net.save(); return; }      // la partita salvata contro l'IA non si tocca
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
      set({ shown: null, arriving: [], doomed: null });
      const w = idleWaiters; idleWaiters = [];
      w.forEach((r) => r());
      return;
    }
    /* il Cavaliere nuovo c'è da quando comincia il suo ingresso (resta nascosto finché non si posa) */
    if (item.dest === 'entrance') applyAfter(item);
    set({ showcase: item, ...queueState() });
    /* sicurezza: il doppio della durata prevista (il rallentatore allunga le sequenze) */
    showcaseTimer = setTimeout(() => {
      if (item.dest === 'entrance') set((st) => ({ entering: st.entering.filter((id) => id !== item.card.id) }));
      finishShow(item.id);
    }, showMs(item) * 2 + 1500);
  }
  /** L'animazione ha mostrato il suo effetto: ora i numeri (e le carte pescate) cambiano sullo schermo */
  function applyAfter(item) {
    if (item.applied) return;
    item.applied = true;
    const patch = {};
    if (item.after) { patch.shown = item.after; patch.doomed = null; }
    if (item.release?.length) patch.arriving = get().arriving.filter((id) => !item.release.includes(id));
    set(patch);
    if (item.deal) dealCards(...item.deal);
    if (item.note) set({ notice: item.note });
  }
  /** Il colpo arriva: numero del danno, lampo, suono */
  function impact(item) {
    if (item.hit) return;
    item.hit = true;
    set({ lastHit: { target: item.target, damage: item.damage, missed: item.missed, back: item.back, id: `hit-${item.id}` } });
    if (!item.missed) sound(item.damage >= 5 ? 'hitHeavy' : 'hit');
    if (item.died) sound('fall', { delay: 0.3 });
  }
  function finishShow(id) {
    if (playQueue[0]?.id !== id) return;
    const done = playQueue.shift();
    if (done.dest === 'attack') impact(done);
    applyAfter(done);
    if (done.dest === 'terrain') set({ landedTerrain: done.terrain });
    nextShow();
  }
  /** Durata prevista dell'animazione di una voce della coda (ms) */
  function showMs(item) {
    if (item.dest === 'attack') return attackDuration() * 1000;
    if (item.dest === 'fx') return fxDuration(item.list) * 1000;
    const cine = cineDuration(item.card?.catalogId) * 1000;
    if (item.dest === 'entrance') return cine;
    return SHOW_TOTAL_MS + Math.max(0, cine - PLAY_ANIM.hold * 1000);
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
    set({ shown: null, arriving: [], doomed: null });
    const w = idleWaiters; idleWaiters = [];
    w.forEach((r) => r());
  }
  /** Promessa risolta quando nessuna carta è più in animazione */
  const showsIdle = () => (playQueue.length ? new Promise((r) => idleWaiters.push(r)) : Promise.resolve());

  /** Cavaliere a 0 DEF: si mostra la caduta, poi il sistema lo rimpiazza */
  async function handleFall(target) {
    set({ fallen: target });               // da subito nessuno può muovere
    const t = token;
    await showsIdle();                     // prima si vede il colpo (o il veleno), poi la caduta
    if (t !== token || get().fallen !== target || !get().match) return;
    set({ fallShown: target });
    if (net?.isGuest()) return;           // il rimpiazzo lo manda l'host
    await wait(MATCH_TIMING.fall);
    if (t !== token || get().fallen !== target || !get().match) return;
    apply(0, { type: 'resolveFall', target });
    set({ fallen: null, fallShown: null });
    persist();
    /* un'altra caduta in coda (Valanga su entrambi, Martirio, Spine…) */
    const next = get().match && pendingFall(get().match);
    if (next && get().match.status === 'playing') handleFall(next);
  }

  /** Applica un comando e aggiorna effetti, suoni, registro. Ritorna il risultato. */
  function apply(actor, cmd) {
    const before = get().match;
    const res = dispatch(before, actor, cmd);
    if (!res.ok) return res;
    net?.applied({ actor, cmd, res });
    return commit(before, actor, cmd, res);
  }

  /** Mette in scena una mossa già applicata dal motore (qui o dall'host della stanza) */
  function commit(before, actor, cmd, res) {
    const lines = describe(res.events, names(), [res.match.battle, before.battle]);
    const patch = { match: res.match, notice: null };
    const was = get().shown ?? before.battle;       // quello che si vede adesso
    const items = [];                               // animazioni di questa mossa, in ordine
    const add = (card, by, effectType, dest = 'grave', extra = {}) => items.push({ id: ++showSeq, card, by, effectType, dest, ...extra });
    if (cmd.type === 'attack') {
      const ev = res.events.find((e) => e.type === 'attack');
      const target = actor === 1 ? 2 : 1;
      const [ka, kb] = [before, res.match].map((m) => m.battle[actor === 1 ? 'p1' : 'p2'].activeCard);
      /* danni di ritorno (Specchio dell'Anima, Scudo Spinato) */
      const back = res.events.filter((e) => e.type === 'fx' && (e.key === 'mirror' || e.key === 'prick')).reduce((n, e) => n + (e.n ?? 0), 0);
      const lost = before.battle[target === 1 ? 'p1' : 'p2'].activeCard;
      add(ka ?? kb, actor, 'attack', 'attack', { target, foe: lost, damage: res.damage ?? ev?.damage ?? 0, missed: !!(res.missed ?? ev?.missed), back, mirror: res.events.some((e) => e.key === 'mirror'), died: res.knightDied });
    }
    /* effetti con una piccola sequenza propria (tick dei veleni, Devastazione) */
    const cfx = res.events.filter((e) => e.type === 'fx' && CINE_FX[e.key]);
    if (cfx.length) add(null, actor, 'fx', 'fx', { list: cfx });
    if (lines.length) patch.log = [...get().log, ...lines].slice(-LOG_MAX);

    if (cmd.type === 'play' && res.card) {
      const g = { ...get().graves };
      if (res.card.type !== 'terreno') g[actor] = [...g[actor], res.card].slice(-GRAVE_MAX);
      patch.graves = g;
      /* gli eventi 'fx' della carta (tiro del dado, carta rubata…) servono alla sua sequenza */
      if (res.card.type !== 'terreno') add(res.card, actor, res.effectType, 'grave', { fx: res.events.filter((e) => e.type === 'fx') });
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
      add(ev.card, ev.playerNum, 'terrain', 'terrain', {
        from: 'deck',
        terrain: { card: ev.card, owner: ev.playerNum, turns: active?.card?.itemId === ev.card.itemId ? active.turns : 3 },
      });
    }
    if (cmd.type === 'endTurn') {
      sound('turn');
      if (res.match.status === 'playing') patch.turnNote = { by: actor, id: ++noteSeq };
    }
    if (cmd.type === 'resolveFall' || cmd.type === 'drawKnight') sound('place', { volume: 0.8 });
    /* Cavalieri nuovi in campo con un ingresso cinematico */
    for (const k of ['p1', 'p2']) {
      const prev = before.battle[k].activeCard;
      const now = res.match.battle[k].activeCard;
      if (!now || now.id === prev?.id || cineFor(now.catalogId)?.kind !== 'entrance') continue;
      patch.entering = [...(patch.entering ?? get().entering), now.id];
      add(now, k === 'p1' ? 1 : 2, 'knight', 'entrance');
    }
    /* carte pescate da una carta giocata (Fortuna, Dado…): arrivano in mano a effetto finito, non sotto l'animazione */
    const fresh = cmd.type === 'play' && items.length
      ? res.match.battle.p1.weaponSlots.filter((c) => c && !before.battle.p1.weaponSlots.some((o) => o?.id === c.id)).map((c) => c.id) : [];
    const last = items.at(-1) ?? playQueue.at(-1);
    if (last && cmd.type === 'play' && actor === 1) last.note = noteFor(before.battle, res);
    if (last) {
      last.after = res.match.battle;
      if (items.length && fresh.length) {
        last.release = fresh;
        last.deal = [fresh.length, 0];
        patch.arriving = [...get().arriving, ...fresh];
      }
      patch.shown = last.applied ? res.match.battle : was;
    } else patch.shown = null;
    /* Sottrai contro di te: le carte distrutte restano in mano finché la sequenza non le porta via */
    if (items.length && res.events.some((e) => e.type === 'fx' && e.key === 'wipe' && e.target === 1)) patch.doomed = before.battle.p1.weaponSlots;
    if (!fresh.length) dealSounds(before, res.match);
    set(patch);
    if (items.length) {
      const idle = playQueue.length === 0;
      playQueue.push(...items);
      if (idle) nextShow(); else set(queueState());
    }
    persist();
    if (res.knightDied && cmd.type !== 'resolveFall' && !get().fallen) handleFall(fallOf(res.match));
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
    online: null,               // stanza online: { role, code, canPlay } (la scrive online/room.js)
    match: null,
    graves: { 1: [], 2: [] },   // carte usate o distrutte (pila degli scarti, a faccia in su)
    log: [],
    fallen: null,
    aiBusy: false,
    lastHit: null,
    showcase: null,             // carta in animazione adesso (testa della coda)
    entering: [],               // Cavalieri (id) nascosti in attesa della loro sequenza d'ingresso
    shown: null,                // battaglia mostrata mentre un'animazione è in corso (vedi shownBattle)
    doomed: null,               // la tua mano com'era prima di Sottrai, finché l'animazione non la porta via
    arriving: [],               // carte pescate (id) che entrano in mano a fine animazione
    fallShown: null,            // Cavaliere che sta cadendo sullo schermo (fallen: già deciso dal motore)
    turnNote: null,             // il turno è appena passato: { by, id }
    startTip: null,             // promemoria dei comandi a inizio partita

    /** La sequenza della carta `id` ha finito il suo effetto: i numeri possono cambiare */
    effectDone: (id) => { if (playQueue[0]?.id === id) applyAfter(playQueue[0]); },
    /** Il colpo dell'attacco `id` è arrivato a segno */
    attackImpact: (id) => { if (playQueue[0]?.id === id) impact(playQueue[0]); },

    /** La sequenza d'ingresso del Cavaliere `cardId` è finita: compare e la coda avanza */
    entranceDone: (id, cardId) => {
      set((st) => ({ entering: st.entering.filter((x) => x !== cardId) }));
      finishShow(id);
    },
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
        log: match ? data.log ?? [] : [], fallen: null, fallShown: null, turnNote: null, startTip: null, aiBusy: false, lastHit: null,
        showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null, notice: null, preview: null, coin: null, intro: null, entering: [],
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
        match, graves: { 1: [], 2: [] }, log: describe(events, { 1: p1.name, 2: p2.name }, [match.battle]), fallen: null, fallShown: null, turnNote: null, startTip: null,
        aiBusy: false, lastHit: null, showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null, notice: null, preview: null,
        coin: null, deckName: deckName ?? null,
        entering: ['p1', 'p2'].map((k) => match.battle[k].activeCard).filter((c) => c && cineFor(c.catalogId)?.kind === 'entrance').map((c) => c.id),
        /* la distribuzione aspetta che il tavolo sia visibile (fine della schermata di caricamento): reveal() */
        intro: { id: match.id, done: false },
      });
      persist();
    },

    /**
     * Il tavolo è visibile (FatePage, fine del caricamento): mescola, distribuisce le carte
     * (suoni e animazione insieme), poi la moneta del primo turno e, se tocca a lei, l'IA.
     */
    reveal: (matchId) => {
      const { intro, match } = get();
      if (!intro || intro.done || !match || intro.id !== matchId) return;
      const my = token;
      set({ intro: { ...intro, done: true, at: performance.now() } });
      sound('shuffle');
      const dealt = dealCards(handCount(match, 1), handCount(match, 2), INTRO_DEAL_DELAY);
      const coinAt = (INTRO_DEAL_DELAY + dealt + 0.3) * 1000;
      setTimeout(async () => {
        if (my !== token) return;
        /* ingressi cinematici dei primi Cavalieri, poi la moneta. Chi colpisce l'altro entrando
           (Ragnar: Terrore) va per ultimo, così il bersaglio è già sul tavolo */
        const waiting = get().entering;
        const order = ['p1', 'p2'].sort((a, b) => (get().match?.battle[a].activeCard?.catalogId === 'K010') - (get().match?.battle[b].activeCard?.catalogId === 'K010'));
        for (const k of order) {
          const c = get().match?.battle[k].activeCard;
          if (c && waiting.includes(c.id)) showcase(c, k === 'p1' ? 1 : 2, 'knight', 'entrance');
        }
        if (waiting.length) { await showsIdle(); await wait(250); }
        if (my !== token) return;
        set({ coin: { first: match.firstTurn, id: Date.now() } });
        sound('coins', { volume: 0.6 });
        setTimeout(() => { if (my === token) set({ coin: null, startTip: Date.now() }); }, MATCH_TIMING.coin);
        setTimeout(() => { if (my === token) set({ startTip: null }); }, MATCH_TIMING.coin + MATCH_TIMING.startTip);
        setTimeout(() => { if (my === token) set({ intro: { ...get().intro, ready: true } }); }, MATCH_TIMING.coinStart);
        if (net) setTimeout(() => { if (my === token) net?.revealed(); }, MATCH_TIMING.coinStart);
        if (controllerOf(match, match.battle.turn) === 'ai') setTimeout(() => { if (my === token) kick(); }, MATCH_TIMING.coinStart);
      }, coinAt);
    },

    /** Rivincita con un nuovo avversario e lo stesso mazzo */
    rematch: () => {
      const m = get().match;
      get().start({ deck: m?.players[1].deck, playerName: m?.players[1].name, difficulty: m?.players[2]?.difficulty });
    },

    /* ═══════ Stanza online ═══════ */
    /** Nuova partita (`fresh`: si distribuisce) o stato completo dopo un rientro */
    onlineStart: ({ match, fresh = false, events = [], graves, log }) => {
      token++;
      clearShows();
      const same = get().match?.id === match.id;
      const start = describe(events, { 1: match.players[1].name, 2: match.players[2].name }, [match.battle]);
      set({
        match, graves: graves ?? { 1: [], 2: [] }, log: fresh ? start : log ?? (same ? get().log : []),
        fallen: null, fallShown: null, turnNote: null, startTip: null, aiBusy: false, lastHit: null, showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null,
        notice: null, preview: null, coin: null, deckName: null,
        entering: fresh ? ['p1', 'p2'].map((k) => match.battle[k].activeCard).filter((c) => c && cineFor(c.catalogId)?.kind === 'entrance').map((c) => c.id) : [],
        intro: fresh ? { id: match.id, done: false } : null,
      });
      persist();
      const f = fallOf(match);
      if (f) handleFall(f);
    },
    /** Ospite: una mossa già applicata dall'host */
    applyRemote: ({ actor, cmd, res }) => {
      const before = get().match;
      if (!before) return;
      commit(before, actor, cmd, res);
      if (cmd.type === 'resolveFall') {
        const f = fallOf(res.match);
        set({ fallen: null, fallShown: null });
        if (f) handleFall(f);                 // doppia caduta: la seconda si vede dopo
      }
    },
    /** Host: mossa chiesta dall'ospite, controllata dal motore */
    remoteCommand: (cmd) => {
      const { match, online } = get();
      if (!match || !online?.canPlay) return { ok: false, reason: 'not-your-turn' };
      return apply(2, cmd);
    },
    /** Host: tempo scaduto, il turno passa */
    forceEndTurn: () => { const { match, fallen } = get(); if (match && !fallen) apply(match.battle.turn, { type: 'endTurn' }); },
    /** Partita decisa fuori dal motore: 'abandon' o 'timeout' (avversario scollegato) */
    onlineEnd: (outcome, endReason) => {
      const { match } = get();
      if (!match || match.status === 'over') return;
      token++;                  // niente più rimpiazzi o monete in arrivo
      set({ match: { ...match, status: 'over', outcome, endReason }, fallen: null, fallShown: null });
      sound(outcome === 'win' ? 'coins' : 'defeat', { delay: 0.2 });
      persist();
    },
    /** La stanza si chiude: il tavolo resta vuoto (la partita contro l'IA salvata non si tocca) */
    onlineClear: () => {
      token++;
      clearShows();
      set({ online: null, match: null, graves: { 1: [], 2: [] }, log: [], fallen: null, fallShown: null, turnNote: null, startTip: null, aiBusy: false, showcase: null, inFlight: [], terrainPending: 0, landedTerrain: null, preview: null, notice: null, coin: null, intro: null, entering: [] });
    },
    deny: (reason) => { set({ notice: reasonText(reason) }); sound('deny'); },

    leave: () => {
      token++;
      clearShows();
      set({ inFlight: [], terrainPending: 0, landedTerrain: null, match: null, graves: { 1: [], 2: [] }, log: [], fallen: null, fallShown: null, turnNote: null, startTip: null, coin: null, aiBusy: false, showcase: null, preview: null, entering: [] });
      persist();
    },

    /** Il giocatore umano può agire adesso? */
    canAct: () => {
      const { match, fallen, aiBusy, online, intro } = get();
      if (intro && !intro.ready) return false;                 // prima si vede chi inizia (moneta), poi si gioca
      if (online && !online.canPlay) return false;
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
      if (net?.isGuest()) {
        /* controllo subito qui (risposta immediata), poi decide l'host */
        const reason = get().blockReason(cmd);
        if (reason) { get().deny(reason); return { ok: false, reason }; }
        net.ask(cmd);
        return { ok: true };
      }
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

/* solo in sviluppo: il browser di prova pilota la partita da qui (stesso modulo dell'app, anche dopo un HMR) */
if (import.meta.env.DEV && typeof window !== 'undefined') window.__matchStore = useMatchStore;

export { pKey };
export default useMatchStore;
