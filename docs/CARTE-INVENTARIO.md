# Inventario carte — Armor & Weapons

Generato dal codice il 06/12/2026. Fonte unica: `src/game/data/cardCatalog.js` (CARD_CATALOG),
che prende ID oggetto/terreno e costi da `src/game/data/gameData.js`.
Le relazioni di lore vengono da `src/game/data/cardLibrary.js` (RELATIONS).

**Totale: 80 carte** — Cavalieri 15 · Armi 12 · Scudi 10 · Oggetti 25 · Terreni 18.

Nota: molte carte Oggetto e Terreno sono **varianti** dello stesso effetto
(stesso `itemId`/`terrainId`, nome e testo diversi). Ogni nome è una carta a sé e
ha bisogno della **sua** illustrazione, coerente con il nome.

Il nome del file illustrazione da usare è l'ID: `public/fate/cards/art/<ID>.webp` (es. `K012.webp`).

## Cavalieri — 15

| ID | Nome | Rarità | Statistiche | Testo / effetto | Legata a (lore) |
|---|---|---|---|---|---|
| K000 | Gothmog il Flagello | Comune | ATK 4 · DEF 6 · PA 2 | — | — |
| K001 | Kull il Martire | Comune | ATK 5 · DEF 5 · PA 2 | — | — |
| K002 | Vanguard Oscuro | Comune | ATK 3 · DEF 8 · PA 3 | — | — |
| K003 | Draken il Rosso | Comune | ATK 6 · DEF 4 · PA 2 | — | — |
| K004 | Tark il Difensore | Rara | ATK 4 · DEF 9 · PA 3 | — | — |
| K005 | Gorluk Spezzaossa | Rara | ATK 7 · DEF 5 · PA 2 | — | — |
| K006 | Azrael il Silente | Rara | ATK 6 · DEF 7 · PA 3 | — | I043 Sangue al Nemico, T054 Riflesso Oscuro |
| K007 | Morbus Plagamorte | Rara | ATK 5 · DEF 8 · PA 4 | — | — |
| K008 | Vornik il Brutale | Epica | ATK 8 · DEF 7 · PA 3 | — | S033 Barriera dell'Abisso, I042 Lacrima di Angelo |
| K009 | Zarak Cuponero | Epica | ATK 7 · DEF 9 · PA 3 | — | — |
| K010 | Ragnar Lugubre | Epica | ATK 9 · DEF 6 · PA 4 | — | W022 Falce Animica, W023 Martello del Crepuscolo, I040 Afferra Arma |
| K011 | Kaelen il Dannato | Epica | ATK 8 · DEF 8 · PA 3 | — | I044 Fortuna Liquida, S034 Scudo del Dannato |
| K012 | Sardeth il Re Nero | Leggendaria | ATK 10 · DEF 10 · PA 4 | — | K014 Mortharion Spettrale, W025 Mazza Devastante Reale, S035 Egida del Re Morto, I046 Sottrai |
| K013 | Velkan il Distruttore | Leggendaria | ATK 12 · DEF 7 · PA 4 | — | W026 Spadone di Sangue Antico, W024 Lama Oscura del Void |
| K014 | Mortharion Spettrale | Leggendaria | ATK 9 · DEF 12 · PA 4 | — | K012 Sardeth il Re Nero, I045 Sacrificio |

## Armi — 12

| ID | Nome | Rarità | Statistiche | Testo / effetto | Legata a (lore) |
|---|---|---|---|---|---|
| W015 | Pugnale Arrugginito | Comune | ATK +1 · CU 1 | — | — |
| W016 | Spada di Ferro Nero | Comune | ATK +2 · CU 1 | — | — |
| W017 | Mazza Chiodata | Comune | ATK +2 · CU 2 | — | — |
| W018 | Ascia del Boia | Rara | ATK +3 · CU 1 | — | — |
| W019 | Lama Sanguinaria | Rara | ATK +3 · CU 2 | — | — |
| W020 | Spadone del Tormento | Rara | ATK +4 · CU 1 | — | — |
| W021 | Flagello di Catene | Epica | ATK +4 · CU 2 | — | — |
| W022 | Falce Animica | Epica | ATK +5 · CU 1 | — | — |
| W023 | Martello del Crepuscolo | Epica | ATK +6 · CU 3 | — | — |
| W024 | Lama Oscura del Void | Leggendaria | ATK +6 · CU 2 | — | — |
| W025 | Mazza Devastante Reale | Leggendaria | ATK +7 · CU 2 | — | — |
| W026 | Spadone di Sangue Antico | Leggendaria | ATK +8 · CU 3 | — | — |

