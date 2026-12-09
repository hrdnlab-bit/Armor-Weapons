/**
 * engine/battle.js — Motore di una battaglia 1 contro 1 (puro, deterministico con rng).
 *
 * Ogni azione riceve lo stato e ritorna { state, events, ok, reason?, ...extra }
 * senza modificare lo stato in ingresso. Gli eventi descrivono cosa è successo
 * (per animazioni, VFX e log). Regole: docs/REGOLE.md
 */
import {
  WEAPON_SLOTS, KNIGHTS_PER_PLAYER, other, pKey, hasBuff,
  getEffectiveStats, computeDamage, equipBlockReason, attackBlockReason, hasLost, equipCost, DEF_CAP, ATK_CAP,
} from './rules';
import {
  processBuffs, activateTerrain, onKnightDeployed, tickTerrain, applyEquipEffect,
} from './effects';
import { randomKnightDeck, randomEquipmentDeck } from './data/cards';

const clone = (o) => JSON.parse(JSON.stringify(o));
const fail = (state, reason) => ({ state, events: [], ok: false, reason });

function emptyPlayer() {
  return {
    deck: [], activeCard: null, cardsLeft: 0,
    weaponDeck: [], weaponsLeft: 0, weaponSlots: Array(WEAPON_SLOTS).fill(null),
    hasDrawnWeapon: false, hasUsedRedraw: false, buffs: [],
    weaponAtkGainedThisTurn: 0, lastTurnWeaponAtk: 0, hiddenOriginalCard: null,
  };
}

/** Le prime 3 carte pescate (in cima = fondo dell'array) non devono essere terreni */
function sanitizeDeckTop(deck) {
  const len = deck.length;
  for (let i = len - 1; i >= Math.max(0, len - 3); i--) {
    if (deck[i]?.type !== 'terreno') continue;
    for (let j = i - 1; j >= 0; j--) {
      if (deck[j]?.type !== 'terreno') { [deck[i], deck[j]] = [deck[j], deck[i]]; break; }
    }
  }
}

/** Modificatori di un giocatore (campagna della mappa): sconto PA, DEF extra ai Cavalieri */
const MOD_KEYS = ['equipDiscount', 'firstKnightDef', 'firstKnightAtk', 'knightDefBonus', 'knightAtkBonus'];

/**
 * Crea una battaglia. `sides.p1` / `sides.p2`: { knights, equipment } (carte di gioco);
 * se mancano si usano mazzi casuali. Stesso numero di Cavalieri per entrambi.
 *
 * `mods` (facoltativo, campagna della mappa):
 *   p1 / p2: { equipDiscount, firstKnightDef, firstKnightAtk, knightDefBonus, knightAtkBonus }
 *   startTerrain: carta terreno attiva dal primo turno (del giocatore 2)
 *   fixedTerrain: true = quel terreno torna attivo ogni volta che scade (regola del luogo)
 */
export function createBattle(sides = {}, { rng = Math.random, firstTurn = 1, mods = null } = {}) {
  const state = {
    turn: firstTurn, hasAttacked: false, gameOver: false, outcome: null,
    isInitializing: false, activeTerrain: null,
    p1: emptyPlayer(), p2: emptyPlayer(),
  };
  for (const k of ['p1', 'p2']) {
    const side = sides[k] ?? {};
    const knights = side.knights?.length ? clone(side.knights) : randomKnightDeck(KNIGHTS_PER_PLAYER, rng);
    const equipment = side.equipment?.length ? clone(side.equipment) : randomEquipmentDeck(rng);
    sanitizeDeckTop(equipment);
    Object.assign(state[k], {
      deck: knights, cardsLeft: knights.length,
      weaponDeck: equipment, weaponsLeft: equipment.length,
    });
    for (const m of MOD_KEYS) if (mods?.[k]?.[m]) state[k][m] = mods[k][m];
  }
  if (mods?.startTerrain) {
    activateTerrain(state, 2, mods.startTerrain, []);
    if (mods.fixedTerrain) state.fixedTerrain = clone(mods.startTerrain);
  }
  return state;
}

/* ═══════ A — Schiera Cavaliere ═══════ */
export function drawKnight(state, playerNum) {
  const p = state[pKey(playerNum)];
  if (state.gameOver) return fail(state, 'game-over');
  if (p.activeCard) return fail(state, 'knight-in-play');
  if (p.cardsLeft <= 0) return fail(state, 'no-knights');

  const s = clone(state);
  const me = s[pKey(playerNum)];
  me.activeCard = me.deck.pop();
  me.cardsLeft--;
  const card = me.activeCard;
  const defUp = (me.knightDefBonus ?? 0) + (me.firstKnightDef ?? 0);
  if (defUp) {
    card.def = Math.min(DEF_CAP, card.def + defUp);
    card.baseDef = Math.min(DEF_CAP, (card.baseDef ?? card.def) + defUp);
    card.maxDef = card.baseDef;
    me.firstKnightDef = 0;
  }
  const atkUp = (me.knightAtkBonus ?? 0) + (me.firstKnightAtk ?? 0);
  if (atkUp) {
    card.atk = Math.min(ATK_CAP, card.atk + atkUp);
    card.baseAtk = Math.min(ATK_CAP, (card.baseAtk ?? card.atk) + atkUp);
    me.firstKnightAtk = 0;
  }
  onKnightDeployed(s, playerNum);
  return { state: s, events: [{ type: 'knightDraw', playerNum, card: clone(me.activeCard) }], ok: true, card: me.activeCard };
}

