# Il tavolo /fate su telefono: proposta

Stato: **proposta da approvare**. Il gioco non è ancora stato toccato.

## Le schermate disegnate

Le immagini sono in `docs/img/mobile/`. Sono a 390×844 punti, cioè la misura di un iPhone 14 o 15; il file PNG è a densità doppia.

| Schermata | File | Cosa mostra |
|---|---|---|
| Partita, il tuo turno | `partita.png` | Il tavolo visto dall'alto. In alto la striscia dell'avversario, al centro le due file di carte, in basso la tua striscia e la mano a ventaglio. Trascini la carta sullo slot libero, che si illumina. |
| Carta ingrandita | `carta.png` | Tieni premuta una carta: la vedi a tutto schermo con effetto, costo, bersaglio e il bottone "Gioca". |
| Attacco | `attacco.png` | Hai toccato la moneta: fendente, danno grande, il conto "ATK contro DEF" e la barra del nemico che si svuota. Il Cavaliere nemico cade. |
| Fine partita | `fine.png` | Vittoria con il tuo Cavaliere, le ricompense (oro, ELO, pacchetto), il riepilogo della partita, Rivincita e Torna al menu. |

Il prototipo è `docs/mobile/prototipo.html`, una pagina statica che non c'entra col gioco: si apre nel browser e mostra le quattro schermate affiancate. Le facce delle carte sono esportate dal gioco (`cardFaces.js`) in `docs/mobile/cards/`.

## Le scelte di partenza

Le ha proposte il coordinatore. Manuel può cambiarle.

1. **Orientamento**: verticale. Se il telefono viene girato in orizzontale, il gioco chiede di raddrizzarlo invece di adattarsi.
2. **Tablet**: in verticale usa questa versione, in orizzontale quella PC.
3. **Regole**: identiche alla versione PC, così le partite online tra telefono e PC funzionano. Cambia solo come si gioca con le dita.
4. **Pagine**: solo la partita (/fate). Menu, mappa, negozio e pacchetti restano come sono.

## Come si sceglie la versione

- **Quando si usa**: lo schermo è stretto (lato corto sotto i 900 px) ed è al tocco (`pointer: coarse`), oppure è un tablet in verticale.
- **Quando si sceglie**: all'apertura del tavolo e quando si gira il dispositivo, non a ogni ridimensionamento.
- **Come cambiarla a mano**: con l'opzione "Interfaccia: automatica / telefono / computer" nelle impostazioni.
- **Cosa condividono le due versioni**: lo stato della partita, cioè `matchStore` e il motore. Cambiano la scena 3D (camera e posizioni), l'HUD e i comandi. Sono componenti separati, non la versione PC con regole CSS in più.

## Inquadratura del tavolo 3D

- La camera guarda il tavolo **quasi dall'alto**, con 15–20° di inclinazione invece della vista "seduto al tavolo" del PC. Il personaggio dell'avversario diventa un'ombra in cima alla scena, non occupa più metà dello schermo.
- **Le due file**: l'avversario ha il Cavaliere a destra e la rastrelliera a sinistra, tu hai il Cavaliere a sinistra e la rastrelliera a destra. Ci si guarda in diagonale, come a un tavolo vero, e le carte sono più grandi di oggi: Cavaliere 112 punti, slot 70.
- **Il mazzo e gli scarti** non sono sul tavolo. Sono nella striscia del giocatore: dorso con il numero ×N, che si tocca per vedere gli scarti.
- La **luce** viene dall'alto, calda, con la vignetta ai bordi.
- Il **tappeto del tavolo** è lo stesso, girato in verticale.

## Disposizione dello schermo, dall'alto in basso

