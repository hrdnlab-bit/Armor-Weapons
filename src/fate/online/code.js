/** fate/online/code.js — Codice della stanza e invito in sospeso (file leggero: lo usa anche la Lobby). */

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // senza I L O 0 1, che si confondono
export const CODE_LENGTH = 6;

export function makeCode() {
  const out = [];
  while (out.length < CODE_LENGTH) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < ALPHABET.length * 8) out.push(ALPHABET[n % ALPHABET.length]);
  }
  return out.join('');
}

/** "ab3-k9z " → "AB3K9Z"; null se non è un codice */
export function parseCode(text) {
  const c = String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === CODE_LENGTH && [...c].every((x) => ALPHABET.includes(x)) ? c : null;
}

/* Link dell'amico aperto senza aver fatto l'accesso: il codice aspetta qui e la Lobby lo ripropone */
const INVITE = 'aw.invite.v1';
export function keepInvite(code) {
  const c = parseCode(code);
  if (c) try { sessionStorage.setItem(INVITE, c); } catch { /* niente */ }
}
export function takeInvite() {
  try { return parseCode(sessionStorage.getItem(INVITE)); } catch { return null; }
}
export function dropInvite() {
  try { sessionStorage.removeItem(INVITE); } catch { /* niente */ }
}
