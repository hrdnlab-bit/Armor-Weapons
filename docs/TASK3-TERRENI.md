# Task 3: carta giocata e terreni

## Sequenza della carta giocata (fatta)

- **Coda in `fate/match/matchStore.js`.** Ogni carta giocata entra in una coda, sia la tua sia quella dell'IA, e le carte si mostrano una alla volta. Le animazioni non si sovrappongono mai.
- **L'IA aspetta.** Prima della mossa successiva l'IA attende che la coda sia vuota (`showsIdle()`).
- **Timeline GSAP in `fate/scene/MatchScene.jsx` (`ShowcaseCard`).** I tempi sono in `PLAY_ANIM` (`fate/config.js`):
  - 0,45 s di arrivo al centro: la carta parte dalla tua mano, dal ventaglio dell'avversario (girata) oppure dal mazzo, se è un terreno pescato;
  - 1,05 s di lettura;
  - 0,5 s di volo ad arco verso gli scarti, oppure verso lo slot Terreno.
- **Scarti senza doppioni.** Gli scarti mostrano una carta solo quando è arrivata, quindi la stessa carta non compare in due posti.
- **Terreno nello slot.** Mentre un terreno nuovo è in volo, nello slot resta quello vecchio; all'arrivo compare il nuovo.
- **Sicurezze:**
  - con la scheda nascosta la timeline salta alla fine;
  - se la scena viene smontata a metà, la coda avanza lo stesso;
  - se la scena non parte, un timer fa avanzare la coda;
  - nuova partita e uscita svuotano la coda.

## Regole dei terreni nel motore (`src/engine/effects.js`, `rules.js`, `battle.js`)

Le regole qui sotto descrivono il comportamento attuale, che non ho modificato.

- **Attivazione.** Il terreno non si tiene in mano: si attiva da solo appena viene pescato dalla Rastrelliera (`fillSlot`), e la pesca continua finché per quello slot esce una carta normale. Vale per entrambi i giocatori, ed è per questo che ora i due usano la stessa sequenza: mazzo → centro → slot.
- **Quanti alla volta.** Ce n'è uno solo sul tavolo, condiviso dai due giocatori (`activeTerrain`).
- **Sostituzione.** Un terreno nuovo sostituisce subito quello attivo. Se quello vecchio era Riflesso, prima si annulla la copia.
- **Durata.** `TERRAIN_DURATION` vale 3 turni del giocatore che lo ha pescato: perde 1 ogni volta che il turno torna a lui e a 0 scade.
- **Prima pesca.** Le prime 3 carte pescate a inizio partita non possono essere terreni (`sanitizeDeckTop`).
- **Effetti:**

  | Terreno | Effetto |
  |---|---|
  | Terremoto | ATK e DEF dimezzate, danno dell'attacco ×2 |
  | Sonno | ATK −5, avversario rallentato |
  | Catene | statistiche bloccate ai valori base |
  | Pioggia | cura all'attivazione e a ogni turno del proprietario; +2 DEF ai Cavalieri schierati |
  | Riflesso | copia il Cavaliere avversario finché dura |