| Zona | Altezza | Cosa contiene |
|---|---|---|
| Zona sicura in alto (notch / isola) | 47 | Niente: solo il tavolo che continua. |
| Striscia avversario | 56 | Ritratto, nome e difficoltà, barra DEF con numero, ATK, gemme PA, Cavalieri rimasti, bottone menu. |
| Fila avversario | 170 | Cavaliere e 3 slot, con le icone degli effetti attivi (Piaga 2, Tetano 1…). |
| Linea di mezzo | 40 | "IL TUO TURNO" / "Turno di Gorluk", più la targhetta del terreno attivo con i turni rimasti (si tocca per leggerla). |
| La tua fila | 170 | Cavaliere e 3 slot. Durante un trascinamento gli slot validi si illuminano, quelli non validi si spengono. |
| La tua striscia | 48 | Ritratto, barra DEF, ATK, gemme PA, Cavalieri rimasti. |
| Mano e pollice | circa 230 | Mano a ventaglio a sinistra. A destra la moneta **Attacca** (80 punti) e sotto **Fine turno**. |
| Zona sicura in basso | 34 | La linguetta del registro. |

Tutte le misure rispettano `env(safe-area-inset-*)`: su telefoni senza notch le zone sicure si riducono a 0 e il tavolo guadagna spazio.

## HUD compatta

- **Una sola riga per giocatore.** Niente pannelli con cornice grande e niente testo fisso sul tavolo.
- **Barra DEF**: ha il numero accanto. Diventa rossa e pulsa sotto il 30%.
- **Gemme PA**: si spengono una a una quando spendi. Se una carta costa più PA di quelli che hai, la carta nella mano diventa grigia.
- **Cavalieri rimasti**: il dorso con il numero ×N. Quando un Cavaliere cade, il numero scende con un piccolo scatto.
- **Effetti attivi**: icone piccole sopra la carta colpita, con il numero di turni. Toccandole appare la spiegazione.

## Gesti

| Gesto | Cosa fa |
|---|---|
| Tocco su una carta della mano | La solleva, mostra gli slot validi e la scritta "Trascina sullo slot · N PA". |
| Trascinamento sullo slot (o sul Cavaliere nemico per gli oggetti che lo colpiscono) | Gioca la carta. Se la lasci fuori, torna nella mano. |
| Tocco lungo (0,35 s) su qualsiasi carta, anche sul tavolo o del nemico | La mostra a tutto schermo. La chiudi scorrendo giù o con Chiudi. |
| "Gioca la carta" nell'anteprima | Alternativa al trascinamento: gioca sullo slot migliore, o chiede quale se ce n'è più di uno. |
| Tocco sulla moneta Attacca | Attacca. Se non puoi, la moneta è spenta e il tocco spiega perché ("Accecato", "Hai già attaccato"). |
| Fine turno | Un tocco. Se hai ancora PA e carte giocabili, chiede conferma la prima volta. |
| Scorrimento in su dalla linguetta in basso | Apre il registro delle mosse. |
| Bottone menu (in alto a destra) | Impostazioni, regole, abbandona. |
| Tocco sul tavolo durante un'animazione | La salta, come oggi. |

**Bersagli grandi**: almeno 44×44 punti, come chiedono Apple e Google. Moneta e carte della mano sono nella zona che il pollice destro raggiunge senza spostare la mano.

## Registro e informazioni secondarie

- **Registro delle mosse**: è un cassetto che sale dal basso fino a metà schermo, con le ultime 30 mosse. Si chiude scorrendo giù. Sul tavolo restano solo brevi avvisi di 2 s per gli eventi importanti, per esempio "Il nemico schiera il prossimo Cavaliere".
- **Il menu in alto a destra** apre altre schede: le regole in breve, il terreno attivo, gli scarti tuoi e dell'avversario, le impostazioni (audio, animazioni rapide, vibrazione) e Abbandona.

## Animazioni

- Le 80 sequenze delle carte restano. Per il telefono cambiano solo la **camera di ogni sequenza** e il **posto delle scritte**.
  - La camera si muove meno di lato e scende di più dall'alto.
  - Le scritte stanno sulla linea di mezzo, mai fuori dai bordi.
- **Titoli delle leggendarie**: barre nere più sottili, titolo su due righe se serve.
- **"Riduci movimento" del sistema e "Animazioni rapide"**: valgono come oggi, quindi sequenze al 55%, senza scosse né zoom.
- **Fine partita**: raggi dorati e il tuo Cavaliere che si alza dal tavolo; la sconfitta è in toni freddi.

