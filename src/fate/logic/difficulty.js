/**
 * fate/logic/difficulty.js — Livelli dell'IA (solo partite contro il computer).
 *
 * Ogni livello cambia tre cose:
 *  - come gioca l'IA (`play` in fate/logic/ai.js);
 *  - il mazzo dell'avversario (`rarityWeights`: quanto spesso escono le carte rare);
 *  - le ricompense: oro ed ELO per la vittoria, ELO perso con la sconfitta.
 * Base (vecchio PvE del sito): +5 oro e +3 ELO a vittoria, −5 ELO a sconfitta.
 * Facile ×1, Medio ×1.5, Difficile ×2 sui premi; la sconfitta pesa meno ai livelli alti.
 * In multiplayer la difficoltà non si usa (si gioca contro una persona).
 */

import { t } from '../../i18n';

export const BASE_REWARD = { gold: 5, eloWin: 3, eloLoss: -5 };

export const DIFFICULTIES = {
  facile: {
    id: 'facile', label: t('game.diff.facile')[0], mult: 1,
    desc: t('game.diff.facile')[1],
    play: { mistake: 0.25, skipAttack: 0.1, smart: false },
    rarityWeights: { comune: 3, rara: 1.4, epica: 0.6, leggendaria: 0.2 },
    eloLoss: -5,
  },
  medio: {
    id: 'medio', label: t('game.diff.medio')[0], mult: 1.5,
    desc: t('game.diff.medio')[1],
    play: { mistake: 0, skipAttack: 0, smart: false },
    rarityWeights: null,
    eloLoss: -4,
  },
  difficile: {
    id: 'difficile', label: t('game.diff.difficile')[0], mult: 2,
    desc: t('game.diff.difficile')[1],
    play: { mistake: 0, skipAttack: 0, smart: true },
    rarityWeights: { comune: 0.5, rara: 1, epica: 1.6, leggendaria: 2.2 },
    eloLoss: -3,
  },
};

export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES);
export const DEFAULT_DIFFICULTY = 'medio';

export const difficultyOf = (id) => DIFFICULTIES[id] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];

/**
 * Ricompensa di una partita contro l'IA.
 * @param {'win'|'loss'|'draw'|'abandon'} outcome
 * @returns {{ gold:number, elo:number, win:boolean, loss:boolean }}
 */
export function rewardFor(difficultyId, outcome) {
  const d = difficultyOf(difficultyId);
  if (outcome === 'win') {
    return { gold: Math.round(BASE_REWARD.gold * d.mult), elo: Math.round(BASE_REWARD.eloWin * d.mult), win: true, loss: false };
  }
  if (outcome === 'loss' || outcome === 'abandon') return { gold: 0, elo: d.eloLoss, win: false, loss: true };
  return { gold: 0, elo: 0, win: false, loss: false };
}
