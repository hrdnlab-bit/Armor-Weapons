/**
 * fate/logic/battleFlow.js — Flusso della battaglia al tavolo, sopra il motore (src/engine).
 * Funzioni pure: concatenano le azioni del motore che vanno sempre insieme
 * (schierare a inizio turno, ripescare dopo uno scarto, rimpiazzare un Cavaliere caduto…).
 * Ogni funzione: (state, …) → { state, events, ok, reason? }
 */
import {
  createBattle, drawKnight, drawWeapons, drawSingle, discard, equip, attack, endTurn,
  removeDeadKnight, aiNextAction, pKey, other,
} from '../../engine';

const ok = (state, events = [], extra = {}) => ({ state, events, ok: true, ...extra });

/** DEF in più al primo Cavaliere di chi inizia la partita */
export const STARTER_DEF = 2;

/** Giocatori con il Cavaliere in campo a 0 DEF (caduto per un attacco, un veleno, un terreno…) */
export function fallenKnights(state) {
  return [1, 2].filter((p) => state[pKey(p)].activeCard && state[pKey(p)].activeCard.def <= 0);
}

/** Applica un'azione del motore solo se riesce, accumulando gli eventi */
function chain(acc, res) {
  if (!res.ok) return acc;
  return { ...acc, state: res.state, events: [...acc.events, ...res.events] };
}

/** Inizio del turno di `p`: schiera un Cavaliere se serve e rifornisce gli slot */
export function beginTurn(state, p) {
  let acc = ok(state);
  const me = () => acc.state[pKey(p)];
  if (!me().activeCard && me().cardsLeft > 0) acc = chain(acc, drawKnight(acc.state, p));
  if (me().activeCard) acc = chain(acc, drawWeapons(acc.state, p));
  return acc;
}

/** Nuova battaglia: mazzi dalla run, chi inizia a moneta, Cavalieri schierati, primo rifornimento */
export function startBattle(sides, { rng = Math.random, mods = null } = {}) {
  const firstTurn = rng() < 0.5 ? 1 : 2;
  const state = createBattle({ p1: sides.p1, p2: sides.p2 }, { rng, firstTurn, mods });
  /* chi inizia schiera il primo Cavaliere con +2 DEF (compenso: chi gioca per secondo colpisce per primo) */
  const starter = state[pKey(firstTurn)];
  starter.firstKnightDef = (starter.firstKnightDef ?? 0) + STARTER_DEF;
  let acc = ok(state, [{ type: 'coin', firstTurn }]);
  acc = chain(acc, drawKnight(acc.state, 1));
  acc = chain(acc, drawKnight(acc.state, 2));
  if (firstTurn === 1) acc = chain(acc, beginTurn(acc.state, 1));
  return acc;
}

/** Equipaggia la carta dello slot (Fortuna: ripesca subito nello stesso slot) */
export function playCard(state, p, slotIdx, opts) {
  const res = equip(state, p, slotIdx, opts);
  if (!res.ok) return res;
  if (res.state.gameOver) return res;
  let acc = ok(res.state, res.events, { card: res.card, effectType: res.effectType });
  if (res.extraDraw) {
    const drawn = drawSingle(acc.state, p, slotIdx);
    if (drawn.ok) acc = chain(acc, drawn);
    /* Rastrelliera vuota o pesca bloccata: si dice, altrimenti sembra che la carta non abbia funzionato */
    if (!drawn.ok || !drawn.card) {
      acc = { ...acc, events: [...acc.events, { type: 'fx', key: drawn.ok || drawn.reason === 'deck-empty' ? 'nodraw' : 'nodraw_lock', by: p, target: p, card: res.card?.name }] };
    }
  }
  return acc;
}

/** Distrugge la carta dello slot; la prima del turno viene ripescata */
export function discardCard(state, p, slotIdx) {
  const res = discard(state, p, slotIdx);
  if (!res.ok) return res;
  let acc = ok(res.state, res.events, { willRedraw: res.willRedraw });
  if (res.willRedraw) acc = chain(acc, drawSingle(acc.state, p, slotIdx));
  return acc;
}

/** Attacco (non chiude il turno). Se il Cavaliere nemico cade, `knightDied` è true:
 *  chi chiama mostra la caduta e poi usa `replaceFallen`. */
export function strike(state, p, opts) {
  const res = attack(state, p, opts);
  if (!res.ok) return res;
  return ok(res.state, res.events, { damage: res.damage, knightDied: res.knightDied, missed: res.missed, attackerDied: res.attackerDied });
}

/** Rimuove il Cavaliere caduto di `p`, verifica la vittoria e, se ne restano, ne schiera un altro */
export function replaceFallen(state, p) {
  let acc = chain(ok(state), removeDeadKnight(state, p));
  if (!acc.state.gameOver && acc.state[pKey(p)].cardsLeft > 0) acc = chain(acc, drawKnight(acc.state, p));
  return acc;
}

/** Fine turno di `p` e inizio del turno dell'altro */
export function passTurn(state, p) {
  const res = endTurn(state, p);
  if (!res.ok) return res;
  return chain(ok(res.state, res.events), beginTurn(res.state, other(p)));
}

/**
 * Un passo dell'IA (giocatore `p`). Ritorna anche `action` (cosa ha fatto) e `done`
 * (true quando il turno è passato). Se l'attacco abbatte un Cavaliere, `knightDied` è true.
 */
export function aiStep(state, p, opts) {
  if (state.gameOver || state.turn !== p) return { ...ok(state), done: true, action: null };
  const action = aiNextAction(state, p);
  let res;
  switch (action.type) {
    case 'drawKnight': res = drawKnight(state, p); break;
    case 'drawWeapons': res = drawWeapons(state, p); break;
    case 'discard': res = discardCard(state, p, action.slotIdx); break;
    case 'equip': res = playCard(state, p, action.slotIdx, opts); break;
    case 'attack': res = strike(state, p, opts); break;
    default: res = null;
  }
  if (!res || !res.ok) {
    const end = passTurn(state, p);
    return { ...end, done: true, action: { type: 'endTurn' } };
  }
  return { ...res, done: false, action };
}
