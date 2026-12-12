/**
 * fate/online/room.js — Stanza per giocare con un amico (codice invito).
 *
 * Solo Supabase Realtime, nessuna tabella: un canale per stanza, Presence per sapere chi c'è,
 * Broadcast per i messaggi. Chi crea la stanza è l'HOST: fa girare il motore e manda lo stato;
 * l'OSPITE manda solo richieste ("gioca lo slot 2") che l'host controlla con il motore.
 *
 * Messaggi (evento "m"): { k: chiave di chi scrive, t: tipo, … }
 *   ospite → host   hello {name, deck, forfeit}  ready  move {n, cmd}  resign  rematch  resync  hb  bye
 *   host → ospite   sync {seq, fresh, …}  act {seq, …}  end {seq, outcome, reason}  no {n, reason}
 *                   full {to}  hb {seq, left, ready}  rematch  bye
 *
 * Ogni mossa ha un numero (seq): se all'ospite ne manca una chiede lo stato completo.
 * La stanza resta salvata nel browser: chi ricarica rientra da solo con lo stesso codice.
 * Niente ELO né premi: è una partita amichevole (l'host, volendo, potrebbe barare).
 */
import { create } from 'zustand';
import { supabase } from '../../services/supabase';
import { createMatch } from '../logic/match';
import { createPlayer, isValidDeck } from '../logic/players';
import useMatchStore, { setNet } from '../match/matchStore';
import { t } from '../../i18n';
import {
  viewForGuest, matchFromView, moveForGuest, moveFromWire, packEvents, packGraves, unpack, cleanIntent,
  flipOutcome,
} from './wire';
import { makeCode, parseCode } from './code';
import { recordKey, readRecord } from './savedRoom';

export const GRACE_S = 60;            // avversario scollegato: dopo questo tempo vinci a tavolino
export const TURN_S = 90;             // timer di turno (facoltativo)
const BEAT_MS = 4000;                 // battito
const SILENT_MS = 14000;              // senza messaggi da così tanto = scollegato

const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');

const cleanName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);

const EMPTY = {
  phase: 'idle',        // idle | waiting (host da solo) | joining (ospite) | playing | full | elsewhere
  code: null, role: null, timer: false,
  joined: false,        // collegati al canale
  slow: false,          // ospite: l'host non risponde
  foe: null,            // nome dell'avversario
  foeOnline: false, foeLeft: false,
  countdown: null,      // secondi alla vittoria a tavolino
  turnLeft: null,       // secondi rimasti per il turno
  wantRematch: false, foeWantsRematch: false,
};
const useRoom = create(() => ({ ...EMPTY }));
export default useRoom;

/* ═══════ Stato interno della sessione (una alla volta) ═══════ */
let S = null;
let closing = Promise.resolve();      // chiusura del canale precedente: lo stesso nome non si riapre prima
const store = () => useMatchStore.getState();
const room = () => useRoom.getState();
const set = (p) => useRoom.setState(p);

function save(patch) {
  if (!S || S.passive) return;
  S.rec = { ...S.rec, ...patch, at: Date.now() };
  try { localStorage.setItem(recordKey(S.userId), JSON.stringify(S.rec)); } catch { /* storage pieno */ }
}

function post(type, data = {}) {
  if (!S?.joined || S.passive) return;
  Promise.resolve(S.ch.send({ type: 'broadcast', event: 'm', payload: { k: S.rec.key, t: type, ...data } })).catch(() => {});
}

/** Stato che il tavolo guarda per sapere se si può giocare */
function refreshTable() {
  if (!S) return;
  const { foeOnline, joined } = room();
  const next = { role: S.rec.role, code: S.rec.code, canPlay: !!(S.ready && S.foeReady && foeOnline && joined && !S.pending) };
  const cur = store().online;
  if (!cur || cur.canPlay !== next.canPlay || cur.code !== next.code || cur.role !== next.role) useMatchStore.setState({ online: next });
}

/* ═══════ Collegamento ═══════ */
function dropChannel(ch) {
  if (!ch) return;
  const gone = Promise.resolve(supabase.removeChannel(ch)).catch(() => {});
  closing = Promise.race([gone, new Promise((r) => setTimeout(r, 1500))]);
}

