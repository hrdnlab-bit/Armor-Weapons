/**
 * fate/ui/useMyDecks.js — Mazzi completi del giocatore: quello scelto nel Deck Builder in cima
 * (versione salvata più recente, `selected: true`), poi gli altri. null finché si caricano.
 */
import { useEffect, useState } from 'react';
import { getUserDecks } from '../../services/decks';
import { getSelectedDeck, resolveSelectedDeck } from '../../services/deckTools';
import { isValidDeck } from '../logic/players';

export function useMyDecks(userId) {
  const [decks, setDecks] = useState(null);
  useEffect(() => {
    let alive = true;
    getUserDecks(userId).then((d) => {
      const all = d ?? [];
      const sel = resolveSelectedDeck(getSelectedDeck(userId), all);
      const valid = all.filter((x) => isValidDeck({ knights: x.knights, cards: x.cards }));
      const out = sel && isValidDeck(sel)
        ? [{ ...sel, id: sel.id ?? 'selected', selected: true }, ...valid.filter((x) => x.id !== sel.id || !sel.id)]
        : valid;
      if (alive) setDecks(out);
    }).catch(() => { if (alive) setDecks([]); });
    return () => { alive = false; };
  }, [userId]);
  return decks;
}