## Vibrazione

`navigator.vibrate` funziona su Android. Su iPhone Safari non lo supporta, quindi lì non vibra e non succede niente di male.

| Evento | Vibrazione |
|---|---|
| Carta sollevata | 8 ms |
| Carta giocata sullo slot | 15 ms |
| Il tuo attacco | 25 ms |
| Colpo subito | 40-30-40 ms |
| Cavaliere caduto | 60 ms |
| Vittoria | 30-60-30-60-120 ms |

Si può spegnere nelle impostazioni ed è spenta se il telefono è in modalità silenziosa, dove il browser la blocca da solo.

## Prestazioni

- **Risoluzione di disegno**: al massimo 2x (`dpr` limitato). Scende a 1,5x se per 2 secondi i fotogrammi vanno sotto i 45 al secondo.
- **Particelle**: al massimo 4096 invece di 8192. Le ombre sono più morbide e meno definite, e la post-produzione resta solo durante le sequenze, come oggi.
- **Facce delle carte**: texture a metà risoluzione per le carte piccole e a piena risoluzione solo nell'anteprima.
- **Pagina in secondo piano**: quando si cambia app la scena 3D si ferma e la musica abbassa il volume.
- **Prove**: a 390×844 e 412×915 con il processore rallentato 4 volte, poi su un telefono vero (Android medio e iPhone). L'obiettivo è 60 fotogrammi al secondo al tavolo e almeno 45 durante le sequenze.

## Lavoro, quando la proposta è approvata

1. **Scelta della versione e scena 3D per telefono**: camera, posizioni delle carte, mazzo nella striscia.
2. **HUD per telefono**: strisce, linea di mezzo, moneta, Fine turno, avvisi.
3. **Gesti**: mano a ventaglio, trascinamento, tocco lungo e anteprima.
4. **Cassetto del registro e menu**.
5. **Camere e scritte delle 80 sequenze per il verticale**, vibrazione.
6. **Fine partita per telefono**.
7. **Prove a 390 e 412 px**, con processore rallentato, e GIF.

Ogni passo si prova nel browser prima del successivo. Niente si salva su GitHub senza il tuo ok.

## Domande aperte

- Va bene **solo il verticale**, con la richiesta di girare il telefono? Oppure serve anche un'impaginazione orizzontale per il telefono?
- Ti piace la **diagonale** (Cavaliere nemico a destra, il tuo a sinistra)? L'alternativa è avere entrambi al centro con gli slot sotto, ma le carte sarebbero più piccole.
- **Fine turno**: deve chiedere conferma se hai ancora PA e carte giocabili, oppure no?

## Com'è stato costruito (nota finale)

- Le schermate disegnate in `docs/img/mobile/{partita,carta,attacco,fine}.png` mostrano slot sul tavolo e un ventaglio di 5 carte: è una bozza. Nel gioco vero la mano resta quella delle regole, cioè le 3 carte della Rastrelliera; sul tavolo ci sono solo i due Cavalieri, i mazzi, il Cimitero e il Terreno.
- Le schermate reali sono in `docs/img/mobile/gioco-telefono.png` (390×844, carta aperta, animazione, 360, 412, tablet 768).
- Codice: `src/fate/ui/device.js`, `src/fate/ui/phoneUi.js`, `src/fate/ui/PhoneHUD.jsx`; in `MatchScene.jsx` le misure `PHONE_LAYOUT` e la camera `PHONE_CAM`.

## Aggiornamento del 12/12 (dopo la prova di Manuel su telefono)

- La striscia del giocatore sta alla base dello schermo; sopra, centrati, **Registro · Attacca · Fine turno** (non più a destra).
- Carte centrate e simmetriche: Cavalieri e Rastrelliera sull'asse, pile a sinistra e a destra.
- La scelta dell'interfaccia (Telefono / Computer) esiste solo sui dispositivi al tocco. In modalità Computer, da telefono, il pulsante "Versione telefono" è sempre in alto. Su un PC la versione telefono non si apre mai, nemmeno con la finestra stretta.
