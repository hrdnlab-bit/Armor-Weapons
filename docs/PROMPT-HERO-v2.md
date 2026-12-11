# Hero della Home v2 – prompt per l'illustrazione unica

**Cosa cambia rispetto a [PROMPT-HERO.md](PROMPT-HERO.md):** niente più livelli in parallasse. Si fa **una sola illustrazione dipinta**, in due composizioni pensate apposta, così niente viene tagliato male:

- **16:9** per il computer;
- **9:16** per il telefono.

In pagina restano solo effetti leggeri: uno zoom lentissimo, le braci che salgono e, sul computer, una lievissima inclinazione col mouse.

Oggi la Home usa lo sfondo di prima: `public/home/hero-desktop.webp` e `public/home/hero-mobile.webp`.

## Regole comuni

- **Stile**: lo stesso delle carte.
  - Pittura digitale dark fantasy realistica, gotica, con la pennellata che si vede.
  - Luce bassa e drammatica, nebbia.
  - Toni desaturati (nero, grigio ferro, marrone) con accenti di **oro brunito** e **cremisi**.
- **Luce**: una luna fredda e bassa a sinistra e il bagliore caldo di fuochi lontani a destra.
- **Spazio per il testo**: una zona scura e calma, senza dettagli forti.
  - **16:9**: il terzo sinistro, perché lì vanno il titolo e i pulsanti.
  - **9:16**: la metà inferiore, dal 52% fino in fondo, perché lì vanno il titolo e i pulsanti. Il cavaliere sta nella metà superiore.
- **Risoluzione minima**: 2560×1440 per il 16:9 e 1440×2560 per il 9:16. Il telefono ha bisogno di almeno 1170 px di larghezza, quindi un'immagine più piccola qui si vede sgranata.
- **Prompt negativo**, per tutti e due:
  `text, letters, title, watermark, logo, frame, border, signature, UI, modern objects, guns, bright daylight, blue sky, cartoon, anime, chibi, 3d render, CGI, plastic skin, toy, oversaturated, neon, lens flare, blurry, low resolution, jpeg artifacts, extra fingers, deformed hands, extra limbs, duplicated weapons, cropped head, out of frame, busy background behind text area`

## 16:9 – computer

```
Dark fantasy realistic digital painting, cinematic wide shot. A lone battle-worn knight in ornate blackened plate armour with burnished gold filigree and a tattered crimson cloak stands on a ruined battlefield at night, great sword planted point-down in the cracked earth, both gauntlets resting on the pommel, narrow visor with a faint ember glow inside. Behind him, far away, a colossal gothic fortress on a jagged cliff with a few windows glowing with firelight, broken siege engines, planted swords and torn banners across the plain. Heavy stormy clouds lit from below by distant crimson fires on the right, a pale cold moon low on the left, slow columns of smoke, low drifting fog, floating embers. The knight stands in the right third of the frame, seen from a slightly low angle, full figure down to the knees. The left third of the image is calm, dark and nearly empty (fog and shadow only) for title text. Painterly visible brushwork, gothic oppressive mood, desaturated black, iron grey and deep brown palette with burnished gold and crimson accents, high detail on armour, sharp focus on the knight, 16:9, 2560x1440
```

## 9:16 – telefono

```
Dark fantasy realistic digital painting, vertical cinematic composition. A lone battle-worn knight in ornate blackened plate armour with burnished gold filigree and a tattered crimson cloak, great sword planted point-down in front of him with both gauntlets on the pommel, narrow visor with a faint ember glow inside. The knight is centred in the upper half of the frame: helmet at about 12% from the top, figure ending at the waist around 50% of the height, fading into dark fog below. Behind him a colossal gothic fortress on a jagged cliff with a few firelit windows, stormy clouds lit from below by crimson fires, a pale cold moon on the upper left, smoke columns, floating embers. The lower half of the image is calm, dark and nearly empty (black fog and scattered embers only) for title text and buttons. Painterly visible brushwork, gothic oppressive mood, desaturated black, iron grey and deep brown palette with burnished gold and crimson accents, high detail on armour, sharp focus on the knight, vertical 9:16, 1440x2560
```

## Varianti (facoltative)

Se il cavaliere singolo non ti convince, sostituisci il soggetto con uno di questi. Il resto del prompt resta uguale.

- **Il re sul trono di spade**:
  `a dark king in ornate blackened armour and a spiked crown seated on a throne made of hundreds of planted swords, holding a spiked mace across his knees`
  Riprende Sardeth, la carta leggendaria.
- **Il duello**:
  `two knights clashing swords in the foreground, sparks between the blades, one in gold-trimmed black armour, one in pale spectral armour with ghostly mist`
  Funziona solo nel 16:9: i due cavalieri vanno nei due terzi di destra.

## Come consegnarle

Salva i file in `C:\Users\manue\Downloads\Carte\Hero\` con questi nomi:

| Formato | Nome del file |
|---|---|
| 16:9 | `hero_v2_16x9.png` |
| 9:16 | `hero_v2_9x16.png` |

Poi io:
1. le converto in WebP: 1920 e 1280 px per il computer, 1170 px di larghezza per il telefono;
2. le monto al posto di `hero-desktop*.webp` e `hero-mobile.webp`;
3. controllo nel browser che il testo resti leggibile su computer e telefono.
