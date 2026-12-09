/**
 * i18n/index.js — Lingua del sito e del gioco (italiano / inglese).
 *
 *  - La lingua si sceglie SOLO dal sito (navbar, menu profilo). Il gioco /fate la legge.
 *  - Ordine di scelta: ?lang= nell'indirizzo → localStorage 'aw.lang' → lingua del browser → italiano.
 *  - Cambiare lingua ricarica la pagina: così anche i dati costruiti al caricamento
 *    (catalogo carte, mazzi dell'IA, testi delle regole) nascono già nella lingua giusta.
 *  - t('home.hero.title', { n: 3 }) → testo; se manca in inglese si usa l'italiano.
 *  - Testi in it.json / en.json, divisi per sezione (nav, home, deck, game…).
 */
import { cloneElement, isValidElement } from 'react';
import it from './it.json';
import en from './en.json';

export const LANGS = ['it', 'en'];
export const LANG_LABEL = { it: 'Italiano', en: 'English' };
const STORE_KEY = 'aw.lang';
const DICT = { it, en };

function detect() {
  if (typeof window === 'undefined') return 'it';
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (LANGS.includes(q)) { localStorage.setItem(STORE_KEY, q); return q; }
    const saved = localStorage.getItem(STORE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* localStorage non disponibile */ }
  const nav = (navigator.language || 'it').slice(0, 2).toLowerCase();
  return nav === 'it' ? 'it' : (LANGS.includes(nav) ? nav : 'it');
}

let lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export const getLang = () => lang;

function lookup(dict, key) {
  let v = dict;
  for (const part of key.split('.')) {
    if (v == null) return undefined;
    v = v[part];
  }
  return v;
}

/** Testo tradotto. vars: { nome: valore } sostituisce {nome}. Con `count` sceglie .one / .other */
export function t(key, vars) {
  let k = key;
  if (vars && typeof vars.count === 'number') {
    const form = vars.count === 1 ? 'one' : 'other';
    if (lookup(DICT[lang], `${key}.${form}`) != null || lookup(it, `${key}.${form}`) != null) k = `${key}.${form}`;
  }
  let v = lookup(DICT[lang], k);
  if (v == null) v = lookup(it, k);
  if (v == null) return key;
  if (typeof v !== 'string') return v;          // liste e oggetti (es. paragrafi) passano così
  if (!vars) return v;
  return v.replace(/\{(\w+)\}/g, (m, name) => (vars[name] != null ? String(vars[name]) : m));
}

/** Come t(), ma i valori possono essere elementi React (es. <b>): restituisce un array da mettere nel JSX */
export function tRich(key, vars = {}) {
  const raw = t(key, Object.fromEntries(Object.entries(vars).filter(([, v]) => !isValidElement(v))));
  return raw.split(/(\{\w+\})/).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    const v = m ? vars[m[1]] : null;
    return isValidElement(v) ? cloneElement(v, { key: i }) : part;
  });
}

/** Per i componenti: non serve stato, la lingua cambia solo ricaricando la pagina */
export const useT = () => t;

/** Cambia lingua (solo dal sito): salva la scelta, la manda al profilo se possibile, ricarica */
export async function setLang(next, { saveToProfile } = {}) {
  if (!LANGS.includes(next) || next === lang) return;
  try { localStorage.setItem(STORE_KEY, next); } catch { /* niente */ }
  if (saveToProfile) {
    try { await saveToProfile(next); } catch { /* la colonna può non esistere ancora: resta la scelta locale */ }
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('lang');
  window.location.replace(url.toString());
}

/** Al login: se il profilo ha una lingua salvata diversa da quella attuale, la adotta */
export function adoptProfileLang(profileLang) {
  if (!LANGS.includes(profileLang) || profileLang === lang) return;
  try {
    if (localStorage.getItem(STORE_KEY)) return;   // una scelta fatta su questo dispositivo vince
    localStorage.setItem(STORE_KEY, profileLang);
  } catch { return; }
  window.location.reload();
}

/** Nome e descrizione di una carta del catalogo nella lingua attuale */
export function cardText(catalogId, field, fallback) {
  if (lang === 'it') return fallback;
  const v = lookup(DICT[lang], `cards.${catalogId}.${field}`);
  return v ?? fallback;
}

/** Formatta i numeri secondo la lingua */
export const fmt = (n) => new Intl.NumberFormat(lang === 'it' ? 'it-IT' : 'en-GB').format(n);
