# Luoghi della campagna – prompt per le immagini

Queste immagini fanno da testata al **briefing** (prima della battaglia) e al **resoconto** (dopo la battaglia) sulla pagina Mappa.
Finché non arrivano, il gioco usa le illustrazioni di alcune carte terreno (T055, T056, T074, T058, T051, T073, T077, T054).

## Dove metterle

Salva ogni file in `public/campaign/places/<nome>.webp`, con il nome indicato in ogni sezione. Il gioco le carica da solo e non serve toccare il codice.

## Regole comuni (valgono per tutti i prompt)

- **Stile**: lo stesso delle carte. Pittura digitale dark fantasy e gotica, con pennellata visibile, luce bassa e drammatica e nebbia.
- **Colori**: toni desaturati di nero, grigio ferro e marrone, con accenti **oro brunito** e **cremisi**.
- **Cosa evitare**: niente testo, logo, cornice, firma o personaggi in primo piano. Si vede il luogo, non un eroe.
- **Formato**: **16:9**, almeno **1920×1080**. Esporta in WebP, qualità 82.
- **Inquadratura**: il soggetto sta nella **fascia centrale**, cioè dal 25% al 70% dell'altezza.
  - Sul telefono e nel resoconto l'immagine viene tagliata in alto e in basso.
  - Il quarto inferiore resta scuro e calmo, perché sopra ci va il titolo del luogo.
- **Prompt negativo**, se lo strumento lo accetta:
  `text, letters, watermark, logo, frame, border, signature, people in foreground, modern objects, bright daylight, cartoon, anime, 3d render, plastic, oversaturated, blurry`

## I 5 luoghi con una regola speciale

### 1. Palude – `palude.webp`
Regola in battaglia: la Nebbia Curativa è sempre attiva.
```
Dark fantasy digital painting, a drowned marshland at dusk, black still water between twisted dead trees and reeds, thick pale green mist drifting low over the water, faint ghostly lights glowing inside the fog, a rotten wooden walkway disappearing into the haze, a half-sunken stone shrine in the middle distance, cold moonlight from the left, painterly brushwork, desaturated black, iron grey and murky brown with sickly green and burnished gold accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### 2. Passo di montagna – `passo.webp`
Regola in battaglia: la Frattura Tellurica è attiva dal primo turno.
```
Dark fantasy digital painting, a narrow mountain pass between jagged black cliffs, the ground split by a deep glowing fissure of molten orange light running through the middle, falling rocks and dust, a crumbling stone watchtower guarding the pass, storm clouds above the peaks, harsh rim light from the fissure, painterly brushwork, desaturated black, iron grey and brown with burnished gold and ember orange accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### 3. Fortezza – `fortezza.webp`
Regola in battaglia: i Cavalieri nemici hanno +2 DEF (le mura).
```
Dark fantasy digital painting, massive fortified stone walls seen from the approach road, a heavy iron gate between two squat towers, battlements lined with tattered crimson banners, braziers burning on the ramparts, arrow slits glowing faintly, a dry moat with broken stakes, overcast night sky with low clouds, painterly brushwork, desaturated black, iron grey and brown with burnished gold and crimson accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### 4. Necropoli – `necropoli.webp`
Regola in battaglia: il mazzo nemico contiene trappole.
```
Dark fantasy digital painting, a vast ancient necropolis, rows of crooked tombstones and cracked mausoleums under a sickly pale moon, a grand crypt entrance with a broken iron door in the center, chains hanging from stone arches, bones half buried in grey ash, cold blue-green ghostly light leaking from the crypt, crows on the statues, painterly brushwork, desaturated black, bone white and iron grey with faint crimson and burnished gold accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### 5. Cattedrale – `cattedrale.webp`
Regola in battaglia: un campione leggendario guida il nemico.
```
Dark fantasy digital painting, interior of a colossal ruined gothic cathedral, towering pillars and broken vaulted ceiling open to a stormy sky, shafts of cold moonlight falling on an empty raised altar at the far end, an ornate stone throne behind the altar, shattered stained glass windows with faint crimson and gold glass, candles guttering on the floor, a sense that something powerful waits there, painterly brushwork, desaturated black, iron grey and brown with burnished gold and crimson accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

## Facoltativi: i luoghi senza regola

Servono per villaggi, terre contese e capitali. Sono quelli che si vedono più spesso: oggi il villaggio mostra una fontana di pietra, che è la sostituta meno azzeccata.

### Villaggio – `villaggio.webp`
```
Dark fantasy digital painting, a small fortified farming village at twilight, thatched roofs and timber houses around a stone well, a low palisade, golden wheat fields around it, warm light in a few windows, smoke from chimneys, a dirt road leading in, heavy clouds above, painterly brushwork, desaturated brown, iron grey and black with warm burnished gold accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### Terra contesa – `terra-contesa.webp`
```
Dark fantasy digital painting, a scarred battlefield plain between two armies' lines, trenches, broken palisades and abandoned siege engines, planted swords and torn banners of two colors, smoke rising from burnt farms, a lonely ruined chapel on a hill in the middle distance, grey overcast sky, painterly brushwork, desaturated black, iron grey and brown with crimson and burnished gold accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```

### Capitale – `capitale.webp`
```
Dark fantasy digital painting, a great walled capital city on a hill at night, layered rings of walls and towers rising to a central citadel with tall spires, countless warm windows, banners on every tower, a grand fortified bridge leading to the main gate, storm clouds lit by the city glow, painterly brushwork, desaturated black, iron grey and brown with burnished gold and crimson accents, subject centered in the middle band, dark calm foreground at the bottom, no people, wide cinematic 16:9
```
