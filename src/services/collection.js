/*
 * collection.js — Servizio Supabase per la tabella user_collection.
 * Gestisce le carte possedute (popolate dalle aperture di pacchetti).
 */
import { supabase } from './supabase';

/** Avvisa la barra in alto che le carte nuove sono cambiate (pallino rosso su "Collezione") */
export const COLLECTION_EVENT = 'aw:collection';
const changed = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(COLLECTION_EVENT)); };

/**
 * Ottieni tutte le carte possedute da un utente.
 * Restituisce array di { id, user_id, catalog_id, quantity, obtained_at }
 */
export async function getUserCollection(userId) {
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from('user_collection')
    .select('*')
    .eq('user_id', userId)
    .order('obtained_at', { ascending: false });

  if (error) {
    console.error('getUserCollection error:', error);
    return [];
  }
  return data ?? [];
}

/**
 * Aggiungi carte alla collezione dell'utente (dopo l'apertura di un pacchetto).
 * Se la carta esiste già, incrementa la quantità.
 * @param {string} userId
 * @param {Array<{catalogId: string, quantity?: number}>} cards
 */
export async function addCardsToCollection(userId, cards) {
  if (!supabase || !userId || !cards?.length) return [];

  // Carica la collezione esistente per unire le quantità
  const existing = await getUserCollection(userId);
  const existingMap = new Map(existing.map(e => [e.catalog_id, e]));

  /* la stessa carta può uscire due volte nello stesso pacchetto: si sommano le copie, altrimenti
     il database rifiuta tutta la scrittura (due righe uguali) e il pacchetto va perso */
  const copies = new Map();
  cards.forEach(c => copies.set(c.catalogId, (copies.get(c.catalogId) ?? 0) + (c.quantity ?? 1)));

  const upserts = [...copies].map(([catalogId, quantity]) => {
    const prev = existingMap.get(catalogId);
    return {
      user_id: userId,
      catalog_id: catalogId,
      quantity: (prev?.quantity ?? 0) + quantity,
      is_new: prev?.quantity > 0 ? prev.is_new ?? false : true,   // "nuova" solo se non l'avevi
      obtained_at: prev?.obtained_at ?? new Date().toISOString(),
    };
  });

  const { data, error } = await supabase
    .from('user_collection')
    .upsert(upserts, { onConflict: 'user_id,catalog_id' })
    .select();

  if (error) {
    console.error('addCardsToCollection error:', error);
    return [];
  }
  changed();
  return data ?? [];
}

/**
 * Ottieni una mappa catalogId → quantità per ricerche veloci.
 */
export async function getCollectionMap(userId) {
  const collection = await getUserCollection(userId);
  const map = {};
  collection.forEach(row => {
    map[row.catalog_id] = row.quantity;
  });
  return map;
}

/**
 * Ottieni l'insieme di catalogId che sono "nuovi" (is_new = true).
 * Restituisce Set<string>.
 */
export async function getNewCards(userId) {
  if (!supabase || !userId) return new Set();
  const { data, error } = await supabase
    .from('user_collection')
    .select('catalog_id')
    .eq('user_id', userId)
    .eq('is_new', true);
  if (error) {
    console.error('getNewCards error:', error);
    return new Set();
  }
  return new Set((data ?? []).map(r => r.catalog_id));
}

/**
 * Segna tutte le carte nuove dell'utente come viste (pulsante sotto "Progresso" in Collezione).
 * @returns {Promise<boolean>} true se la scrittura è riuscita
 */
export async function markAllCardsSeen(userId) {
  if (!supabase || !userId) return false;
  const { error } = await supabase
    .from('user_collection')
    .update({ is_new: false })
    .eq('user_id', userId)
    .eq('is_new', true);
  if (error) { console.error('markAllCardsSeen error:', error); return false; }
  changed();
  return true;
}

/**
 * Segna una carta come vista (is_new = false).
 */
export async function markCardSeen(userId, catalogId) {
  if (!supabase || !userId) return;
  await supabase
    .from('user_collection')
    .update({ is_new: false })
    .eq('user_id', userId)
    .eq('catalog_id', catalogId);
  changed();
}
