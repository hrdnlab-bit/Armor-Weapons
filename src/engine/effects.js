/**
 * engine/effects.js — Effetti delle carte (v2: docs/CARTE-EFFETTI-v2.md), buff, maledizioni,
 * tratti dei Cavalieri e terreni.
 *
 * Le funzioni MODIFICANO lo stato ricevuto (una copia già clonata da battle.js)
 * e aggiungono eventi all'array `events`. Ogni effetto visibile produce un evento
 *   { type: 'fx', key, by, target, card, n?, turns? }
 * che il registro della partita trasforma in una riga (i18n game.fx.<key>) e la scena in animazione.
 *
 * Chiavi degli effetti:
 *  - Cavalieri, Armi, Scudi: catalogId (K000…, W015…, S027…).
 *  - Oggetti e Terreni: itemId, unico per carta (I041 = 'veleno', T055 = 'nebbia'…).
 *
 * Buff e maledizioni stanno in player.buffs: { id, turns, src, amt? }.
 *  - turns = numero di turni rimasti (null = finché non si consuma).
 *  - Le maledizioni "a ogni turno" (tetano, tossina, balsamo) scattano all'inizio del turno
 *    del proprietario e poi perdono 1 turno.
 *  - Le altre perdono 1 turno alla FINE del turno di chi le conta (BUFFS[id].on: 'own' = il
 *    proprietario, 'foe' = l'avversario: le protezioni contano i turni nemici).
 */
import {
  ATK_CAP, DEF_CAP, PA_CAP, TERRAIN_DURATION, clamp, other, pKey, isDefBlocked, OFFENSIVE_ITEMS,
} from './rules';

/** Sacrificio (I045): ATK e DEF fissati a questo valore (v2.1: 12, prima 15) */
export const SACRIFICE_STAT = 11;

/** Terreni che durano meno del solito (v2.1: Riflesso Oscuro 2 turni) */
export const TERRAIN_TURNS = { riflesso: 2 };

const copy = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

/* ═══════ Catalogo dei buff ═══════ */
/**
 * kind: 'buff' (positivo), 'curse' (maledizione: la toglie lo Scudo Eterno), 'lock' (prezzo di una tua carta).
 * on: chi conta i turni ('own' | 'foe'). tick: effetto a inizio turno del proprietario.
 * persist: resta anche se il Cavaliere cade (riguarda il giocatore, non il Cavaliere).
 */
export const BUFFS = {
  tetano: { kind: 'curse', tick: { dmg: 1 } },
  tossina: { kind: 'curse', tick: { dmg: 2 } },
  balsamo: { kind: 'buff', tick: { heal: 1 } },
  terrore: { kind: 'curse', on: 'own', restoreAtk: true },
  polvere: { kind: 'curse', on: 'own', restoreAtk: true },
  cenere: { kind: 'curse', on: 'own', restoreAtk: true },
  noDefBoost: { kind: 'curse', on: 'own' },
  noAttack: { kind: 'curse', on: 'own' },
  noShield: { kind: 'curse', on: 'own' },
  avvinghia: { kind: 'curse', on: 'own', persist: true },
  fumo: { kind: 'curse', persist: true },
  chiodi: { kind: 'curse' },
  berserk: { kind: 'buff', on: 'own', loseAtk: true },
  sete: { kind: 'buff', on: 'own' },
  esecuzione: { kind: 'buff', on: 'own' },
  mietitura: { kind: 'buff', on: 'own' },
  furia: { kind: 'buff', on: 'own' },
  saldo: { kind: 'buff' },
  assorbe: { kind: 'buff' },
  smorza: { kind: 'buff', on: 'foe' },
  spine: { kind: 'buff', on: 'foe' },
  scaglie: { kind: 'buff' },
  fiala: { kind: 'buff' },
  essenza: { kind: 'buff', on: 'foe' },
  noDraw: { kind: 'lock', on: 'own' },
  sottraiLock: { kind: 'lock', on: 'own' },
};

