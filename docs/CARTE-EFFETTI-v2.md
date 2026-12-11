# Effetti delle carte – proposta v2

**Stato: proposta da approvare. Nel gioco non è ancora cambiato niente.** Quando la approvi, la implemento nel motore (`src/engine`), sulle carte, nel registro della partita e nelle animazioni.

## Cosa non va oggi

- **Le 80 carte hanno solo 15 effetti diversi.**
  - I 25 Oggetti usano 10 effetti. Per esempio Polvere Oscura, Tossina del Drago e Veleno Berserker fanno la stessa cosa: +1 ATK e −1 DEF per 3 turni.
  - I 18 Terreni usano 5 effetti. Per esempio Terremoto, Frattura Tellurica, Valanga Oscura e Sabbie Mobili dimezzano tutti ATK e DEF.
  - Armi e Scudi danno solo un numero. I Cavalieri non hanno nessuna abilità.
- **Le rarità non contano.** Lo stesso effetto può essere comune in una carta ed epico in un'altra: Fiala di Nebbia è comune, Dado del Destino è raro, ma fanno la stessa cosa.
- **I PA finiscono troppo presto.** Un Cavaliere ha 2–4 PA per tutta la vita e non li ricarica (regola del 06/12). Le carte costano 1–3. Nelle simulazioni (in fondo) il **32% dei turni** passa senza poter giocare niente.

## Principi della proposta

1. **Effetti unici e coerenti col nome.** Ogni carta ha il suo effetto. Le carte dello stesso tema (per esempio i veleni) si distinguono per meccanica, non solo per i numeri.
2. **Potenza crescente con la rarità.**
   - Comuni: effetti semplici e immediati.
   - Rare: un piccolo vantaggio tattico.
   - Epiche: cambiano lo scontro.
   - Leggendarie: effetti unici e memorabili, ma con un prezzo.
3. **Valore di riferimento.** 1 ATK ≈ 1 DEF ≈ 1 danno; 1 PA ≈ 1,5 punti. Un effetto di 2 turni vale circa il doppio dello stesso effetto per un solo colpo.
4. **Carte che danno PA** (tua scelta: niente riserva una tantum).
   - Le definitive sono **4 carte PA**:

     | Carta | Effetto | Costo |
     |---|---|---|
     | Sidro Guerriero | +2 PA | 0 |
     | Nettare degli Dei | +2 PA, +1 DEF | 1 |
     | Rito del Martire | −4 DEF, +3 PA | 0 |
     | Bruma Guaritrice (terreno) | +1 PA a tutti, a ogni turno | — |

   - Si aggiungono **5 carte che fanno risparmiare PA**: Vanguard Oscuro, Tark il Difensore, Kaelen il Dannato, Spada di Ferro Nero e Falce Animica.
   - Inoltre Scudo di Legno Marcio scende a costo 0.
   - **Niente cicli infiniti**: il tetto resta 5 PA, ogni carta si consuma, la Bruma dura 3 turni e il Rito costa DEF.
5. **Ogni effetto si vede.** Ogni carta ha un'animazione propria e una riga chiara nel registro, per esempio "Tossina del Drago: Ragnar perde 2 DEF (2 turni rimasti)". Le icone dei buff e delle maledizioni sui Cavalieri mostrano anche i turni che restano.

**Limiti che non cambiano**: ATK e DEF al massimo 15, PA al massimo 5, 3 slot. I terreni durano 3 turni del loro proprietario.

**Parole che compaiono sulle carte:**
- **Maledizione**: effetto negativo che dura nel tempo (veleni, accecamenti, Sangue, Piaga).
- **Rifornire**: riempire gli slot vuoti a inizio turno.

---

## Cavalieri (15): statistiche invariate, più un tratto

