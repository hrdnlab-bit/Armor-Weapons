/**
 * engine/effects.js — Effetti di oggetti, terreni e buff.
 * Le funzioni MODIFICANO lo stato ricevuto (una copia già clonata da battle.js)
 * e aggiungono eventi all'array `events`.
 */
import {
  ATK_CAP, DEF_CAP, PA_CAP, TERRAIN_DURATION, clamp, other, pKey, isDefBlocked,
} from './rules';

const copy = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

/* ═══════ Buff ═══════ */

/**
 * Avanza i buff del giocatore che inizia il turno: durata −1, scaduti rimossi
 * con il loro effetto finale (Sabbia restituisce ATK, Veleno/Lacrima si invertono).
 * Durata N = l'effetto è attivo durante i prossimi N−1 turni di quel giocatore.
 */
export function processBuffs(player) {
  const card = player.activeCard;
  for (const b of player.buffs) {
    b.turns--;
    if (b.turns > 0 || !card) continue;
    if (b.id === 'sabbia') card.atk = Math.min(ATK_CAP, card.atk + (b.origAtkLost || 0));
    if (b.id === 'veleno') {
      card.atk = Math.max(0, card.atk - 1);
      card.def = Math.min(DEF_CAP, card.def + 1);
    }
    if (b.id === 'lacrima') {
      card.def = Math.max(0, card.def - 1);
      card.atk = Math.min(ATK_CAP, card.atk + 1);
    }
  }
  player.buffs = player.buffs.filter((b) => b.turns > 0);
}

/* ═══════ Terreni ═══════ */

/** Il Cavaliere di `target` diventa un clone di quello di `owner` */
export function applyRiflesso(owner, target) {
  if (!owner.activeCard || !target.activeCard) return false;
  const src = owner.activeCard;
  target.hiddenOriginalCard = copy(target.activeCard);
  Object.assign(target.activeCard, {
    name: src.name, art: src.art,
    atk: src.atk, def: src.def, pa: src.pa,
    baseAtk: src.baseAtk, baseDef: src.baseDef, basePa: src.basePa,
    isCloned: true,
  });
  return true;
}

/** Fine Riflesso: torna l'originale, ma i danni subiti restano (DEF = minimo tra le due) */
export function restoreRiflesso(target) {
  const orig = target.hiddenOriginalCard;
  if (target.activeCard && target.activeCard.isCloned && orig) {
    const def = Math.min(orig.def, target.activeCard.def);
    target.activeCard = { ...orig, def, isCloned: false };
  }
  target.hiddenOriginalCard = null;
}

/** +2 DEF a tutti i Cavalieri in campo (Pioggia), salvo chi ha la Difesa bloccata */
function rainHeal(state) {
  for (const k of ['p1', 'p2']) {
    const p = state[k];
    if (p.activeCard && !isDefBlocked(p)) p.activeCard.def = Math.min(DEF_CAP, p.activeCard.def + 2);
  }
}

/**
 * Attiva un terreno pescato da `playerNum`. Sostituisce quello attivo
 * (se era Riflesso, il clone viene prima smontato).
 */
export function activateTerrain(state, playerNum, card, events) {
  const prev = state.activeTerrain;
  if (prev?.id === 'riflesso') {
    restoreRiflesso(state[pKey(other(prev.owner))]);
    events.push({ type: 'terrainExpired', terrainId: prev.id, replaced: true });
  }

  state.activeTerrain = { id: card.itemId, turns: TERRAIN_DURATION, owner: playerNum, card: copy(card) };
  let cloned = false;
  if (card.itemId === 'pioggia') rainHeal(state);
  if (card.itemId === 'riflesso') {
    cloned = applyRiflesso(state[pKey(playerNum)], state[pKey(other(playerNum))]);
  }
  events.push({ type: 'terrainActivated', playerNum, terrainId: card.itemId, card: copy(card), cloned });
}

/** Effetti del terreno su un Cavaliere appena schierato */
export function onKnightDeployed(state, playerNum) {
  const t = state.activeTerrain;
  const p = state[pKey(playerNum)];
  if (!t || !p.activeCard) return;
  if (t.id === 'pioggia' && !isDefBlocked(p)) p.activeCard.def = Math.min(DEF_CAP, p.activeCard.def + 2);
  if (t.id === 'riflesso' && playerNum !== t.owner) applyRiflesso(state[pKey(t.owner)], p);
}

/**
 * Avanza il terreno quando il turno passa a `nextTurn`: se ne è il proprietario
 * perde 1 turno di durata; Pioggia cura; a 0 il terreno scade.
 */
export function tickTerrain(state, nextTurn, events) {
  const t = state.activeTerrain;
  if (!t || t.owner !== nextTurn) return;
  t.turns--;
  if (t.id === 'pioggia' && t.turns > 0) rainHeal(state);
  if (t.turns <= 0) {
    if (t.id === 'riflesso') restoreRiflesso(state[pKey(other(t.owner))]);
    state.activeTerrain = null;
    events.push({ type: 'terrainExpired', terrainId: t.id });
    /* regola del luogo (campagna): il terreno del luogo torna appena l'altro scade */
    if (state.fixedTerrain) activateTerrain(state, 2, state.fixedTerrain, events);
  }
}

