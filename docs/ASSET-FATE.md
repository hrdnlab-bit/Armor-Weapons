# Asset per /fate (terza versione)

Stato (06/12/2026): Manuel ha dato l'OK ai download CC0 da Poly Haven, Quaternius e Kenney.
- **Poly Haven: scaricati** texture e modelli (vedi Registro download in fondo).
- **Kenney: non scaricato** — kenney.nl rifiuta i download automatici (HTTP 403). Da scaricare a mano
  (vedi sezione Audio) e mettere in `public/fate/audio/`. Oggi i suoni sono quelli sintetizzati del gioco (`src/game/data/gameAudio.js`).
- **Quaternius: non scaricato** — le pagine non hanno link diretti (download tramite servizi esterni).
  Pacchetti consigliati per l'avversario: "Knight Character", "Modular Character Outfits - Fantasy" (CC0), da scaricare a mano in `public/fate/models/`.
- Le carte usano già la **cornice e il dorso veri** (`src/assets/fronte_carta.png`, `dorso_carta.png`).
  Illustrazioni delle carte: `public/fate/cards/art/<ID>.webp`, generate con l'IA da Manuel (Downloads\Carte), convertite in WebP (q82) ed elencate in `manifest.json`. Presenti al 07/12/2026: K000–K014, W015–W026, S027–S036, I037–I049, I060 (51; K011 e K013 rifatte da Manuel e importate il 07/12, ritagliate a 768×1376). Mancano: I061–I071, tutti i Terreni. `manifest.json` → `versions` contiene l'impronta di ogni file: l'URL diventa `<ID>.webp?v=<impronta>`, così un'immagine reimportata non resta nella cache del browser. Un solo punto le risolve per ID: `src/services/cardArt.js` (tavolo 3D) e `src/components/CardArt.jsx` (pagine).

Identità: stile "tavolo da gioco al lume di candela", ma **nostro** — niente nomi,
personaggi, carte o grafiche di altri giochi.

## 1. Tavolo e ambiente (texture PBR)

| Asset | Uso | Formato / misura | Fonte CC0 candidata |
|---|---|---|---|
| Feltro / panno | piano del tavolo | JPG 2048², color+normal+roughness, tileable | ambientCG ("Fabric"), Poly Haven ("fabric") |
| Legno scuro | bordi tavolo, casse | JPG 2048², set PBR | Poly Haven ("wood_table", "dark_wood"), ambientCG ("Wood") |
| Tela / cuoio | tenda sullo sfondo | JPG 1024², tileable | ambientCG ("Fabric", "Leather") |
| Pavimento pietra/legno | pavimento | JPG 1024² | Poly Haven, ambientCG |
| HDRI interno caldo (opz.) | riflessi | HDR 1k | Poly Haven (sezione HDRIs, "indoor") |

## 2. Carte

| Asset | Uso | Formato / misura | Note |
|---|---|---|---|
| Dorso carta | tutte le carte coperte | PNG 640×896 | da disegnare (stemma A&W) |
| Cornice per tipo (×10) | battaglia, élite, boss, evento, prova, cibo, mercante, forgia, accampamento, inizio | PNG 640×896 con trasparenza | colori per tipo |
| Cornici equipaggiamento | arma, scudo, oggetto, terreno, cavaliere | PNG 640×896 | coerenti con /play |
| Carte esito prova (×4) | ottimo, successo, fallimento, disastro | PNG 640×896 | |
| Font titolo | titoli carte | TTF/WOFF2 libero (OFL) | es. Google Fonts "Cinzel", "IM Fell" |

## 3. Illustrazioni incontri (PNG/WebP 512×512)

battaglia, élite, boss, cibo, mercante, forgia, accampamento + una per ogni prova
(ponte, dadi, cervo, reliquiario, guado) e ogni evento della run (~20 in tutto).
Opzioni: illustratore, generazione con IA (crediti Abracadabrax) o icone CC0
(game-icons.net è CC BY 3.0: richiede attribuzione).

## 4. Modelli 3D (GLB, < 5 MB ciascuno)

