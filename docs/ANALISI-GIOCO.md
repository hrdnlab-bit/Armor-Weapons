# Armor & Weapons — Analisi del gioco (dev-game) e piano roguelike

_Analisi del 06/12/2026 su codice locale + note Obsidian._

## 1. Dove sono le regole

| Fonte | Cosa contiene |
|---|---|
| `D:\Salvataggi Obsidian\aaa\Armor & Weapons.md` | **Regolamento completo** (meccaniche, turno A→F, buff, ogni carta, IA, casi limite) + catalogo 80 carte |
| `D:\Salvataggi Obsidian\aaa\Armor & Weapon.md` | Visione: tavolo 3D, lore visiva, fazioni Cavalieri/Non morti, mappa globale, idee (log azioni, sinergie) |
| `C:\Users\manue\Downloads\A&Wmobile.html` | Prototipo originale HTML (fonte delle regole) |
| `src/game/GameBoard.jsx` | Port 1:1 del prototipo 8-bit (rotta `/play`) |
| `src/pages/DevSandbox/useGameStore.js` | **Motore attuale** del dev-game (rotta `/dev-game`) |
| `src/game/data/gameData.js`, `cardCatalog.js` | Dati carte (generatori random + catalogo 80 carte) |

## 2. Regole in sintesi

- **1 contro 1 a turni**, giocatore vs IA. Vince chi elimina tutti i Cavalieri avversari
  (perdi se non hai Cavaliere in campo **e** mazzo Cavalieri vuoto; pareggio se capita a entrambi).
- **Due mazzi per giocatore**: 5 Cavalieri (ATK/DEF/PA) + Rastrelliera da 45 carte
  (5 blocchi da 9: 3 armi, 3 scudi, 2 oggetti, 1 terreno).
- **Turno**:
  A. schiera un Cavaliere se lo slot è vuoto ·
  B. riempi i 3 slot della Rastrelliera (1 volta per turno) ·
  C. equipaggia pagando CU con i PA del Cavaliere ·
  D. scarta 1 carta → ripesca gratis (solo il primo scarto) ·
  E. attacca 1 volta: ATK – DEF nemica, a DEF ≤ 0 il Cavaliere muore ·
  F. fine turno (scadono buff e terreni).
- **Limiti**: ATK ≤ 15, DEF ≤ 15, PA ≤ 5. **I PA non si ricaricano**: sono la "benzina" del Cavaliere per tutta la sua vita.
- **Terreni**: si attivano da soli quando li peschi, durano 3 turni del proprietario.
  Terremoto (stat dimezzate a video, danno ×2), Pioggia (+2 DEF a tutti ogni turno), Catene (niente potenziamenti oltre la base),
  Sonno (–5 ATK), Riflesso (il Cavaliere nemico diventa copia del tuo).
- **Oggetti** (10 effetti, 25 carte): Ampolla +5 DEF, Sidro +3 PA, Sabbia (½ ATK nemico + niente attacco 2T), Afferra (toglie ATK da arma del turno prima),
  Veleno/Lacrima (±1 per 3T), Sangue (–5 DEF tua, nemico senza scudi per sempre), Fortuna (pesca extra), Sacrificio (15/15, PA 0, niente pesca 3T, distrugge gli altri slot),
  Sottrai (distrugge 1 carta nemica, tu non attacchi 1T).
- **Deck builder**: 5 cavalieri + 45 carte, max 5 copie per carta, max 5 mazzi salvati. Rarità pack 55/25/14/6 %.

## 3. Differenze tra regolamento e motore attuale (bug o scelte da confermare)