/* ═══════ Equipaggiamento ═══════ */

/**
 * Applica l'effetto di una carta equipaggiata. PA già pagati, slot già liberato.
 * Ritorna { effectType, effectPayload, extraDraw }.
 */
export function applyEquipEffect(state, playerNum, slotIdx, card, rng, events) {
  const me = state[pKey(playerNum)];
  const enemyNum = other(playerNum);
  const enemy = state[pKey(enemyNum)];
  const k = me.activeCard;
  const e = enemy.activeCard;
  let effectPayload = {};
  let extraDraw = false;

  if (card.type === 'arma') {
    const applied = clamp(card.bonus, 0, ATK_CAP - k.atk);
    k.atk += applied;
    me.weaponAtkGainedThisTurn += applied;
    effectPayload = { stat: 'atk', delta: applied };
    return { effectType: 'arma', effectPayload, extraDraw };
  }

  if (card.type === 'scudo') {
    const before = k.def;
    k.def = Math.min(DEF_CAP, k.def + card.bonus);
    effectPayload = { stat: 'def', delta: k.def - before };
    return { effectType: 'scudo', effectPayload, extraDraw };
  }

  effectPayload = { itemId: card.itemId };
  switch (card.itemId) {
    case 'ampolla':
      k.def = Math.min(DEF_CAP, k.def + 5);
      Object.assign(effectPayload, { stat: 'def', delta: 5 });
      break;
    case 'sidro': {
      const before = k.pa;
      k.pa = Math.min(PA_CAP, k.pa + 3);
      Object.assign(effectPayload, { stat: 'pa', delta: k.pa - before });
      break;
    }
    case 'sabbia': {
      const lostAtk = Math.ceil(e.atk / 2);
      e.atk -= lostAtk;
      enemy.buffs.push({ id: 'sabbia', turns: 2, origAtkLost: lostAtk }, { id: 'noAttack', turns: 2 });
      effectPayload.lostAtk = lostAtk;
      break;
    }
    case 'afferra':
      if (enemy.lastTurnWeaponAtk > 0) {
        e.atk = Math.max(0, e.atk - enemy.lastTurnWeaponAtk);
        effectPayload.stolen = enemy.lastTurnWeaponAtk;
      }
      break;
    case 'veleno':
      k.atk = Math.min(ATK_CAP, k.atk + 1);
      k.def = Math.max(0, k.def - 1);
      me.buffs.push({ id: 'veleno', turns: 3 });
      break;
    case 'lacrima':
      k.def = Math.min(DEF_CAP, k.def + 1);
      k.atk = Math.max(0, k.atk - 1);
      me.buffs.push({ id: 'lacrima', turns: 3 });
      break;
    case 'sangue': {
      /* Nuova regola (06/12): il NEMICO perde 5 DEF (minimo 0: Sangue da solo non uccide,
         ma il primo colpo successivo sì) e non può aumentare la DEF per 2 suoi turni
         (durata 3 = 2 turni pieni). */
      const before = e.def;
      e.def = Math.max(0, e.def - 5);
      enemy.buffs = enemy.buffs.filter((b) => b.id !== 'noDefBoost');
      enemy.buffs.push({ id: 'noDefBoost', turns: 3 });
      effectPayload.lostDef = before - e.def;
      break;
    }
    case 'fortuna':
      extraDraw = true;
      Object.assign(effectPayload, { extraDraw: true, targetSlot: slotIdx });
      break;
    case 'sacrificio': {
      k.atk = ATK_CAP;
      if (!isDefBlocked(me)) k.def = DEF_CAP;
      k.pa = 0;
      me.buffs.push({ id: 'noDraw', turns: 3 });
      const destroyed = [];
      me.weaponSlots.forEach((w, i) => {
        if (w && i !== slotIdx) { me.weaponSlots[i] = null; destroyed.push(i); }
      });
      destroyed.forEach((i) => events.push({ type: 'shatter', playerNum, slotIdx: i }));
      effectPayload.destroyedSlots = destroyed;
      break;
    }
    case 'sottrai': {
      me.buffs.push({ id: 'noAttack', turns: 1 });
      const filled = enemy.weaponSlots.map((w, i) => (w ? i : -1)).filter((i) => i !== -1);
      if (filled.length > 0) {
        const target = filled[Math.floor(rng() * filled.length)];
        enemy.weaponSlots[target] = null;
        events.push({ type: 'shatter', playerNum: enemyNum, slotIdx: target });
        effectPayload.destroyedSlot = target;
      }
      break;
    }
    default:
      break;
  }
  return { effectType: 'oggetto', effectPayload, extraDraw };
}
