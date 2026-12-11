/**
 * services/campaignRewards.js — Accredita al profilo i premi della campagna della mappa.
 *
 * Ferro, Stendardi e Reliquie vivono nello stato della campagna (campaign/store.js). Oro, pacchetti
 * e carte invece sono del profilo: questa funzione li scrive su Supabase (profiles.gold,
 * user_packs, user_collection). Se non c'è connessione o utente, il premio resta in coda e
 * si riprova alla prossima apertura della mappa.
 */
import { supabase } from './supabase';
import { addCardsToCollection } from './collection';
import { CARD_CATALOG } from '../game/data/cardCatalog';

/** Carta casuale di una rarità (per "1 carta Leggendaria") */
export function randomCardOf(rarity, rng = Math.random) {
  const pool = CARD_CATALOG.filter((c) => c.rarity?.id === rarity);
  return pool[Math.floor(rng() * pool.length)]?.catalogId ?? null;
}

/**
 * @param {string} userId
 * @param {{ oro?: number, packs?: {type:string}[], cards?: string[] }} payout  carte già estratte (ID del catalogo)
 * @returns {Promise<boolean>} true se accreditato
 */
export async function grantPayout(userId, payout) {
  if (!supabase || !userId) return false;
  try {
    if (payout.oro) {
      const { data: p, error } = await supabase.from('profiles').select('gold').eq('id', userId).single();
      if (error) throw error;
      const { error: e2 } = await supabase.from('profiles')
        .update({ gold: Math.max(0, (p?.gold ?? 0) + payout.oro), updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (e2) throw e2;
    }
    if (payout.packs?.length) {
      const rows = payout.packs.map((pk) => ({ user_id: userId, pack_type: pk.type ?? 'standard' }));
      const { error } = await supabase.from('user_packs').insert(rows);
      if (error) throw error;
    }
    if (payout.cards?.length) {
      await addCardsToCollection(userId, payout.cards.map((catalogId) => ({ catalogId, quantity: 1 })));
    }
    return true;
  } catch (err) {
    console.error('[campagna] premio non accreditato, riprovo più tardi:', err);
    return false;
  }
}
