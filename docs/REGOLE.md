# ARMOR & WEAPONS — Regolamento ufficiale

_Versione 1.0 · 06/12/2026 · regolamento unico e definitivo._

**Fonti, in ordine di priorità:**
1. decisioni di Manuel del 06/12/2026;
2. nota Obsidian `Armor & Weapons.md`;
3. prototipo originale `A&Wmobile.html`.

Quello che non è chiaro è segnato **[DA CONFERMARE]**.

---

## 1. Scopo del gioco

Gioco di carte **1 contro 1 a turni**: Giocatore contro Avversario (IA).
Vince chi elimina **tutti i Cavalieri** avversari.

- **Sconfitta:** un giocatore perde quando non ha un Cavaliere in campo **e** il suo mazzo Cavalieri è vuoto.
- **Pareggio:** se entrambi si trovano in questa condizione nello stesso momento.

## 2. I mazzi

Ogni giocatore ha due mazzi separati.

### 2.1 Mazzo Cavalieri — 5 carte

Ogni Cavaliere ha tre statistiche:

| Stat | Significato | Limite |
|---|---|---|
| **ATK** | Attacco: il danno che infligge | max 15 |
| **DEF** | Difesa: i suoi punti vita | max 15 |
| **PA** | Punti Azione: la riserva con cui paga l'equipaggiamento | max 5 |

- Ogni Cavaliere ha anche dei **valori base**, cioè quelli stampati sulla carta. Alcune regole li usano come tetto (vedi Catene).
- I **PA sono una riserva per tutta la vita del Cavaliere**: si spendono e **non si ricaricano** a ogni turno. Possono risalire solo con effetti come il Sidro. _(Decisione del 06/12.)_
- Nessuna statistica può scendere sotto 0.

### 2.2 Rastrelliera — 25 carte (mazzo da 30 in tutto)

Contiene armi, scudi, oggetti e terreni.

- **Partita libera:** la Rastrelliera viene da un mazzo costruito dal giocatore nel Deck Builder:
  - **30 carte in tutto: esattamente 5 Cavalieri + 25 carte** _(08/12/2026: prima erano 5 + 45; 45 carte non si consumavano mai in una partita)_;
  - un mazzo salvato prima con più carte viene ridotto da solo a 5 + 25 alla prima apertura, mantenendo le proporzioni fra armi, scudi, oggetti e terreni e tenendo le carte scelte per prime;
  - massimo 5 copie della stessa carta;
  - massimo 5 mazzi salvati.
- **Mazzo casuale** (prototipo, IA, partita senza mazzo): 5 blocchi da 5 carte, in tutto 8 armi, 8 scudi, 6 oggetti e 3 terreni, mescolati all'interno di ogni blocco.
- Il numero è in un solo punto del codice: `DECK_TOTAL` (30) in `src/engine/rules.js`; la Rastrelliera è `EQUIP_DECK_SIZE` = 30 − 5 Cavalieri.
- **Primo giro senza terreni:** le prime 3 carte pescate a inizio partita non possono essere terreni (regola aggiunta nel codice attuale, utile, da tenere).

## 3. Preparazione

- Ogni giocatore mescola i suoi mazzi.
- Si schiera automaticamente 1 Cavaliere a testa.
- **Chi inizia si decide a moneta** (50%). _(Default del 06/12, si può cambiare.)_

## 4. Il turno, fase per fase

### A — Schiera

- Se il tuo slot Cavaliere è vuoto, peschi il prossimo Cavaliere dal mazzo.
- Se è attivo **Pioggia**, il nuovo Cavaliere riceve subito +2 DEF.
- Se è attivo **Riflesso** dell'avversario, il nuovo Cavaliere diventa subito un clone (vedi 7.5).

### B — Rifornisci

- Riempi i tuoi **3 slot** della Rastrelliera, **una volta per turno**.
- Le carte si pescano una alla volta, uno slot dopo l'altro.
- Se esce un **Terreno**:
  - si attiva subito (vedi §7);
  - si ripesca per lo stesso slot;
  - se escono più terreni nella stessa pescata, **si attivano tutti in sequenza**: l'ultimo sostituisce il precedente.
