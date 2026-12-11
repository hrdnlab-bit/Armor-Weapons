/**
 * campaign/config.js — Tutti i numeri della campagna della mappa, in un posto solo.
 *
 * Per ribilanciare basta cambiare questo file: motore (engine.js), pagina e test lo leggono da qui.
 *
 * Bilanciamento (ragionato sui ritmi di gioco):
 *  - 3 Stendardi al giorno dalla cassa + 1 per ogni vittoria in partita normale → 4–6 attacchi al giorno.
 *  - Conquistare tutto costa circa 18×1 + 12×2×2 + 8×3×3 + 3×3 ≈ 147 vittorie: una campagna dura
 *    qualche settimana di gioco normale, non un pomeriggio.
 *  - L'oro della mappa (30/60/100) vale 6–20 partite normali (+5 oro): conquistare conviene, ma un
 *    pacchetto Standard (100 oro nel Negozio) resta un obiettivo di qualche giorno.
 *  - Le Reliquie arrivano solo da fortezze e capitali (8×2 + 2×5 = 26 in tutta la campagna, 39 nella
 *    leggendaria): bastano per una Leggendaria a scelta e qualche carta minore, non per tutto.
 */

/* ── Risorse ── */
export const RESOURCES = ['stendardi', 'ferro', 'reliquie', 'oro'];

export const BANNERS = {
  max: 10,              // tetto: a 10 la cassa del giorno aspetta
  dailyChest: 3,        // Stendardi nella cassa giornaliera (notifiche)
  perNormalWin: 1,      // +1 per ogni vittoria in una partita normale (fuori dalla mappa)
  start: 3,             // all'inizio della campagna
};

/* ── Tipi di territorio ── */
export const TERRITORY_TYPES = {
  village: {
    cost: 1, garrison: 1, difficulty: 'facile',
    reward: { oro: 30, ferro: 3 },
    production: { ferro: 1, oro: 0 },
  },
  contested: {
    cost: 2, garrison: 2, difficulty: 'medio',
    reward: { oro: 60, ferro: 5, stendardi: 1 },
    production: { ferro: 2, oro: 0 },
  },
  fortress: {
    cost: 3, garrison: 3, difficulty: 'difficile',
    reward: { oro: 100, ferro: 10, reliquie: 2, packs: [{ type: 'standard' }] },
    production: { ferro: 3, oro: 10 },
  },
  capital: {
    cost: 3, garrison: 3, difficulty: 'difficile',
    reward: { reliquie: 5, packs: [{ type: 'premium' }], cards: [{ rarity: 'leggendaria' }] },
    production: { ferro: 0, oro: 0 },
  },
};

/** Ricompensa per ogni punto di guarnigione tolto (vittoria che non conquista ancora) */
export const GARRISON_HIT_REWARD = { oro: 10 };

/* ── Difficoltà ── */
export const DIFFICULTY_STEPS = ['facile', 'medio', 'difficile'];
/** Ogni N passi (territori) di distanza dalla capitale l'IA sale di un livello, fino a Difficile */
export const DISTANCE_PER_STEP = 4;

/* ── Regole dei luoghi ── */
/**
 * terrainCard: ID del catalogo del terreno usato dalla regola
 *  - palude:     Nebbia dei Morti sempre attiva (torna appena un altro terreno scade)
 *  - passo:      Frattura Tellurica attiva dal primo turno
 *  - fortezza:   +2 DEF a tutti i Cavalieri nemici
 *  - necropoli:  mazzo nemico pieno di trappole (oggetti offensivi e terreni maligni)
 *  - cattedrale: il primo Cavaliere nemico è un boss leggendario, +3 DEF e +2 ATK
 */
export const PLACE_RULES = {
  palude: { terrainCard: 'T055', fixed: true },
  passo: { terrainCard: 'T056', fixed: false },
  fortezza: { enemyKnightDef: 2 },
  necropoli: { traps: true },
  cattedrale: { boss: true, bossDef: 3, bossAtk: 2 },
};

/** Battaglia finale di una capitale (ultimo punto di guarnigione): boss come in cattedrale */
export const CAPITAL_BOSS = { bossDef: 3, bossAtk: 2 };

/* ── Fazioni e mazzi a tema ── */
export const FACTION_IDS = ['cavalieri', 'non_morti'];
export const enemyOf = (f) => (f === 'cavalieri' ? 'non_morti' : 'cavalieri');

/** Cavalieri del catalogo per fazione: il mazzo del nemico usa quelli della sua */
export const FACTION_KNIGHTS = {
  cavalieri: ['K001', 'K002', 'K003', 'K004', 'K005', 'K008', 'K009', 'K013'],
  non_morti: ['K000', 'K006', 'K007', 'K010', 'K011', 'K012', 'K014'],
};
/** Boss leggendario della fazione nemica: in cattedrale e nell'ultima battaglia della capitale */
export const FACTION_BOSS = {
  cavalieri: { cattedrale: 'K013', capital: 'K013' },
  non_morti: { cattedrale: 'K014', capital: 'K012' },
};
/**
 * Carte "trappola" della necropoli: tutti gli oggetti del mazzo nemico diventano oggetti offensivi
 * (accecare, strappare armi, maledire, distruggere carte) e tutti i terreni diventano terreni che
 * ostacolano (catene, sonno, ragnatela).
 */
export const TRAP_CARDS = {
  items: ['I039', 'I040', 'I043', 'I046', 'I062', 'I071'],
  terrains: ['T052', 'T053', 'T058', 'T079'],
};

/* ── Fortificazioni ── */
export const FORTIFICATIONS = {
  torre: { cost: 10, effect: 'peek' },            // vedi la prossima carta del mazzo nemico
  forgia: { cost: 15, effect: 'equipDiscount' },  // il primo equipaggiamento costa 1 PA in meno
  cappella: { cost: 15, effect: 'firstKnightDef' }, // il primo Cavaliere ha +2 DEF
  mercato: { cost: 20, effect: 'gold', goldPerDay: 10 },
};
export const FORTIFICATION_IDS = Object.keys(FORTIFICATIONS);
export const MAX_ACTIVE_FORTIFICATIONS = 3;

/* ── Reliquie: una carta a scelta per rarità ── */
export const RELIC_COST = { comune: 1, rara: 3, epica: 8, leggendaria: 20 };

/* ── Campagna leggendaria ── */
export const LEGENDARY = {
  rewardMult: 1.5,        // +50% sulle ricompense
  difficultyStep: 1,      // l'IA sale di un livello
};

/* ── Tutorial ── */
export const TUTORIAL_STEPS = 5;
/** Il primo attacco della campagna è gratis e contro l'IA facile */
export const FIRST_ATTACK_FREE = true;

/* ── Varie ── */
/** La vecchia mappa a percorso (pages/Map.jsx) torna raggiungibile da /map solo con true */
export const LEGACY_PATH_MAP = false;
export const DIARY_MAX = 60;
export const STORAGE_VERSION = 1;
