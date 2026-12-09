/**
 * useGameStore.js — Ponte Zustand tra il motore delle regole (src/engine) e il tavolo 3D.
 *
 * Le REGOLE vivono in src/engine (puro, testato). Qui si:
 *  - chiama il motore e salva il nuovo stato;
 *  - traduce gli eventi del motore in eventi VFX e in un registro azioni (log);
 *  - gestisce i tempi (ripescate ritardate, turno dell'IA).
 * L'interfaccia (nomi di stato e azioni) è la stessa usata da GameBoard3D.jsx.
 */
import { create } from 'zustand';
import * as engine from '../../engine';
import { TERRAIN_ENV_MAP, ITEM_PARTICLE_COLORS, ITEM_TARGET_MAP, VFX_EVENTS } from './vfx/vfxConstants';

const AI_THINK_MS = 800;   // pausa dell'IA prima di ogni carta
const LOG_MAX = 60;
let aiRunning = false;     // evita due turni dell'IA in parallelo

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const copy = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

/* Campi di stato del motore (sincronizzati nello store) */
const ENGINE_KEYS = ['turn', 'hasAttacked', 'gameOver', 'outcome', 'isInitializing', 'activeTerrain', 'p1', 'p2'];
const pickEngine = (s) => Object.fromEntries(ENGINE_KEYS.map((k) => [k, s[k]]));

/* ═══════ Eventi motore → VFX + log ═══════ */
function translate(events, vfxStart) {
  const vfx = [];
  const log = [];
  let id = vfxStart;
  const who = (n) => (n === 1 ? 'Giocatore' : 'Avversario');

  for (const ev of events) {
    switch (ev.type) {
      case 'knightDraw':
        log.push(`${who(ev.playerNum)} schiera ${ev.card.name}`);
        break;
      case 'terrainActivated': {
        const envEffect = TERRAIN_ENV_MAP[ev.terrainId] || null;
        vfx.push({ type: VFX_EVENTS.TERRAIN_ACTIVATED, id: id++, payload: {
          terrainId: ev.terrainId, card: ev.card, playerNum: ev.playerNum, envEffect,
        } });
        if (ev.cloned) {
          vfx.push({ type: VFX_EVENTS.CLONE_INITIATED, id: id++, payload: {
            ownerNum: ev.playerNum, targetNum: ev.playerNum === 1 ? 2 : 1,
          } });
        }
        log.push(`Terreno attivato: ${ev.card.name} (${who(ev.playerNum)})`);
        break;
      }
      case 'terrainExpired':
        if (!ev.replaced) vfx.push({ type: VFX_EVENTS.TERRAIN_EXPIRED, id: id++, payload: { terrainId: ev.terrainId } });
        log.push(`Terreno terminato: ${ev.terrainId}`);
        break;
      case 'equip': {
        const { card, playerNum } = ev;
        if (card.type === 'oggetto') {
          if (card.itemId === 'sacrificio') {
            vfx.push({ type: VFX_EVENTS.SACRIFICE_TRIGGERED, id: id++, payload: {
              playerNum, destroyedSlots: ev.effectPayload.destroyedSlots ?? [],
            } });
          } else {
            const targetType = ITEM_TARGET_MAP[card.itemId] || 'self';
            vfx.push({ type: VFX_EVENTS.SPELL_CAST, id: id++, payload: {
              playerNum, targetNum: targetType === 'enemy' ? (playerNum === 1 ? 2 : 1) : playerNum,
              itemId: card.itemId, card,
              particleColor: ITEM_PARTICLE_COLORS[card.itemId] || ITEM_PARTICLE_COLORS.ampolla,
              targetType,
            } });
          }
        } else {
          vfx.push({ type: VFX_EVENTS.BUFF_APPLIED, id: id++, payload: {
            playerNum, stat: card.type === 'arma' ? 'atk' : 'def', delta: ev.effectPayload.delta,
          } });
        }
        log.push(`${who(playerNum)} usa ${card.name}`);
        break;
      }
      case 'discardWeapon':
        log.push(`${who(ev.playerNum)} distrugge una carta`);
        break;
      case 'attack':
        log.push(`${who(ev.playerNum)} attacca: ${ev.damage} danni${ev.knightDied ? ' — Cavaliere abbattuto!' : ''}`);
        break;
      case 'endTurn':
        log.push(`Turno a ${who(ev.to)}`);
        break;
      case 'gameOver':
        log.push(ev.message);
        break;
      default:
        break;
    }
  }
  return { vfx, log, nextId: id };
}

