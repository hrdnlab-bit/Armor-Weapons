/**
 * fate/config.js — Interruttori della terza versione (/fate).
 *
 * runMode: la "run" al tavolo (mappa di carte, cibo, atti, eventi, mercante, forgia,
 * accampamento) è IN PAUSA. Il codice resta in src/fate/logic/fate.js, store.js,
 * scene/FateScene.jsx e ui/FateHUD.jsx: rimettendo `true` torna com'era.
 * Con `false` /fate è una partita singola contro un avversario.
 */
export const FATE_FEATURES = {
  runMode: false,
};

/** Tempi della partita (ms). La logica non aspetta mai le animazioni: sono solo pause di lettura. */
export const MATCH_TIMING = {
  aiThink: 900,        // pausa dell'IA prima di ogni azione
  aiAfterPlay: 1500,   // pausa in più dopo una carta giocata (per leggerla al centro)
  fall: 1200,          // caduta di un Cavaliere prima del rimpiazzo
  coin: 3600,          // moneta iniziale: lancio (1.5 s) e "Inizi tu" ben leggibile
  coinStart: 3100,     // da qui può muovere chi inizia
  turnNote: 1700,      // scritta a schermo quando il turno passa
  startTip: 9000,      // promemoria dei comandi a inizio partita
};

/** Sequenza di una carta giocata (secondi): arriva al centro → pausa di lettura → vola a destinazione.
    Le carte giocate di fila (IA compresa) entrano in coda: mai due animazioni insieme. */
export const PLAY_ANIM = {
  in: 0.45,
  hold: 1.05,
  out: 0.5,
};
