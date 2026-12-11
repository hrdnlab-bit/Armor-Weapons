/**
 * engine/rules.js — Costanti e regole di base (pure, senza stato né grafica).
 * Riferimento: docs/REGOLE.md
 */

export const ATK_CAP = 15;
export const DEF_CAP = 15;
export const PA_CAP = 5;
export const KNIGHTS_PER_PLAYER = 5;
/**
 * Un mazzo è di DECK_TOTAL carte in tutto: KNIGHTS_PER_PLAYER Cavalieri + EQUIP_DECK_SIZE
 * carte della Rastrelliera (equipaggiamento). Unico punto da cambiare.
 */
export const DECK_TOTAL = 30;
export const EQUIP_DECK_SIZE = DECK_TOTAL - KNIGHTS_PER_PLAYER; // 25
/** Composizione dei mazzi casuali (8 armi, 8 scudi, 6 oggetti, 3 terreni) */
export const EQUIP_DECK_MIX = { arma: 8, scudo: 8, oggetto: 6, terreno: 3 };
/**
 * Ordine a blocchi da 5 dei mazzi casuali (ogni blocco poi si mescola): così armi,
 * scudi, oggetti e terreni arrivano distribuiti lungo tutta la partita.
 */
export const EQUIP_DECK_BLOCKS = [
  ['arma', 'arma', 'scudo', 'scudo', 'oggetto'],
  ['arma', 'arma', 'scudo', 'scudo', 'oggetto'],
  ['arma', 'arma', 'scudo', 'oggetto', 'terreno'],
  ['arma', 'scudo', 'scudo', 'oggetto', 'terreno'],
  ['arma', 'scudo', 'oggetto', 'oggetto', 'terreno'],
];
export const WEAPON_SLOTS = 3;
export const TERRAIN_DURATION = 3;

/** Oggetti che colpiscono il nemico: richiedono un Cavaliere nemico in campo */
export const OFFENSIVE_ITEMS = ['sabbia', 'afferra', 'sangue', 'sottrai', 'polvere', 'cenere', 'uncino', 'tossina'];

/** Oggetti che servono solo ad aumentare la DEF (bloccati da "Difesa bloccata") */
export const DEF_BOOST_ITEMS = ['ampolla', 'lacrima', 'balsamo'];

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const other = (playerNum) => (playerNum === 1 ? 2 : 1);
export const pKey = (playerNum) => (playerNum === 1 ? 'p1' : 'p2');

export function hasBuff(player, id) {
  return player.buffs.some((b) => b.id === id);
}

/** Il giocatore non può aumentare la DEF (Sangue al nemico) */
export function isDefBlocked(player) {
  return hasBuff(player, 'noDefBoost');
}

/** Il giocatore non può attaccare (Sabbia negli Occhi, prezzo di Sottrai) */
export function isAttackBlocked(player) {
  return hasBuff(player, 'noAttack') || hasBuff(player, 'sottraiLock') || hasBuff(player, 'sabbia');
}

/**
 * Statistiche effettive: quelle usate per mostrare, attaccare e verificare la morte.
 * Ombra Gemella → ATK scambiato con quello di `foe` (l'altro Cavaliere in campo) ·
 * Catene → tetto ai valori base · Sonno → ATK −4 · Terremoto → ATK e DEF dimezzate.
 */
export function getEffectiveStats(card, activeTerrain, foe = null) {
  if (!card) return { atk: 0, def: 0, pa: 0 };
  let { atk, def, pa } = card;
  const t = activeTerrain?.id;
  if (t === 'ombra' && foe) atk = foe.atk;
  if (t === 'catene') {
    atk = Math.min(atk, card.baseAtk);
    def = Math.min(def, card.baseDef);
    pa = Math.min(pa, card.basePa);
  }
  if (t === 'sonno') atk = Math.max(0, atk - 4);
  if (t === 'terremoto') {
    atk = Math.floor(atk / 2);
    def = Math.floor(def / 2);
  }
  return {
    atk: clamp(atk, 0, ATK_CAP),
    def: clamp(def, 0, DEF_CAP),
    pa: clamp(pa, 0, PA_CAP),
  };
}

/** Statistiche effettive del Cavaliere in campo di `playerNum` (con l'avversario per Ombra Gemella) */
export function knightStats(state, playerNum) {
  const k = state[pKey(playerNum)].activeCard;
  return getEffectiveStats(k, state.activeTerrain, state[pKey(other(playerNum))].activeCard);
}

/**
 * Danno base di un attacco: ATK effettivo, raddoppiato con il Terremoto
 * (come nel prototipo: ATK dimezzato × 2). Gli altri modificatori sono in battle.js.
 */
