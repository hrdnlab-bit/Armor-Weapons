# Prompt: mappa del regno (Task 5)

## Ricerca fatta prima (08/12/2026)

Ho cercato mappe dark fantasy ad altissima risoluzione con licenza CC0 o uso commerciale libero. Non ne ho trovata nessuna adatta.

- **OpenGameArt** (CC0):
  - [Fantasy World Map](https://opengameart.org/content/fantasy-world-map-0)
  - [Old world map](https://opengameart.org/content/old-world-map)
  - [Map of the Pandemos Empire](https://opengameart.org/node/12828)

  Sono mappe "da atlante" chiare e generiche, con risoluzione modesta e non dichiarata. Spesso contengono scritte e non hanno le due fazioni.
- **itch.io e ArtStation**: le mappe in 8K sono a pagamento, oppure chiedono il credito all'autore (attribuzione), oppure hanno una licenza poco chiara. Esempi:
  - [DJK1NG Fantasy Maps](https://djk1ng-gaming.itch.io/djk1ngs-fantasy-map-volume-2)
  - [World map, Screwmorphic](https://screwmorphic-games.itch.io/oldworldmap)

**Proposta:** generare la mappa con il prompt qui sotto, nella stessa chat in cui hai fatto le altre illustrazioni, così lo stile resta coerente.

---

## Prompt principale

> A top-down illustrated fantasy world map of a single war-torn medieval kingdom, dark fantasy style, painted like an aged parchment war-table map lit by candlelight, rich but desaturated colours, deep shadows, subtle gold leaf accents on coastlines and rivers. 16:9 landscape composition, the whole kingdom fits inside the frame with a dark sea and mist around the edges.
>
> The kingdom is split between two factions:
> - **West and south-west – the realm of the Knights:** green valleys, golden wheat fields, stone castles with banners, walled cities, white roads, a great cathedral-fortress on a hill, warm light.
> - **East and north-east – the realm of the Undead:** blighted grey-violet lands, dead forests, bone-white ruins, a black necropolis citadel with green ghostly fire, poisoned marshes, cold sickly light, slowly creeping corruption.
>
> A contested borderland runs diagonally through the centre: a cracked river valley, burned villages, abandoned watchtowers, battlefields with broken siege weapons, a ruined bridge, mountains in the north, a dark coast in the south.
>
> Clear, readable terrain silhouettes. Each region is well separated so it can be divided into about 40–60 territories. Strong contrast between the two realms; the border region is the most detailed.
>
> NO text, NO letters, NO labels, NO compass rose, NO legend, NO frame, NO border, NO grid, NO hexagons, NO watermark, NO signature.

## Dettagli tecnici

- **Formato:** 16:9, il più grande possibile.
  - Ideale: 7680 × 4320 (8K).
  - Minimo: 3840 × 2160, che io porto a 8K con un upscale pulito se serve.
- **Vista:** perfettamente dall'alto (orthographic, top-down), senza prospettiva. La griglia esagonale la metto io sopra, e deve combaciare con il terreno.
- **Luce:** uniforme su tutta la mappa. Niente vignettatura forte: la scurisco io ai bordi.
- **Varianti** (facoltative, dallo stesso seed):
  - `mappa_regno_notte.png`: stessa mappa di notte, con fuochi accesi nei villaggi e fuochi verdi nelle terre dei Non Morti.

## Prompt negativo (se lo strumento lo permette)

> text, letters, words, labels, typography, compass, legend, frame, border, grid, hex grid, watermark, signature, perspective, isometric, 3D render, photo, people close-up, modern elements

## Consegna

Metti i file in `C:\Users\manue\Downloads\Carte\Mappa\` con questi nomi:
- `mappa_regno.png`
- facoltativo: `mappa_regno_notte.png`

Poi li elaboro io:
1. creo i tile multi-risoluzione (piramide 256 px per il pan e lo zoom);
2. disegno sopra la griglia esagonale con le coordinate assiali;
3. assegno i territori ai Cavalieri, ai Non Morti o alla terra di confine contesa.