- **Bloccato se:** non hai slot vuoti, la Rastrelliera è finita, oppure hai il malus **Niente pesca**.

### C — Equipaggia

- Usa una carta da uno slot pagandone il **costo (CU)** con i PA del tuo Cavaliere.
- La carta viene consumata e lo slot si libera.
- **Non puoi equipaggiare se:**
  - non hai un Cavaliere in campo;
  - i PA non bastano;
  - è uno **Scudo** e hai **Difesa bloccata**;
  - è un oggetto offensivo (Sabbia, Afferra, Sottrai, Sangue) e il nemico non ha un Cavaliere in campo.
- Puoi equipaggiare quante carte vuoi, finché hai PA.

### D — Sostituisci (facoltativo)

- Distruggi una carta in uno slot.
- La **prima** sostituzione del turno ti fa ripescare **gratis** una carta nello stesso slot.
- Dalla seconda sostituzione in poi la carta è persa e non ripeschi (puoi sostituire quante volte vuoi).
- Se la carta ripescata è un Terreno, si attiva e si ripesca ancora per lo stesso slot.

### E — Combatti

Il tuo Cavaliere attacca **una volta per turno**.

- **Danno:** ATK effettivo del tuo Cavaliere (con i modificatori dei terreni, §6), sottratto alla DEF del Cavaliere nemico.
- Se la DEF effettiva del nemico scende a 0 o sotto, **il Cavaliere muore**: viene eliminato e tutti i buff e malus del suo giocatore vengono azzerati.
- **Non puoi attaccare se** hai il malus **Niente attacco** o sei **Accecato**.
- **L'attacco NON chiude il turno** _(decisione del 06/12)_: dopo l'attacco puoi ancora equipaggiare o sostituire, poi premi "Fine turno".

### F — Fine turno

Puoi anche passare senza attaccare. Alla fine del turno:

1. Il bonus ATK delle armi equipaggiate in questo turno viene memorizzato, per la carta **Afferra Arma**.
2. Il turno passa all'avversario. Per entrambi si azzerano "ho già rifornito" e "ho già sostituito".
3. Si aggiornano i buff e malus del giocatore **che inizia** il turno (§8).
4. Se il terreno attivo appartiene a chi inizia il turno: perde 1 turno di durata e applica gli effetti periodici (Pioggia).

**Puoi sempre passare** nel tuo turno, anche accecato, senza Cavaliere nemico o senza Cavaliere tuo: il pulsante "Fine turno" è separato dalla moneta "Attacca". _(Decisione del 06/12.)_

## 5. Tipi di carte

| Tipo | Effetto | Costo |
|---|---|---|
| **Arma** | +ATK permanente al tuo Cavaliere (fino a 15) | CU 1–3 |
| **Scudo** | +DEF permanente al tuo Cavaliere (fino a 15) | CU 1–3 |
| **Oggetto** | Effetto immediato o temporaneo (§9) | CU 0–2 |
| **Terreno** | Si attiva da solo quando lo peschi: cambia le regole per 3 turni | CU 0 |

## 6. Statistiche effettive

Le statistiche effettive sono quelle usate per **mostrare, attaccare e verificare la morte**. Si calcolano dai valori reali del Cavaliere, applicando il terreno attivo:

- **Catene:** ATK, DEF e PA non possono superare i valori base.
- **Sonno:** ATK −5.
- **Terremoto:** ATK e DEF dimezzati, arrotondati per difetto.

Poi si applicano i limiti: ATK e DEF tra 0 e 15, PA tra 0 e 5.

## 7. Terreni

Regole generali:
- Si attivano **appena pescati**, durante il rifornimento, la sostituzione o Fortuna.
- Ce n'è **uno solo attivo alla volta**: un nuovo terreno sostituisce il precedente.
- Durano **3 turni del proprietario**: perdono 1 di durata ogni volta che il turno torna a chi li ha pescati.