async function connect() {
  const me = S;
  me.triedAt = performance.now();
  me.joined = false;
  me.synced = false;
  set({ joined: false });
  refreshTable();
  const old = me.ch;
  me.ch = null;
  const turn = ++me.connectN;
  dropChannel(old);
  await closing;
  if (S !== me || me.connectN !== turn) return;
  const ch = supabase.channel(`aw-room-${me.rec.code}`, {
    config: { broadcast: { self: false }, presence: { key: me.rec.key } },
  });
  me.ch = ch;
  const live = () => S === me && me.ch === ch;
  ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (live()) receive(payload); })
    .on('presence', { event: 'sync' }, () => { if (live()) onPresence(); })
    .subscribe((status) => {
      if (!live()) return;
      me.joined = status === 'SUBSCRIBED';
      me.joinedAt = performance.now();
      set({ joined: me.joined });
      if (me.joined) Promise.resolve(ch.track({ role: me.rec.role, sid: me.sid, at: me.bornAt })).catch(() => {});
      refreshTable();
    });
}

/** Chi c'è nella stanza. La stessa stanza aperta in due schede: comanda la prima, l'altra aspetta. */
function onPresence() {
  const state = S.ch.presenceState();
  const mine = state[S.rec.key] ?? [];
  const passive = mine.some((m) => m.sid && m.sid !== S.sid && (m.at < S.bornAt || (m.at === S.bornAt && m.sid < S.sid)));
  if (S.passive && !passive) { restart(); return; }       // l'altra scheda si è chiusa: tocca a questa
  S.passive = passive;
  if (passive) { S.synced = true; set({ phase: 'elsewhere', foeOnline: false }); refreshTable(); return; }
  const foeHere = !!S.foeKey && (state[S.foeKey]?.length ?? 0) > 0;
  if (S.foeHere && !foeHere) markFoe(false);              // ha chiuso la pagina: lo sappiamo subito
  S.foeHere = foeHere;
  if (!S.synced) {
    S.synced = true;
    if (S.rec.role === 'guest' && !S.gotSync) sayHello(); else beat();
  }
}

function restart() {
  const { rec, userId } = S;
  stop();
  begin(readRecord(userId) ?? rec, userId);
}

function markFoe(online) {
  if (online) { S.seenAt = performance.now(); S.goneFor = 0; }
  const r = room();
  if (r.foeOnline !== online || (online && r.countdown != null)) set(online ? { foeOnline: true, countdown: null } : { foeOnline: false });
  refreshTable();
}

const sayHello = () => {
  S.helloAt = performance.now();
  post('hello', { name: S.rec.name, deck: S.rec.deck, forfeit: !!S.rec.forfeit });
};
const beat = () => { S.beatAt = performance.now(); post('hb', { seq: S.seq, left: S.turnLeft, ready: S.ready }); };

/* ═══════ Ogni secondo: battito, scollegamenti, timer ═══════ */
function tick() {
  if (!S) return;
  const now = performance.now();
  const dt = now - S.tickAt;
  S.tickAt = now;
  /* la scheda era sospesa (telefono bloccato, altra app): il tempo perso non conta contro l'avversario */
  if (dt > 5000) { S.seenAt = now; S.goneFor = 0; }
  if (!S.joined) {
    S.seenAt = now;
    if (now - S.triedAt > 7000) connect();
    return;
  }
  if (!S.synced && now - S.joinedAt > 4000) onPresence();
  if (S.passive || !S.synced) return;
  if (now - S.beatAt >= BEAT_MS) beat();
  if (S.rec.role === 'guest' && !S.gotSync && room().phase !== 'full') {
    if (now - S.helloAt > 3000) sayHello();
    if (now - S.startedAt > 12000 && !room().slow) set({ slow: true });
  }
  if (S.pending && now - S.pending.at > 5000) { S.pending = null; post('resync'); refreshTable(); }
  if (!S.foeKey) return;

  const { match, fallen } = store();
  const playing = match?.status === 'playing';
  if (room().foeOnline && now - S.seenAt > SILENT_MS) markFoe(false);
  if (playing && !room().foeOnline) {
    S.goneFor += Math.min(dt, 2000) / 1000;
    const left = Math.max(0, Math.ceil(GRACE_S - S.goneFor));
    set({ countdown: left });
    if (left <= 0) {
      if (S.rec.role === 'guest') save({ forfeit: true });
      finish('win', 'timeout');
      return;
    }
  }
  /* timer di turno: lo tiene l'host, l'ospite lo fa solo scorrere sullo schermo */
  if (S.rec.timer && playing && S.ready && S.foeReady) {
    const id = turnId(match);
    if (S.turnId !== id) { S.turnId = id; S.turnLeft = TURN_S; }
    else if (room().foeOnline && !fallen) S.turnLeft = Math.max(0, S.turnLeft - dt / 1000);
    set({ turnLeft: Math.ceil(S.turnLeft) });
    if (S.turnLeft <= 0 && S.rec.role === 'host') store().forceEndTurn();
  }
}
const turnId = (match) => `${match.id}:${match.battle.turn}`;

