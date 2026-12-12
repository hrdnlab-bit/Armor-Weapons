/**
 * engine/battle.js — Motore di una battaglia 1 contro 1 (puro, deterministico con rng).
 *
 * Ogni azione riceve lo stato e ritorna { state, events, ok, reason?, ...extra }
 * senza modificare lo stato in ingresso. Gli eventi descrivono cosa è successo
 * (per animazioni, VFX e log). Regole: docs/REGOLE.md
 */
import {
  WEAPON_SLOTS, KNIGHTS_PER_PLAYER, PA_CAP, other, pKey, hasBuff,
  getEffectiveStats, knightStats, computeDamage, equipBlockReason, attackBlockReason, hasLost, equipCost,
  paymentFor, isSlotLocked, DEF_CAP, ATK_CAP,
} from './rules';
import {
  BUFFS, getBuff, removeBuff, addBuff, heal, dealDamage, endTurnBuffs, startTurnEffects,
  activateTerrain, onKnightDeployed, tickTerrain, applyEquipEffect,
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
    knightsTotal: 0, tarkUsed: false,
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
    turn: firstTurn, hasAttacked: false, attacks: 0, gameOver: false, outcome: null,
    isInitializing: false, activeTerrain: null,
    p1: emptyPlayer(), p2: emptyPlayer(),
  };
  for (const k of ['p1', 'p2']) {
    const side = sides[k] ?? {};
    const knights = side.knights?.length ? clone(side.knights) : randomKnightDeck(KNIGHTS_PER_PLAYER, rng);
    const equipment = side.equipment?.length ? clone(side.equipment) : randomEquipmentDeck(rng);
    sanitizeDeckTop(equipment);
    Object.assign(state[k], {
      deck: knights, cardsLeft: knights.length, knightsTotal: knights.length,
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
  const events = [{ type: 'knightDraw', playerNum, card: clone(me.activeCard) }];
  if (defUp) events.push({ type: 'fx', key: 'firstDef', by: playerNum, target: playerNum, card: card.name, n: defUp });
  /* Azrael il Silente è immune all'accecamento: entrando si scrolla di dosso la Sabbia rimasta */
  if (card.catalogId === 'K006' && me.buffs.some((b) => b.id === 'noAttack' && b.src === 'sabbia')) {
    me.buffs = me.buffs.filter((b) => !(b.id === 'noAttack' && b.src === 'sabbia'));
    events.push({ type: 'fx', key: 'immune', by: playerNum, target: playerNum, card: 'Sabbia negli Occhi' });
  }
  onKnightDeployed(s, playerNum, events);
  return { state: s, events, ok: true, card: me.activeCard };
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
  const reason = refillBlockReason(state, playerNum);
  if (reason) return fail(state, reason);
  let empty = p.weaponSlots.map((sl, i) => (sl === null && !isSlotLocked(state, playerNum, i) ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return fail(state, 'slots-full');

  const s = clone(state);
  const events = [];
  const drawn = [];
  /* Fumo Tossico: questo Rifornimento riempie al massimo 1 slot */
  if (getBuff(s[pKey(playerNum)], 'fumo')) {
    removeBuff(s[pKey(playerNum)], 'fumo');
    empty = empty.slice(0, 1);
    events.push({ type: 'fx', key: 'smoked', by: other(playerNum), target: playerNum, card: null });
  }
  for (const slotIdx of empty) {
    const card = fillSlot(s, playerNum, slotIdx, events);
    if (card) drawn.push({ card, slotIdx });
  }
  s[pKey(playerNum)].hasDrawnWeapon = true;
  return { state: s, events, ok: true, drawn };
}

/** Motivo per cui il giocatore non può Rifornire adesso (null se può) */
export function refillBlockReason(state, playerNum) {
  const p = state[pKey(playerNum)];
  if (hasBuff(p, 'noDraw')) return 'no-draw';
  if (hasBuff(p, 'avvinghia')) return 'bound';
  if (state.activeTerrain?.id === 'ghiaccio') return 'frozen';
  return null;
}

/** Pesca singola in uno slot (ripescata gratuita o Fortuna) */
export function drawSingle(state, playerNum, slotIdx) {
  const p = state[pKey(playerNum)];
  if (state.gameOver) return fail(state, 'game-over');
  if (p.weaponsLeft <= 0) return fail(state, 'deck-empty');
  if (hasBuff(p, 'noDraw')) return fail(state, 'no-draw');
  if (p.weaponSlots[slotIdx]) return fail(state, 'slot-full');
  if (isSlotLocked(state, playerNum, slotIdx)) return fail(state, 'slot-locked');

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
  const pay = paymentFor(s, playerNum, card);
  me.weaponSlots[slotIdx] = null;
  const events = [];
  me.activeCard.pa -= pay.pa;
  if (pay.def) {
    /* Patto di Kaelen: 1 PA mancante pagato con 2 DEF */
    me.activeCard.def = Math.max(1, me.activeCard.def - pay.def);
    events.push({ type: 'fx', key: 'pact', by: playerNum, target: playerNum, card: me.activeCard.name, n: pay.def });
  }
  if (me.equipDiscount) me.equipDiscount = 0;   // lo sconto vale per il primo equipaggiamento

  const { effectType, effectPayload, extraDraw } = applyEquipEffect(s, playerNum, slotIdx, card, rng, events);
  events.unshift({
    type: 'equip', playerNum, slotIdx, card: clone(card),
    effectType, effectPayload, knightAfter: clone(me.activeCard),
  });
  return { state: s, events, ok: true, card, effectType, effectPayload, extraDraw };
}

/* ═══════ E — Combatti ═══════ */
/**
 * L'attacco NON chiude il turno: il giocatore passa con endTurn.
 * Ordine: mancato (Fiala, Nebbia) → danno (ATK, Terremoto, Frattura, Colpo di grazia, Esecuzione)
 * → difese (Incorporeo, Saldo, Assorbe, Smorza) → danno inflitto (Ombra, Essenza) →
 * effetti del colpo (Flagello, Spezzaossa, Sete, Furia, Specchio, Spine, Mietitura, Devastazione).
 */
export function attack(state, playerNum, { rng = Math.random } = {}) {
  const reason = attackBlockReason(state, playerNum);
  if (reason) return fail(state, reason);

  const s = clone(state);
  const enemyNum = other(playerNum);
  const me = s[pKey(playerNum)];
  const enemy = s[pKey(enemyNum)];
  const k = me.activeCard;
  const e = enemy.activeCard;
  const t = s.activeTerrain;
  const attackerStats = knightStats(s, playerNum);
  const targetStats = knightStats(s, enemyNum);
  s.attacks = (s.attacks ?? (s.hasAttacked ? 1 : 0)) + 1;
  s.hasAttacked = true;

  const after = [];
  const fx = (key, by, target, card, extra = {}) => after.push({ type: 'fx', key, by, target, card, ...extra });
  const mods = [];
  let missed = false;
  if (getBuff(enemy, 'fiala')) {
    removeBuff(enemy, 'fiala');
    if (rng() < 0.5) { missed = true; mods.push('fiala'); }
  }
  if (!missed && t?.id === 'nebbia' && rng() < 0.25) { missed = true; mods.push('nebbia'); }

  let damage = 0;
  if (!missed) {
    damage = computeDamage(k, t, e);
    if (t?.id === 'frattura') { damage += 2; mods.push('frattura'); }
    if (k.catalogId === 'K008' && targetStats.def < attackerStats.atk) { damage += 2; mods.push('grazia'); }
    const ex = getBuff(me, 'esecuzione');
    if (ex && targetStats.def <= 4) { damage += ex.amt ?? 3; mods.push('esecuzione'); }
    if (e.catalogId === 'K014' && !e.incorpUsed && damage > 0) {
      e.incorpUsed = true;
      damage = Math.max(0, damage - 2);
      mods.push('incorporeo');
    }
    if (damage > 0 && getBuff(enemy, 'saldo')) { removeBuff(enemy, 'saldo'); damage -= 1; mods.push('saldo'); }
    if (damage > 0 && getBuff(enemy, 'assorbe')) { removeBuff(enemy, 'assorbe'); damage = Math.floor(damage / 2); mods.push('assorbe'); }
    const cap = getBuff(enemy, 'smorza');
    if (cap && damage > cap.amt) { damage = cap.amt; mods.push('smorza'); }
  }

  const isDead = (kk) => getEffectiveStats(kk, s.activeTerrain, me.activeCard).def <= 0;
  const hit = dealDamage(s, enemyNum, damage, after, { by: playerNum, isDead });
  const knightDied = hit.died;
  const landed = !missed && damage > 0;

  if (landed) {
    const tgt = enemy.activeCard;
    const alive = tgt && tgt.def > 0;
    if (k.catalogId === 'K000' && alive && tgt.pa > 0) { const n = Math.min(2, tgt.pa); tgt.pa -= n; fx('scourge', playerNum, enemyNum, k.name, { n }); }
    if (k.catalogId === 'K005' && alive) { addBuff(enemy, { id: 'noShield', turns: 1, src: 'K005' }); fx('bonebreak', playerNum, enemyNum, k.name, { turns: 1 }); }
    if (alive && tgt.catalogId === 'K003' && (tgt.furyGain ?? 0) < 4 && tgt.atk < ATK_CAP) {
      const n = Math.min(2, 4 - (tgt.furyGain ?? 0), ATK_CAP - tgt.atk);
      tgt.furyGain = (tgt.furyGain ?? 0) + n;
      tgt.atk += n;
      fx('rage', enemyNum, enemyNum, tgt.name, { n });
    }
    const thirst = getBuff(me, 'sete');
    if (thirst) {
      removeBuff(me, 'sete');
      const got = heal(me, thirst.amt ?? 2);
      if (got) fx('drink', playerNum, playerNum, k.name, { n: got });
    }
    if (t?.id === 'specchio') {
      const back = Math.floor(damage / 2);
      if (back > 0 && me.activeCard?.def > 0) { fx('mirror', enemyNum, playerNum, t.card?.name, { n: back }); dealDamage(s, playerNum, back, after, { by: enemyNum }); }
    }
  }
  const thorns = getBuff(enemy, 'spine');
  if (!missed && thorns && me.activeCard?.def > 0) {
    fx('prick', enemyNum, playerNum, null, { n: thorns.amt ?? 2 });
    dealDamage(s, playerNum, thorns.amt ?? 2, after, { by: enemyNum });
  }
  if (knightDied && getBuff(me, 'mietitura') && me.activeCard?.def > 0) {
    const before = me.activeCard.pa;
    me.activeCard.pa = Math.min(PA_CAP, before + (getBuff(me, 'mietitura').amt ?? 2));
    removeBuff(me, 'mietitura');
    if (me.activeCard.pa > before) fx('harvest', playerNum, playerNum, k.name, { n: me.activeCard.pa - before });
  }
  /* Devastazione (Velkan): il primo attacco distrugge anche una carta a caso negli slot nemici */
  if (k.catalogId === 'K013' && !k.devastated) {
    k.devastated = true;
    const filled = enemy.weaponSlots.map((w, i) => (w ? i : -1)).filter((i) => i !== -1);
    if (filled.length) {
      const slot = filled[Math.floor(rng() * filled.length)];
      const gone = enemy.weaponSlots[slot];
      enemy.weaponSlots[slot] = null;
      after.push({ type: 'shatter', playerNum: enemyNum, slotIdx: slot });
      fx('devastate', playerNum, enemyNum, k.name, { target_card: gone.name });
    }
  }

  const events = [{
    type: 'attack', playerNum, enemyNum, damage, knightDied, attackerStats, missed, mods,
    isSlow: s.activeTerrain?.id === 'sonno',
  }];
  if (missed) events.push({ type: 'fx', key: 'miss', by: playerNum, target: enemyNum, card: k.name });
  events.push(...after);
  const attackerDied = !!me.activeCard && me.activeCard.def <= 0;
  return { state: s, events, ok: true, damage, knightDied, missed, attackerDied };
}

/**
 * Rimuove il Cavaliere morto (chiamata dopo l'animazione) e azzera i buff del suo giocatore.
 * Poi verifica la vittoria.
 */
export function removeDeadKnight(state, playerNum) {
  const s = clone(state);
  const p = s[pKey(playerNum)];
  p.activeCard = null;
  /* Sabbia negli Occhi: "il nemico non può attaccare nel suo prossimo turno" vale per il giocatore.
     Se il Cavaliere accecato cade prima, anche quello che lo rimpiazza salta l'attacco */
  p.buffs = p.buffs.filter((b) => BUFFS[b.id]?.persist || (b.id === 'noAttack' && b.src === 'sabbia'));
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
  /* Sabbie Mobili: chi finisce il turno senza attaccare perde 2 DEF (resta almeno 1) */
  if (s.activeTerrain?.id === 'sabbie' && !(s.attacks > 0) && me.activeCard?.def > 1) {
    const before = me.activeCard.def;
    me.activeCard.def = Math.max(1, before - 2);
    events.push({ type: 'fx', key: 'sink', by: s.activeTerrain.owner, target: playerNum, card: me.activeCard.name, n: before - me.activeCard.def });
  }
  me.lastTurnWeaponAtk = me.weaponAtkGainedThisTurn;
  me.weaponAtkGainedThisTurn = 0;
  endTurnBuffs(s, playerNum, events);

  const nextTurn = other(playerNum);
  s.turn = nextTurn;
  s.hasAttacked = false;
  s.attacks = 0;
  for (const k of ['p1', 'p2']) {
    s[k].hasDrawnWeapon = false;
    s[k].hasUsedRedraw = false;
    s[k].tarkUsed = false;
    /* v2.1: Incorporeo (K014) vale una volta sola, sul primo colpo che subisce in campo */
  }
  startTurnEffects(s, nextTurn, events);
  tickTerrain(s, nextTurn, events);
  events.unshift({ type: 'endTurn', from: playerNum, to: nextTurn });
  return { state: s, events, ok: true };
}

/* ═══════ IA: sceglie la prossima mossa (nessun effetto, solo decisione) ═══════ */

const PA_ITEMS = ['sidro', 'nettare', 'rito'];

/**
 * Vale la pena giocare questa carta adesso? Regole semplici per l'IA "media":
 * niente cure a DEF piena, niente carte PA se non servono, niente scambi o sacrifici controproducenti.
 */
export function aiWorthPlaying(state, playerNum, slotIdx) {
  const me = state[pKey(playerNum)];
  const enemy = state[pKey(other(playerNum))];
  const card = me.weaponSlots[slotIdx];
  const k = me.activeCard;
  if (!card || !k) return false;
  const pay = paymentFor(state, playerNum, card);
  if (pay?.def && k.def <= 5) return false;                   // Patto di Kaelen solo se c'è DEF da spendere
  const others = me.weaponSlots.filter((w, i) => w && i !== slotIdx);
  const needPa = others.some((w) => equipCost(me, w, state, playerNum) > k.pa - (pay?.pa ?? 0));
  const canHit = !attackBlockReason(state, playerNum);
  if (card.type === 'scudo') return k.def < DEF_CAP || card.catalogId === 'S036';
  if (card.type !== 'oggetto') return true;
  switch (card.itemId) {
    case 'sidro': case 'nettare': return k.pa < PA_CAP && (needPa || k.pa <= 1);
    case 'rito': return k.pa < PA_CAP && needPa && k.def >= 7;
    case 'ampolla': case 'balsamo': return k.def <= DEF_CAP - 3;
    case 'elisir': return k.def <= DEF_CAP - 2 || (enemy.activeCard?.pa ?? 0) > 0;
    case 'lacrima': return k.def <= (k.baseDef ?? k.def) - 3;
    case 'crepuscolo': return k.def >= k.atk + 3 && k.atk >= 3;
    case 'furia': return canHit;
    case 'sottrai': return enemy.weaponSlots.filter(Boolean).length >= 2;
    case 'afferra': return (enemy.lastTurnWeaponAtk ?? 0) > 0;
    case 'sacrificio': return k.def <= 9 || others.length === 0;
    case 'fiala': return !getBuff(me, 'fiala');
    case 'essenza': return k.def <= 8;
    default: return true;
  }
}

/**
 * Ritorna la prossima azione dell'IA per `playerNum`:
 * { type: 'drawKnight' | 'drawWeapons' | 'discard' | 'equip' | 'attack' | 'endTurn', slotIdx? }
 */
export function aiNextAction(state, playerNum) {
  const me = state[pKey(playerNum)];
  if (!me.activeCard && me.cardsLeft > 0) return { type: 'drawKnight' };
  const canRefill = !me.hasDrawnWeapon && me.weaponsLeft > 0 && !refillBlockReason(state, playerNum)
    && me.weaponSlots.some((w, i) => !w && !isSlotLocked(state, playerNum, i));
  if (canRefill) return { type: 'drawWeapons' };
  const k = me.activeCard;
  if (k && !me.hasUsedRedraw && me.weaponsLeft > 0 && !hasBuff(me, 'noDraw')) {
    const useless = me.weaponSlots.findIndex((w, i) => w && !isSlotLocked(state, playerNum, i)
      && equipCost(me, w, state, playerNum) > k.pa && !paymentFor(state, playerNum, w)
      && !me.weaponSlots.some((o) => o?.type === 'oggetto' && PA_ITEMS.includes(o.itemId)));
    if (useless !== -1) return { type: 'discard', slotIdx: useless };
  }
  const playable = [];
  for (let i = 0; i < WEAPON_SLOTS; i++) {
    if (me.weaponSlots[i] && !equipBlockReason(state, playerNum, i) && aiWorthPlaying(state, playerNum, i)) playable.push(i);
  }
  if (playable.length) {
    /* prima le carte che danno PA (aprono le altre), poi le altre in ordine */
    const paFirst = playable.find((i) => PA_ITEMS.includes(me.weaponSlots[i].itemId));
    return { type: 'equip', slotIdx: paFirst ?? playable[0] };
  }
  if (!attackBlockReason(state, playerNum)) return { type: 'attack' };
  return { type: 'endTurn' };
}