/** Pesca per uno slot: i terreni si attivano e si continua finché esce una carta normale */
function fillSlot(s, playerNum, slotIdx, events) {
  const me = s[pKey(playerNum)];
  while (me.weaponsLeft > 0) {
    const card = me.weaponDeck.pop();
    me.weaponsLeft--;
    if (card.type === 'terreno') {
      activateTerrain(s, playerNum, card, events);
      continue;
    }
    me.weaponSlots[slotIdx] = card;
    events.push({ type: 'weaponDraw', playerNum, card: clone(card), slotIdx });
    return card;
  }
  return null;
}

/* ═══════ B — Rifornisci (1 volta per turno) ═══════ */
export function drawWeapons(state, playerNum) {
  const p = state[pKey(playerNum)];
  if (state.gameOver) return fail(state, 'game-over');
  if (state.isInitializing) return fail(state, 'initializing');
  if (p.hasDrawnWeapon) return fail(state, 'already-drawn');
  if (p.weaponsLeft <= 0) return fail(state, 'deck-empty');
  if (hasBuff(p, 'noDraw')) return fail(state, 'no-draw');
  const empty = p.weaponSlots.map((sl, i) => (sl === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return fail(state, 'slots-full');

  const s = clone(state);
  const events = [];
  const drawn = [];
  for (const slotIdx of empty) {
    const card = fillSlot(s, playerNum, slotIdx, events);
    if (card) drawn.push({ card, slotIdx });
  }
  s[pKey(playerNum)].hasDrawnWeapon = true;
  return { state: s, events, ok: true, drawn };
}

/** Pesca singola in uno slot (ripescata gratuita o Fortuna) */
export function drawSingle(state, playerNum, slotIdx) {
  const p = state[pKey(playerNum)];
  if (state.gameOver) return fail(state, 'game-over');
  if (p.weaponsLeft <= 0) return fail(state, 'deck-empty');
  if (hasBuff(p, 'noDraw')) return fail(state, 'no-draw');
  if (p.weaponSlots[slotIdx]) return fail(state, 'slot-full');

  const s = clone(state);
  const events = [];
  const card = fillSlot(s, playerNum, slotIdx, events);
  return { state: s, events, ok: true, card, slotIdx };
}

/* ═══════ D — Sostituisci ═══════ */
/** Distrugge la carta nello slot. `willRedraw` indica se spetta la ripescata gratuita. */
export function discard(state, playerNum, slotIdx) {
  const p = state[pKey(playerNum)];
  if (state.gameOver) return fail(state, 'game-over');
  if (state.turn !== playerNum) return fail(state, 'not-your-turn');
  if (!p.weaponSlots[slotIdx]) return fail(state, 'empty-slot');

  const s = clone(state);
  const me = s[pKey(playerNum)];
  me.weaponSlots[slotIdx] = null;
  const willRedraw = !me.hasUsedRedraw && me.weaponsLeft > 0 && !hasBuff(me, 'noDraw');
  if (willRedraw) me.hasUsedRedraw = true;
  return { state: s, events: [{ type: 'discardWeapon', playerNum, slotIdx }], ok: true, willRedraw };
}

/* ═══════ C — Equipaggia ═══════ */
export function equip(state, playerNum, slotIdx, { rng = Math.random } = {}) {
  const reason = equipBlockReason(state, playerNum, slotIdx);
  if (reason) return fail(state, reason);

  const s = clone(state);
  const me = s[pKey(playerNum)];
  const card = me.weaponSlots[slotIdx];
  me.weaponSlots[slotIdx] = null;
  me.activeCard.pa -= equipCost(me, card);
  if (me.equipDiscount) me.equipDiscount = 0;   // lo sconto vale per il primo equipaggiamento

  const events = [];
  const { effectType, effectPayload, extraDraw } = applyEquipEffect(s, playerNum, slotIdx, card, rng, events);
  events.unshift({
    type: 'equip', playerNum, slotIdx, card: clone(card),
    effectType, effectPayload, knightAfter: clone(me.activeCard),
  });
  return { state: s, events, ok: true, card, effectType, effectPayload, extraDraw };
}

/* ═══════ E — Combatti ═══════ */
/** L'attacco NON chiude il turno: il giocatore passa con endTurn. */
export function attack(state, playerNum) {
  const reason = attackBlockReason(state, playerNum);
  if (reason) return fail(state, reason);

  const s = clone(state);
  const enemyNum = other(playerNum);
  const me = s[pKey(playerNum)];
  const enemy = s[pKey(enemyNum)];
  const attackerStats = getEffectiveStats(me.activeCard, s.activeTerrain);
  const damage = computeDamage(me.activeCard, s.activeTerrain);

  enemy.activeCard.def -= damage;
  const knightDied = getEffectiveStats(enemy.activeCard, s.activeTerrain).def <= 0;
  if (knightDied) enemy.activeCard.def = 0;
  s.hasAttacked = true;

  const events = [{
    type: 'attack', playerNum, enemyNum, damage, knightDied, attackerStats,
    isSlow: s.activeTerrain?.id === 'sonno',
  }];
  if (knightDied) events.push({ type: 'knightDeath', playerNum: enemyNum });
  return { state: s, events, ok: true, damage, knightDied };
}

/**
 * Rimuove il Cavaliere morto (chiamata dopo l'animazione) e azzera i buff del suo giocatore.
 * Poi verifica la vittoria.
 */
export function removeDeadKnight(state, playerNum) {
  const s = clone(state);
  const p = s[pKey(playerNum)];
  p.activeCard = null;
  p.buffs = [];
  p.hiddenOriginalCard = null;
  const res = checkWin(s);
  return { state: res.state, events: res.events, ok: true };
}

/** Vittoria, sconfitta o pareggio */
export function checkWin(state) {
  if (state.gameOver) return { state, events: [], ok: true, outcome: state.outcome };
  const p1Lost = hasLost(state.p1);
  const p2Lost = hasLost(state.p2);
  if (!p1Lost && !p2Lost) return { state, events: [], ok: true, outcome: null };

  let outcome = 'draw';
  let message = 'PAREGGIO! Entrambi sono caduti.';
  if (p1Lost && !p2Lost) { outcome = 'loss'; message = 'IL GIOCATORE 2 TRIONFA!'; }
  if (p2Lost && !p1Lost) { outcome = 'win'; message = 'IL GIOCATORE 1 TRIONFA!'; }
  const s = { ...state, gameOver: true, outcome };
  return { state: s, events: [{ type: 'gameOver', outcome, message }], ok: true, outcome, message };
}

/* ═══════ F — Fine turno (sempre possibile nel proprio turno) ═══════ */
export function endTurn(state, playerNum) {
  if (state.gameOver) return fail(state, 'game-over');
  if (state.turn !== playerNum) return fail(state, 'not-your-turn');

  const s = clone(state);
  const events = [];
  const me = s[pKey(playerNum)];
  me.lastTurnWeaponAtk = me.weaponAtkGainedThisTurn;
  me.weaponAtkGainedThisTurn = 0;

  const nextTurn = other(playerNum);
  s.turn = nextTurn;
  s.hasAttacked = false;
  for (const k of ['p1', 'p2']) {
    s[k].hasDrawnWeapon = false;
    s[k].hasUsedRedraw = false;
  }
  processBuffs(s[pKey(nextTurn)]);
  tickTerrain(s, nextTurn, events);
  events.unshift({ type: 'endTurn', from: playerNum, to: nextTurn });
  return { state: s, events, ok: true };
}

/* ═══════ IA: sceglie la prossima mossa (nessun effetto, solo decisione) ═══════ */
/**
 * Ritorna la prossima azione dell'IA per `playerNum`:
 * { type: 'drawKnight' | 'drawWeapons' | 'discard' | 'equip' | 'attack' | 'endTurn', slotIdx? }
 */
export function aiNextAction(state, playerNum) {
  const me = state[pKey(playerNum)];
  if (!me.activeCard && me.cardsLeft > 0) return { type: 'drawKnight' };
  if (!me.hasDrawnWeapon && me.weaponsLeft > 0 && me.weaponSlots.includes(null) && !hasBuff(me, 'noDraw')) {
    return { type: 'drawWeapons' };
  }
  if (me.activeCard && !me.hasUsedRedraw && me.weaponsLeft > 0 && !hasBuff(me, 'noDraw')) {
    const useless = me.weaponSlots.findIndex((w) => w && (w.cu ?? 0) > me.activeCard.pa);
    if (useless !== -1) return { type: 'discard', slotIdx: useless };
  }
  for (let i = 0; i < WEAPON_SLOTS; i++) {
    if (me.weaponSlots[i] && !equipBlockReason(state, playerNum, i)) return { type: 'equip', slotIdx: i };
  }
  if (!attackBlockReason(state, playerNum)) return { type: 'attack' };
  return { type: 'endTurn' };
}
