# Animazioni cinematiche delle carte

Quando una carta entra in gioco sul tavolo di /fate, parte una breve sequenza che ne racconta l'effetto: la camera si muove, la luce cambia, l'effetto colpisce il bersaglio e sul bersaglio compare cosa è successo.

Oggi ci sono **4 carte prototipo**: W015, I064, K010 e K013.

Le prove sono in `docs/img/animazioni/`:
- `W015-pugnale-tetano.gif`
- `I064-tossina-drago.gif`
- `K010-ragnar-terrore.gif`
- `K013-velkan-ingresso.gif`
- `pacchetto-telefono.gif`: l'apertura del pacchetto sul telefono.

## Come funziona

Tutto il codice è in `src/fate/scene/cine/`.

| File | Cosa fa |
|---|---|
| `timing.js` | Il registro: quali carte hanno una sequenza, di che tipo (`play` = giocata dalla mano, `entrance` = ingresso del Cavaliere) e quanto dura. |
| `sequences.js` | Una funzione per carta: è la regia. Usa solo le funzioni della `api` (camera, luci, particelle, suoni, scritte). |
| `CineDirector.jsx` | Fa partire le sequenze al momento giusto, le sincronizza con il gioco e le salta con un clic. |
| `runtime.js` | Gli "inviluppi" della regia: spinta e scossa della camera, rallentatore, bagliore, aberrazione, vignetta, barre nere, lampo. |
| `gpuParticles.js` | 8192 particelle calcolate sulla scheda video (scintille, fumo, bolle, schegge, fiocchi). |
| `fxMeshes.js` | Gli oggetti speciali: il pugnale che si dissolve in ruggine, la macchia sulla carta, l'occhio del drago, l'onda d'urto, le crepe nel terreno, il sigillo, le schegge. |
| `PostFX.jsx` | La post-produzione: bagliore, aberrazione cromatica, sfocatura radiale, vignetta, lampo. È attiva **solo durante una sequenza**; il resto del tempo il tavolo si disegna come prima, senza costo in più. |
| `settings.js` | L'opzione "Animazioni rapide": tutto va al 55% della durata. |
| `src/fate/audio/cineSynth.js` | I suoni delle sequenze, generati al momento (fruscio, boato, rombo, raschio, bolle, sibilo, battito, ruggito, crescendo, frantumi). **Nessun file audio scaricato.** |

Regole che valgono per tutte le sequenze:
- **Durata**: da 1 a 2,5 s per le carte comuni, fino a 4 s per le leggendarie.
- **Salto**: un clic o tocco sul tavolo salta la sequenza. Il gioco non aspetta mai la sequenza per lo stato: l'effetto è già applicato e la sequenza lo mostra soltanto.
- **Mai luci nuove a runtime**: c'è un gruppo fisso di 4 luci, così non si ricompilano gli shader e non si hanno scatti.
- **Effetti che restano**: Tetano lascia la ruggine sulla carta colpita, Tossina le vene verdi pulsanti, finché dura l'effetto.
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

## Piano per le altre 76 carte

La maggior parte delle carte si fa **combinando i pezzi che esistono già**. Servono pochi pezzi nuovi. Le raggruppo per famiglia: ogni famiglia ha uno schema comune e un dettaglio proprio per ogni carta.

| Famiglia | Carte | Schema | Pezzi nuovi |
|---|---|---|---|
| Cure e DEF | I037, I042, I060, I061, I070, T073, S036 | Colonna di luce dorata o verde sul tuo Cavaliere, rune che salgono, "+N DEF". | Colonna di luce (shader) |
| PA ed energia | I038, I068, W022, K002, T078 | Sfere d'oro che volano nei PA del pannello, tintinnio. | — |
| Cali di ATK al nemico | I048, I062, I063, K006, T053 | Polvere o cenere che avvolge il nemico, la sua arma si incrina. | — |
| Veleni e maledizioni | I041, I043, K007, S034, W020 | Macchia e vene (come Tossina) con colori diversi: sangue, piaga, maledizione. | — |
| Blocchi | I039, I047, W021, I071, T057, T079, S030 | Catene, sabbia, nebbia o ghiaccio sugli slot o sul Cavaliere; lucchetto sugli slot bloccati. | Catene, lucchetto |
| Scudi | S027–S035 | Lo scudo si materializza davanti al Cavaliere; per Spine, Assorbe, Smorza resta un alone. | Bolla-scudo (shader) |
| Armi con effetto | W016–W026 | Come il Pugnale: l'arma cade sulla propria carta o colpisce quella nemica; il dettaglio cambia per arma. | Modelli semplici per ascia, spada, mazza |
| Furti e distruzioni | I040, I046, I069, W023, W024 | Una mano d'ombra o schegge che portano via le carte. | Mano d'ombra |
| Terreni | T050–T079 | Il terreno si stende sul tavolo come un'onda, con un effetto d'ambiente che resta finché dura: pioggia, nebbia, ghiaccio, rovi, sabbia, specchio. | Effetti d'ambiente (pioggia, neve, foglie) |
| Ingressi dei Cavalieri | K000–K014 | Ogni Cavaliere entra a modo suo: le leggendarie come Velkan, le comuni con un ingresso breve da 1,2 s. | Una piccola variante per Cavaliere |
| Speciali | I045, I065, I066, I067, I049, T054, T076, K009, K014 | Sequenze pensate a parte: il dado che rotola, lo specchio che clona, lo spettro incorporeo. | Dado 3D, specchio |

Stima: le famiglie si fanno a blocchi, circa 8–12 carte per sessione di lavoro. Prima le carte più giocate (comuni e rare), poi le leggendarie. Ogni blocco si prova nel browser come i prototipi e si salvano le GIF.

## Asset e suoni: cosa servirebbe (da approvare, niente è stato scaricato)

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
