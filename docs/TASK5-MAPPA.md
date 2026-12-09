# Task 5 — Mappa del regno

Anteprima: `/regno` (dopo l'accesso). Non è ancora nel menu.

## File

| File | Cosa fa |
|---|---|
| `src/kingdom/hex.js` | Geometria degli esagoni (punta in alto, coordinate assiali q, r) |
| `src/kingdom/KingdomMap.jsx` | Il componente: trascinamento, zoom, tile, esagoni, territori, tooltip |
| `src/services/territories.js` | Dati dei territori (oggi di prova) e servizio `load` / `subscribe` |
| `src/pages/Kingdom.jsx` | Pagina di anteprima: mappa, scheda del territorio, equilibrio delle fazioni, elenco |
| `public/kingdom/` | Tile dell'immagine (oggi provvisoria: `public/home/hero-desktop.webp`) |
| `docs/assets-src/mappa/make_tiles.py` | Genera i tile da un'immagine |
| `supabase/territories.sql` | Tabelle per il multiplayer (**non applicato**) |
| `src/services/__tests__/territories.test.js` | 7 test su geometria e territori |

## Cambiare immagine (quando arriva `mappa_regno.png`)

```
python -I docs/assets-src/mappa/make_tiles.py "C:/Users/manue/Downloads/Carte/Mappa/mappa_regno.png" public/kingdom
```

Lo script fa tre cose:
- crea i livelli 0…N (tile 256 px; per un'immagine 8K sono 6 livelli);
- crea `base.webp` (1024 px), che resta sempre sotto i tile;
- crea `manifest.json`.

Il componente sceglie da solo il livello adatto allo zoom e carica solo i tile visibili. L'immagine viene stirata sulle dimensioni del mondo, 7680×4320. Per un'immagine 16:9 non serve cambiare altro.

## Dati

I territori non dipendono dall'immagine. Ogni territorio ha:
- `id`;
- `name`;
- `owner`: `cavalieri`, `non_morti` oppure `null` se è terra contesa;
- `reward`: premio settimanale, `{ gold, cards }`;
- `cells`: gli esagoni che lo compongono.

I dati di prova sono sempre gli stessi, perché sono generati da un seme fisso:
- 48 territori su circa 570 esagoni;
- Cavalieri a ovest e sud-ovest, Non Morti a est e nord-est, terra contesa sulla diagonale (come nel prompt);
- la terra contesa rende di più.

Con la mappa definitiva i territori andranno disegnati seguendo il terreno: va deciso insieme.

## Passaggio a Supabase

1. Applicare `supabase/territories.sql`.
2. Scrivere `createSupabaseTerritoryService()` con la stessa interfaccia del servizio di prova:
   - `load()` legge `territories`, `territory_cells` e `kingdom_settings`;
   - `subscribe()` usa il canale realtime di `territories`.
3. Esportarlo come `territoryService` al posto di quello di prova.

La pagina non va toccata.

## Comandi

- **Mouse:** trascina per spostarti, rotellina per lo zoom (centrato sul puntatore), clic per selezionare.
- **Touch:** un dito per spostarti, due dita per lo zoom, tocco per selezionare.
- **Tastiera** (con la mappa selezionata): frecce, `+` / `−`, `0` per la vista intera, `Esc` per deselezionare.

Durante lo spostamento cambia solo un transform CSS, quindi React non ridisegna la pagina. Le linee restano dello stesso spessore a ogni zoom.