| Asset | Uso | Fonte candidata |
|---|---|---|
| Mazziere | figura oltre il tavolo | **da definire con Manuel** (personaggio originale); base: Quaternius / Kenney (CC0) |
| Pedina | segnalino sulla mappa | Kenney "Board Game" (CC0) |
| Candele, lanterna, casse, monete | arredo | Kenney, Quaternius, Poly Haven Models (CC0) |
| Cavalieri in battaglia (opz.) | miniature sopra le carte | Quaternius "Medieval" / "Fantasy" (CC0) |

## 5. Audio (OGG, 44.1 kHz)

carte (mescola, gira, piazza), monete, colpo di spada, cavaliere abbattuto,
vittoria/sconfitta, ambiente (fuoco, vento), voce/borbottio mazziere (opz.).
Fonti CC0: Kenney ("Casino Audio", "RPG Audio", "Impact Sounds"), Freesound (solo file CC0).

## Licenze

- Poly Haven, ambientCG, Kenney, Quaternius: CC0 (uso libero, anche commerciale, attribuzione non richiesta ma gradita).
- Freesound: verificare file per file (usare solo CC0).
- game-icons.net: CC BY 3.0 → attribuzione obbligatoria.

## Link verificati da scaricare a mano (06/12/2026)

Pagine aperte e controllate una per una (esistono, titolo corretto, licenza CC0 indicata sulla pagina).
Scaricare gli zip in Download: li estrae Claude nelle cartelle indicate e li aggiunge al Registro.

### Audio → `public/fate/audio/`
| Pacchetto | URL | Cosa scaricare | Uso nel gioco | Cartella |
|---|---|---|---|---|
| Kenney — Casino Audio | https://kenney.nl/assets/casino-audio | zip (pulsante Download) | mescolare, pescare, girare e posare carte; monete | audio/kenney_casino/ |
| Kenney — RPG Audio | https://kenney.nl/assets/rpg-audio | zip | colpi di spada, armature, oggetti, passi | audio/kenney_rpg/ |
| Kenney — Impact Sounds | https://kenney.nl/assets/impact-sounds | zip | colpi pesanti, Cavaliere abbattuto, scudo | audio/kenney_impact/ |
| Kenney — Interface Sounds | https://kenney.nl/assets/interface-sounds | zip | clic e conferme dell'HUD, mossa non valida | audio/kenney_ui/ |
| OpenGameArt — Fire Crackling (AntumDeluge) | https://opengameart.org/content/fire-crackling | fire-1.ogg | NON USATO (tolto: il loop sembrava un rumore di fondo) | — |
| OpenGameArt — Fireplace Sound loop (PagDev) | https://opengameart.org/content/fireplace-sound-loop | fire.wav (lo converto in ogg) | alternativa in loop al precedente | audio/fireplace_loop.ogg |

### Interfaccia → `public/fate/ui/`
| Pacchetto | URL | Cosa scaricare | Uso | Cartella |
|---|---|---|---|---|
| Kenney — Fantasy UI Borders | https://kenney.nl/assets/fantasy-ui-borders | zip | bordi decorati per pannelli HUD, registro, fine partita | ui/kenney_fantasy_borders/ |
| Kenney — UI Pack (RPG Expansion) | https://kenney.nl/assets/ui-pack-rpg-expansion | zip | pulsanti, barre, cornici in stile pergamena/legno | ui/kenney_rpg_ui/ |

### Modelli 3D → `public/fate/models/`
| Pacchetto | URL | Cosa scaricare | Uso | Cartella |
|---|---|---|---|---|
| Quaternius — Universal Base Characters | https://quaternius.com/packs/universalbasecharacters.html | versione gratuita, formato glTF | corpo base dell'avversario | models/quaternius_base/ |
| Quaternius — Modular Character Outfits - Fantasy | https://quaternius.com/packs/modularcharacteroutfitsfantasy.html | versione gratuita, glTF | abiti/armature dell'avversario = sistema dei cosmetici (slot elmo, armatura, mantello…) | models/quaternius_outfits/ |
| Quaternius — Universal Animation Library | https://quaternius.com/packs/universalanimationlibrary.html | versione gratuita, GLB | animazioni dell'avversario (attesa, gesti, colpito, sconfitta) | models/quaternius_anim/ |
| Quaternius — Fantasy Props MegaKit | https://quaternius.com/packs/fantasypropsmegakit.html | versione gratuita, glTF | arredo extra del tavolo: libri, pozioni, monete, armi appese | models/quaternius_props/ |
| (alternativa) Quaternius — Animated Knight Pack | https://quaternius.com/packs/knightcharacter.html | FBX (niente glTF: va convertito) | cavaliere unico già armato, più semplice ma meno personalizzabile | models/quaternius_knight/ |

