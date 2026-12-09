/**
 * fate/logic/trials.js — Prove di fortuna.
 * Si mostrano le carte esito scoperte, poi si girano, si mescolano e il giocatore ne sceglie una.
 * Esiti: 'great' (gran successo), 'success', 'fail', 'disaster' (disastro).
 * Ogni prova: { id, title, text, attempt, decline, deck: [esiti], outcomes: { esito: { text, apply(run, h) } } }
 * `apply` modifica la copia della run; `h` offre gli aiuti (vedi fate.js). Il danno non uccide (DEF minima 1).
 */
export const OUTCOME_LABEL = {
  great: 'Gran successo',
  success: 'Successo',
  fail: 'Fallimento',
  disaster: 'Disastro',
};

export const TRIALS = [
  {
    id: 'ponte',
    title: 'Il ponte di corde',
    text: 'Un ponte di corde sfilacciate oscilla sopra una gola. Dall\'altra parte, la strada accorcia di un giorno.',
    attempt: 'Attraversa',
    decline: { label: 'Fai il giro lungo (−2 cibo)', apply: (run, h) => { h.food(-2); return '−2 cibo'; } },
    deck: ['success', 'success', 'fail', 'disaster'],
    outcomes: {
      success: { text: 'Il ponte regge. Dall\'altra parte trovi una bisaccia abbandonata: +2 cibo.', apply: (run, h) => { h.food(2); } },
      fail: { text: 'Una corda cede: il primo Cavaliere si ferisce aggrappandosi (−3 DEF).', apply: (run, h) => { h.hurtFirst(3); } },
      disaster: { text: 'Il ponte crolla a metà: tutti i Cavalieri −2 DEF e perdi 2 cibo nella gola.', apply: (run, h) => { h.hurtAll(2); h.food(-2); } },
    },
  },
  {
    id: 'dadi',
    title: 'Il giocatore di ossi',
    text: 'Un vecchio lancia ossi incisi su un tamburo. "Venti monete, e la sorte decide chi raddoppia."',
    attempt: 'Punta 20 oro',
    requires: { gold: 20 },
    decline: { label: 'Rifiuta', apply: () => 'Prosegui' },
    deck: ['great', 'success', 'fail', 'fail'],
    pay: { gold: 20 },
    outcomes: {
      great: { text: 'Tre teschi! Il vecchio ride e paga il triplo: +60 oro.', apply: (run, h) => { h.gold(60); } },
      success: { text: 'Vinci la mano: +40 oro.', apply: (run, h) => { h.gold(40); } },
      fail: { text: 'Gli ossi non mentono: perdi la puntata.', apply: () => {} },
    },
  },
  {
    id: 'cervo',
    title: 'Il cervo bianco',
    text: 'Tra gli alberi si muove un cervo dal manto pallido. Basterebbe per sfamare la compagnia per giorni.',
    attempt: 'Caccialo',
    decline: { label: 'Lascialo andare', apply: () => 'Il cervo sparisce nella nebbia' },
    deck: ['great', 'success', 'fail', 'fail'],
    outcomes: {
      great: { text: 'Un tiro perfetto: +6 cibo.', apply: (run, h) => { h.food(6); } },
      success: { text: 'Lo raggiungi dopo una lunga corsa: +4 cibo.', apply: (run, h) => { h.food(4); } },
      fail: { text: 'Il cervo carica: il Cavaliere più in salute −2 DEF.', apply: (run, h) => { h.hurtHealthiest(2); } },
    },
  },
  {
    id: 'reliquiario',
    title: 'Il reliquiario sigillato',
    text: 'Su un altare di pietra riposa uno scrigno con sigilli di cera nera. Qualcosa, dentro, vibra.',
    attempt: 'Spezza i sigilli',
    decline: { label: 'Lascialo dov\'è', apply: () => 'Prosegui' },
    deck: ['great', 'success', 'fail', 'disaster'],
    outcomes: {
      great: { text: 'Dentro c\'è un\'arma antica: ottieni una carta epica o migliore.', apply: (run, h) => { h.addRandomCard(3); } },
      success: { text: 'Trovi un oggetto ben conservato: ottieni una carta.', apply: (run, h) => { h.addRandomCard(1); } },
      fail: { text: 'Polvere e ossa. Perdi tempo: −1 cibo.', apply: (run, h) => { h.food(-1); } },
      disaster: { text: 'Una maledizione si sprigiona: tutti i Cavalieri −2 DEF.', apply: (run, h) => { h.hurtAll(2); } },
    },
  },
  {
    id: 'guado',
    title: 'Il guado in piena',
    text: 'Il fiume è gonfio di pioggia. Il traghettatore chiede 15 oro, oppure puoi tentare il guado.',
    attempt: 'Tenta il guado',
    decline: { label: 'Paga il traghetto (15 oro)', requires: { gold: 15 }, apply: (run, h) => { h.gold(-15); return '−15 oro'; } },
    deck: ['success', 'success', 'success', 'fail'],
    outcomes: {
      success: { text: 'Passate tutti, bagnati ma interi.', apply: () => {} },
      fail: { text: 'La corrente trascina via le provviste: −3 cibo.', apply: (run, h) => { h.food(-3); } },
    },
  },
];