/** Oggetti che toccano il nemico (anche solo in parte): bersaglio di Scaglie */
const HOSTILE_ITEMS = [...OFFENSIVE_ITEMS, 'mano', 'elisir', 'fumo'];
/** Oggetti nemici a cui Azrael il Silente è immune (accecamento e cali di ATK) */
const AZRAEL_IMMUNE = ['sabbia', 'afferra', 'polvere', 'cenere', 'uncino'];

/* ═══════ Utilità ═══════ */

export const knightId = (card) => card?.catalogId ?? null;
const fx = (events, key, by, target, card, extra = {}) => events.push({ type: 'fx', key, by, target, card: card ?? null, ...extra });

export function getBuff(player, id) {
  return player.buffs.find((b) => b.id === id) ?? null;
}
export function removeBuff(player, id) {
  player.buffs = player.buffs.filter((b) => b.id !== id);
}
/** Aggiunge (o rinnova) un buff. Se esiste già lo sostituisce, restituendo prima l'ATK tolto. */
export function addBuff(player, buff) {
  const prev = getBuff(player, buff.id);
  if (prev && BUFFS[buff.id]?.restoreAtk && player.activeCard) {
    player.activeCard.atk = Math.min(ATK_CAP, player.activeCard.atk + (prev.amt ?? 0));
  }
  if (prev && BUFFS[buff.id]?.loseAtk && player.activeCard) {
    player.activeCard.atk = Math.max(0, player.activeCard.atk - (prev.amt ?? 0));
  }
  removeBuff(player, buff.id);
  player.buffs.push(buff);
  return buff;
}

/** Aumenta la DEF (rispetta "Difesa bloccata" e il tetto). Ritorna quanto ha guadagnato. */
export function heal(player, n) {
  const k = player.activeCard;
  if (!k || n <= 0 || isDefBlocked(player)) return 0;
  const before = k.def;
  k.def = Math.min(DEF_CAP, k.def + n);
  return k.def - before;
}
/** Perdita di DEF che non uccide (prezzi delle carte): resta almeno 1 */
function payDef(k, n) {
  const before = k.def;
  k.def = Math.max(1, k.def - n);
  return before - k.def;
}
function lowerAtk(k, n) {
  const lost = clamp(n, 0, k.atk);
  k.atk -= lost;
  return lost;
}
function addPa(k, n) {
  const before = k.pa;
  k.pa = clamp(k.pa + n, 0, PA_CAP);
  return k.pa - before;
}

/* ═══════ Danni e cadute ═══════ */

/** Statistiche effettive di un Cavaliere in campo (terreno e, con Ombra Gemella, ATK dell'altro) */
export function statsOf(state, playerNum, getEffectiveStats) {
  const k = state[pKey(playerNum)].activeCard;
  const foe = state[pKey(other(playerNum))].activeCard;
  return getEffectiveStats(k, state.activeTerrain, foe);
}

/**
 * Infligge `amount` danni al Cavaliere di `targetNum`. Gestisce le "seconde vite"
 * (Ombra di Zarak, Essenza della Tomba) e i tratti alla caduta (Martirio, Eredità).
 * `isDead(k)` decide la caduta (l'attacco usa la DEF effettiva).
 */
export function dealDamage(state, targetNum, amount, events, { by = null, card = null, isDead = null } = {}) {
  const p = state[pKey(targetNum)];
  const k = p.activeCard;
  if (!k || amount <= 0 || k.def <= 0) return { dealt: 0, died: false };
  const before = k.def;
  k.def -= amount;
  let died = isDead ? isDead(k) : k.def <= 0;
  if (died) {
    const essenza = getBuff(p, 'essenza');
    if (knightId(k) === 'K009' && !k.shadowUsed) {
      k.shadowUsed = true;
      k.def = 1;
      died = false;
      /* v2.1: si ricompone, ma nel suo prossimo turno non può attaccare */
      addBuff(p, { id: 'noAttack', turns: 1, src: 'K009' });
      fx(events, 'shadow', targetNum, targetNum, k.name);
    } else if (essenza) {
      removeBuff(p, 'essenza');
      k.def = 3;
      died = false;
      fx(events, 'revive', targetNum, targetNum, k.name, { n: 3 });
    } else {
      k.def = 0;
    }
  }
  const dealt = Math.max(0, before - Math.max(0, k.def));
  if (died) {
    events.push({ type: 'knightDeath', playerNum: targetNum, name: k.name });
    onKnightFall(state, targetNum, events);
  }
  return { dealt, died };
}

