/**
 * fate/online/wire.js — La partita vista dall'ospite (funzioni pure, testate).
 *
 * L'interfaccia dà per scontato che il giocatore locale sia il numero 1. In una stanza l'host tiene la
 * partita vera (lui è l'1, l'ospite è il 2); all'ospite manda la stessa partita GIRATA, così anche lui è l'1.
 *
 *  - Le carte nascoste non partono: mano dell'avversario e ordine dei mazzi arrivano come dorsi.
 *  - Niente testi: nome e descrizione delle carte viaggiano come ID del catalogo e ognuno li legge
 *    nella propria lingua.
 */
import { CARD_CATALOG } from '../../game/data/cardCatalog';
import { cardFromCatalog } from '../../engine';
import { MATCH_VERSION, pendingFall } from '../logic/match';

const flipNum = (n) => (n === 1 ? 2 : n === 2 ? 1 : n);
export const flipOutcome = (o) => (o === 'win' ? 'loss' : o === 'loss' ? 'win' : o);

/* ═══════ Nomi delle carte ↔ ID ═══════ */
const ID_BY_NAME = new Map(CARD_CATALOG.map((c) => [c.name, c.catalogId]));
const TOKEN = '@card:';
const staticOf = new Map();
function staticCard(catalogId) {
  if (!staticOf.has(catalogId)) {
    const c = cardFromCatalog(catalogId);
    staticOf.set(catalogId, c ? { name: c.name, ...(c.desc ? { desc: c.desc } : null), ...(c.art ? { art: c.art } : null) } : null);
  }
  return staticOf.get(catalogId);
}

/** Copia senza testi e disegni: restano ID e numeri */
export function pack(v) {
  if (typeof v === 'string') return ID_BY_NAME.has(v) ? TOKEN + ID_BY_NAME.get(v) : v;
  if (Array.isArray(v)) return v.map(pack);
  if (!v || typeof v !== 'object') return v;
  const card = typeof v.catalogId === 'string';
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    if (card && (k === 'desc' || k === 'art' || (k === 'name' && ID_BY_NAME.get(x) === v.catalogId))) continue;
    out[k] = pack(x);
  }
  return out;
}

/** Il contrario: rimette i testi nella lingua di chi riceve */
export function unpack(v) {
  if (typeof v === 'string') return v.startsWith(TOKEN) ? staticCard(v.slice(TOKEN.length))?.name ?? '' : v;
  if (Array.isArray(v)) return v.map(unpack);
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = unpack(x);
  return typeof v.catalogId === 'string' ? { ...staticCard(v.catalogId), ...out } : out;
}

/* ═══════ Girare il punto di vista ═══════ */
const hidden = (c) => (c ? { id: c.id, type: 'nascosta', name: '', hidden: true } : null);
const backs = (n) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, type: 'nascosta', name: '', hidden: true }));

const PLAYER_FIELDS = ['playerNum', 'enemyNum', 'by', 'target', 'firstTurn', 'owner'];
function flipEvent(ev) {
  const e = { ...ev };
  for (const k of PLAYER_FIELDS) if (typeof e[k] === 'number') e[k] = flipNum(e[k]);
  /* solo in "endTurn" from/to sono giocatori; in "steal" sono slot */
  if (e.type === 'endTurn') { e.from = flipNum(e.from); e.to = flipNum(e.to); }
  if (e.type === 'gameOver') { e.outcome = flipOutcome(e.outcome); delete e.message; }
  if (e.type === 'weaponDraw' && e.playerNum === 2) e.card = hidden(e.card);      // pescata dall'host: coperta
  return e;
}
export const flipEvents = (events) => (events ?? []).map(flipEvent);
const flipCommand = (cmd) => (cmd?.target ? { ...cmd, target: flipNum(cmd.target) } : cmd);

/** Scarti (a faccia in su, quindi pubblici) dal lato dell'ospite */
export const packGraves = (g) => pack({ 1: g?.[2] ?? [], 2: g?.[1] ?? [] });
/** Eventi d'inizio partita dal lato dell'ospite */
export const packEvents = (events) => pack(flipEvents(events));

/** Vista della partita per l'ospite, pronta da spedire */
export function viewForGuest(match, hostName) {
  const b = match.battle;
  const side = (s, mine) => ({
    ...s, deck: s.deck.length, weaponDeck: s.weaponDeck.length,
    weaponSlots: mine ? s.weaponSlots : s.weaponSlots.map(hidden),
  });
  const view = pack({
    id: match.id, status: match.status, outcome: flipOutcome(match.outcome), endReason: match.endReason ?? null,
    firstTurn: flipNum(match.firstTurn), moves: match.history.length,
    falling: flipNum(pendingFall(match)),      // con due Cavalieri a terra l'ordine lo decide l'host
    avatars: { 1: match.players[2].avatar, 2: match.players[1].avatar },
    battle: {
      ...b, turn: flipNum(b.turn), outcome: flipOutcome(b.outcome),
      activeTerrain: b.activeTerrain ? { ...b.activeTerrain, owner: flipNum(b.activeTerrain.owner) } : b.activeTerrain,
      p1: side(b.p2, true), p2: side(b.p1, false),
    },
  });
  view.foe = String(hostName ?? '');
  return view;
}

/** Dalla vista ricevuta alla partita che usano scena e interfaccia */
export function matchFromView(view, myName) {
  const v = unpack(view);
  const side = (s) => ({ ...s, deck: backs(s.deck), weaponDeck: backs(s.weaponDeck) });
  return {
    version: MATCH_VERSION, id: v.id, seed: 0, rngState: 1,
    players: {
      1: { id: 'me', name: myName, kind: 'human', avatar: v.avatars?.[1] },
      2: { id: 'foe', name: view.foe, kind: 'remote', avatar: v.avatars?.[2] },
    },
    battle: { ...v.battle, p1: side(v.battle.p1), p2: side(v.battle.p2) },
    history: Array.from({ length: v.moves ?? 0 }, () => null),
    status: v.status, outcome: v.outcome, endReason: v.endReason, firstTurn: v.firstTurn, falling: v.falling, campaign: null,
  };
}

/** Una mossa applicata dall'host, vista dall'ospite */
export function moveForGuest({ actor, cmd, res }, hostName) {
  return {
    actor: flipNum(actor), cmd: flipCommand(cmd), view: viewForGuest(res.match, hostName),
    res: pack({
      events: flipEvents(res.events), card: res.card, damage: res.damage, missed: res.missed,
      effectType: res.effectType, knightDied: res.knightDied,
    }),
  };
}
export function moveFromWire({ actor, cmd, view, res }, myName) {
  return { actor, cmd, res: { ok: true, ...unpack(res), match: matchFromView(view, myName) } };
}

/** Le sole mosse che un ospite può chiedere; qualunque altra cosa si scarta */
const GUEST_COMMANDS = ['play', 'discard', 'attack', 'endTurn'];
export function cleanIntent(cmd) {
  if (!cmd || !GUEST_COMMANDS.includes(cmd.type)) return null;
  if (cmd.type === 'play' || cmd.type === 'discard') {
    return Number.isInteger(cmd.slot) && cmd.slot >= 0 && cmd.slot < 3 ? { type: cmd.type, slot: cmd.slot } : null;
  }
  return { type: cmd.type };
}