## Scudi — 10

| ID | Nome | Rarità | Statistiche | Testo / effetto | Legata a (lore) |
|---|---|---|---|---|---|
| S027 | Scudo di Legno Marcio | Comune | DEF +1 · CU 1 | — | — |
| S028 | Scudo di Ferro | Comune | DEF +2 · CU 1 | — | — |
| S029 | Baluardo di Pietra | Comune | DEF +3 · CU 2 | — | — |
| S030 | Scudo del Drago | Rara | DEF +3 · CU 1 | — | — |
| S031 | Egida Oscura | Rara | DEF +4 · CU 1 | — | — |
| S032 | Scudo Spinato | Rara | DEF +4 · CU 2 | — | — |
| S033 | Barriera dell'Abisso | Epica | DEF +5 · CU 2 | — | — |
| S034 | Scudo del Dannato | Epica | DEF +6 · CU 2 | — | — |
| S035 | Egida del Re Morto | Leggendaria | DEF +7 · CU 2 | — | — |
| S036 | Scudo Eterno | Leggendaria | DEF +8 · CU 3 | — | — |

## Oggetti (potenziamenti / trappole) — 25

| ID | Nome | Rarità | Statistiche | Testo / effetto | Legata a (lore) |
|---|---|---|---|---|---|
| I037 | Ampolla di Cura | Comune | CU 1 · effetto «ampolla» | +5 DEF | — |
| I038 | Sidro Guerriero | Comune | CU 0 · effetto «sidro» | +3 PA | — |
| I039 | Sabbia negli Occhi | Rara | CU 2 · effetto «sabbia» | Acceca nemico (2T), 1/2 ATK | — |
| I040 | Afferra Arma | Rara | CU 1 · effetto «afferra» | Togli ATK bonus nemico prec. | — |
| I041 | Veleno Berserker | Rara | CU 1 · effetto «veleno» | +1 ATK/-1 DEF (3T) | — |
| I042 | Lacrima di Angelo | Epica | CU 1 · effetto «lacrima» | +1 DEF/-1 ATK (3T) | — |
| I043 | Sangue al Nemico | Epica | CU 1 · effetto «sangue» | -5 DEF, blocca DEF nemico | — |
| I044 | Fortuna Liquida | Comune | CU 1 · effetto «fortuna» | Peschi 1 carta extra | — |
| I045 | Sacrificio | Epica | CU 0 · effetto «sacrificio» | ATK/DEF 15, PA 0, no pesca (3T) | — |
| I046 | Sottrai | Leggendaria | CU 2 · effetto «sottrai» | Distruggi carta nemico, no atk 1T | — |
| I047 | Fiala di Nebbia | Comune | CU 1 · effetto «fortuna» | Nebbia mistica: pesca 1 carta aggiuntiva | — |
| I048 | Polvere Oscura | Rara | CU 1 · effetto «veleno» | Furia tossica: +1 ATK, -1 DEF per 3 turni | — |
| I049 | Essenza della Tomba | Epica | CU 1 · effetto «lacrima» | Protezione spettrale: +1 DEF/-1 ATK (3T) | — |
| I060 | Balsamo Infernale | Comune | CU 1 · effetto «ampolla» | Cura ferite: +5 alla difesa | — |
| I061 | Nettare degli Dei | Rara | CU 0 · effetto «sidro» | Vigore divino: +3 PA questo turno | — |
| I062 | Cenere Accecante | Epica | CU 2 · effetto «sabbia» | Acceca il nemico per 2 turni, dimezza ATK | — |
| I063 | Uncino Predatore | Epica | CU 1 · effetto «afferra» | Strappa arma: rimuovi ATK bonus nemico | — |
| I064 | Tossina del Drago | Rara | CU 1 · effetto «veleno» | Rabbia draconica: +1 ATK/-1 DEF, durata 3T | — |
| I065 | Lacrime del Crepuscolo | Rara | CU 1 · effetto «lacrima» | Scudo angelico: +1 DEF, -1 ATK per 3T | — |
| I066 | Furia Sanguinaria | Leggendaria | CU 1 · effetto «sangue» | Maledizione: -5 DEF nemico, blocca guarigione | — |
| I067 | Dado del Destino | Rara | CU 1 · effetto «fortuna» | Sorte: ottieni 1 carta extra dal mazzo | — |
| I068 | Rito del Martire | Leggendaria | CU 0 · effetto «sacrificio» | Potere supremo: 15 ATK/DEF, 0 PA, no pesca (3T) | — |
| I069 | Mano Fantasma | Epica | CU 2 · effetto «sottrai» | Ruba e distruggi: elimina carta nemica, salta atk 1T | — |
| I070 | Elisir della Tempesta | Rara | CU 1 · effetto «ampolla» | Rigenerazione: ripristina 5 punti difesa | — |
| I071 | Fumo Tossico | Comune | CU 2 · effetto «sabbia» | Nube accecante: nemico a metà attacco (2T) | — |