| ID | Carta | Rarità | ATK/DEF/PA | Effetto attuale | Nuovo effetto (testo sulla carta) | Perché / bilanciamento | Animazione in gioco |
|---|---|---|---|---|---|---|---|
| K000 | Gothmog il Flagello | Comune | 4/6/2 | — | **Flagello**: ogni suo colpo a segno toglie anche 1 PA al Cavaliere nemico. | Comune lento. Il colpo indebolisce la "benzina" del nemico. | Catena rossa che strappa una gemma PA dalla targa nemica |
| K001 | Kull il Martire | Comune | 5/5/2 | — | **Martirio**: quando cade, il Cavaliere nemico perde 2 DEF. | Rende la sua morte utile. Vale poco, ma sempre. | Colonna di luce sacra che si abbatte sul nemico |
| K002 | Vanguard Oscuro | Comune | 3/8/3 | — | **Disciplina**: +1 PA all'inizio di ogni tuo turno (max 5). | Carta PA. Ha ATK 3, il più basso del gioco, quindi è un muro che alimenta l'equipaggiamento. | Gemma PA che si riaccende con un riverbero blu |
| K003 | Draken il Rosso | Comune | 6/4/2 | — | **Furia**: +1 ATK ogni volta che sopravvive a un colpo (max +3). | Fragile ma punisce chi non lo finisce subito. | Fiamme rosse che crescono attorno alla carta |
| K004 | Tark il Difensore | Rara | 4/9/3 | — | **Muro**: il primo scudo che equipaggia in ogni turno costa 1 PA in meno. | Risparmio di PA, legato agli scudi come il suo nome. | Lampo d'acciaio sullo scudo mentre la gemma PA non si spegne |
| K005 | Gorluk Spezzaossa | Rara | 7/5/2 | — | **Spezzaossa**: il Cavaliere che colpisce non può usare Scudi nel suo turno successivo. | Prepara il colpo successivo senza danno extra. | Crepa d'osso e icona "scudo spezzato" sul nemico |
| K006 | Azrael il Silente | Rara | 6/7/3 | — | **Silente**: immune ad accecamento e cali di ATK causati dagli Oggetti nemici. | Contro-carta per Sabbia, Polvere, Cenere e Uncino. | Gli effetti nemici si dissolvono in fumo grigio prima di toccarlo |
| K007 | Morbus Plagamorte | Rara | 5/8/4 | — | **Piaga**: all'inizio di ogni turno nemico, il Cavaliere nemico perde 1 DEF. | Danno lento e costante. Bilanciato dall'ATK basso. | Miasma verde che sale dalla carta nemica, "−1" verde |
| K008 | Vornik il Brutale | Epica | 8/7/3 | — | **Colpo di grazia**: +2 danni se il nemico ha meno DEF del suo ATK. | Chiude gli scontri. Non aiuta contro i muri. | Rallentamento di 0,2 s e impatto doppio sul colpo finale |
| K009 | Zarak Cuponero | Epica | 7/9/3 | — | **Ombra**: la prima volta che scenderebbe a 0 DEF, resta a 1. | Una seconda vita "corta". Si vede subito. | La carta si sfalda in ombra e si ricompone |
| K010 | Ragnar Lugubre | Epica | 9/6/4 | — | **Terrore**: quando entra in campo, il Cavaliere nemico ha −2 ATK per 2 turni. | Bilancia la sua DEF bassa nei primi turni. | Ruggito: schermo che vibra e teschio viola sul nemico |
| K011 | Kaelen il Dannato | Epica | 8/8/3 | — | **Patto**: quando non ha PA, può pagare 1 PA con 2 DEF. | Risparmio di PA a prezzo di sangue. Mai più fermi del tutto, ma rischioso. | Rune rosse che bruciano la DEF e diventano una gemma PA |
| K012 | Sardeth il Re Nero | Leggendaria | 10/10/4 | — | **Corona**: ogni Arma che equipaggia gli dà +1 ATK in più. | Il re delle armi. Forte ma prevedibile: lo fermano Afferra e Catene. | Corona d'oro che brilla sopra la carta a ogni arma |
| K013 | Velkan il Distruttore | Leggendaria | 12/7/4 | — | **Devastazione**: il suo primo attacco distrugge anche una carta a caso negli slot nemici. | Una volta sola: devastante ma non ripetibile. | Onda d'urto che fa esplodere una carta nemica in schegge |
| K014 | Mortharion Spettrale | Leggendaria | 9/12/4 | — | **Incorporeo**: il primo colpo che subisce in ogni turno nemico è ridotto di 3. | Il muro definitivo. Lo battono Furia Sanguinaria e i danni nel tempo. | La lama gli passa attraverso: la carta diventa semitrasparente per un istante |