/* ═══════ Messaggi ═══════ */
function receive(m) {
  if (!m || typeof m !== 'object' || !m.k || m.k === S.rec.key || S.passive) return;
  if (S.rec.role === 'host') fromGuest(m); else fromHost(m);
}

function fromGuest(m) {
  if (m.t === 'hello') {
    if (S.foeKey && S.foeKey !== m.k) { post('full', { to: m.k }); return; }
    if (!isValidDeck(m.deck)) return;
    S.foeKey = m.k;
    S.foeHere = (S.ch.presenceState()[m.k]?.length ?? 0) > 0;
    const guest = { key: m.k, name: cleanName(m.name) || t('online.friend'), deck: { knights: [...m.deck.knights], cards: [...m.deck.cards] } };
    save({ guest });
    set({ foe: guest.name, foeLeft: false });
    markFoe(true);
    const { match } = store();
    if (!match) { startMatch(); return; }
    /* aveva già vinto a tavolino mentre qui non c'era nessuno */
    if (m.forfeit && match.status === 'playing') finish('loss', 'timeout');
    sendSync(false);
    return;
  }
  if (m.k !== S.foeKey) return;
  markFoe(true);
  switch (m.t) {
    case 'ready': S.foeReady = true; refreshTable(); break;
    case 'hb':
      if (m.ready && !S.foeReady) { S.foeReady = true; refreshTable(); }
      /* è rimasto indietro (un messaggio perso) */
      if (m.seq !== S.seq && performance.now() - S.sentAt > 2500) sendSync(false);
      break;
    case 'resync': sendSync(false); break;
    case 'move': guestMove(m); break;
    case 'resign': if (store().match?.status === 'playing') finish('win', 'abandon'); break;
    case 'rematch': set({ foeWantsRematch: true }); tryRematch(); break;
    case 'bye': set({ foeLeft: true, foeOnline: false }); refreshTable(); break;
    default: break;
  }
}

async function guestMove(m) {
  const me = S;
  const cmd = cleanIntent(m.cmd);
  /* un Cavaliere sta cadendo: si aspetta che sia rimpiazzato */
  for (let i = 0; store().fallen && i < 120; i++) await new Promise((r) => setTimeout(r, 100));
  if (S !== me) return;
  const res = cmd ? store().remoteCommand(cmd) : { ok: false, reason: 'unknown-command' };
  if (!res.ok) post('no', { n: m.n, reason: res.reason });
}

function sendSync(fresh, events) {
  const { match, graves } = store();
  if (!match) return;
  S.sentAt = performance.now();
  post('sync', {
    seq: S.seq, fresh, timer: !!S.rec.timer, left: S.turnLeft, ready: S.ready, view: viewForGuest(match, S.rec.name),
    ...(fresh ? { events: packEvents(events) } : { graves: packGraves(graves) }),
  });
}