| Terreno | Effetto |
|---|---|
| **7.1 Terremoto** | ATK e DEF effettive dimezzate per tutti. Il danno inflitto è **raddoppiato**. |
| **7.2 Pioggia divina** | Appena attivata: +2 DEF a **entrambi** i Cavalieri. Ogni volta che il turno torna al proprietario (se ancora attiva): altri +2 DEF a entrambi. Un Cavaliere schierato mentre è attiva riceve +2 DEF. |
| **7.3 Catene infernali** | I potenziamenti non contano: ATK, DEF e PA effettive non superano i valori base. I valori reali restano: tornano a contare quando le Catene scadono. |
| **7.4 Sonno profondo** | ATK effettivo −5 per tutti. Combattimento al rallentatore (solo effetto visivo). |
| **7.5 Riflesso oscuro** | Il Cavaliere nemico diventa un **clone** del tuo: nome, aspetto, ATK, DEF, PA e valori base. Vale anche per i Cavalieri che il nemico schiera mentre il terreno è attivo. Alla scadenza il Cavaliere nemico torna se stesso, ma **i danni subiti restano**: la sua DEF diventa la più bassa tra quella originale e quella attuale. |

**Terremoto, formula del danno** _(decisione del 06/12: si tiene il prototipo)_: il danno è l'ATK **dimezzato** ×2 (circa l'ATK reale), sottratto alla DEF reale. Il Cavaliere muore quando la DEF **dimezzata** arriva a 0, cioè con DEF reale ≤ 1.

## 8. Buff e malus

Ogni giocatore ha una lista di effetti attivi, ciascuno con una durata in turni.
- All'inizio del turno di quel giocatore la durata scende di 1.
- A 0 l'effetto scade e, se previsto, applica il suo effetto finale.

| Effetto | Durata | Cosa fa | Alla scadenza |
|---|---|---|---|
| **Accecato** (Sabbia) | 2 turni | Non puoi attaccare | Restituisce l'ATK perso |
| **Niente attacco** | variabile | Non puoi attaccare | — |
| **Veleno** | 3 turni | — | ATK −1, DEF +1 |
| **Lacrima** | 3 turni | — | DEF −1, ATK +1 |
| **Difesa bloccata** (Sangue) | 2 turni del nemico | Il nemico non può aumentare la DEF: niente scudi, Ampolla, Lacrima, Pioggia; Sacrificio non alza la DEF | — |
| **Niente pesca** (Sacrificio) | 3 turni | Non puoi rifornire né ripescare | — |

Quando un Cavaliere muore, tutti gli effetti del suo giocatore vengono azzerati.

## 9. Oggetti

| Oggetto | CU | Effetto |
|---|---|---|
| **Ampolla di cura** | 1 | +5 DEF al tuo Cavaliere |
| **Sidro guerriero** | 0 | +3 PA al tuo Cavaliere (max 5) |
| **Sabbia negli occhi** | 2 | Il Cavaliere nemico perde metà ATK (arrotondata per eccesso) ed è **Accecato** per 2 turni. Poi riprende l'ATK. |
| **Afferra arma** | 1 | Il Cavaliere nemico perde l'ATK guadagnato con le armi nel suo turno precedente. Se non ne ha, la carta si consuma senza effetto. |
| **Veleno berserker** | 1 | Subito +1 ATK e −1 DEF. Dopo 3 turni: −1 ATK e +1 DEF. |
| **Lacrima d'angelo** | 1 | Subito +1 DEF e −1 ATK. Dopo 3 turni: −1 DEF e +1 ATK. |
| **Sangue al nemico** | 1 | Il Cavaliere **nemico** perde 5 DEF (minimo 0: Sangue da solo non uccide, ma il colpo successivo sì) e ha **Difesa bloccata** per 2 suoi turni: niente scudi, Ampolla, Lacrima né Pioggia. _(Decisione del 06/12, cambia rispetto al prototipo.)_ |
| **Fortuna liquida** | 1 | Ripeschi 1 carta nello slot appena liberato. |
| **Sacrificio** | 0 | Il tuo Cavaliere va a 15 ATK, 15 DEF e 0 PA. Hai **Niente pesca** per 3 turni. Le altre carte nei tuoi slot vengono distrutte. |
| **Sottrai** | 2 | Distrugge 1 carta a caso negli slot del nemico. In cambio **tu** non puoi attaccare questo turno. |