## Terreni — 18

| ID | Nome | Rarità | Statistiche | Testo / effetto | Legata a (lore) |
|---|---|---|---|---|---|
| T050 | Terremoto | Rara | effetto «terremoto» · 3 turni | Dimezza ATK e DEF (3T) | — |
| T051 | Pioggia Divina | Comune | effetto «pioggia» · 3 turni | +2 DEF curati ogni turno (3T) | — |
| T052 | Catene Infernali | Epica | effetto «catene» · 3 turni | Annulla potenziamenti (3T) | — |
| T053 | Sonno Profondo | Rara | effetto «sonno» · 3 turni | Battaglia Lenta, -5 ATK (3T) | — |
| T054 | Riflesso Oscuro | Leggendaria | effetto «riflesso» · 3 turni | Nemico clone tuo cavaliere (3T) | — |
| T055 | Nebbia dei Morti | Comune | effetto «pioggia» · 3 turni | Bruma curativa: +2 DEF ogni turno (3T) | — |
| T056 | Frattura Tellurica | Rara | effetto «terremoto» · 3 turni | Scossa: ATK e DEF a metà per 3 turni | — |
| T057 | Ghiaccio Perenne | Epica | effetto «sonno» · 3 turni | Gelo eterno: -5 ATK, battaglia lenta (3T) | — |
| T058 | Fossa dell'Oblio | Epica | effetto «catene» · 3 turni | Oblio: annulla tutti i potenziamenti (3T) | — |
| T059 | Specchio dell'Anima | Leggendaria | effetto «riflesso» · 3 turni | Specchio: il nemico copia il tuo cavaliere (3T) | — |
| T072 | Valanga Oscura | Epica | effetto «terremoto» · 3 turni | Devastazione: dimezza ATK/DEF di tutti (3T) | — |
| T073 | Fonte Sacra | Rara | effetto «pioggia» · 3 turni | Acqua benedetta: rigenera +2 DEF a turno (3T) | — |
| T074 | Prigione di Spine | Rara | effetto «catene» · 3 turni | Spine: blocca potenziamenti per 3 turni | — |
| T075 | Torpore Glaciale | Leggendaria | effetto «sonno» · 3 turni | Ibernazione: rallenta e riduce ATK di 5 (3T) | — |
| T076 | Ombra Gemella | Epica | effetto «riflesso» · 3 turni | Doppelgänger: nemico diventa il tuo cavaliere (3T) | — |
| T077 | Sabbie Mobili | Comune | effetto «terremoto» · 3 turni | Terreno instabile: ATK e DEF ridotti del 50% (3T) | — |
| T078 | Bruma Guaritrice | Epica | effetto «pioggia» · 3 turni | Vapore sacro: +2 DEF per turno, dura 3 turni | — |
| T079 | Trappola del Ragno | Comune | effetto «catene» · 3 turni | Ragnatela: i potenziamenti sono annullati (3T) | — |