export function computeDamage(attackerCard, activeTerrain, foe = null) {
  const { atk } = getEffectiveStats(attackerCard, activeTerrain, foe);
  return activeTerrain?.id === 'terremoto' ? atk * 2 : atk;
}

/**
 * Costo in PA di una carta per il giocatore. Con `state` e `playerNum` tiene conto anche del
 * terreno (Fossa dell'Oblio, Torpore Glaciale). Sconti: `equipDiscount` (Forgia della campagna,
 * primo equipaggiamento), Spada di Ferro Nero (gratis come prima arma), Muro di Tark (primo scudo del turno).
 */
export function equipCost(player, card, state = null, playerNum = null) {
  let c = card?.cu ?? 0;
  const k = player?.activeCard;
  if (card?.catalogId === 'W016' && k && !(k.weaponsUsed > 0)) c = 0;
  if (card?.type === 'scudo' && k?.catalogId === 'K004' && !player.tarkUsed) c -= 1;
  const t = state?.activeTerrain;
  if (t?.id === 'fossa' && card?.type === 'oggetto') c += 1;
  if (t?.id === 'torpore' && playerNum != null && t.owner !== playerNum) c += 1;
  c -= player?.equipDiscount ?? 0;
  return Math.max(0, c);
}

/**
 * Come paga il Cavaliere: { pa, def } (null se non può). Kaelen il Dannato (Patto) può coprire
 * 1 PA mancante con 2 DEF, purché gli resti almeno 1 DEF.
 */
export function paymentFor(state, playerNum, card) {
  const p = state[pKey(playerNum)];
  const k = p.activeCard;
  if (!k) return null;
  const cost = equipCost(p, card, state, playerNum);
  if (k.pa >= cost) return { pa: cost, def: 0 };
  if (k.catalogId === 'K011' && cost - k.pa === 1 && k.def > 2) return { pa: k.pa, def: 2 };
  return null;
}

/** Slot bloccato dalla Trappola del Ragno (il terzo slot dell'avversario di chi l'ha giocata) */
export function isSlotLocked(state, playerNum, slotIdx) {
  const t = state.activeTerrain;
  return t?.id === 'ragno' && t.owner !== playerNum && slotIdx === 2;
}

/** Attacchi concessi in questo turno (Furia Sanguinaria: due) */
export const attacksAllowed = (player) => (hasBuff(player, 'furia') ? 2 : 1);

/** Verifica se una carta può essere equipaggiata. Ritorna null se sì, altrimenti il motivo. */
export function equipBlockReason(state, playerNum, slotIdx) {
  const p = state[pKey(playerNum)];
  const enemy = state[pKey(other(playerNum))];
  const card = p.weaponSlots[slotIdx];
  if (state.gameOver) return 'game-over';
  if (state.turn !== playerNum) return 'not-your-turn';
  if (!card) return 'empty-slot';
  if (!p.activeCard) return 'no-knight';
  if (isSlotLocked(state, playerNum, slotIdx)) return 'slot-locked';
  if (!paymentFor(state, playerNum, card)) return 'no-pa';
  if (card.type === 'scudo' && hasBuff(p, 'noShield')) return 'no-shield';
  const raisesDef = (card.type === 'scudo' && card.catalogId !== 'S036')
    || (card.type === 'oggetto' && DEF_BOOST_ITEMS.includes(card.itemId));
  if (raisesDef && isDefBlocked(p)) return 'no-def-boost';
  if (card.type === 'oggetto' && OFFENSIVE_ITEMS.includes(card.itemId) && !enemy.activeCard) return 'no-enemy-knight';
  if (card.type === 'oggetto' && card.itemId === 'mano' && !enemy.weaponSlots.some(Boolean)) return 'no-enemy-cards';
  return null;
}

/** Verifica se il giocatore può attaccare. Ritorna null se sì, altrimenti il motivo. */
export function attackBlockReason(state, playerNum) {
  const p = state[pKey(playerNum)];
  const enemy = state[pKey(other(playerNum))];
  if (state.gameOver) return 'game-over';
  if (state.turn !== playerNum) return 'not-your-turn';
  if (!p.activeCard) return 'no-knight';
  if ((state.attacks ?? (state.hasAttacked ? 1 : 0)) >= attacksAllowed(p)) return 'already-attacked';
  if (!enemy.activeCard || enemy.activeCard.def <= 0) return 'no-enemy-knight';
  if (isAttackBlocked(p)) return 'blocked';
  return null;
}

/** Sconfitta: nessun Cavaliere in campo e mazzo Cavalieri vuoto */
export function hasLost(player) {
  return !player.activeCard && player.cardsLeft <= 0;
}