## Armi (12): bonus ATK invariato, più un effetto

| ID | Carta | Rarità | Bonus / costo PA | Effetto attuale | Nuovo effetto | Perché / bilanciamento | Animazione |
|---|---|---|---|---|---|---|---|
| W015 | Pugnale Arrugginito | Comune | +1 / 1 | +1 ATK | **Tetano**: il nemico perde 1 DEF all'inizio dei suoi prossimi 2 turni. | Il più debole, ma lascia un segno (2 danni nel tempo). | Lama arrugginita, macchie marroni sulla carta nemica |
| W016 | Spada di Ferro Nero | Comune | +2 / 1 | +2 ATK | **Prima lama**: costa 0 PA se il Cavaliere non ha ancora Armi. | Risparmio di PA: l'arma d'apertura. | Lama nera che si sguaina con riflesso freddo |
| W017 | Mazza Chiodata | Comune | +2 / 2 | +2 ATK | **Chiodi**: il prossimo Scudo del nemico dà 2 DEF in meno. | Costa 2 come oggi, ma ora ha un motivo. | Chiodi che si piantano in un'icona di scudo |
| W018 | Ascia del Boia | Rara | +3 / 1 | +3 ATK | **Esecuzione**: in questo turno +3 ATK contro un nemico con 4 DEF o meno. | Finisce i Cavalieri feriti. | Ascia che cala dall'alto, ombra del boia |
| W019 | Lama Sanguinaria | Rara | +3 / 2 | +3 ATK | **Sete**: il tuo prossimo colpo a segno in questo turno ti cura di 2 DEF. | Furto di vita. Premia chi attacca subito. | Scia di sangue che torna dal nemico al tuo Cavaliere |
| W020 | Spadone del Tormento | Rara | +4 / 1 | +4 ATK | **Peso**: il tuo Cavaliere perde 1 DEF. | Molto efficiente, ma con un prezzo. | Il Cavaliere si piega sotto il peso, "−1 DEF" |
| W021 | Flagello di Catene | Epica | +4 / 2 | +4 ATK | **Avvinghia**: il nemico non può Rifornire nel suo prossimo turno. | Lo lascia a mani vuote per un turno. | Catene che avvolgono il mazzo nemico |
| W022 | Falce Animica | Epica | +5 / 1 | +5 ATK | **Mietitura**: se uccidi un Cavaliere in questo turno, +2 PA. | Risparmio di PA per chi chiude gli scontri. | Anima che vola dalla vittima alla gemma PA |
| W023 | Martello del Crepuscolo | Epica | +6 / 3 | +6 ATK | **Sfonda**: toglie al nemico fino a 3 DEF guadagnata con gli Scudi. | Costoso ma apre le difese. | Impatto con polvere di pietra, scudo che si incrina |
| W024 | Lama Oscura del Void | Leggendaria | +6 / 2 | +6 ATK | **Vuoto**: annulla il terreno attivo. | Unica risposta diretta ai terreni. | Squarcio viola che risucchia la carta terreno |
| W025 | Mazza Devastante Reale | Leggendaria | +7 / 2 | +7 ATK | **Stordimento**: il Cavaliere nemico perde 2 PA. | Colpisce la risorsa più scarsa. | Onda dorata, stelle attorno al Cavaliere nemico |
| W026 | Spadone di Sangue Antico | Leggendaria | +8 / 3 | +8 ATK | **Sangue antico**: +1 ATK per ogni tuo Cavaliere già caduto (max +3). | Tiene vive le rimonte. | Rune che si accendono una per ogni Cavaliere caduto |

## Scudi (10): bonus DEF invariato, più un effetto