Durante **Difesa bloccata** la Pioggia **non** aumenta la DEF del Cavaliere colpito. _(Sangue a DEF minima 0: default del 06/12, si può cambiare.)_

Le 25 carte oggetto del catalogo sono varianti con nome e descrizione diversi di questi 10 effetti.

## 10. Rarità e pacchetti

- Rarità: **Comune 55%, Rara 25%, Epica 14%, Leggendaria 6%**.
- Catalogo: 80 carte in tutto (15 Cavalieri, 12 armi, 10 scudi, 25 oggetti, 18 terreni).
- L'elenco completo delle carte è nella nota Obsidian e in `src/game/data/cardCatalog.js`.

## 11. Intelligenza artificiale (attuale)

L'IA segue sempre lo stesso ordine:
1. Schiera un Cavaliere, se ne ha bisogno.
2. Rifornisce gli slot.
3. Scarta la prima carta che non può permettersi, per ripescarne una gratis.
4. Equipaggia tutto quello che può, da sinistra a destra.
5. Attacca se può, poi passa (o passa direttamente).

Pausa di **0,8 s** prima di ogni carta.

### 11.1 Difficoltà (partita contro l'IA in /fate, dal 07/12/2026)

Prima di sedersi al tavolo si sceglie la difficoltà (default **Medio**, la scelta resta salvata nel browser).

| Livello | Come gioca | Mazzo dell'IA | Vittoria | Sconfitta / abbandono |
|---|---|---|---|---|
| **Facile** | come sopra, ma non scarta mai, a volte (25%) gioca una carta a caso e a volte (10%) rinuncia ad attaccare | più carte comuni | +5 oro, +3 ELO | −5 ELO |
| **Medio** | l'ordine qui sopra | rarità normali | +8 oro, +5 ELO | −4 ELO |
| **Difficile** | valuta ogni carta simulando la mossa: scarta la peggiore, gioca la migliore, attacca quando conviene | più carte epiche e leggendarie | +10 oro, +6 ELO | −3 ELO |