/** Il Cavaliere di `p` è appena caduto (DEF 0): tratti e carte che scattano alla morte */
function onKnightFall(state, p, events) {
  const me = state[pKey(p)];
  const k = me.activeCard;
  if (!k) return;
  if (k.eredita) {
    me.firstKnightDef = (me.firstKnightDef ?? 0) + 3;
    fx(events, 'legacy', p, p, k.name, { n: 3 });
  }
  if (knightId(k) === 'K001') {
    const foe = other(p);
    if (state[pKey(foe)].activeCard?.def > 0) {
      fx(events, 'martyr', p, foe, k.name, { n: 2 });
      dealDamage(state, foe, 2, events, { by: p, card: k.name });
    }
  }
}

/* ═══════ Buff: inizio e fine turno ═══════ */

/** Toglie un buff applicando il suo effetto finale (ATK restituito o perso) */
function expireBuff(player, b) {
  const k = player.activeCard;
  const def = BUFFS[b.id];
  if (k && def?.restoreAtk) k.atk = Math.min(ATK_CAP, k.atk + (b.amt ?? 0));
  if (k && def?.loseAtk) k.atk = Math.max(0, k.atk - (b.amt ?? 0));
}

/** Toglie tutte le maledizioni dal Cavaliere di `player` (Scudo Eterno). Ritorna quante. */
export function cleanse(player) {
  const curses = player.buffs.filter((b) => BUFFS[b.id]?.kind === 'curse' && !BUFFS[b.id]?.persist);
  curses.forEach((b) => expireBuff(player, b));
  player.buffs = player.buffs.filter((b) => !curses.includes(b));
  return curses.length;
}

/**
 * Fine del turno di `ended`: i buff che contano i turni di `ended` perdono 1 turno
 * (quelli del giocatore con on 'own', quelli dell'avversario con on 'foe').
 */
export function endTurnBuffs(state, ended, events) {
  for (const k of ['p1', 'p2']) {
    const pl = state[k];
    const owner = k === 'p1' ? 1 : 2;
    const keep = [];
    for (const b of pl.buffs) {
      const def = BUFFS[b.id];
      const counts = def?.on === 'own' ? owner === ended : def?.on === 'foe' ? owner !== ended : false;
      if (counts && b.turns != null) b.turns--;
      if (b.turns != null && b.turns <= 0 && counts) {
        expireBuff(pl, b);
        if (pl.activeCard && (def?.restoreAtk || def?.loseAtk)) fx(events, `end_${b.id}`, owner, owner, pl.activeCard.name, { n: b.amt ?? 0 });
        continue;
      }
      keep.push(b);
    }
    pl.buffs = keep;
  }
}

/**
 * Inizio del turno di `p`: maledizioni e cure "a ogni turno", tratti dei Cavalieri
 * (Disciplina, Piaga) e terreni che agiscono a ogni turno (Bruma).
 */