function fromHost(m) {
  if (m.t === 'full') { if (m.to === S.rec.key) set({ phase: 'full' }); return; }
  if (S.foeKey && S.foeKey !== m.k) return;
  if (m.t === 'sync') { onSync(m); return; }
  /* non ancora dentro, oppure vinto a tavolino e ora l'host è tornato: ci si ripresenta */
  if (!S.gotSync || S.rec.forfeit) { if (m.t === 'hb' && performance.now() - S.helloAt > 800) sayHello(); return; }
  markFoe(true);
  switch (m.t) {
    case 'act':
      if (m.seq <= S.seq) return;
      if (m.seq !== S.seq + 1) { post('resync'); return; }
      S.seq = m.seq;
      if (m.actor === 1 || m.cmd?.type === 'endTurn') S.pending = null;
      store().applyRemote(moveFromWire(m, t('game.you')));
      refreshTable();
      break;
    case 'no':
      if (S.pending?.n === m.n) { S.pending = null; store().deny(m.reason); post('resync'); refreshTable(); }
      break;
    case 'end': S.seq = m.seq; store().onlineEnd(flipOutcome(m.outcome), m.reason); break;
    case 'hb':
      if (m.ready && !S.foeReady) { S.foeReady = true; refreshTable(); }
      if (typeof m.left === 'number') S.turnLeft = m.left;
      if (m.seq > S.seq) post('resync');
      break;
    case 'rematch': set({ foeWantsRematch: true }); break;
    case 'bye': set({ foeLeft: true, foeOnline: false }); refreshTable(); break;
    default: break;
  }
}

/** Ospite: stato completo (inizio partita, rientro, messaggio perso) */
function onSync(m) {
  S.foeKey = m.k;
  S.foeHere = (S.ch.presenceState()[m.k]?.length ?? 0) > 0;
  const match = matchFromView(m.view, t('game.you'));
  const known = store().match;
  const first = !S.gotSync;
  S.gotSync = true;
  S.pending = null;
  S.rec.timer = !!m.timer;
  set({ phase: 'playing', foe: m.view.foe, foeLeft: false, slow: false, timer: !!m.timer });
  const newMatch = known?.id !== match.id;
  if (newMatch) { S.ready = false; S.foeReady = false; set({ wantRematch: false, foeWantsRematch: false, turnLeft: null }); }
  if (newMatch || m.seq !== S.seq || known.status !== match.status) {
    S.seq = m.seq;
    store().onlineStart({
      match, fresh: !!m.fresh, events: m.fresh ? unpack(m.events) : [],
      graves: m.graves ? unpack(m.graves) : undefined,
      log: first && S.rec.matchId === match.id ? S.rec.log : undefined,
    });
    if (!m.fresh) S.ready = true;
    save({ matchId: match.id, forfeit: false });
  }
  if (m.ready) S.foeReady = true;
  if (typeof m.left === 'number') { S.turnLeft = m.left; S.turnId = turnId(match); }
  if (S.ready) post('ready');
  markFoe(true);
}

/* ═══════ Partita ═══════ */
function startMatch() {
  const { rec } = S;
  const p1 = createPlayer({ id: 'host', name: t('game.you'), kind: 'human', deck: rec.deck });
  const p2 = createPlayer({ id: 'guest', name: rec.guest.name, kind: 'remote', deck: rec.guest.deck });
  const { match, events } = createMatch({ p1, p2 });
  S.seq++;
  S.ready = false; S.foeReady = false; S.turnId = null; S.turnLeft = rec.timer ? TURN_S : null;
  set({ phase: 'playing', wantRematch: false, foeWantsRematch: false, turnLeft: null });
  store().onlineStart({ match, fresh: true, events });
  refreshTable();
  sendSync(true, events);
}

/** Fine decisa fuori dal motore: abbandono o avversario sparito (`outcome` dal nostro lato) */
function finish(outcome, reason) {
  if (S.rec.role === 'host') S.seq++;
  store().onlineEnd(outcome, reason);
  set({ countdown: null });
  if (S.rec.role === 'host') post('end', { seq: S.seq, outcome, reason });
}

function tryRematch() {
  const { wantRematch, foeWantsRematch } = room();
  if (S.rec.role === 'host' && wantRematch && foeWantsRematch && store().match?.status === 'over') startMatch();
}

/* quello che il tavolo (matchStore) chiede alla stanza */
const net = {
  isGuest: () => S?.rec.role === 'guest',
  /** Host: il motore ha applicato una mossa → si racconta all'ospite */
  applied: (move) => {
    if (S?.rec.role !== 'host') return;
    S.seq++;
    S.sentAt = performance.now();
    post('act', { seq: S.seq, ...moveForGuest(move, S.rec.name) });
  },
  /** Ospite: chiede una mossa all'host (una alla volta) */
  ask: (cmd) => {
    if (!S || S.pending) return;
    S.pending = { n: ++S.moveN, at: performance.now() };
    post('move', { n: S.pending.n, cmd });
    refreshTable();
  },
  save: () => {
    if (!S) return;
    const { match, graves, log } = store();
    if (S.rec.role === 'host') save({ table: match ? { match, graves, log: log.slice(-20), seq: S.seq } : null });
    else save({ log: log.slice(-20) });
  },
  /** Le carte sono distribuite e la moneta è caduta: da qui si può giocare */
  revealed: () => { if (!S) return; S.ready = true; post('ready'); beat(); refreshTable(); },
};