1. **Terremoto**: il regolamento dimezza ATK/DEF (a video) e raddoppia il danno; `useGameStore` raddoppia solo il danno, non dimezza nulla.
2. **Sidro**: il tetto PA 5 non è applicato (`PA_CAP` definito ma mai usato) → PA illimitati.
3. **Riflesso alla scadenza**: l'originale conserva i danni subiti (`min(DEF originale, DEF attuale)`); il nuovo motore restituisce la carta originale intatta → cura gratis.
4. **Terreni pescati con scarto/Fortuna** (`drawSingleWeapon`): non attivano effetti immediati (Pioggia, Riflesso) né effetti ambientali/VFX.
5. **Più terreni nella stessa pescata**: solo il primo si attiva, gli altri spariscono senza effetto.
6. **Fine turno senza Cavaliere**: l'originale lo vieta, il nuovo lo consente.
7. **Doppio motore**: `DevSandbox` monta ancora `GameBoardDev` (vecchio motore DOM, nascosto) insieme a quello 3D: lavoro doppio e rischio di stati incoerenti.
8. **Tre versioni del gioco** in parallelo: `/play` (8-bit), `GameBoardDev`, `GameBoard3D` + store. Le regole vanno unificate in un solo motore.
9. **`GameBoard3D.jsx` è di 2.690 righe**: animazioni, input, stato di turno e regole (es. "1 scarto per turno") mescolati.
10. IA: logica procedurale, 5 s di attesa per ogni equipaggiamento.

## 4. "Game Card System"

È **Game Card System (GCS)** di TinyGiants: asset **a pagamento per Unity** (C#), editor visuale per carte, mazzi, nemici,
status, incontri e una "FlowGraph" per gli effetti, pensato proprio per roguelike a carte.
**Non è installabile in questo progetto** (React + Three.js nel browser): usarlo significa rifare il gioco in Unity da zero
e tenere il sito (Supabase, collezione, negozio) separato.
Alternative web: boardgame.io (motore a turni JS, MIT), Slay the Web (roguelike deckbuilder web open source, buona fonte di idee per l'architettura).

## 5. Proposta: struttura roguelike (restando sul web)

**Fase 1 — Motore unico e pulito**
- Un solo modulo `src/engine/` puro (niente React, niente animazioni): stato + azioni + RNG con seme (partite riproducibili, utile per test e daily run).
- Carte definite come **dati** (`cards.json`: tipo, costo, effetti come lista di operazioni `{op:'addStat', target:'self', stat:'def', value:5}`), non come `switch` nel codice.
- Correzione delle differenze del §3 secondo le decisioni prese.
- Log azioni (era già nelle idee).
- Test automatici sulle regole.

**Fase 2 — La "run" roguelike**
- Parti con un mazzo iniziale piccolo (es. 3 Cavalieri + 15 carte) e **lo fai crescere** durante la run.
- **Mappa a nodi** (la pagina `/map` è già vuota e pronta): Battaglia, Élite, Evento, Fucina (potenzia una carta), Mercante, Riposo (cura DEF), Boss.
- **Ricompense**: scegli 1 carta su 3, oro della run, **reliquie** (bonus passivi permanenti per la run, es. "+1 PA al primo Cavaliere schierato").
- **Cavalieri = vite**: un Cavaliere morto resta ferito o perso per il resto della run.
- **Nemici come dati**: mazzo + profilo IA (aggressivo, difensivo, terreni…) + scaling per piano.
- **Atti** (3 piani + boss), coerenti con l'idea "atti storici" della lore.

**Fase 3 — Meta-progressione (Supabase)**
- Sblocchi permanenti tra una run e l'altra (nuove carte nel pool, cavalieri iniziali, ascensioni/difficoltà).
- Il sito esistente (collezione, pack, deck builder, classifica) diventa la meta del roguelike.

## 6. Decisioni da prendere

1. **Web (React/Three.js, quello che c'è) o Unity + GCS?** Consiglio: web. Il tavolo 3D, le animazioni e Supabase ci sono già.
2. Per ogni differenza del §3: vale il regolamento originale o il comportamento attuale?
3. I PA restano "a vita" per Cavaliere o si ricaricano a ogni turno? (In un roguelike, la ricarica rende le partite più lunghe e strategiche.)