Nota: "Knight Character" citato prima è il pacchetto "Animated Knight Pack" (2018, solo FBX/OBJ/Blend).
Per l'avversario personalizzabile sono meglio Base Characters + Outfits + Animation Library (2025, glTF, stesso scheletro).

### Texture e luce (Poly Haven, CC0 — questi può scaricarli Claude direttamente)
| Asset | URL | Cosa scaricare | Uso | File |
|---|---|---|---|---|
| Fireplace (HDRI, Greg Zaal) | https://polyhaven.com/a/fireplace | HDR 1K | riflessi caldi da fuoco su metalli e carte | textures/fireplace_1k.hdr |
| Castle Zavelstein Cellar (HDRI, alternativa) | https://polyhaven.com/a/castle_zavelstein_cellar | HDR 1K | atmosfera da cantina di castello | textures/cellar_1k.hdr |
| Velour Velvet — mappe extra | https://polyhaven.com/a/velour_velvet | Normal (GL) + Rough, JPG 2K | rilievo del panno del tavolo | textures/felt_nor.jpg, felt_rough.jpg |
| Wood Table 001 — mappe extra | https://polyhaven.com/a/wood_table_001 | Normal (GL) + Rough, JPG 2K | venature dei bordi del tavolo | textures/wood_nor.jpg, wood_rough.jpg |
| Dark Wooden Planks — mappe extra | https://polyhaven.com/a/dark_wooden_planks | Normal (GL) + Rough, JPG 1K | pavimento | textures/floor_nor.jpg, floor_rough.jpg |
| Hessian 230 — mappe extra | https://polyhaven.com/a/hessian_230 | Normal (GL), JPG 1K | trama della tenda | textures/tent_nor.jpg |

### Font (SIL Open Font License, uso libero anche commerciale)
| Font | URL | Uso |
|---|---|---|
| Cinzel | https://fonts.google.com/specimen/Cinzel | nomi delle carte, titoli HUD |
| IM Fell English | https://fonts.google.com/specimen/IM+Fell+English | testi e registro, aspetto da libro antico |

