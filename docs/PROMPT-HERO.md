# Hero della Home – prompt per i 4 livelli

La hero si muove in parallasse (scroll e mouse). Per questo l'immagine va generata in **4 livelli separati**: ogni livello scorre a una velocità diversa.
Finché i livelli non arrivano, la Home usa una composizione provvisoria fatta con le illustrazioni delle carte K013, K012 e K014 (`public/home/hero-desktop.webp`, `hero-mobile.webp`).

## Regole comuni (valgono per tutti i prompt)

- Stile: lo stesso delle carte. Pittura digitale dark fantasy, gotica, pennellata visibile, luce bassa e drammatica, nebbia, toni desaturati di nero, grigio ferro e marrone, con accenti **oro brunito** e **cremisi**. Nessun testo, nessun logo, nessuna cornice, nessuna firma.
- Stessa luce in tutti i livelli: luna bassa e fredda a **sinistra** e bagliore caldo di fuochi lontani a **destra**. Così i livelli combaciano.
- Lascia spazio vuoto e scuro dove va il testo:
  - **16:9**: il terzo sinistro, perché il titolo sta a sinistra;
  - **9:16**: la fascia centrale, dal 25% al 65% dell'altezza, perché il titolo sta al centro.
- Risoluzione minima: 16:9 a **2560×1440**, 9:16 a **1440×2560**.
- Se lo strumento accetta un prompt negativo, usa: `text, letters, watermark, logo, frame, border, signature, modern objects, bright daylight, cartoon, anime, 3d render, plastic, oversaturated, blurry`

## Livello 1 – Cielo (il più lontano)

Opaco, riempie tutto il fotogramma.

**16:9**
```
Dark fantasy digital painting, a vast stormy night sky over a ruined kingdom, heavy layered clouds lit from below by distant fires in crimson and burnt orange on the right, a pale cold moon half hidden by clouds on the left, faint stars, smoke rising in slow columns, painterly brushwork, gothic and oppressive mood, desaturated palette of black, iron grey and deep brown with burnished gold highlights, no land visible, no characters, cinematic wide composition, 16:9
```

**9:16**
```
Dark fantasy digital painting, a towering stormy night sky, heavy layered clouds lit from below by distant crimson and burnt orange fires near the bottom, a pale cold moon high on the upper left behind thin clouds, faint stars, columns of smoke rising, painterly brushwork, gothic oppressive mood, desaturated black, iron grey and deep brown with burnished gold highlights, no land, no characters, vertical composition, 9:16
```

## Livello 2 – Castello e sfondo

Sfondo **nero pieno (#000000)** sopra la linea dell'orizzonte, oppure PNG trasparente se lo strumento lo permette.

**16:9**
```
Dark fantasy digital painting, silhouette of a colossal gothic fortress on a jagged cliff in the far distance, broken towers and spires, a few windows glowing with warm firelight, a ruined battlefield plain at its feet with tattered banners, broken siege engines and planted swords, light mist at the base, rim light from a cold moon on the left and warm fires on the right, painterly brushwork, desaturated black, iron grey and brown with burnished gold accents, fortress placed in the right two thirds of the frame, empty pure black sky above the horizon, 16:9
```

**9:16**
```
Dark fantasy digital painting, silhouette of a colossal gothic fortress on a jagged cliff in the distance, broken towers and spires, a few windows glowing with warm firelight, a ruined battlefield with tattered banners and planted swords below it, light mist at the base, cold moonlight from the upper left and warm fire glow from below, painterly brushwork, desaturated black, iron grey and brown with burnished gold accents, fortress in the lower 40% of the frame, empty pure black sky above, vertical composition, 9:16
```

## Livello 3 – Nebbia

Nebbia bianca e grigia su **nero pieno**. In pagina si fonde con la modalità *screen*, quindi il nero sparisce.

**16:9**
```
Drifting volumetric fog and smoke wisps, soft white and pale grey on a pure solid black background, denser in a horizontal band across the lower half, thinning and broken towards the top, subtle swirling shapes, painterly soft edges, no objects, no characters, no colours other than white and grey, seamless left and right edges, 16:9
```

**9:16**
```
Drifting volumetric fog and smoke wisps, soft white and pale grey on a pure solid black background, densest across the bottom third and thinning upwards, subtle swirling shapes, painterly soft edges, no objects, no characters, only white and grey, vertical composition, 9:16
```

## Livello 4 – Cavaliere in primo piano (il più vicino)

Personaggio su **nero pieno (#000000)**, oppure PNG trasparente. Tagliato in basso, ai bordi o ai fianchi, come se fosse molto vicino alla camera.

**16:9**
```
Dark fantasy digital painting, a battle-worn knight in ornate blackened plate armour with burnished gold filigree, tattered crimson cloak, great sword planted point-down in front of him with both gauntlets resting on the pommel, helmet with a narrow visor and a faint ember glow inside, seen from a low angle, cropped at mid-thigh by the bottom edge, standing in the right third of the frame, cold moon rim light from the left and warm fire light from the right, embers floating around, painterly brushwork, isolated on a pure solid black background, no ground, no scenery, 16:9
```

**9:16**
```
Dark fantasy digital painting, a battle-worn knight in ornate blackened plate armour with burnished gold filigree, tattered crimson cloak, great sword planted point-down with both gauntlets on the pommel, helmet with a narrow visor and a faint ember glow inside, low angle, cropped at the waist by the bottom edge, figure centred in the lower 45% of the frame, cold moon rim light from the upper left and warm fire glow from below, embers floating around, painterly brushwork, isolated on a pure solid black background, no ground, no scenery, vertical composition, 9:16
```

## Come consegnarli

Salva i file in `C:\Users\manue\Downloads\Carte\Hero\` con questi nomi:

| Livello | 16:9 | 9:16 |
|---|---|---|
| Cielo | `cielo_16x9.png` | `cielo_9x16.png` |
| Castello | `castello_16x9.png` | `castello_9x16.png` |
| Nebbia | `nebbia_16x9.png` | `nebbia_9x16.png` |
| Cavaliere | `cavaliere_16x9.png` | `cavaliere_9x16.png` |

Poi io:
1. tolgo il nero dai livelli 2 e 4;
2. li converto in WebP, a 1920 e 1280 px per il computer e a 1080 px per il telefono;
3. li monto nella hero al posto della composizione provvisoria.

I livelli fanno già da soli la parallasse: il cielo si muove poco, il cavaliere di più.