/* ═══════════════════════════════════════════════════════════════════
   STORE
   ═══════════════════════════════════════════════════════════════════ */
const useGameStore = create((set, get) => {

  /** Applica il risultato di un'azione del motore allo store */
  function commit(res, extra = {}) {
    if (!res.ok) return res;
    const s = get();
    const { vfx, log, nextId } = translate(res.events, s.vfxTick);
    const st = res.state;
    set({
      ...pickEngine(st),
      environmentEffect: TERRAIN_ENV_MAP[st.activeTerrain?.id] || null,
      vfxQueue: vfx.length ? [...s.vfxQueue, ...vfx] : s.vfxQueue,
      vfxTick: nextId,
      log: log.length ? [...s.log, ...log].slice(-LOG_MAX) : s.log,
      ...extra,
    });
    return res;
  }

  return {
    /* ─────────── Stato iniziale ─────────── */
    ...pickEngine(engine.createBattle()),
    isPaused: false,
    vfxQueue: [],
    vfxTick: 0,
    environmentEffect: null,   // null | 'RAIN' | 'QUAKE' | 'CHAINS' | 'SLEEP' | 'MIRROR'
    lastAttackResult: null,    // osservato dal 3D per l'animazione d'attacco
    lastEquipResult: null,     // osservato dal 3D per l'animazione delle carte dell'IA
    log: [],                   // registro azioni leggibile
    battleTitle: null,         // es. "Atto 1 · Battaglia — Predoni del Passo" (run)
    onExit: null,              // azione del pulsante di fine partita (run: torna alla mappa)
    exitLabel: null,
    aiPlaying: false,          // turno dell'IA in corso

    /* ═══════ INIT ═══════ */
    /** Partita libera: mazzo salvato (catalogId) per il giocatore, casuale per l'avversario */
    initGame: (knightIds, cardIds) => {
      const p1 = knightIds?.length && cardIds?.length ? engine.deckFromCatalog(knightIds, cardIds) : undefined;
      /* L'avversario ha sempre 5 Cavalieri (stesse possibilità: la difficoltà viene da mazzo e IA) */
      const p2 = { knights: engine.randomKnightDeck(engine.KNIGHTS_PER_PLAYER), equipment: engine.randomEquipmentDeck() };
      get().initBattle({ p1, p2 });
    },

    /**
     * Battaglia con mazzi già pronti (carte di gioco del motore), es. dalla run roguelike.
     * `title`: testo nell'HUD; `onExit`: azione del pulsante di fine partita (`exitLabel`).
     */
    initBattle: ({ p1, p2, title = null, onExit = null, exitLabel = null } = {}) => {
      /* Chi inizia: lancio di moneta */
      const firstTurn = Math.random() < 0.5 ? 1 : 2;
      const st = engine.createBattle({ p1, p2 }, { firstTurn });
      st.isInitializing = true;
      aiRunning = false;
      set({
        aiPlaying: false,
        ...pickEngine(st),
        isPaused: false,
        vfxQueue: [], vfxTick: 0, environmentEffect: null,
        lastAttackResult: null, lastEquipResult: null,
        battleTitle: title, onExit, exitLabel,
        log: ['Inizio partita', `Moneta: inizia ${firstTurn === 1 ? 'il Giocatore' : "l'Avversario"}`],
      });
    },

    finishInit: () => set({ isInitializing: false }),

    /* ═══════ A — Schiera ═══════ */
    drawCard: (playerNum) => {
      const res = commit(engine.drawKnight(pickEngine(get()), playerNum));
      return res.ok ? res.card : null;
    },

    /* ═══════ B — Rifornisci ═══════ */
    drawWeapon: (playerNum) => {
      const res = commit(engine.drawWeapons(pickEngine(get()), playerNum));
      return res.ok ? res.drawn : [];
    },

    /** Pesca singola (ripescata gratuita / Fortuna) */
    drawSingleWeapon: (playerNum, slotIdx) => {
      const res = commit(engine.drawSingle(pickEngine(get()), playerNum, slotIdx));
      return res.ok ? res.card : null;
    },

    /* ═══════ D — Sostituisci ═══════ */
    discardWeapon: (playerNum, slotIdx) => {
      const res = commit(engine.discard(pickEngine(get()), playerNum, slotIdx));
      if (res.ok && res.willRedraw) setTimeout(() => get().drawSingleWeapon(playerNum, slotIdx), 300);
      return res.ok;
    },

    /* ═══════ C — Equipaggia ═══════ */
    equipWeapon: (playerNum, slotIdx) => {
      const res = engine.equip(pickEngine(get()), playerNum, slotIdx);
      if (!res.ok) return { success: false, reason: res.reason };
      commit(res, { lastEquipResult: { playerNum, slotIdx, weapon: copy(res.card) } });
      if (res.extraDraw) setTimeout(() => get().drawSingleWeapon(playerNum, slotIdx), 450);
      return { success: true, effectType: res.effectType, effectPayload: res.effectPayload };
    },

    /* ═══════ E — Combatti (non chiude il turno) ═══════ */
    attack: (playerNum) => {
      const res = engine.attack(pickEngine(get()), playerNum);
      if (!res.ok) return null;
      commit(res, {
        lastAttackResult: { playerNum, enemyNum: playerNum === 1 ? 2 : 1, damage: res.damage, knightDied: res.knightDied },
      });
      return { damage: res.damage, knightDied: res.knightDied };
    },

    /** Chiamata dal 3D dopo la dissoluzione del Cavaliere: lo rimuove e verifica la vittoria */
    confirmKnightDeath: (playerNum) => {
      commit(engine.removeDeadKnight(pickEngine(get()), playerNum));
    },

    checkWinCondition: () => {
      const res = commit(engine.checkWin(pickEngine(get())));
      return res.outcome ? { outcome: res.outcome, message: res.message } : null;
    },

    /* ═══════ F — Fine turno ═══════ */
    endTurn: (playerNum) => {
      commit(engine.endTurn(pickEngine(get()), playerNum));
    },

    /* ═══════ Turno IA ═══════ */
    playAITurn: async () => {
      if (aiRunning) return;          // un solo turno IA alla volta
      aiRunning = true;
      set({ aiPlaying: true });
      try {
        await get()._runAITurn();
      } finally {
        aiRunning = false;
        set({ aiPlaying: false });
      }
    },

    _runAITurn: async () => {
      const me = 2;
      const alive = () => !get().gameOver && get().turn === me;
      await wait(1000);

      for (let step = 0; step < 25 && alive(); step++) {
        const action = engine.aiNextAction(pickEngine(get()), me);
        await wait(AI_THINK_MS);
        if (!alive()) return;
        const s = get();

        if (action.type === 'drawKnight') {
          s.drawCard(me);
          await wait(1400);
        } else if (action.type === 'drawWeapons') {
          s.drawWeapon(me);
          await wait(1400);
        } else if (action.type === 'discard') {
          s.discardWeapon(me, action.slotIdx);
          await wait(1200);
        } else if (action.type === 'equip') {
          const r = s.equipWeapon(me, action.slotIdx);
          if (!r.success) break;
          /* Aspetta che il 3D finisca l'animazione della carta (max 6 s) */
          for (let t = 0; t < 60 && get().lastEquipResult; t++) await wait(100);
          if (r.effectPayload?.extraDraw) await wait(700);
        } else if (action.type === 'attack') {
          s.attack(me);
          await wait(2800);
          break;
        } else {
          break;
        }
      }
      if (alive()) get().endTurn(me);
    },

    /* ═══════ Statistiche effettive + flag buff (per il 3D) ═══════ */
    getStats: (playerNum) => {
      const s = get();
      const card = s[playerNum === 1 ? 'p1' : 'p2'].activeCard;
      return {
        ...engine.getEffectiveStats(card, s.activeTerrain),
        isAtkBuffed: card ? card.atk > card.baseAtk : false,
        isDefBuffed: card ? card.def > card.baseDef : false,
      };
    },

    /* ═══════ Code VFX / risultati ═══════ */
    consumeVfx: () => set((s) => ({ vfxQueue: s.vfxQueue.slice(1) })),
    clearVfxQueue: () => set({ vfxQueue: [] }),
    clearLastAttack: () => set({ lastAttackResult: null }),
    clearLastEquip: () => set({ lastEquipResult: null }),
  };
});

export default useGameStore;