## Effetti base (gameData.js)

Ogni Oggetto/Terreno del catalogo usa uno di questi effetti del motore.

| Tipo | ID effetto | Nome base | CU | Effetto |
|---|---|---|---|---|
| Oggetto | ampolla | Ampolla di cura | 1 | +5 DEF |
| Oggetto | sidro | Sidro guerriero | 0 | +3 PA |
| Oggetto | sabbia | Sabbia negli occhi | 2 | Acceca nemico (2T), 1/2 ATK |
| Oggetto | afferra | Afferra arma | 1 | Togli ATK bonus nemico prec. |
| Oggetto | veleno | Veleno Berserker | 1 | +1 ATK/-1 DEF (3T) |
| Oggetto | lacrima | Lacrima di angelo | 1 | +1 DEF/-1 ATK (3T) |
| Oggetto | sangue | Sangue al nemico | 1 | -5 DEF, blocca DEF nemico |
| Oggetto | fortuna | Fortuna liquida | 1 | Peschi 1 carta extra |
| Oggetto | sacrificio | Sacrificio | 0 | ATK/DEF 15, PA 0, no pesca (3T) |
| Oggetto | sottrai | Sottrai | 2 | Distruggi carta nemico, no atk 1T |
| Terreno | terremoto | Terremoto | 0 | Dimezza ATK e DEF (3T) |
| Terreno | pioggia | Pioggia divina | 0 | +2 DEF curati ogni turno (3T) |
| Terreno | catene | Catene Infernali | 0 | Annulla potenziamenti (3T) |
| Terreno | sonno | Sonno | 0 | Battaglia Lenta, -5 ATK (3T) |
| Terreno | riflesso | Riflesso | 0 | Nemico clone tuo cavaliere (3T) |

Le categorie che il gioco chiama "potenziamenti" e "trappole" sono Oggetti:
- **potenziamenti** (su di sé): ampolla, sidro, veleno, lacrima, fortuna, sacrificio;
- **trappole / offensivi** (sul nemico): sabbia, afferra, sangue, sottrai (`OFFENSIVE_ITEMS` in `src/engine/rules.js`).

## Nomi "vecchi" dei mazzi casuali (solo /play e /dev-game)

I mazzi casuali di `src/engine/data/cards.js` usano nomi brevi da `gameData.js` che **non** sono carte del catalogo.
In /fate non si usano più: anche i mazzi casuali pescano dal catalogo. Non servono illustrazioni a parte.

- Cavalieri: Gothmog, Kull, Vanguard, Draken, Tark, Gorluk, Azrael, Morbus, Vornik, Zarak, Ragnar, Kaelen
- Armi: Spada Sanguinaria, Ascia del Boia, Mazza Devastante, Lama Oscura, Spadone di Ferro, Falce Animica
- Scudi: Scudo di Legno, Scudo del Drago, Egida Oscura, Scudo di Ferro, Baluardo Pietra, Scudo Spinato

## Incontri della run (IN PAUSA — non servono ora)

La modalità run di /fate è spenta (`FATE_FEATURES.runMode = false` in `src/fate/config.js`).
Se un giorno torna, servirebbero ~21 illustrazioni: 10 tipi di carta incontro
(inizio, battaglia, élite, boss, evento, prova, cibo, mercante, forgia, accampamento),
6 eventi (`src/engine/run/events.js`) e 5 prove di fortuna (`src/fate/logic/trials.js`).

---

# Cornice delle carte

