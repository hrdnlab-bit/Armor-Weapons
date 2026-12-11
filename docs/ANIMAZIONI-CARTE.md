# Animazioni cinematiche delle carte

Quando una carta entra in gioco sul tavolo di /fate, parte una breve sequenza che ne racconta l'effetto: la camera si muove, la luce cambia, l'effetto colpisce il bersaglio e sul bersaglio compare cosa è successo.

Oggi sono animate **tutte le 80 carte**: le 4 prototipo (W015, I064, K010, K013) hanno una regia scritta a mano; le altre 76 usano 9 famiglie di regia, ognuna con i dettagli propri della carta.

Le prove sono in `docs/img/animazioni/`:
- `W015-pugnale-tetano.gif`
- `I064-tossina-drago.gif`
- `K010-ragnar-terrore.gif`
- `K013-velkan-ingresso.gif`
- `pacchetto-telefono.gif`: l'apertura del pacchetto sul telefono.
- `famiglie.gif`: sei famiglie a confronto (arma, scudo, maledizione, dado, terreno, ingresso).

## Come funziona

Tutto il codice è in `src/fate/scene/cine/`.

| File | Cosa fa |
|---|---|
| `timing.js` | Il registro: quali carte hanno una sequenza, di che tipo (`play` = giocata dalla mano, `entrance` = ingresso del Cavaliere) e quanto dura. |
| `sequences.js` | Una funzione per carta: è la regia. Usa solo le funzioni della `api` (camera, luci, particelle, suoni, scritte). |
| `CineDirector.jsx` | Fa partire le sequenze al momento giusto, le sincronizza con il gioco e le salta con un clic. |
| `runtime.js` | Gli "inviluppi" della regia: spinta e scossa della camera, rallentatore, bagliore, aberrazione, vignetta, barre nere, lampo. |
| `gpuParticles.js` | 8192 particelle calcolate sulla scheda video (scintille, fumo, bolle, schegge, fiocchi) più le 62 forme dipinte dell'atlante Kenney (fumo, fiamme, magia, stelle, fendenti, vortici). |
| `families.js` | Le 9 regie di famiglia (cure, PA, maledizioni, prezzo di sangue, furti, armi, scudi, terreni, ingressi) e i mattoni comuni: globo con scia, esplosione di luce, sigillo che affonda, globi-statistica che entrano o escono dal Cavaliere. |
| `cards.js` | Le 76 carte: per ognuna la famiglia, i colori, le forme e i dettagli propri (il dado che rotola sul numero vero, le catene che stringono, la cupola che va in pezzi, lo specchio che si incrina…). Le scritte usano nome e descrizione della carta nella lingua scelta. |
| `kitMeshes.js` | Gli oggetti 3D delle famiglie: 9 armi di metallo che si compongono dalle braci (spada, spadone, ascia, mazza, mazza reale, martello, falce, flagello, lama del vuoto), colonna di luce, cupola a esagoni, cerchio di rune / ragnatela / vortice, globo, anello di catene, dado d'osso, fulmine, lastra di specchio. |
| `fxMeshes.js` | Gli oggetti speciali: il pugnale che si dissolve in ruggine, la macchia sulla carta, l'occhio del drago, l'onda d'urto, le crepe nel terreno, il sigillo, le schegge. |
| `PostFX.jsx` | La post-produzione: bagliore, aberrazione cromatica, sfocatura radiale, vignetta, lampo. È attiva **solo durante una sequenza**; il resto del tempo il tavolo si disegna come prima, senza costo in più. |
| `settings.js` | L'opzione "Animazioni rapide": tutto va al 55% della durata. |
| `src/fate/audio/cineSynth.js` | I suoni generati al momento (fruscio, boato, rombo, raschio, bolle, sibilo, battito, ruggito, crescendo, frantumi). Si mescolano ai 63 suoni Kenney CC0 (metallo, vetro, legno, catene, campane, carte) in `public/fate/audio/combat/`. |

