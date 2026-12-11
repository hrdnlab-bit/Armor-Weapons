/**
 * fate/logic/match.js — Una partita singola: due giocatori, una battaglia, i comandi.
 *
 * Ogni mossa è un COMANDO serializzabile ({ type, slot? }) applicato dal motore.
 * Umano, IA e (in futuro) giocatore remoto passano tutti da `dispatch`:
 * l'IA si limita a scegliere un comando con `aiCommand`. La partita tiene lo stato
 * del generatore casuale e la cronologia dei comandi, quindi è riproducibile
 * (base per il multiplayer: il server riapplica gli stessi comandi).
 *
 * Funzioni pure: (match, …) → { ok, match, events, reason?, … }
 */
import {
  cardFromCatalog, aiNextAction, drawKnight, drawWeapons, pKey, other, equipBlockReason, attackBlockReason,
  getEffectiveStats, isAttackBlocked, hasBuff,
} from '../../engine';
import { difficultyOf } from './difficulty';
import { makeRng } from '../../engine/run/run';
import * as flow from './battleFlow';

export const MATCH_VERSION = 1;

/** Tipi di comando. `resolveFall` lo emette il sistema (in rete: il server), non un giocatore. */
export const COMMANDS = ['play', 'discard', 'attack', 'endTurn', 'drawKnight', 'drawWeapons', 'resolveFall'];

const clone = (o) => JSON.parse(JSON.stringify(o));
const fail = (match, reason) => ({ ok: false, match, events: [], reason });

/** Carte di gioco dal mazzo di un giocatore (ID del catalogo → carte del motore) */
function sideFromDeck(deck, rng) {
  return {
    knights: deck.knights.map((id) => cardFromCatalog(id, rng)),
    equipment: deck.cards.map((id) => cardFromCatalog(id, rng)),
  };
}

/** Mescola sul posto (Fisher–Yates) con l'rng della partita */
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Nuova partita.
 * @param {{ p1: object, p2: object, seed?: number, mods?: object, campaign?: object }} opts  giocatori da createPlayer;
 *   `mods`: modificatori della battaglia (engine/battle.js createBattle), `campaign`: dati della campagna
 */