| ID | Carta | Rarità | Bonus / costo PA | Effetto attuale | Nuovo effetto | Perché / bilanciamento | Animazione |
|---|---|---|---|---|---|---|---|
| S027 | Scudo di Legno Marcio | Comune | +1 / **0** | +1 DEF (costo 1) | **Di fortuna**: costa 0 PA. | Risparmio di PA. Debole, ma sempre giocabile. | Assi di legno che scricchiolano |
| S028 | Scudo di Ferro | Comune | +2 / 1 | +2 DEF | **Saldo**: il prossimo colpo che subisci è ridotto di 1. | Semplice e affidabile. | Rintocco metallico, icona scudo sul Cavaliere |
| S029 | Baluardo di Pietra | Comune | +3 / 2 | +3 DEF | **Trincea**: +1 DEF in più se in questo turno non hai attaccato. | Premia il gioco difensivo. | Blocchi di pietra che salgono dal tavolo |
| S030 | Scudo del Drago | Rara | +3 / 1 | +3 DEF | **Scaglie**: annulla il prossimo Oggetto che il nemico gioca contro di te. | Contro-carta per Sabbia, Sangue e Sottrai. | Scaglie che brillano e respingono il proiettile |
| S031 | Egida Oscura | Rara | +4 / 1 | +4 DEF | **Smorza**: per 2 turni nessun colpo può toglierti più di 6 DEF. | Protegge dai Cavalieri leggendari. | Velo d'ombra che assorbe il colpo |
| S032 | Scudo Spinato | Rara | +4 / 2 | +4 DEF | **Spine**: per 2 turni chi ti attacca subisce 2 danni. | Fa pagare ogni attacco. | Spine che scattano fuori, schizzo rosso sull'attaccante |
| S033 | Barriera dell'Abisso | Epica | +5 / 2 | +5 DEF | **Assorbe**: il prossimo colpo che subisci è dimezzato. | Riduzione grande ma una volta sola. | Portale scuro che inghiotte metà del colpo |
| S034 | Scudo del Dannato | Epica | +6 / 2 | +6 DEF | **Maledetto**: il tuo Cavaliere perde 1 ATK. | Molto efficiente, con un prezzo (lo specchio dello Spadone). | Teschio che si imprime sullo scudo |
| S035 | Egida del Re Morto | Leggendaria | +7 / 2 | +7 DEF | **Eredità**: se il Cavaliere cade, il prossimo entra con +3 DEF. | Vale anche dopo la morte. | Corona spettrale che passa al Cavaliere successivo |
| S036 | Scudo Eterno | Leggendaria | +8 / 3 | +8 DEF | **Purezza**: rimuove tutte le maledizioni dal tuo Cavaliere. | Il più grande, e pulisce veleni e accecamenti. | Luce bianca che brucia le icone delle maledizioni |

## Oggetti (25): un effetto diverso per ognuno