Regole che valgono per tutte le sequenze:
- **Durata**: da 1 a 2,5 s per le carte comuni, fino a 4 s per le leggendarie.
- **Salto**: un clic o tocco sul tavolo salta la sequenza. Il gioco non aspetta mai la sequenza per lo stato: l'effetto è già applicato e la sequenza lo mostra soltanto.
- **Mai luci nuove a runtime**: c'è un gruppo fisso di 4 luci, così non si ricompilano gli shader e non si hanno scatti.
- **Effetti che restano**: Tetano lascia la ruggine sulla carta colpita, Tossina le vene verdi pulsanti, finché dura l'effetto.
- **Meno movimento**: se il telefono o il computer chiede "riduci movimento", le sequenze vanno al 55% come con le animazioni rapide, senza scosse, zoom né aberrazione, con lampi più morbidi. Vale anche per le pause dell'apertura dei pacchetti.
- **Telefono**: sotto i 640 px le scritte vanno a capo e sono più piccole, così il nome della carta non esce dallo schermo.
- **Stessa carta per entrambi**: se la gioca l'avversario, la sequenza parte dal suo lato e colpisce te.

## Le 4 carte prototipo

| Carta | Tipo | Durata | Cosa si vede |
|---|---|---|---|
| **W015 Pugnale Arrugginito** | giocata | 1,6 s | La carta si fa da parte; il pugnale cade di punta sulla carta nemica, si pianta con un colpo secco e una scossa, si sbriciola in ruggine che si allarga sulla carta. Scritta "Tetano −1 DEF per 2 turni". |
| **I064 Tossina del Drago** | giocata | 2,35 s | Un occhio di drago si apre accanto alla carta, una goccia di veleno attraversa il tavolo e si schianta sul nemico: bolle, vapore verde, lampo verde tenue, vene sulla carta. Scritta "Tossina del Drago −2 DEF per 3 turni". |
| **K010 Ragnar il Lugubre** | ingresso | 3,0 s | Nebbia viola, la carta resta sospesa e poi si abbatte sul tavolo: due anelli viola, ruggito con zoom della camera, un teschio vola sul Cavaliere nemico. Scritta "Terrore −2 ATK per 2 turni". |
| **K013 Velkan il Distruttore** | ingresso (leggendaria) | 3,8 s | Barre nere da cinema, la carta scende come una meteora con una scia di fuoco, impatto con onda d'urto, crepe incandescenti nel legno, braci e fumo; poi il titolo "VELKAN IL DISTRUTTORE · LEGGENDARIA". |

Ci sono anche 3 sequenze brevi per gli effetti che scattano durante la partita:
- **tick_tetano** (0,9 s), **tick_tossina** (1,1 s): a ogni turno in cui l'effetto toglie DEF.
- **devastate** (1,4 s): quando Velkan distrugge una carta nemica col primo attacco.

## Le altre 76 carte, per famiglia

