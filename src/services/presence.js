/**
 * presence.js — Quante persone sono sul sito e quante in partita, in tempo reale (Supabase Realtime Presence).
 *
 * Anonimo: ogni browser si presenta con un numero casuale (nessun nome, email o id utente), salvato nel
 * browser così più schede aperte contano come una persona sola. Niente viene scritto nel database:
 * quando la scheda si chiude o va offline la presenza sparisce da sola.
 */
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const KEY = 'aw.presence.v1';
const CHANNEL = 'aw-presence';

function anonKey() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    let k = localStorage.getItem(KEY);
    if (!k) { k = make(); localStorage.setItem(KEY, k); }
    return k;
  } catch { return make(); }
}

/** { chiave: [{ g: 0|1 }, …] } → persone distinte sul sito e, fra queste, in partita */
export function countPresence(state) {
  const people = Object.values(state ?? {});
  return { online: people.length, playing: people.filter((tabs) => tabs.some((m) => m.g === 1)).length };
}

let channel = null;
let joined = false;
let inGame = false;
let counts = null;                       // null = non ancora collegato (o offline): l'indicatore non si mostra
const listeners = new Set();
const publish = (c) => { counts = c; listeners.forEach((fn) => fn(c)); };
const track = () => { if (joined) channel.track({ g: inGame ? 1 : 0 }).catch(() => {}); };

/** Si chiama una volta all'avvio del sito */
export function startPresence() {
  if (!supabase || channel || typeof window === 'undefined') return;
  channel = supabase.channel(CHANNEL, { config: { presence: { key: anonKey() } } });
  channel
    .on('presence', { event: 'sync' }, () => publish(countPresence(channel.presenceState())))
    .subscribe((status) => {
      joined = status === 'SUBSCRIBED';
      if (joined) track(); else publish(null);      // collegamento perso: la libreria riprova da sola
    });
}

/** La pagina di gioco dice quando c'è una partita in corso */
export function setInGame(v) {
  if (inGame === v) return;
  inGame = v;
  track();
}

export function usePresence() {
  const [c, setC] = useState(counts);
  useEffect(() => { listeners.add(setC); setC(counts); return () => listeners.delete(setC); }, []);
  return c;
}