| ID | Carta | Rarità | Costo PA | Effetto attuale | Nuovo effetto | Perché / bilanciamento | Animazione |
|---|---|---|---|---|---|---|---|
| I037 | Ampolla di Cura | Comune | 1 | +5 DEF | **+4 DEF.** | La cura base. Scende di 1 perché ora ci sono cure diverse. | Liquido rosso che sale nella barra della DEF |
| I038 | Sidro Guerriero | Comune | 0 | +3 PA | **+2 PA.** | Carta PA definitiva. +3 gratis era troppo forte per una comune. | Boccale che si svuota, due gemme PA che si accendono |
| I039 | Sabbia negli Occhi | Rara | 1 | Acceca 2T, ½ ATK | **Il nemico non può attaccare nel suo prossimo turno.** | Prima faceva due cose. Ora solo "salta l'attacco". | Sabbia gettata in faccia, icona occhio barrato |
| I040 | Afferra Arma | Rara | 1 | Togli ATK bonus del turno prima | **Togli al nemico l'ATK guadagnato con le Armi nel suo ultimo turno.** | Effetto già unico: resta. | Mano che strappa l'arma dalla carta nemica |
| I041 | Veleno Berserker | Rara | 1 | +1 ATK/−1 DEF 3T | **+3 ATK e −2 DEF; dopo 2 turni l'ATK extra svanisce.** | La "furia" vera, con un prezzo. | Vene verdi pulsanti sul Cavaliere |
| I042 | Lacrima di Angelo | Epica | 1 | +1 DEF/−1 ATK 3T | **Riporta la DEF del tuo Cavaliere al valore base.** | Cura completa. Molto forte da ferito, inutile da sano. | Lacrima di luce che cade e illumina la carta |
| I043 | Sangue al Nemico | Epica | 1 | −5 DEF, blocca la DEF | **−4 DEF al nemico; per 2 turni non può aumentare la DEF.** | Resta il "blocco cure", appena ridotto. | Sangue che cola, icona "cura bloccata" |
| I044 | Fortuna Liquida | Comune | 1 | Pesca 1 | **Peschi 1 carta.** | La pesca base. | Liquido dorato, una carta che vola in mano |
| I045 | Sacrificio | Epica | 0 | ATK/DEF 15, PA 0, niente pesca 3T | **ATK e DEF a 15, PA a 0, niente pesca per 3 turni, distruggi le altre carte nei tuoi slot.** | Effetto unico, resta. | Il Cavaliere brucia di fuoco nero |
| I046 | Sottrai | Leggendaria | 2 | Distruggi 1 carta nemica, non attacchi | **Distruggi tutte le carte negli slot nemici; in questo turno non puoi attaccare.** | La versione leggendaria. Mano Fantasma ora fa altro. | Mano d'ombra che spazza via gli slot nemici |
| I047 | Fiala di Nebbia | Comune | 1 | Pesca 1 | **Il prossimo attacco nemico ha il 50% di probabilità di mancare.** | Nuova difesa a sorte. | Nebbia sul campo: se l'attacco manca, la lama fende il vuoto e compare "Mancato!" |
| I048 | Polvere Oscura | Rara | 1 | +1 ATK/−1 DEF 3T | **Il Cavaliere nemico ha −3 ATK per 2 turni.** | Indebolisce il nemico invece di potenziare te. | Polvere nera che avvolge la carta nemica |
| I049 | Essenza della Tomba | Epica | 1 | +1 DEF/−1 ATK 3T | **Se il tuo Cavaliere cade nel prossimo turno nemico, torna in piedi con 3 DEF (una volta).** | Una scommessa sulla sopravvivenza. | La carta si rialza dalla tomba con fumo verde |
| I060 | Balsamo Infernale | Comune | 0 | +5 DEF | **+2 DEF ora e +1 DEF all'inizio dei tuoi prossimi 2 turni.** | Cura lenta: 4 in tutto, gratis ma distribuita. | Unguento rosso che sfrigola, "+1" a ogni turno |
| I061 | Nettare degli Dei | Rara | 1 | +3 PA | **+2 PA e +1 DEF.** | Carta PA definitiva: guadagno netto +1 PA e +1 DEF. | Calice dorato, luce divina sulle gemme PA |
| I062 | Cenere Accecante | Epica | 2 | Acceca 2T, ½ ATK | **Dimezza l'ATK del nemico per 2 turni.** | Il vecchio "metà ATK", ora su una sola carta. | Cenere grigia, ATK nemico che si spegne a metà |
| I063 | Uncino Predatore | Epica | 1 | Togli ATK bonus | **Ruba 2 ATK al nemico e dalli al tuo Cavaliere.** | Sottrazione e guadagno insieme. | Uncino che trascina una scia rossa verso di te |
| I064 | Tossina del Drago | Rara | 1 | +1 ATK/−1 DEF 3T | **Il nemico perde 2 DEF all'inizio di ognuno dei suoi prossimi 3 turni.** | Il veleno vero: 6 danni nel tempo. | Bolle verdi acide, "−2" a ogni turno nemico |
| I065 | Lacrime del Crepuscolo | Rara | 1 | +1 DEF/−1 ATK 3T | **Scambia l'ATK e la DEF del tuo Cavaliere.** | Trasforma un muro in un assassino, o il contrario. | I due numeri che si scambiano con un vortice viola |
| I066 | Furia Sanguinaria | Leggendaria | 1 | −5 DEF, blocca le cure | **In questo turno puoi attaccare due volte.** | L'effetto più aggressivo del gioco. | Aura rossa, il Cavaliere colpisce due volte |
| I067 | Dado del Destino | Rara | 0 | Pesca 1 | **Tira un dado: 1 = −2 DEF · 2–3 = peschi 1 carta · 4–5 = +2 ATK · 6 = +2 PA.** | Divertente e rischioso, in media positivo. | Dado d'osso che rotola sul tavolo e mostra la faccia |
| I068 | Rito del Martire | Leggendaria | 0 | ATK/DEF 15, PA 0 | **Perdi 4 DEF (minimo 1) e ottieni +3 PA.** | Carta PA definitiva: l'unica che dà 3 PA, pagata col sangue. | Cerchio di rune sul tavolo, la DEF si trasforma in PA |
| I069 | Mano Fantasma | Epica | 1 | Distruggi 1 carta nemica | **Prendi una carta a caso dagli slot nemici e mettila in un tuo slot vuoto.** | Furto, non distruzione: diverso da Sottrai. | Mano spettrale che porta la carta dal lato nemico al tuo |
| I070 | Elisir della Tempesta | Rara | 1 | +5 DEF | **+3 DEF e il Cavaliere nemico perde 1 PA.** | Cura più disturbo. | Fulmine azzurro che salta sul nemico |
| I071 | Fumo Tossico | Comune | 1 | Acceca 2T, ½ ATK | **Il prossimo Rifornimento del nemico riempie al massimo 1 slot.** | Disturbo leggero da comune. | Fumo verde sul mazzo nemico |