### Non servono adesso
- Cornici per tipo, dorso, carte esito prova: la cornice e il dorso veri ci sono già; le prove fanno parte della modalità run (in pausa).
- Illustrazioni incontri: da generare con l'IA come le carte (modalità run in pausa).
- Pedina sulla mappa (Kenney "Board Game Pack", https://kenney.nl/assets/boardgame-pack): la mappa è in pausa.

## Registro download

| File (in public/fate/) | Fonte | Autore | Licenza | Data |
|---|---|---|---|---|
| textures/felt_diff.jpg (piano del tavolo, tinta scura in codice) | https://polyhaven.com/a/velour_velvet (diffuse 1k) | colormass, Rico Cilliers | CC0 | 06/12/2026 |
| textures/wood_diff.jpg (bordi del tavolo) | https://polyhaven.com/a/wood_table_001 (diffuse 1k) | Dimitrios Savva, Rico Cilliers | CC0 | 06/12/2026 |
| textures/tent_diff.jpg (tenda) | https://polyhaven.com/a/hessian_230 (diffuse 1k) | colormass, Rico Cilliers | CC0 | 06/12/2026 |
| textures/floor_diff.jpg (pavimento) | https://polyhaven.com/a/dark_wooden_planks (diffuse 1k) | Amal Kumar | CC0 | 06/12/2026 |
| models/brass_candleholders/ (candelabri, glTF 1k) | https://polyhaven.com/a/brass_candleholders | Poly Haven | CC0 | 06/12/2026 |
| models/wooden_lantern_01/ (lanterna, glTF 1k) | https://polyhaven.com/a/wooden_lantern_01 | Poly Haven | CC0 | 06/12/2026 |
| models/brass_goblets/ (calici, glTF 1k) | https://polyhaven.com/a/brass_goblets | Poly Haven | CC0 | 06/12/2026 |
| models/treasure_chest/ (forziere, glTF 1k) | https://polyhaven.com/a/treasure_chest | Poly Haven | CC0 | 06/12/2026 |
| models/wine_barrel_01/ (botte, glTF 1k) | https://polyhaven.com/a/wine_barrel_01 | Poly Haven | CC0 | 06/12/2026 |
| textures/fireplace_1k.hdr (riflessi caldi, solo luce ambientale) | https://polyhaven.com/a/fireplace (HDR 1k) | Greg Zaal | CC0 | 06/12/2026 |
| textures/felt_nor.jpg, felt_rough.jpg | https://polyhaven.com/a/velour_velvet (Normal GL + Rough, 2k) | colormass, Rico Cilliers | CC0 | 06/12/2026 |
| textures/wood_nor.jpg, wood_rough.jpg | https://polyhaven.com/a/wood_table_001 (Normal GL + Rough, 2k) | Dimitrios Savva, Rico Cilliers | CC0 | 06/12/2026 |
| textures/floor_nor.jpg, floor_rough.jpg | https://polyhaven.com/a/dark_wooden_planks (Normal GL + Rough, 2k) | Amal Kumar | CC0 | 06/12/2026 |
| textures/tent_nor.jpg, tent_rough.jpg | https://polyhaven.com/a/hessian_230 (Normal GL + Rough, 2k) | colormass, Rico Cilliers | CC0 | 06/12/2026 |

Totale circa 50 MB. Il codice usa ogni file solo se c'è: togliendolo torna il segnaposto procedurale.
| audio/cards/card-slide-1..8, card-place-1..4, card-shove-1..4, card-shuffle (distribuire, posare, scartare, mescolare) | https://kenney.nl/assets/casino-audio | Kenney | CC0 | 06/12/2026 |
| audio/combat/impactPlate_*, impactMetal_*, impactWood_light_*, impactMining_*, impactSoft_medium_*, impactBell_heavy_* (colpi, caduta, cambio turno, rifiuto, sconfitta) | https://kenney.nl/assets/impact-sounds | Kenney | CC0 | 06/12/2026 |
| audio/combat/drawKnife1-3, handleSmallLeather(2), cloth1-4, handleCoins(2) (uso di armi/oggetti/terreni, monete) | https://kenney.nl/assets/rpg-audio | Kenney | CC0 | 06/12/2026 |
| audio/ui/click_001-005, toggle_001-002 (HUD) | https://kenney.nl/assets/interface-sounds | Kenney | CC0 | 06/12/2026 |
| audio/music/old_tower_inn_loop.ogg (musica di sottofondo del gioco /fate; dal file Loop_The_Old_Tower_Inn.wav convertito in OGG Vorbis, con 40 ms di dissolvenza incrociata alla giunzione del loop) | https://opengameart.org/content/medieval-the-old-tower-inn | RandomMind | CC0 (verificata sulla pagina) | 08/12/2026 |
| ui/border-panel.png, border-button.png, divider.png (cornici HUD, oro antico spento: desaturate e scurite) | https://kenney.nl/assets/fantasy-ui-borders | Kenney | CC0 | 06/12/2026 |
| ui/cursor-hand.png, cursor-sword.png, cursor-no.png (mano, spada, mano con X) | https://kenney.nl/assets/ui-pack-rpg-expansion | Kenney | CC0 | 06/12/2026 |
| models/opponent/base_male.gltf+.bin (solo testa e collo) | https://quaternius.com/packs/universalbasecharacters.html | Quaternius | CC0 | 06/12/2026 |
| models/opponent/ranger.gltf+.bin + texture JPG 1024 (vestiti dell'avversario) | https://quaternius.com/packs/modularcharacteroutfitsfantasy.html | Quaternius | CC0 | 06/12/2026 |
| models/opponent/anims.glb (Sitting_Idle_Loop, Sitting_Talking_Loop, Sitting_Enter, Hit_Chest) | https://quaternius.com/packs/universalanimationlibrary.html | Quaternius | CC0 | 06/12/2026 |
| models/props/ Candle_2, CandleStick, Chalice, Coin_Pile_2, Book_Stack_1, Scroll_1, Pouch_Large, Chair_1 + texture T_Trim_*/T_Page_Noise (JPG 1024) | https://quaternius.com/packs/fantasypropsmegakit.html | Quaternius | CC0 | 06/12/2026 |
| textures/table_mat.jpg (panno ricamato su tutto il piano del tavolo) | generata con AI da Manuel (tavolo_panno.jpeg, prompt in docs/PROMPT-TEXTURE-TAVOLO.md); ritoccata: tolti buchi e macchie, schiarite attenuate, ingrandita 2× | Manuel | del progetto | 06/12/2026 |
| textures/table_detail_nor.jpg (grana del tessuto, rilievo ripetuto) | ricavata dalla grana fine di tavolo_tessuto_seamless.jpeg (generata con AI da Manuel) | Manuel | del progetto | 06/12/2026 |
| Font Cinzel, IM Fell English (pacchetti npm @fontsource, non in public/) | https://fontsource.org | Natanael Gama; Igino Marini | OFL 1.1 | 06/12/2026 |

Nota: il loop del fuoco (OpenGameArt "Fire Crackling") è stato tolto il 06/12/2026, file eliminato: in /fate nessun suono va in loop.
Nota: models/brass_candleholders e models/brass_goblets non sono più usati in scena (sostituiti dai props Quaternius in scala reale); si possono eliminare.

**Forziere iniziale (08/12/2026):** l'animazione usa il modello già presente `models/treasure_chest/` (Poly Haven, CC0) col coperchio aperto sulla cerniera. I due suoni sono campioni Kenney già presenti, rielaborati nel mixer: apertura = `impactMetal_light_002/004` (serratura) + `impactWood_light_001/003` rallentati (cigolio pesante del legno); contenuto = `impactBell_heavy_000` alzato di quasi un'ottava a volume basso (rintocco cristallino).


**Emblemi dei tipi di carta (08/12/2026):** `public/emblems/` (knight, weapon, shield, item, terrain). Immagini generate da Manuel (originali in `Downloads/Carte/Simboli/`); scontornate e ridotte con `docs/assets-src/emblemi/make_emblems.py`: medaglione 512 e 256 px (WebP, PNG 512) e versione piccola `-sm` (solo disco centrale, contrasto alzato) per 18–32 px. Si usano col componente `src/components/TypeEmblem.jsx`.

**Suoni e texture Kenney per le animazioni delle carte (11/12/2026).** Manuel ha approvato il download l'11/12/2026. I file sono scaricati dal sito ufficiale kenney.nl, dove il pulsante Download dà un link firmato. Licenza CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/); il `License.txt` di ogni zip lo conferma. Nel progetto ho messo solo i file usati.

| File nel progetto | Fonte | Autore | Licenza | Zip originale | Data |
|---|---|---|---|---|---|
| `audio/combat/` impactGlass_heavy_000–004, impactGlass_medium_000–004, impactMetal_medium_000–004, impactWood_heavy_000–004, impactWood_medium_000–004, impactPunch_heavy_000–004, impactSoft_heavy_000–004, impactTin_medium_000–004, impactBell_heavy_002–004 (OGG) | https://kenney.nl/assets/impact-sounds | Kenney | CC0 | impact-sounds.zip, 782 KB | 11/12/2026 |
| `audio/combat/` chop, knifeSlice, knifeSlice2, metalLatch, metalClick, creak1–3, bookFlip1–3, bookPlace1–3, dropLeather, beltHandle1–2, metalPot1–3 (OGG) | https://kenney.nl/assets/rpg-audio | Kenney | CC0 | rpg-audio.zip, 942 KB | 11/12/2026 |
| `textures/fx/kenney-particles.webp` (atlante 1024², 8×8 celle da 128 px, 62 forme in scala di grigi: fumo, scintille, fiamme, magia, cerchi, luci, bruciature, fendenti, vortici, scie, stelle, simboli, terra, bagliore, graffio) + `kenney-particles.json` (nomi delle celle) | https://kenney.nl/assets/particle-pack | Kenney | CC0 | particle-pack.zip, 14,3 MB (nel progetto 45 KB) | 11/12/2026 |

## Sfondi delle pagine (`public/backgrounds/`)

Classifica, Collezione, Deck Builder e Negozio: 4 immagini 16:9 fornite da Manuel (1376×768), ingrandite 4× con
Real-ESRGAN (`realesrgan-x4plus`) e schiarite nelle ombre. Versioni: 2560 e 1920 per PC, ritaglio centrale 1170×2532
per telefono. Le mostra `src/components/layout/PageBackdrop.jsx` (opacità in `.aw-backdrop img.on`, `src/index.css`).

## Forzieri e bustina singola (12/12/2026)

- **Forzieri standard e premium**: modelli originali costruiti nel codice (`src/components/pack/chestModel.js`), nessun
  file di terzi. Particelle: atlante Kenney già presente. Suoni: campioni Kenney già presenti più sintesi.
- **Forma della bustina** (`public/fate/models/busta/busta.bin`): "Trading Card Pack" di Mhew2 Creations (goonmize1),
  https://sketchfab.com/3d-models/trading-card-pack-26d1a87e47814d0ea3a710d169e3a671, licenza **CC BY 4.0: attribuzione
  obbligatoria**, presente nella pagina `/crediti`. Scaricata da Manuel. Modifiche: usata solo la geometria, convertita in
  un file binario leggero. Le texture originali NON sono nel progetto e non vanno aggiunte: contengono un marchio di terzi.
- **Grafica della bustina** (`fronte.webp`, `fronte-480.webp`, `retro.webp`): immagini di Manuel, ingrandite e ritagliate.
- **Fronti delle buste da 5 carte** (`std-*`, `prm-*` nella stessa cartella, 1400 px e `-480`): 11 immagini di Manuel
  (768×1376), ingrandite 4× con Real-ESRGAN (`realesrgan-x4plus`) e ritagliate come `fronte.webp`. Il retro è uno solo.
- **`std-mix`**: montaggio fatto con la cornice di `fronte.webp` e l'illustrazione della carta K000 (busta mista standard
  dei pacchetti regalo in Lobby).
- **`forziere-comune.webp`, `forziere-leggendario.webp`**: immagini dei due modelli di `chestModel.js`, per il Negozio.
- **Logo** (`public/home/v2/logo-*`): immagini di Manuel, scontornate.
- **Suono di apertura del forziere** (`public/fate/audio/combat/openChest.wav`): "open chest SFX" di Oiboo,
  https://opengameart.org/content/open-chest-sfx, licenza **CC0 1.0**. Scaricato il 12/12/2026 con l'ok di Manuel.
  Modifiche: mono, accorciato a 1,6 s, alti attenuati, volume alzato.
- **Suoni di bustina e carte** (`public/fate/audio/pack/`, WAV mono), tutti **CC0 1.0**, 12/12/2026. Tutti tagliati,
  con alti attenuati e volume regolato.
  - `foilRip`, `foilGrab1`, `foilGrab2`: "Chips Bag Sounds" di JumboSizedFish, https://opengameart.org/content/chips-bag-sounds
  - `foilCrinkle`: MrFossy, https://freesound.org/people/MrFossy/sounds/590221/ (scaricato da Manuel)
  - `magicWhoosh`: Qvantor, https://freesound.org/people/Qvantor/sounds/877981/ (scaricato da Manuel)
  - `sparkleBurst`: Qvantor, https://freesound.org/people/Qvantor/sounds/880771/ (scaricato da Manuel)