export function createMatch({ p1, p2, seed, mods = null, campaign = null } = {}) {
  if (!p1 || !p2) throw new Error('servono due giocatori');
  const s = (seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
  const rng = makeRng(s);
  const side1 = sideFromDeck(p1.deck, rng);
  const side2 = sideFromDeck(p2.deck, rng);
  shuffle(side1.equipment, rng);
  shuffle(side2.equipment, rng);
  const start = flow.startBattle({ p1: side1, p2: side2 }, { rng, mods });
  const match = {
    version: MATCH_VERSION,
    id: `m-${s.toString(36)}`,
    seed: s,
    rngState: rng.getState(),
    players: { 1: clone(p1), 2: clone(p2) },
    battle: start.state,
    history: [],
    status: 'playing',
    outcome: null,
    firstTurn: start.state.turn,
    campaign,          // battaglia della campagna della mappa: { territoryId, rule, … } oppure null
  };
  return { ok: true, match, events: start.events };
}

/** Chi deve agire adesso (1, 2) oppure null a partita finita */
export const activePlayer = (match) => (match.status === 'playing' ? match.battle.turn : null);

/** Il controllore del giocatore `p`: 'human' | 'ai' | 'remote' */
export const controllerOf = (match, p) => match.players[p]?.kind;

/** Motivo per cui un comando non è ammesso (null se va bene). Non modifica nulla. */
export function commandBlockReason(match, actor, cmd) {
  if (!cmd || !COMMANDS.includes(cmd.type)) return 'unknown-command';
  if (match.status !== 'playing') return 'game-over';
  const b = match.battle;
  if (cmd.type === 'resolveFall') {
    if (actor !== 0) return 'system-only';
    const k = b[pKey(cmd.target)]?.activeCard;
    return k && k.def <= 0 ? null : 'no-fall';
  }
  if (b.turn !== actor) return 'not-your-turn';
  if (cmd.type === 'play') return equipBlockReason(b, actor, cmd.slot);
  if (cmd.type === 'attack') return attackBlockReason(b, actor);
  if (cmd.type === 'discard' && !b[pKey(actor)].weaponSlots[cmd.slot]) return 'empty-slot';
  return null;
}

/**
 * Applica un comando di `actor` (1 o 2; 0 = sistema).
 * Ritorna anche: card (carta giocata/scartata), damage, knightDied, effectType.
 */
export function dispatch(match, actor, cmd) {
  const reason = commandBlockReason(match, actor, cmd);
  if (reason) return fail(match, reason);
  const rng = makeRng(match.rngState);
  const b = match.battle;
  let res;
  let card = null;
  switch (cmd.type) {
    case 'play':
      card = b[pKey(actor)].weaponSlots[cmd.slot];
      res = flow.playCard(b, actor, cmd.slot, { rng });
      break;
    case 'discard':
      card = b[pKey(actor)].weaponSlots[cmd.slot];
      res = flow.discardCard(b, actor, cmd.slot);
      break;
    case 'attack': res = flow.strike(b, actor, { rng }); break;
    case 'endTurn': res = flow.passTurn(b, actor); break;
    case 'drawKnight': res = drawKnight(b, actor); break;
    case 'drawWeapons': res = drawWeapons(b, actor); break;
    case 'resolveFall': res = flow.replaceFallen(b, cmd.target); break;
    default: return fail(match, 'unknown-command');
  }
  if (!res?.ok) return fail(match, res?.reason ?? 'rejected');
  const m = {
    ...match,
    battle: res.state,
    rngState: rng.getState(),
    history: [...match.history, { actor, cmd: clone(cmd) }],
  };
  if (res.state.gameOver) {
    m.status = 'over';
    m.outcome = res.state.outcome;      // dal punto di vista del giocatore 1
  }
  return {
    ok: true, match: m, events: res.events ?? [], card: card ? clone(card) : null,
    damage: res.damage, missed: !!res.missed, effectType: res.effectType,
    /* un Cavaliere a 0 DEF (colpo, veleno, terreno…): chi chiama mostra la caduta e manda resolveFall */
    knightDied: flow.fallenKnights(res.state).length > 0,
  };
}

const toCommand = (a) => {
  switch (a.type) {
    case 'equip': return { type: 'play', slot: a.slotIdx };
    case 'discard': return { type: 'discard', slot: a.slotIdx };
    case 'attack': return { type: 'attack' };
    case 'drawKnight': return { type: 'drawKnight' };
    case 'drawWeapons': return { type: 'drawWeapons' };
    default: return { type: 'endTurn' };
  }
};

/**
 * Valore di una posizione per il giocatore `p` (più alto = meglio): statistiche effettive
 * dei due Cavalieri in campo, blocchi all'attacco, Cavalieri rimasti.
 */
export function evaluateBattle(b, p) {
  const me = b[pKey(p)];
  const en = b[pKey(other(p))];
  const t = b.activeTerrain;
  let s = (me.cardsLeft - en.cardsLeft) * 6 + me.weaponSlots.filter(Boolean).length * 0.4;
  if (me.activeCard) {
    const st = getEffectiveStats(me.activeCard, t);
    s += st.atk * 1.3 + Math.max(0, st.def) + st.pa * 0.3;
    if (isAttackBlocked(me)) s -= 4;
  } else s -= 10;
  if (en.activeCard) {
    const st = getEffectiveStats(en.activeCard, t);
    if (st.def <= 0) s += 25;
    else s -= st.atk * 1.1 + st.def;
    if (isAttackBlocked(en)) s += 4;
  } else s += 10;
  s += buffValue(me) - buffValue(en);
  return s;
}

/** Valore dei buff e delle maledizioni di un giocatore (positivo = lo aiutano) */
function buffValue(pl) {
  if (!pl.activeCard) return 0;
  let v = 0;
  for (const b of pl.buffs) {
    const t = b.turns ?? 1;
    switch (b.id) {
      case 'tetano': v -= 1 * t; break;
      case 'tossina': v -= 2 * t; break;
      case 'balsamo': v += 1 * t; break;
      case 'noDefBoost': v -= 1.5; break;
      case 'noShield': case 'avvinghia': case 'fumo': case 'chiodi': v -= 1.5; break;
      case 'saldo': v += 1; break;
      case 'assorbe': v += 3; break;
      case 'smorza': v += 2 * t; break;
      case 'spine': v += 2 * t; break;
      case 'scaglie': v += 2.5; break;
      case 'fiala': v += 2.5; break;
      case 'essenza': v += 3; break;
      case 'furia': case 'esecuzione': case 'sete': case 'mietitura': v += 1.5; break;
      default: break;
    }
  }
  if (pl.activeCard.eredita) v += 1.5;
  return v;
}

/** Difficile: prova ogni carta in mano sul motore e gioca quella che migliora di più la posizione */
function bestPlay(match, p) {
  const before = evaluateBattle(match.battle, p);
  let best = null;
  match.battle[pKey(p)].weaponSlots.forEach((card, slot) => {
    if (!card) return;
    const res = dispatch(match, p, { type: 'play', slot });
    if (!res.ok) return;
    const gain = evaluateBattle(res.match.battle, p) - before;
    if (gain > 0.3 && (!best || gain > best.gain)) best = { slot, gain };
  });
  return best;
}

/** Difficile: carta da cambiare (una volta per turno): inutilizzabile o dannosa adesso */
function worstCard(match, p) {
  const me = match.battle[pKey(p)];
  if (!me.activeCard || me.hasUsedRedraw || me.weaponsLeft <= 0 || hasBuff(me, 'noDraw')) return null;
  const before = evaluateBattle(match.battle, p);
  let worst = null;
  me.weaponSlots.forEach((card, slot) => {
    if (!card) return;
    const res = dispatch(match, p, { type: 'play', slot });
    const gain = res.ok ? evaluateBattle(res.match.battle, p) - before : -1;
    const useless = (card.cu ?? 0) > me.activeCard.pa || gain < -0.5;
    if (useless && (!worst || gain < worst.gain)) worst = { slot, gain };
  });
  return worst;
}

/**
 * Il comando che l'IA sceglie per il giocatore `p` (stessa interfaccia di un umano).
 * Il livello sta in match.players[p].difficulty (facile | medio | difficile; default medio).
 */
export function aiCommand(match, p, rng = Math.random) {
  const b = match.battle;
  if (match.status !== 'playing' || b.turn !== p) return null;
  const d = difficultyOf(match.players[p]?.difficulty);
  const a = aiNextAction(b, p);
  /* pescare e schierare il Cavaliere: uguale per tutti i livelli */
  if (a.type === 'drawKnight' || a.type === 'drawWeapons') return toCommand(a);

  if (d.play.smart) {
    const bad = worstCard(match, p);
    if (bad) return { type: 'discard', slot: bad.slot };
    const play = bestPlay(match, p);
    if (play) return { type: 'play', slot: play.slot };
    if (!attackBlockReason(b, p)) return { type: 'attack' };
    return { type: 'endTurn' };
  }

  if (d.play.mistake > 0) {
    /* non sa cambiare le carte: tiene quelle che ha e passa all'attacco */
    if (a.type === 'discard') return attackBlockReason(b, p) ? { type: 'endTurn' } : { type: 'attack' };
    if (a.type === 'equip' && rng() < d.play.mistake) {
      /* scelta sbagliata: una carta a caso fra quelle giocabili, oppure passa */
      const ok = b[pKey(p)].weaponSlots.map((c, i) => (c && !equipBlockReason(b, p, i) ? i : -1)).filter((i) => i >= 0);
      if (ok.length && rng() < 0.5) return { type: 'play', slot: ok[Math.floor(rng() * ok.length)] };
      return attackBlockReason(b, p) ? { type: 'endTurn' } : { type: 'attack' };
    }
    if (a.type === 'attack' && rng() < d.play.skipAttack) return { type: 'endTurn' };
  }
  return toCommand(a);
}

/** Se un Cavaliere è a 0 DEF, il giocatore che deve rimpiazzarlo (altrimenti null) */
export function pendingFall(match) {
  for (const p of [1, 2]) {
    const k = match.battle[pKey(p)].activeCard;
    if (k && k.def <= 0 && match.status === 'playing') return p;
  }
  return null;
}

/**
 * Rivincita: stessi giocatori, mazzi rimescolati, nuovo seme.
 * (Per l'IA si può passare un nuovo avversario.)
 */
export function rematch(match, { p2, seed } = {}) {
  return createMatch({ p1: match.players[1], p2: p2 ?? match.players[2], seed });
}

/** Ricarica una partita salvata (null se il formato non è valido) */
export function deserializeMatch(text) {
  if (!text) return null;
  try {
    const m = JSON.parse(text);
    if (m?.version !== MATCH_VERSION || !m.battle || !m.players?.[1] || !m.players?.[2]) return null;
    return m;
  } catch { return null; }
}

export { other };