- Le ricompense sono la base (5 oro, +3 ELO) × 1 / 1,5 / 2; perdere costa meno ELO ai livelli alti.
- Il pareggio non dà né toglie nulla. Ogni partita si paga una volta sola, anche ricaricando la pagina.
- Prova automatica (300 partite contro un'IA Media, mazzi da 5 + 25): la Facile vince il 14%, la Media il 48%, la Difficile il 75%.
- Vale solo contro l'IA: le partite tra giocatori useranno l'ELO normale.

## 12. Controlli

**Prototipo:**
- ESC o MENU mette in pausa.
- In pausa puoi esaminare le carte.
- CTRL + tasto destro esamina una carta.
- Tasto destro o pressione prolungata distrugge una carta.

**3D:**
- Trascini una carta nella zona di scarto per distruggerla.
- Click rapido sulla moneta per attaccare.
- Pulsante **"Fine turno"** separato per passare.
- Registro delle ultime azioni in basso a sinistra.

---

## 13. Differenze col codice attuale

Confronto fra questo regolamento, il prototipo `A&Wmobile.html` e il codice del 3D **prima** del motore `src/engine` (06/12). La colonna "Da fare" dice cosa è già sistemato.

| # | Regola | Prototipo | Codice attuale (3D) | Da fare |
|---|---|---|---|---|
| 1 | Terremoto dimezza ATK/DEF effettive | Sì | **No**: raddoppia solo il danno | ✅ Fatto (motore) |
| 2 | PA massimo 5 | Sì (Sidro e statistiche effettive) | **No**: PA illimitati | ✅ Fatto |
| 3 | Riflesso: i danni restano alla scadenza | Sì | **No**: il Cavaliere torna intatto (cura gratis) | ✅ Fatto |
| 4 | Terreno pescato con sostituzione o Fortuna | Si attiva con tutti gli effetti | Si attiva **senza** Pioggia/Riflesso immediati e senza effetti visivi | ✅ Fatto |
| 5 | Più terreni nella stessa pescata | Si attivano tutti in sequenza | **Solo il primo**, gli altri spariscono | ✅ Fatto |
| 6 | Sangue al nemico | −5 DEF **a te stesso**, nemico senza scudi **per sempre** | Come il prototipo | ✅ Fatto (nuova regola) |
| 7 | Passare il turno da accecato o senza nemico in campo | Possibile (pulsante "Fine turno") | **Impossibile**: il pulsante moneta è disattivato → la partita **si blocca** | ✅ Fatto: pulsante "Fine turno" separato |
| 8 | Passare senza Cavaliere | Vietato | Consentito | ✅ Deciso: si può sempre passare |
| 9 | Morte con Terremoto | Controlla la DEF dimezzata | Controlla la DEF dimezzata, ma il dimezzamento manca (vedi #1) | ✅ Fatto |
| 10 | Attacco a vuoto (nemico senza Cavaliere) | Consentito: consuma l'attacco e passa | Non consentito | ✅ Risolto col #7 |
| 11 | Pausa ed esame delle carte | Sì | Non presente nel 3D | Da reintrodurre |
| 12 | Tutorial | Sì (nel menu di pausa) | No | Da reintrodurre |
| 13 | Tre motori diversi | — | `/play` (8-bit), `GameBoardDev` nascosto dentro il dev-game, store 3D | In parte: GameBoardDev staccato dal dev-game; `/play` resta separato |
| 14 | Regole dentro la grafica | — | `GameBoard3D.jsx` (2.690 righe) contiene anche regole, come "1 scarto per turno" | ✅ Regole in `src/engine` (puro, con test) |
| 15 | Mazzi | Sempre casuali | Mazzo salvato per il giocatore, casuale per l'IA | Nel roguelike i nemici avranno mazzi definiti |
| 16 | Tempi dell'IA | 0,8 s per carta | 5 s per carta | ✅ 0,8 s |

---

## 14. Roguelike: la run

### 14.1 Principio

Una **run** è una spedizione di 3 atti. Si parte dalla mappa e si arriva al boss finale.
- Se perdi tutti i Cavalieri, la run finisce.
- Le carte della collezione del sito **servono a costruire il mazzo** con cui entri nella run.

### 14.2 Prima di partire: il mazzo dalla collezione

- Scegli un **mazzo salvato nel Deck Builder**: 5 Cavalieri più la Rastrelliera.
- I **5 Cavalieri sono le tue 5 vite** per tutta la run.
- **Grandezza della Rastrelliera a inizio run** _(decisione del 06/12)_:
  - si parte con **20 carte** scelte dalla collezione;
  - la Rastrelliera cresce con le ricompense, fino a un massimo di 25 (come la Rastrelliera di un mazzo da partita).
  - Così le scelte durante la run contano.

### 14.3 Cavalieri = vite

- Un Cavaliere morto in battaglia è **perso per il resto della run**.
- I Cavalieri sopravvissuti **conservano la DEF** tra una battaglia e l'altra.
- Si curano con l'**Accampamento**, il **Mercante** e alcuni **eventi**.
- **Cosa si conserva tra una battaglia e l'altra** _(decisione del 06/12)_:
  - i danni subiti dai Cavalieri restano: a fine battaglia la DEF è la più bassa tra quella di inizio e quella finale (minimo 1);
  - le carte ottenute restano nella Rastrelliera della run;
  - ATK e DEF guadagnate con armi e scudi, e tutti i buff/malus, si azzerano;
  - i PA tornano pieni, al valore base.
- In battaglia valgono le regole normali. Perdi la battaglia, e quindi la run, quando hai perso **tutti** i Cavalieri.

### 14.4 La mappa

- **3 atti.** Ogni atto è una mappa a nodi con percorsi che si dividono: scegli tu la strada.
- Ogni atto termina con un **Boss**.

| Nodo | Cosa succede |
|---|---|
| ⚔️ **Battaglia** | Scontro contro un nemico normale. Ricompensa: 1 carta su 3 e 12–20 oro. |
| 💀 **Élite** | Nemico più forte (carte più rare, Rastrelliera più grande). Ricompensa: 1 carta su 3 più rara e 30–40 oro. |
| ❔ **Evento** | Scelta con rischio e ricompensa (6 eventi: Altare di sangue, Viandante ferito, Fonte sacra, Forziere sigillato, Armaiolo errante, Tomba antica). Il danno degli eventi non uccide mai (DEF minima 1). |
| 🔨 **Forgia** | Migliora 1 carta: armi e scudi +1 al bonus (max 2 volte), oggetti −1 CU (1 volta). |
| 💰 **Mercante** | 4 carte in vendita (30/50/80/120 oro per rarità), rimuovi 1 carta (40 oro, Rastrelliera minima 10), cura +5 DEF a un Cavaliere (25 oro). |
| 🔥 **Accampamento** | **Riposa** (ogni Cavaliere recupera metà della DEF base) oppure **Addestra** (un Cavaliere +1 ATK base per il resto della run). |
| 👑 **Boss** | Fine dell'atto. Nemico unico con le carte più rare; 55–70 oro. Battuto il boss del 3° atto, la run è vinta. |

Forma della mappa: ogni atto ha 6 righe da 3 nodi più il boss. La prima riga è sempre di battaglie, l'ultima sempre di accampamenti; in ogni atto c'è almeno un Mercante e un'Élite. Da ogni nodo si va a quello sopra e a volte anche in diagonale.

### 14.5 Ricompense

- **1 carta su 3:** dopo ogni battaglia vinta scegli 1 carta tra 3, oppure salti la ricompensa. La rarità delle carte proposte sale con l'atto.
- **Reliquie** _(non ancora implementate)_: bonus passivi validi per tutta la run. Esempi:
  - "+1 PA al primo Cavaliere schierato in ogni battaglia";
  - "il primo Terreno di ogni battaglia dura 1 turno in più";
  - "Sostituisci 2 volte gratis per turno".
- **Oro della run:** si spende solo al Mercante e si azzera a fine run.

### 14.6 Nemici

- Ogni nemico è descritto da: mazzo, Cavalieri, profilo di IA (aggressivo, difensivo, maestro dei terreni…) e una eventuale regola speciale.
- Difficoltà crescente per atto.
- **Stesse possibilità per tutti** _(decisione del 06/12)_: l'avversario ha le stesse regole del giocatore.
  - Oggi gli avversari sono IA; presto saranno anche **giocatori veri**.
  - Il motore deve quindi essere simmetrico: nessuna regola vale solo per il Giocatore 1 o solo per l'IA.
  - Élite e boss si distinguono per mazzo, profilo di IA e regola speciale, non per un numero diverso di Cavalieri.
  - Il nemico ha **sempre 5 Cavalieri**, anche se nella run ne hai persi: la difficoltà viene da mazzo, carte e IA, non dal numero di Cavalieri. _(Decisione del 06/12.)_

### 14.7 Fine della run e progressione

- **Vittoria** (boss del 3° atto) o **sconfitta**: in entrambi i casi guadagni **oro del sito** in base a quanto sei arrivato lontano. _(Non ancora implementato.)_
- L'oro del sito si spende nel negozio per i pacchetti, che fanno crescere la collezione e quindi i mazzi delle run successive.
- **[DA CONFERMARE]** Le carte guadagnate durante la run restano anche nella collezione? Default: **no**. Per cambiarlo basta mettere `addRunCardsToCollection: true` in `src/engine/run/config.js`.
- **[DA CONFERMARE]** Livelli di difficoltà sbloccabili dopo la prima vittoria ("ascensioni").

### 14.8 Implementazione attuale (06/12)

- Logica pura in `src/engine/run/` (`config.js` con tutti i numeri da bilanciare, `run.js`, `events.js`), con test in `src/engine/__tests__/run.test.js`.
- Pagina **Mappa** (`/map`): scelta del mazzo salvato e delle 20 carte (o mazzo casuale), mappa dell'atto, schermate dei nodi, diario.
- Le battaglie si giocano sul tavolo 3D (`/dev-game?run=1`); a fine partita il pulsante **"Torna alla mappa"** applica il risultato alla run.
- La run si salva nel browser (localStorage, una per utente) e si riprende dopo un refresh. Una battaglia interrotta ricomincia da capo.
