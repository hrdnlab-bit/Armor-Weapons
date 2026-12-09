# Prompt per la texture del tavolo (/fate)

Servono due immagini, da generare con un'AI di immagini (Midjourney, GPT Image, Imagen, Flux…).
Ho già messo sul tavolo la prima versione che hai generato (`public/fate/textures/table_mat.jpg`,
ritoccata: tolti buchi e macchie, schiarite attenuate). Questo prompt serve per una versione
migliore, più grande e già pulita.

Il gioco legge i file in automatico: se cambi le immagini, lascia gli stessi nomi.

| File | Cosa è | Formato |
|---|---|---|
| `public/fate/textures/table_mat.jpg` | il panno ricamato che copre tutto il piano | 16:9, almeno 3840×2160, JPG |
| `public/fate/textures/table_detail_nor.jpg` | la grana del tessuto (la ricavo io dalla seamless) | quadrata, 2048×2048, ripetibile |

---

## 1. Panno da gioco ricamato (immagine principale)

Prompt (in inglese, funziona meglio con tutti i generatori):

```
Top-down orthographic photograph of an antique gaming cloth stretched flat over a tavern card table,
seen perfectly from directly above, no perspective, no camera tilt, filling the whole frame edge to edge.
Material: thick dark wool felt, deep midnight blue with a faint green-grey cast, short dense nap with
fine visible fibres, softly worn and slightly faded by years of use, even tone across the whole surface.
Border: a continuous hand-embroidered frame in tarnished antique-gold thread, about 6% of the image
width from every edge: a thin double line, then a band of scrolling acanthus vines with small
three-leaf clover motifs at regular intervals, and a larger ornament in each of the four corners.
The four corners are identical and the four sides are mirror-symmetric. A few loose threads on the
outermost edge only.
Centre: calm and empty, only felt, no pattern, no medallion, no symbols, so playing cards stay readable on it.
Lighting: flat, perfectly even, diffuse daylight like a scanned textile; no shadows, no vignette,
no light spots, no reflections, no gradients.
Dark-fantasy medieval mood, realistic, highly detailed textile texture, 8K scan quality.
```

Da escludere (negative prompt, o aggiungilo in fondo con «Avoid: …»):

```
holes, burns, tears, stains, blood, wine spots, dirt, folds, wrinkles, creases, perspective, table legs,
wooden edges, cards, dice, coins, candles, objects, hands, text, letters, runes, numbers, writing,
logos, watermark, signature, frame shadow, vignette, spotlight, glow, uneven lighting, cartoon, illustration
```

Impostazioni:
- formato **16:9** (`--ar 16:9` in Midjourney), la risoluzione più alta disponibile, poi un upscale 2× (es. 3840×2160);
- stile fotografico (`--style raw` in Midjourney); niente filtri «cinematic»;
- se esce troppo chiaro, aggiungi «very dark, low key»; se il bordo è storto, rigenera, non ritoccarlo.

Come controllare il risultato prima di usarlo:
1. È vista perfettamente dall'alto? Il bordo deve essere un rettangolo dritto, non un trapezio.
2. La luce è piatta? Niente zone più chiare al centro e angoli più scuri.
3. Il centro è pulito? Niente buchi, bruciature, macchie o segni che sembrino scritte.
4. I quattro angoli sono uguali? I lati del bordo sono regolari?

## 2. Tessuto ripetibile (solo per la grana)

```
Seamless tileable texture of dark midnight-blue wool felt, macro scan seen from directly above,
fine short fibres and a few tiny loose hairs, uniform colour and brightness everywhere,
no large blotches, no stains, no pattern, flat diffuse lighting, no shadows, no vignette,
physically based material scan, 2048x2048.
```

Da escludere: `seams, visible tiling, large patches, gradients, folds, holes, text, objects`.

Controllo: affianca l'immagine 2×2 (come in `docs/img/test-seamless.png`): non devono vedersi
giunte né macchie grandi che si ripetono. Io ne tengo solo la grana fine (rilievo), quindi il colore
conta poco.

## Ispirazione (non da copiare)

Un tavolo da gioco di un mazziere misterioso: panno scuro consumato, ricami d'oro antico, luce di candela
e di luna. Niente loghi né elementi di altri giochi: il panno deve essere nostro.