Esiste **una sola cornice frontale**, uguale per tutti i tipi, più il dorso. Nessuna cornice per tipo.

| File | Uso | Dimensioni | Note |
|---|---|---|---|
| `src/assets/fronte_carta.png` | fronte di ogni carta | **1610 × 2449 px**, PNG RGBA | centro trasparente: l'illustrazione va **sotto** la cornice |
| `src/assets/dorso_carta.png` | dorso | 1610 × 2449 px, PNG RGBA | chiave e trifoglio dorati su nero |

Rapporto carta: 1610:2449 = **0,657** (circa 2:3). Angoli arrotondati: l'esterno della carta è trasparente.

Schema: `docs/img/cornice-zone.png` (riduzione 805×1225; le misure qui sotto sono sull'originale 1610×2449).

## Zone (pixel sull'originale, origine in alto a sinistra)

| Zona | x | y | Dimensioni | Cosa ci va |
|---|---|---|---|---|
| **Finestra illustrazione** (trasparenza totale) | 176 – 1436 | 247 – 2260 | 1260 × 2013 (≈ 5:8) | l'illustrazione la riempie tutta; gli ornamenti degli angoli la coprono in parte |
| **Area pulita** (nessun ornamento sopra) | 335 – 1275 | 480 – 1940 | 940 × 1460 | tutto ciò che deve vedersi per intero |
| Banda **nome** | 460 – 1150 | 285 – 420 | 690 × 135 | titolo della carta su fascia scura |
| **Soggetto** (punto focale) | 400 – 1210 | 560 – 1560 | 810 × 1000 | personaggio / oggetto principale |
| Banda **testo effetto** (Oggetti, Terreni) | 300 – 1310 | 1600 – 1880 | 1010 × 280 | 2–3 righe su fascia scura |
| Slot **ATK** (Cavalieri; Armi: bonus) | centro 560 | centro 2030 | cerchio r = 85 | numero rosso |
| Slot **DEF** (Cavalieri; Scudi: bonus) | centro 805 | centro 2030 | cerchio r = 85 | numero verde |
| Slot **PA** (Cavalieri) / **CU** (costo, equipaggiamento) | centro 1050 | centro 2030 | cerchio r = 85 | numero oro |
| Medaglione alto / basso (trifoglio) | 640 – 970 | 0 – 250 e 2200 – 2449 | — | parte della cornice, non coprire |

Regole per l'illustrazione:
- **stile (richiesta di Manuel, 06/12/2026): illustrazioni dettagliate che sembrino veri dipinti dark fantasy**
  (pittura a olio o digitale realistica, pennellate visibili, luce drammatica a chiaroscuro, atmosfera cupa e tetra,
  materiali credibili: metallo graffiato, cuoio, stoffa logora, nebbia, sangue secco). Niente cartoon, niente stile
  "icona" o vettoriale, niente look 3D plastico, niente pixel art;
- generarla **senza** cornice, testo, numeri, lettere o simboli: cornice e scritte li mette il gioco;
- formato consigliato **1280 × 2048 px (5:8)**, poi ridotta/centrata nella finestra 1260 × 2013;
- **con Gemini (solo 9:16 o 3:4) usare 9:16**: il gioco adatta l'immagine alla larghezza della finestra e taglia
  circa il 5% in alto e il 5% in basso (con 3:4 taglierebbe l'8% per lato, sui fianchi). Quindi in 9:16: niente di
  importante nel 6% più alto e più basso dell'immagine; il soggetto tra il 20% e il 70% dell'altezza;
- il soggetto deve stare nel rettangolo "Soggetto"; nelle bande nome / testo / statistiche solo sfondo scuro e poco dettagliato
  (il gioco ci stende una sfumatura scura per leggere le scritte);
- i bordi della finestra (fuori dall'area pulita) vengono coperti dagli ornamenti: niente dettagli importanti lì.

In /fate queste stesse coordinate sono in `src/fate/scene/cardLayout.js`: il gioco disegna nome, testo e numeri esattamente lì.
