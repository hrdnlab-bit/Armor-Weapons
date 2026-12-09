/**
 * fate/ui/cursor.js — Cursori di /fate (Kenney "UI Pack (RPG Expansion)", CC0).
 *
 *  - mano: sempre, è il cursore di base di tutta la pagina;
 *  - spada: sopra il Cavaliere nemico o il pulsante Attacca quando puoi attaccare;
 *  - mano con la X: sopra una carta o un'azione che ora non puoi usare (PA insufficienti, …).
 *
 * Il cursore attivo sta nella variabile CSS --fate-cursor, usata dal contenitore di /fate.
 */
const url = (name, x, y, fallback) => `url(/fate/ui/cursor-${name}.png) ${x} ${y}, ${fallback}`;

export const CURSORS = {
  hand: url('hand', 3, 2, 'pointer'),
  sword: url('sword', 2, 2, 'crosshair'),
  no: url('no', 3, 2, 'not-allowed'),
};

/** Cambia il cursore della pagina ('hand' | 'sword' | 'no'); senza argomento torna alla mano */
export function setCursor(kind = 'hand') {
  document.documentElement.style.setProperty('--fate-cursor', CURSORS[kind] ?? CURSORS.hand);
}

export const cursorStyle = 'var(--fate-cursor, ' + CURSORS.hand + ')';