## Terreni (18): durano 3 turni di chi li gioca

| ID | Carta | Rarità | Effetto attuale | Nuovo effetto | Perché / bilanciamento | Animazione |
|---|---|---|---|---|---|---|
| T050 | Terremoto | Rara | ATK e DEF a metà, danni ×2 | **ATK e DEF dimezzati, danni raddoppiati.** | Il terremoto originale resta. | Scossa della telecamera, crepe sul tavolo (già c'è) |
| T051 | Pioggia Divina | Comune | +2 DEF a tutti ogni turno | **+2 DEF a entrambi i Cavalieri a ogni turno.** | Resta. | Pioggia di luce sul tavolo |
| T052 | Catene Infernali | Epica | Annulla i potenziamenti | **ATK, DEF e PA non possono superare i valori base.** | Resta. | Catene che si stringono su entrambe le carte |
| T053 | Sonno Profondo | Rara | −5 ATK | **−4 ATK a entrambi i Cavalieri.** | −5 era troppo con molti Cavalieri ad ATK 4–6. | Luce blu, scaglie di sonno |
| T054 | Riflesso Oscuro | Leggendaria | Il nemico diventa un clone | **Il Cavaliere nemico diventa un clone del tuo.** | Resta. | Specchio che si incrina (già c'è) |
| T055 | Nebbia dei Morti | Comune | +2 DEF ogni turno | **Ogni attacco ha il 25% di probabilità di mancare.** | La nebbia nasconde. Regola della Palude in campagna: va aggiornato il consiglio. | Nebbia bassa sul tavolo, "Mancato!" sugli attacchi falliti |
| T056 | Frattura Tellurica | Rara | ATK e DEF a metà | **Ogni attacco infligge +2 danni.** | Scontri più brevi. Regola del Passo in campagna. | Fessura di lava al centro del tavolo |
| T057 | Ghiaccio Perenne | Epica | −5 ATK | **Nessuno può Rifornire.** | Si gioca con quello che si ha in mano. | Brina sui mazzi, che si congelano |
| T058 | Fossa dell'Oblio | Epica | Annulla i potenziamenti | **Gli Oggetti costano 1 PA in più a entrambi.** | Rallenta i trucchi. | Buco nero al centro che risucchia luce |
| T059 | Specchio dell'Anima | Leggendaria | Clone | **Chi subisce un colpo rimanda metà dei danni all'attaccante.** | Punisce gli attacchi forti. | Ogni colpo rimbalza con un lampo argentato |
| T072 | Valanga Oscura | Epica | ATK e DEF a metà | **All'arrivo, entrambi i Cavalieri subiscono 4 danni.** | Un colpo secco, poi il campo è libero. | Neve nera che cade e travolge le carte |
| T073 | Fonte Sacra | Rara | +2 DEF ogni turno | **Solo il tuo Cavaliere recupera 2 DEF a ogni tuo turno.** | La pioggia "di parte". | Fonte che sgorga dal tuo lato del tavolo |
| T074 | Prigione di Spine | Rara | Annulla i potenziamenti | **Chi equipaggia un'Arma perde 1 DEF.** | Rallenta gli aggressivi. | Rovi che crescono attorno agli slot delle armi |
| T075 | Torpore Glaciale | Leggendaria | −5 ATK | **Gli equipaggiamenti del tuo avversario costano 1 PA in più.** | La versione mirata della Fossa. | Gelo solo sulla metà avversaria del tavolo |
| T076 | Ombra Gemella | Epica | Clone | **I due Cavalieri si scambiano l'ATK finché dura.** | Rovescia lo scontro. | Ombre che passano da una carta all'altra |
| T077 | Sabbie Mobili | Comune | ATK e DEF a metà | **Chi finisce il turno senza attaccare perde 2 DEF.** | Obbliga ad attaccare. | Sabbia che inghiotte lentamente le carte ferme |
| T078 | Bruma Guaritrice | Epica | +2 DEF ogni turno | **+1 PA a entrambi i Cavalieri all'inizio di ogni turno.** | Carta PA definitiva. Aiuta tutti e due: chi la gioca deve saperla sfruttare. | Vapore dorato che ricarica le gemme PA |
| T079 | Trappola del Ragno | Comune | Annulla i potenziamenti | **Il tuo avversario può usare solo 2 slot: il terzo resta bloccato.** | Toglie una carta di scelta. | Ragnatela sopra uno slot avversario |

---

## Analisi di bilanciamento

### Curva dei costi

| Tipo | Costo PA medio oggi | Costo PA medio v2 | Note |
|---|---|---|---|
| Armi | 1,75 | 1,75 | Costi invariati. Gli effetti aggiunti compensano le rarità. |
| Scudi | 1,70 | 1,60 | Legno Marcio scende a 0. |
| Oggetti | 1,00 | 0,84 | 5 Oggetti a costo 0, di cui 2 PA (Sidro e Rito). |
| Terreni | 0 | 0 | Si attivano quando li peschi, come oggi. |

### Valore per rarità (stima in punti: 1 ATK = 1 DEF = 1 danno, 1 PA = 1,5)

| Rarità | Oggetti: valore medio | Armi: ATK per PA | Cavalieri: ATK+DEF+PA×1,5 |
|---|---|---|---|
| Comune | 3,5 | 1,5 | 14,0 più un tratto piccolo |
| Rara | 4,8 | 2,7 | 17,5 più un tratto medio |
| Epica | 6,2 | 3,0 | 20,9 più un tratto forte |
| Leggendaria | 8,0 o un effetto unico | 3,2 | 26,2 più un tratto unico |

### Danno e cura medi

- **Cura per carta**: comune 4 (Ampolla, Balsamo) · rara 3–4 più un extra · epica: completa (Lacrima).
- **Danno nel tempo**:

  | Carta | Danno | Rarità |
  |---|---|---|
  | Pugnale | 2 | comune |
  | Tossina | 6 | rara |
  | Piaga (Morbus) | 1 per turno | rara, legata al Cavaliere |

- **Riduzione dell'ATK nemico**: Polvere −3 per 2 turni · Terrore −2 per 2 turni · Cenere ½ per 2 turni · Sonno −4 a entrambi.

### Contromosse (nessuna carta senza risposta)

| Minaccia | Risposte |
|---|---|
| Accecamenti e cali di ATK | Azrael (immune), Scudo Eterno (purezza), Scudo del Drago (annulla l'oggetto) |
| Veleni (Tossina, Tetano, Piaga) | Scudo Eterno, Lacrima di Angelo, cure |
| Terreni | Lama Oscura del Void (annulla), un altro terreno (sostituisce) |
| Mortharion e i muri | Furia Sanguinaria, Tossina, Ombra Gemella, Sangue al Nemico |
| Velkan e gli attacchi forti | Smorza (max 6 per colpo), Assorbe, Specchio dell'Anima, Fiala di Nebbia |
| Carenza di PA | 4 carte PA, 5 risparmi, Kaelen; Stordimento e Flagello la causano al nemico |

### Simulazioni IA contro IA (motore vero)

**Come sono fatte:**
- Ogni prova è di 800–1000 partite, tutte con il motore del gioco.
- Mazzi casuali dalle 80 carte: 5 Cavalieri, 8 Armi, 8 Scudi, 6 Oggetti, 3 Terreni. L'IA è quella del gioco.
- Script: `docs/assets-src/sim/pa-sim.mjs`. Si rilancia con `npx vite-node docs/assets-src/sim/pa-sim.mjs 1000`.
- **Turno fermo** = turno in cui il giocatore ha carte in mano ma non ne può pagare nessuna, e quindi non gioca niente.

| Prova | Turni fermi | Turni con 0 PA | Carte giocate per turno | Vittorie di chi inizia |
|---|---|---|---|---|
| Oggi | **31,7%** | 83,3% | 1,24 | 43,5% |
| v2: le 4 carte PA e i risparmi di PA | 26,8% | 76,6% | 1,37 | 42,5% |
| v2 + Disciplina, Muro e Patto su 4 Cavalieri* | 20,6% | 74,1% | 1,44 | 39,3% |
| v2 come sopra + mazzi con più carte PA (≈2 per mazzo)* | **16,5%** | 65,3% | 1,62 | 44,8% |
| Per confronto, non scelta: +1 PA a ogni turno per regola | 5,1% | 72,0% | 1,50 | 40,5% |

\* Nel simulatore Muro e Patto sono approssimati come "+1 PA a turno". In un mazzo costruito apposta, chi vuole giocare molte carte metterà più carte PA, e questo è il caso della riga con più carte PA.

**Cosa dicono i numeri:**
1. **Le sole 4 carte PA non bastano**: in un mazzo casuale escono poco (circa 1 ogni 2 partite). Con i risparmi di PA e i tratti dei Cavalieri i turni fermi scendono dal 32% al 17–21%: circa la metà.
2. **Per scendere sotto il 10% servirebbe una regola** (+1 PA a turno). Hai scelto le carte, quindi resta solo un confronto. Se dopo le prove vuoi andare oltre, la leva più semplice è dare **Disciplina** (+1 PA a turno) a 2–3 Cavalieri in più.
3. **Chi inizia vince meno, circa il 43%.** Oggi chi gioca per secondo ha un vantaggio: colpisce per primo un Cavaliere già schierato. Propongo un piccolo compenso: **chi inizia schiera il primo Cavaliere con +2 DEF**. Lo verifico con il simulatore quando implemento.
4. **Prima della versione finale**, quando gli effetti saranno nel motore, rilancio le simulazioni su tutte le 80 carte. Controllerò il tasso di vittoria di ogni carta (mazzi con e senza quella carta) e correggerò quelle fuori dalla fascia 45–55%.

### Cosa cambia anche fuori dal tavolo

- **Campagna della Mappa**: la Palude usa la Nebbia dei Morti (ora "mancare il 25%") e il Passo usa la Frattura Tellurica (ora "+2 danni"). Aggiorno testi e consigli.
- **Testi delle carte (IT/EN)**: li riscrivo tutti, anche in `en.json`.
- **Registro della partita**: una riga per ogni effetto, con il nome della carta, il bersaglio e i turni che restano.
