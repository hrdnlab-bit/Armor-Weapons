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

/** Oggetti che richiedono un Cavaliere nemico in campo */
export const OFFENSIVE_ITEMS = ['sabbia', 'afferra', 'sottrai', 'sangue'];

/** Carte che aumentano la DEF del proprio Cavaliere (bloccate da "Difesa bloccata") */
export const DEF_BOOST_ITEMS = ['ampolla', 'lacrima'];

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

/** Il giocatore non può attaccare (Sabbia o Sottrai) */
export function isAttackBlocked(player) {
  return hasBuff(player, 'noAttack') || hasBuff(player, 'sabbia');
}

/**
 * Statistiche effettive: quelle usate per mostrare, attaccare e verificare la morte.
 * Catene → tetto ai valori base · Sonno → ATK −5 · Terremoto → ATK e DEF dimezzate.
 */
export function getEffectiveStats(card, activeTerrain) {
  if (!card) return { atk: 0, def: 0, pa: 0 };
  let { atk, def, pa } = card;
  const t = activeTerrain?.id;
  if (t === 'catene') {
    atk = Math.min(atk, card.baseAtk);
    def = Math.min(def, card.baseDef);
    pa = Math.min(pa, card.basePa);
  }
  if (t === 'sonno') atk = Math.max(0, atk - 5);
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

/**
 * Danno inflitto da un attacco: ATK effettivo, raddoppiato con il Terremoto
 * (come nel prototipo: ATK dimezzato × 2).
 */
export function computeDamage(attackerCard, activeTerrain) {
  const { atk } = getEffectiveStats(attackerCard, activeTerrain);
  return activeTerrain?.id === 'terremoto' ? atk * 2 : atk;
}

/**
 * Costo in PA di una carta: `equipDiscount` (fortificazione Forgia della campagna)
 * toglie PA al primo equipaggiamento giocato.
 */
export function equipCost(player, card) {
  return Math.max(0, (card?.cu ?? 0) - (player?.equipDiscount ?? 0));
}

/** Verifica se una carta può essere equipaggiata. Ritorna null se sì, altrimenti il motivo. */
export function equipBlockReason(state, playerNum, slotIdx) {
  const p = state[pKey(playerNum)];
  const enemy = state[pKey(other(playerNum))];
  const card = p.weaponSlots[slotIdx];
  if (state.gameOver) return 'game-over';
  if (state.turn !== playerNum) return 'not-your-turn';
  if (!card) return 'empty-slot';
  if (!p.activeCard) return 'no-knight';
  if (p.activeCard.pa < equipCost(p, card)) return 'no-pa';
  const raisesDef = card.type === 'scudo' || (card.type === 'oggetto' && DEF_BOOST_ITEMS.includes(card.itemId));
  if (raisesDef && isDefBlocked(p)) return 'no-def-boost';
  if (card.type === 'oggetto' && OFFENSIVE_ITEMS.includes(card.itemId) && !enemy.activeCard) return 'no-enemy-knight';
  return null;
}

/** Verifica se il giocatore può attaccare. Ritorna null se sì, altrimenti il motivo. */
export function attackBlockReason(state, playerNum) {
  const p = state[pKey(playerNum)];
  const enemy = state[pKey(other(playerNum))];
  if (state.gameOver) return 'game-over';
  if (state.turn !== playerNum) return 'not-your-turn';
  if (state.hasAttacked) return 'already-attacked';
  if (!p.activeCard) return 'no-knight';
  if (!enemy.activeCard) return 'no-enemy-knight';
  if (isAttackBlocked(p)) return 'blocked';
  return null;
}

/** Sconfitta: nessun Cavaliere in campo e mazzo Cavalieri vuoto */
export function hasLost(player) {
  return !player.activeCard && player.cardsLeft <= 0;
}