| Famiglia | Carte | Cosa si vede |
|---|---|---|
| **Cure** | I037, I042, I060, I061, I070 | Una goccia scende dalla carta sul tuo Cavaliere, si disegna un cerchio di rune, sale una colonna di luce con scintille. Lacrima di Angelo fa cadere piume; Balsamo Infernale brucia di fiamme; Nettare aggiunge i PA; Elisir della Tempesta scaglia anche un fulmine sul nemico. |
| **PA e pesca** | I038, I044 | Globi d'energia escono dalla carta, girano sopra il Cavaliere e ci si tuffano uno alla volta, con un tintinnio che sale. Fortuna Liquida porta un globo verde fino alla tua mano. |
| **Maledizioni** | I039, I043, I047, I048, I049, I062, I071 | Una scia (sabbia, sangue, nebbia, polvere viola, cenere, fumo tossico, anime) attraversa il tavolo, avvolge il nemico girando, poi un sigillo compare sopra di lui e ci affonda dentro. |
| **Prezzo di sangue** | I041, I045, I066, I068 | Aura rossa che pulsa al ritmo del cuore: i globi persi escono, quelli guadagnati entrano. Sacrificio fa esplodere gli altri slot; Furia Sanguinaria disegna due fendenti incrociati. |
| **Furti** | I040, I046, I063, I069 | Uncino su una catena che tira indietro l'ATK; catene viola che strappano l'arma nemica; una mano di fumo che sfila una carta; il vuoto che inghiotte gli slot nemici (leggendaria). |
| **Armi** | W016–W026 | L'arma si compone dalle braci sopra il tuo Cavaliere, si gira di punta e si pianta nella carta con scossa, onda d'urto e scintille, poi si scioglie in luce. Ogni arma ha il suo modello e il suo dettaglio: chiodi sul nemico, catene, anime, la cupola nemica che va in pezzi, il vuoto che inghiotte il terreno, le stelle dello stordimento, la colonna di sangue antico. |
| **Scudi** | S027–S036 | Cerchio di rune, cupola a esagoni che sale dal tavolo, un colpo di prova che la fa vibrare. Ogni scudo ha materiale e suono propri: schegge di legno, pietra, scaglie di drago, spine, vortice dell'abisso, maledizione, la corona del re morto, la purificazione. |
| **Terreni** | T050–T079 | Il cerchio di rune copre il tavolo e cambia il clima: crepe e terremoto, pioggia d'oro, catene infernali, nebbia del sonno, specchio oscuro, nebbia dei morti, frattura incandescente, neve, la fossa che risucchia, valanga, fonte sacra, rovi, gelo, scambio d'ombre, sabbie mobili, bruma guaritrice, ragnatela. |
| **Ingressi** | K000–K014 (tranne K010 e K013) | La carta arriva dal mazzo, resta sospesa e si posa con onda d'urto. Più la carta è rara, più la scena cresce: sigillo del tratto (rara), cerchio di rune e buio (epica), barre da cinema e titolo (leggendaria). Ogni Cavaliere ha un dettaglio: catene di Gothmog, cupola di Tark, veleno di Morbus, ascia di Vornik, ombra di Zarak, corona d'oro di Sardeth, anime di Mortharion. |

Durate: comuni 1,6–1,7 s, rare 2,0–2,1 s, epiche 2,4–2,7 s, leggendarie 3,0–3,3 s. Con "Animazioni rapide" tutto va al 55%.

Prove fatte: ogni famiglia è stata guardata fotogramma per fotogramma nel browser. Tutte le 80 sequenze sono state fatte partire una dopo l'altra senza errori nella console.

## Asset e suoni (scaricati con il tuo OK, registrati in docs/ASSET-FATE.md)

Per i 4 prototipi **non è servito nessun file esterno**: suoni, texture e particelle sono generati dal codice.

Per le altre carte i suoni generati vanno bene per magie e impatti, ma alcuni suoni "veri" renderebbero meglio metallo, catene e vetro. Questi sono i pacchetti che proporrei. Tutti con licenza **CC0** (pubblico dominio, nessun obbligo di citazione).

| Pacchetto | Fonte | Licenza | Cosa userei | Dimensione |
|---|---|---|---|---|
| Impact Sounds | kenney.nl/assets/impact-sounds | CC0 | Colpi su metallo, legno, piastre | da verificare sulla pagina prima del download (pacchetto piccolo, pochi MB) |
| RPG Audio | kenney.nl/assets/rpg-audio | CC0 | Catene, monete, armature, lame | da verificare (pochi MB) |
| Particle Pack | kenney.nl/assets/particle-pack | CC0 | Texture di fumo, fiamme, scintille per le particelle | da verificare (pochi MB) |

Prima di scaricare qualsiasi file:
1. Ti scrivo il nome esatto del file, la fonte, la licenza e la dimensione verificate sulla pagina.
2. Aspetto il tuo OK.
3. Dopo il download lo registro in `docs/ASSET-FATE.md`.

## Prompt per le immagini (se vuoi illustrazioni dedicate agli effetti)

Non sono necessarie: gli effetti sono disegnati dal codice. Se però vuoi texture dipinte per gli effetti più importanti, questo è lo stile da usare con lo stesso strumento delle carte:

```
Dark fantasy painted VFX texture on pure black background, [EFFETTO], centered, soft edges fading to black, no text, no frame, painterly brushwork, desaturated with [COLORE] glow, 1024x1024
```

Esempi di `[EFFETTO]`:
- `swirling green toxic smoke with bubbles` (Tossina, verde acido)
- `burning meteor trail with embers` (Velkan, arancio)
- `purple ghostly skull made of mist` (Ragnar, viola)
- `rusty metal flakes and orange corrosion stains` (Tetano, ruggine)