export function startTurnEffects(state, p, events) {
  const me = state[pKey(p)];
  const foeNum = other(p);
  const foe = state[pKey(foeNum)];
  const keep = [];
  for (const b of me.buffs) {
    const def = BUFFS[b.id];
    if (!def?.tick) { keep.push(b); continue; }
    if (me.activeCard?.def > 0) {
      if (def.tick.dmg) {
        const left = b.turns - 1;
        fx(events, `tick_${b.id}`, foeNum, p, me.activeCard.name, { n: def.tick.dmg, turns: left });
        dealDamage(state, p, def.tick.dmg, events, { by: foeNum });
      }
      if (def.tick.heal) {
        const got = heal(me, def.tick.heal);
        if (got) fx(events, `tick_${b.id}`, p, p, me.activeCard.name, { n: got, turns: b.turns - 1 });
      }
    }
    b.turns--;
    if (b.turns > 0) keep.push(b);
  }
  me.buffs = me.buffs.filter((b) => !BUFFS[b.id]?.tick || keep.includes(b));

  const k = me.activeCard;
  /* Piaga (Morbus): il Cavaliere di chi inizia il turno perde 1 DEF */
  if (knightId(foe.activeCard) === 'K007' && k?.def > 0) {
    fx(events, 'plague', foeNum, p, foe.activeCard.name, { n: 1 });
    dealDamage(state, p, 1, events, { by: foeNum });
  }
  if (k && k.def > 0) {
    /* Disciplina (Vanguard): +1 PA */
    if (knightId(k) === 'K002') {
      const got = addPa(k, 1);
      if (got) fx(events, 'discipline', p, p, k.name, { n: got });
    }
    /* Bruma Guaritrice: +1 PA a chi inizia il turno */
    if (state.activeTerrain?.id === 'bruma') {
      const got = addPa(k, 1);
      if (got) fx(events, 'bruma', p, p, k.name, { n: got });
    }
  }
}

/**
 * Compatibilità: prima i buff scadevano all'inizio del turno. Ora chi chiama usa
 * endTurnBuffs + startTurnEffects; questa resta per il codice vecchio (run).
 */
export function processBuffs(player) {
  player.buffs = player.buffs.filter((b) => b.turns == null || b.turns > 0);
}

/* ═══════ Terreni ═══════ */

