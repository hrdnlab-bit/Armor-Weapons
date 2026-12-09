# Emblemi dei 5 tipi – prompt con colore per tipo

Per ogni tipo servono due immagini:

- **Emblema grande**, il medaglione completo: `emblema_<tipo>.png` a 1024×1024. Si usa in Home, nel Negozio, nei pacchetti e sulle carte senza illustrazione.
- **Icona piccola**, solo il simbolo senza medaglione: `icona_<tipo>.png` a 1024×1024. Si usa da 16 a 32 px, quindi in filtri, liste e Deck Builder.

Salvale in `C:\Users\manue\Downloads\Carte\Simboli\`. Nei nomi usa i tipi: `cavalieri`, `armi`, `scudi`, `oggetti`, `terreni`.

Il colore di ogni tipo deve vedersi in tutte e due le immagini, non solo nello stemma:

| Tipo | Colore | Codice |
|---|---|---|
| Cavalieri | cremisi | #9e2b25 |
| Armi | acciaio argentato | #b8c4cc |
| Scudi | bronzo-rame | #b06a3b |
| Oggetti | verde smeraldo | #3f9a5c |
| Terreni | turchese verderame | #2f8f8f |

Se lo strumento accetta un prompt negativo, usa: `text, letters, numbers, watermark, logo, signature, frame of a card, multiple objects, cluttered background, photo, plastic, cartoon, flat vector, low contrast, blurry`

---

## Emblemi grandi

Usa la stessa base per tutti e cinque: cambia solo **[SIMBOLO]** e **[COLORE]**.

```
A circular heraldic medallion for a dark fantasy card game, perfectly centred, seen straight on, filling 92% of a square canvas. Outer ring of aged burnished gold with engraved baroque filigree and small rivets, inner disc of dark forged iron with subtle scratches. The inner disc is tinted and lit with [COLORE]: a soft glow of that colour behind the symbol, a thin enamel inlay of that colour running around the inner edge of the gold ring. In the centre, in high relief: [SIMBOLO], cast in gold and blackened steel with strong rim light, so it reads clearly even when the medallion is shrunk to 48 pixels. Dramatic low key lighting from the top left, painterly digital painting, high detail, isolated on a pure black background, no text.
```

| Tipo | [SIMBOLO] | [COLORE] |
|---|---|---|
| Cavalieri | `a great helm with two spread wings on the sides and a narrow cross-shaped visor` | `deep crimson red (#9e2b25)` |
| Armi | `two longswords crossed in an X, blades pointing up, with ornate crossguards` | `cold silver steel blue-grey (#b8c4cc)` |
| Scudi | `a heater shield with a raised rim and a small four-leaf clover boss in the middle` | `warm bronze copper (#b06a3b)` |
| Oggetti | `a round glass alchemical flask with a cork stopper, glowing liquid inside and a thin wisp of smoke` | `emerald green (#3f9a5c)` |
| Terreni | `a jagged mountain with a small watchtower on the peak, waves at its foot and a crescent moon above` | `verdigris turquoise (#2f8f8f)` |

---

## Icone piccole

Qui c'è solo il simbolo: niente medaglione e niente anello. Linee spesse e pochi dettagli, così resta riconoscibile anche a 16 px.

```
A single bold game icon for a dark fantasy card game: [SIMBOLO], centred, filling 80% of a square canvas, seen straight on. Thick clean silhouette with only 2 or 3 inner details, made of burnished gold with a solid [COLORE] enamel fill on its main surface and a thin dark outline all around, so it stays readable at 16 pixels. Gentle top-left light, slight bevel, no tiny details, no background elements, no medallion, no ring, isolated on a pure black background, no text.
```

| Tipo | [SIMBOLO] | [COLORE] |
|---|---|---|
| Cavalieri | `a winged great helm, front view` | `crimson red (#9e2b25)` |
| Armi | `two crossed longswords` | `silver steel (#b8c4cc)` |
| Scudi | `a heater shield with a clover boss` | `bronze copper (#b06a3b)` |
| Oggetti | `a round potion flask with a cork` | `emerald green (#3f9a5c)` |
| Terreni | `a mountain peak with a small tower and two wave lines below` | `verdigris turquoise (#2f8f8f)` |

---

## Consigli

- Se lo strumento lo permette, genera tutti e cinque con lo stesso seme, o nella stessa chat, così restano coerenti.
- Per le icone piccole, controlla rimpicciolendo l'immagine a 24 px: il simbolo deve vedersi al primo sguardo.
- Lo sfondo nero lo tolgo io quando le converto per il sito.