/* ═══════ Apertura e chiusura ═══════ */
function onWake() {
  if (!S || document.visibilityState === 'hidden') return;
  if (!S.joined || !supabase.realtime.isConnected()) connect(); else if (!S.passive) beat();
}

function begin(rec, userId) {
  stop();
  const now = performance.now();
  S = {
    rec, userId, sid: randomKey(), bornAt: Date.now(), ch: null, connectN: 0, joined: false, synced: false, passive: false,
    seq: rec.table?.seq ?? 0, foeKey: rec.role === 'host' ? rec.guest?.key ?? null : null, foeHere: false, seenAt: now, goneFor: 0,
    ready: false, foeReady: false, pending: null, moveN: 0, gotSync: false, sentAt: 0,
    helloAt: 0, beatAt: 0, tickAt: now, triedAt: now, joinedAt: now, startedAt: now, turnLeft: null, turnId: null,
  };
  setNet(net);
  set({ ...EMPTY, phase: rec.role === 'guest' ? 'joining' : 'waiting', code: rec.code, role: rec.role, timer: !!rec.timer, foe: rec.guest?.name ?? null });
  save({});
  if (rec.role === 'host' && rec.table?.match) {
    set({ phase: 'playing' });
    S.ready = true;
    store().onlineStart({ match: rec.table.match, graves: rec.table.graves, log: rec.table.log });
  }
  connect();
  S.interval = setInterval(tick, 1000);
  document.addEventListener('visibilitychange', onWake);
  window.addEventListener('online', onWake);
}

function stop() {
  if (!S) return;
  const me = S;
  clearInterval(me.interval);
  document.removeEventListener('visibilitychange', onWake);
  window.removeEventListener('online', onWake);
  S = null;
  store().onlineClear();      // prima di staccare la rete: la partita contro l'IA salvata non si tocca
  setNet(null);
  dropChannel(me.ch);
}

export const roomsAvailable = () => !!supabase;

/** Crea una stanza e ritorna il codice */
export function createRoom({ userId, name, deck, timer }) {
  const rec = { code: makeCode(), role: 'host', key: randomKey(), name: cleanName(name) || t('online.friend'), deck, timer: !!timer, guest: null, table: null };
  begin(rec, userId);
  return rec.code;
}

/** Entra in una stanza con il codice */
export function joinRoom({ code, userId, name, deck }) {
  begin({ code: parseCode(code), role: 'guest', key: randomKey(), name: cleanName(name) || t('online.friend'), deck, timer: false }, userId);
}

/** Torna nella stanza salvata in questo browser (ricarica, rientro). false = qui non c'è: serve scegliere il mazzo */
export function resumeRoom(code, userId) {
  if (S?.rec.code === code && S.userId === userId) return true;
  const rec = readRecord(userId);
  if (!rec || rec.closed || rec.code !== code) return false;
  begin(rec, userId);
  return true;
}

/** Si lascia la pagina ma la stanza resta: si può rientrare */
export function pauseRoom() {
  stop();
  set({ ...EMPTY });
}

/** Esce davvero: chi è in partita la perde */
export function closeRoom() {
  if (!S) return;
  if (store().match?.status === 'playing') {
    if (S.rec.role === 'host') finish('loss', 'abandon'); else post('resign');
  }
  post('bye');
  save({ closed: true, table: null });
  /* un attimo perché i messaggi partano prima di chiudere il canale */
  const ch = S.ch;
  S.ch = null;
  stop();
  if (ch) setTimeout(() => supabase.removeChannel(ch), 600);
  set({ ...EMPTY });
}

export function askRematch() {
  if (!S) return;
  set({ wantRematch: true });
  post('rematch');
  tryRematch();
}