/** Il Cavaliere di `target` diventa un clone di quello di `owner` */
export function applyRiflesso(owner, target) {
  if (!owner.activeCard || !target.activeCard) return false;
  const src = owner.activeCard;
  target.hiddenOriginalCard = copy(target.activeCard);
  Object.assign(target.activeCard, {
    name: src.name, art: src.art,
    /* v2.1: la DEF resta quella del bersaglio (se più bassa): il clone non cura */
    atk: src.atk, def: Math.min(src.def, target.activeCard.def), pa: Math.min(src.pa, target.activeCard.pa),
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
  for (const k of ['p1', 'p2']) heal(state[k], 2);
}

/** Chiude il terreno attivo (scadenza o annullamento) */
function closeTerrain(state, events, { replaced = false, voided = false } = {}) {
  const t = state.activeTerrain;
  if (!t) return;
  if (t.id === 'riflesso') restoreRiflesso(state[pKey(other(t.owner))]);
  state.activeTerrain = null;
  events.push({ type: 'terrainExpired', terrainId: t.id, replaced, voided });
}

/**
 * Attiva un terreno pescato da `playerNum`. Sostituisce quello attivo
 * (se era Riflesso, il clone viene prima smontato).
 */
export function activateTerrain(state, playerNum, card, events) {
  if (state.activeTerrain) closeTerrain(state, events, { replaced: true });

  state.activeTerrain = { id: card.itemId, turns: TERRAIN_TURNS[card.itemId] ?? TERRAIN_DURATION, owner: playerNum, card: copy(card) };
  let cloned = false;
  if (card.itemId === 'pioggia') rainHeal(state);
  if (card.itemId === 'riflesso') {
    cloned = applyRiflesso(state[pKey(playerNum)], state[pKey(other(playerNum))]);
  }
  events.push({ type: 'terrainActivated', playerNum, terrainId: card.itemId, card: copy(card), cloned });
  /* Valanga Oscura: 4 danni a entrambi i Cavalieri all'arrivo */
  if (card.itemId === 'valanga') {
    for (const p of [playerNum, other(playerNum)]) {
      const k = state[pKey(p)].activeCard;
      if (!k || k.def <= 0) continue;
      fx(events, 'avalanche', playerNum, p, card.name, { n: 4 });
      dealDamage(state, p, 4, events, { by: playerNum, card: card.name });
    }
  }
}

/** Annulla il terreno attivo (Lama Oscura del Void). Il terreno del luogo torna al turno dopo. */
export function voidTerrain(state, events) {
  if (!state.activeTerrain) return false;
  closeTerrain(state, events, { voided: true });
  if (state.fixedTerrain) state.fixedPending = true;
  return true;
}

/** Effetti del terreno su un Cavaliere appena schierato */
export function onKnightDeployed(state, playerNum, events = []) {
  const t = state.activeTerrain;
  const p = state[pKey(playerNum)];
  const k = p.activeCard;
  if (!k) return;
  if (t?.id === 'pioggia') heal(p, 2);
  if (t?.id === 'riflesso' && playerNum !== t.owner) applyRiflesso(state[pKey(t.owner)], p);
  /* Terrore (Ragnar): il Cavaliere nemico ha −2 ATK per 2 turni */
  const foeNum = other(playerNum);
  const foe = state[pKey(foeNum)];
  if (knightId(k) === 'K010' && foe.activeCard?.def > 0) {
    const amt = lowerAtk(foe.activeCard, 2);
    addBuff(foe, { id: 'terrore', turns: 2, src: 'K010', amt });
    fx(events, 'terror', playerNum, foeNum, k.name, { n: amt, turns: 2 });
  }
  /* Un nuovo Cavaliere nemico davanti a Ragnar non subisce il Terrore: vale solo all'ingresso di Ragnar */
}

/**
 * Avanza il terreno quando il turno passa a `nextTurn`: se ne è il proprietario
 * perde 1 turno di durata; Pioggia e Fonte curano; a 0 il terreno scade.
 */
export function tickTerrain(state, nextTurn, events) {
  /* terreno del luogo annullato dal Void: torna al turno del suo proprietario (giocatore 2) */
  if (state.fixedPending && !state.activeTerrain && nextTurn === 2) {
    state.fixedPending = false;
    activateTerrain(state, 2, state.fixedTerrain, events);
    return;
  }
  const t = state.activeTerrain;
  if (!t || t.owner !== nextTurn) return;
  t.turns--;
  if (t.id === 'pioggia' && t.turns > 0) rainHeal(state);
  if (t.id === 'fonte' && t.turns > 0) {
    const me = state[pKey(t.owner)];
    const got = heal(me, 2);
    if (got) fx(events, 'spring', t.owner, t.owner, t.card?.name, { n: got });
  }
  if (t.turns <= 0) {
    closeTerrain(state, events);
    /* regola del luogo (campagna): il terreno del luogo torna appena l'altro scade */
    if (state.fixedTerrain) activateTerrain(state, 2, state.fixedTerrain, events);
  }
}

/* ═══════ Equipaggiamento ═══════ */

/** Mette in uno slot vuoto del giocatore una carta rubata (Mano Fantasma) */
function stealInto(me, slotIdx, card) {
  if (!me.weaponSlots[slotIdx]) { me.weaponSlots[slotIdx] = card; return slotIdx; }
  const i = me.weaponSlots.findIndex((w) => !w);
  if (i === -1) return -1;
  me.weaponSlots[i] = card;
  return i;
}

/** Cavalieri del giocatore già caduti (Spadone di Sangue Antico) */
const fallenCount = (pl) => Math.max(0, (pl.knightsTotal ?? 0) - pl.cardsLeft - (pl.activeCard ? 1 : 0));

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
  const name = card.name;
  let effectPayload = {};
  let extraDraw = false;
  const F = (key, target, extra) => fx(events, key, playerNum, target, name, extra);

  /* ── Armi ── */
  if (card.type === 'arma') {
    const crown = knightId(k) === 'K012' ? 1 : 0;
    let bonus = card.bonus + crown;
    if (card.catalogId === 'W026') {
      const fallen = Math.min(3, fallenCount(me));
      bonus += fallen;
      if (fallen) F('ancient', playerNum, { n: fallen });
    }
    const applied = clamp(bonus, 0, ATK_CAP - k.atk);
    k.atk += applied;
    k.weaponsUsed = (k.weaponsUsed ?? 0) + 1;
    me.weaponAtkGainedThisTurn += applied;
    if (crown) F('crown', playerNum, { n: 1 });
    /* Prigione di Spine: chi equipaggia un'Arma perde 1 DEF */
    if (state.activeTerrain?.id === 'rovi') { const n = payDef(k, 1); if (n) F('briars', playerNum, { n }); }
    effectPayload = { stat: 'atk', delta: applied };
    switch (card.catalogId) {
      case 'W015':
        if (e) { addBuff(enemy, { id: 'tetano', turns: 2, src: 'W015' }); F('tetanus', enemyNum, { n: 1, turns: 2 }); }
        break;
      case 'W017':
        addBuff(enemy, { id: 'chiodi', turns: null, src: 'W017', amt: 2 }); F('spikes', enemyNum, { n: 2 });
        break;
      case 'W018':
        addBuff(me, { id: 'esecuzione', turns: 1, src: 'W018', amt: 3 }); F('execution', playerNum, { n: 3 });
        break;
      case 'W019':
        addBuff(me, { id: 'sete', turns: 1, src: 'W019', amt: 2 }); F('thirst', playerNum, { n: 2 });
        break;
      case 'W020': {
        const lost = payDef(k, 1);
        if (lost) F('weight', playerNum, { n: lost });
        break;
      }
      case 'W021':
        addBuff(enemy, { id: 'avvinghia', turns: 1, src: 'W021' }); F('bind', enemyNum);
        break;
      case 'W022':
        addBuff(me, { id: 'mietitura', turns: 1, src: 'W022', amt: 2 }); F('reap', playerNum, { n: 2 });
        break;
      case 'W023':
        if (e && (e.shieldDef ?? 0) > 0) {
          const n = Math.min(3, e.shieldDef, Math.max(0, e.def - 1));
          if (n > 0) { e.def -= n; e.shieldDef -= n; F('smash', enemyNum, { n }); }
        }
        break;
      case 'W024': {
        const t = state.activeTerrain;
        if (t) { F('void', enemyNum, { terrain: t.card?.name ?? t.id }); voidTerrain(state, events); }
        break;
      }
      case 'W025':
        if (e) { const n = -addPa(e, -2); if (n) F('stun', enemyNum, { n }); }
        break;
      default: break;
    }
    return { effectType: 'arma', effectPayload, extraDraw };
  }

  /* ── Scudi ── */
  if (card.type === 'scudo') {
    if (card.catalogId === 'S036') {
      const n = cleanse(me);
      if (n) F('purify', playerNum, { n });
    }
    let bonus = card.bonus;
    const nails = getBuff(me, 'chiodi');
    if (nails) {
      bonus = Math.max(0, bonus - (nails.amt ?? 2));
      removeBuff(me, 'chiodi');
      fx(events, 'nailed', enemyNum, playerNum, name, { n: nails.amt ?? 2 });
    }
    if (card.catalogId === 'S029' && !state.hasAttacked) { bonus += 1; F('trench', playerNum, { n: 1 }); }
    const gained = heal(me, bonus);
    k.shieldDef = (k.shieldDef ?? 0) + gained;
    if (knightId(k) === 'K004' && !me.tarkUsed) me.tarkUsed = true;
    effectPayload = { stat: 'def', delta: gained };
    switch (card.catalogId) {
      case 'S028': addBuff(me, { id: 'saldo', turns: null, src: 'S028', amt: 1 }); F('steady', playerNum, { n: 1 }); break;
      case 'S030': addBuff(me, { id: 'scaglie', turns: null, src: 'S030' }); F('scales', playerNum); break;
      case 'S031': addBuff(me, { id: 'smorza', turns: 2, src: 'S031', amt: 6 }); F('dampen', playerNum, { n: 6, turns: 2 }); break;
      case 'S032': addBuff(me, { id: 'spine', turns: 2, src: 'S032', amt: 2 }); F('thorns', playerNum, { n: 2, turns: 2 }); break;
      case 'S033': addBuff(me, { id: 'assorbe', turns: null, src: 'S033' }); F('absorb', playerNum); break;
      case 'S034': { const n = lowerAtk(k, 1); if (n) F('cursed', playerNum, { n }); break; }
      case 'S035': k.eredita = true; F('heir', playerNum, { n: 3 }); break;
      default: break;
    }
    return { effectType: 'scudo', effectPayload, extraDraw };
  }

  /* ── Oggetti ── */
  const id = card.itemId;
  effectPayload = { itemId: id };

  /* Scaglie (Scudo del Drago) annulla la parte nemica di un oggetto ostile; Azrael ignora accecamenti e cali di ATK */
  let hostileBlocked = false;
  if (HOSTILE_ITEMS.includes(id)) {
    if (getBuff(enemy, 'scaglie')) {
      removeBuff(enemy, 'scaglie');
      hostileBlocked = true;
      fx(events, 'warded', enemyNum, enemyNum, name);
    } else if (AZRAEL_IMMUNE.includes(id) && knightId(e) === 'K006') {
      hostileBlocked = true;
      fx(events, 'immune', enemyNum, enemyNum, name);
    }
  }
  effectPayload.blocked = hostileBlocked;

  switch (id) {
    case 'ampolla': {
      const n = heal(me, 4);
      Object.assign(effectPayload, { stat: 'def', delta: n });
      if (n) F('heal', playerNum, { n });
      break;
    }
    case 'sidro': {
      const n = addPa(k, 2);
      Object.assign(effectPayload, { stat: 'pa', delta: n });
      if (n) F('pa', playerNum, { n });
      break;
    }
    case 'sabbia':
      if (!hostileBlocked) { addBuff(enemy, { id: 'noAttack', turns: 1, src: 'sabbia' }); F('blind', enemyNum, { turns: 1 }); }
      break;
    case 'afferra':
      if (!hostileBlocked && enemy.lastTurnWeaponAtk > 0) {
        const n = lowerAtk(e, enemy.lastTurnWeaponAtk);
        effectPayload.stolen = n;
        if (n) F('disarm', enemyNum, { n });
      }
      break;
    case 'veleno': {
      const amt = clamp(3, 0, ATK_CAP - k.atk);
      k.atk += amt;
      const lost = payDef(k, 2);
      addBuff(me, { id: 'berserk', turns: 2, src: 'veleno', amt });
      F('berserk', playerNum, { n: amt, m: lost, turns: 2 });
      break;
    }
    case 'lacrima': {
      const base = k.baseDef ?? k.maxDef ?? k.def;
      const n = heal(me, Math.max(0, base - k.def));
      if (n) F('heal', playerNum, { n });
      break;
    }
    case 'sangue':
      if (!hostileBlocked) {
        const before = e.def;
        e.def = Math.max(1, e.def - 4);
        addBuff(enemy, { id: 'noDefBoost', turns: 2, src: 'sangue' });
        effectPayload.lostDef = before - e.def;
        F('bleed', enemyNum, { n: before - e.def, turns: 2 });
      }
      break;
    case 'fortuna':
      extraDraw = true;
      Object.assign(effectPayload, { extraDraw: true, targetSlot: slotIdx });
      F('draw', playerNum, { n: 1 });
      break;
    case 'sacrificio': {
      k.atk = SACRIFICE_STAT;
      if (!isDefBlocked(me)) k.def = SACRIFICE_STAT;
      k.pa = 0;
      addBuff(me, { id: 'noDraw', turns: 3, src: 'sacrificio' });
      const destroyed = [];
      me.weaponSlots.forEach((w, i) => {
        if (w && i !== slotIdx) { me.weaponSlots[i] = null; destroyed.push(i); }
      });
      destroyed.forEach((i) => events.push({ type: 'shatter', playerNum, slotIdx: i }));
      effectPayload.destroyedSlots = destroyed;
      F('sacrifice', playerNum);
      break;
    }
    case 'sottrai': {
      addBuff(me, { id: 'sottraiLock', turns: 1, src: 'sottrai' });
      if (!hostileBlocked) {
        const destroyed = [];
        enemy.weaponSlots.forEach((w, i) => {
          if (w) { enemy.weaponSlots[i] = null; destroyed.push(i); }
        });
        destroyed.forEach((i) => events.push({ type: 'shatter', playerNum: enemyNum, slotIdx: i }));
        effectPayload.destroyedSlots = destroyed;
        F('wipe', enemyNum, { n: destroyed.length });
      }
      break;
    }
    case 'fiala':
      addBuff(me, { id: 'fiala', turns: null, src: 'fiala' }); F('mist', playerNum);
      break;
    case 'polvere':
      if (!hostileBlocked) {
        const amt = lowerAtk(e, 3);
        addBuff(enemy, { id: 'polvere', turns: 2, src: 'polvere', amt });
        F('weaken', enemyNum, { n: amt, turns: 2 });
      }
      break;
    case 'essenza':
      addBuff(me, { id: 'essenza', turns: 1, src: 'essenza' }); F('grave', playerNum, { n: 3 });
      break;
    case 'balsamo': {
      const n = heal(me, 2);
      addBuff(me, { id: 'balsamo', turns: 2, src: 'balsamo' });
      F('balm', playerNum, { n, turns: 2 });
      break;
    }
    case 'nettare': {
      const n = addPa(k, 2);
      const d = heal(me, 1);
      F('nectar', playerNum, { n, m: d });
      break;
    }
    case 'cenere':
      if (!hostileBlocked) {
        const amt = lowerAtk(e, Math.ceil(e.atk / 2));
        addBuff(enemy, { id: 'cenere', turns: 2, src: 'cenere', amt });
        F('ash', enemyNum, { n: amt, turns: 2 });
      }
      break;
    case 'uncino':
      if (!hostileBlocked) {
        const n = lowerAtk(e, 2);
        const got = clamp(n, 0, ATK_CAP - k.atk);
        k.atk += got;
        F('hook', enemyNum, { n });
      }
      break;
    case 'tossina':
      if (!hostileBlocked) { addBuff(enemy, { id: 'tossina', turns: 3, src: 'tossina' }); F('toxin', enemyNum, { n: 2, turns: 3 }); }
      break;
    case 'crepuscolo': {
      const a = k.atk;
      k.atk = clamp(k.def, 0, ATK_CAP);
      k.def = clamp(a, 1, DEF_CAP);
      F('swap', playerNum, { n: k.atk, m: k.def });
      break;
    }
    case 'furia':
      addBuff(me, { id: 'furia', turns: 1, src: 'furia' }); F('fury', playerNum);
      break;
    case 'dado': {
      const roll = 1 + Math.floor(rng() * 6);
      effectPayload.roll = roll;
      if (roll === 1) { const n = payDef(k, 2); F('dice1', playerNum, { roll, n }); }
      else if (roll <= 3) { extraDraw = true; effectPayload.extraDraw = true; effectPayload.targetSlot = slotIdx; F('dice2', playerNum, { roll, n: 1 }); }
      else if (roll <= 5) { const n = clamp(2, 0, ATK_CAP - k.atk); k.atk += n; F('dice4', playerNum, { roll, n }); }
      else { const n = addPa(k, 2); F('dice6', playerNum, { roll, n }); }
      break;
    }
    case 'rito': {
      const lost = payDef(k, 4);
      const n = addPa(k, 3);
      F('rite', playerNum, { n, m: lost });
      break;
    }
    case 'mano':
      if (!hostileBlocked) {
        const filled = enemy.weaponSlots.map((w, i) => (w ? i : -1)).filter((i) => i !== -1);
        if (filled.length) {
          const from = filled[Math.floor(rng() * filled.length)];
          const stolen = enemy.weaponSlots[from];
          enemy.weaponSlots[from] = null;
          const to = stealInto(me, slotIdx, stolen);
          events.push({ type: 'steal', playerNum, from, to, card: copy(stolen) });
          effectPayload.stolen = { from, to };
          F('steal', enemyNum, { target_card: stolen.name });
        }
      }
      break;
    case 'elisir': {
      const n = heal(me, 3);
      if (n) F('heal', playerNum, { n });
      if (!hostileBlocked && e) { const m = -addPa(e, -1); if (m) F('drain', enemyNum, { n: m }); }
      break;
    }
    case 'fumo':
      if (!hostileBlocked) { addBuff(enemy, { id: 'fumo', turns: null, src: 'fumo' }); F('smoke', enemyNum); }
      break;
    default:
      break;
  }
  return { effectType: 'oggetto', effectPayload, extraDraw };
}

