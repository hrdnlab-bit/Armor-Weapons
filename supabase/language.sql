-- Lingua preferita del giocatore (it / en), letta dal sito e dal gioco.
-- NON ancora applicato: da eseguire a mano nell'SQL editor di Supabase.
-- Finché la colonna non esiste, la scelta resta salvata solo nel browser (localStorage 'aw.lang').
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS language text
  CHECK (language IS NULL OR language IN ('it', 'en'));
