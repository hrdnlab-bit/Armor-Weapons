-- ══════════════════════════════════════════════════════════════════
-- ARMOR & WEAPONS — Schema completo per un NUOVO progetto Supabase
-- Unisce tutti gli step di SUPABASE_SETUP.md in un solo script.
-- Incolla tutto in SQL Editor → New query → Run. Si può rieseguire.
--
-- NOTA: la tabella `profiles` non era descritta nella guida originale
-- ("setup auth precedente"): qui è ricostruita dalle colonne che il
-- codice usa (id, username, avatar_url, gender, faction, level,
-- subscription_tier, gold, elo, wins, losses, starter_claimed, updated_at).
-- ══════════════════════════════════════════════════════════════════

-- ── 1. profiles ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id                uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username          text,
  avatar_url        text,
  gender            text,
  faction           text,
  level             integer NOT NULL DEFAULT 1,
  subscription_tier text,
  gold              integer NOT NULL DEFAULT 0,
  elo               integer NOT NULL DEFAULT 100,
  wins              integer NOT NULL DEFAULT 0,
  losses            integer NOT NULL DEFAULT 0,
  starter_claimed   boolean NOT NULL DEFAULT false,
  onboarding_completed    boolean NOT NULL DEFAULT false,
  subscription_expires_at timestamptz,
  coins             integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- Per database creati con una versione precedente di questo script
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS coins integer NOT NULL DEFAULT 0;

-- ── 2. user_collection ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_collection (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_id  text NOT NULL,
  quantity    integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  is_new      boolean NOT NULL DEFAULT true,
  obtained_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, catalog_id)
);
CREATE INDEX IF NOT EXISTS idx_user_collection_user ON public.user_collection (user_id);

-- ── 3. user_decks ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_decks (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT 'Mazzo Senza Nome',
  knights     jsonb NOT NULL DEFAULT '[]'::jsonb,
  cards       jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_decks_user ON public.user_decks (user_id);

-- ── 4. user_packs ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_packs (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_type   text NOT NULL DEFAULT 'standard',
  redeemed    boolean NOT NULL DEFAULT false,
  redeemed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_packs_user_pending
  ON public.user_packs (user_id) WHERE redeemed = false;

-- ── 4b. Permessi API ──────────────────────────────────────────────
-- I progetti Supabase nuovi non concedono più in automatico i permessi
-- sulle tabelle ai ruoli dell'API: senza questi GRANT ogni query dà
-- "permission denied" (42501). RLS sotto limita comunque ai propri dati.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.profiles, public.user_collection, public.user_decks, public.user_packs
  TO authenticated, service_role;

-- ── 5. Row Level Security ─────────────────────────────────────────
ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_collection ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_decks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_packs      ENABLE ROW LEVEL SECURITY;

-- profiles: tutti gli autenticati leggono (classifica), ognuno scrive solo il proprio
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- user_collection
DROP POLICY IF EXISTS "user_collection_select" ON public.user_collection;
CREATE POLICY "user_collection_select" ON public.user_collection FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_collection_insert" ON public.user_collection;
CREATE POLICY "user_collection_insert" ON public.user_collection FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_collection_update" ON public.user_collection;
CREATE POLICY "user_collection_update" ON public.user_collection FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_collection_delete" ON public.user_collection;
CREATE POLICY "user_collection_delete" ON public.user_collection FOR DELETE USING (auth.uid() = user_id);

-- user_decks
DROP POLICY IF EXISTS "user_decks_select" ON public.user_decks;
CREATE POLICY "user_decks_select" ON public.user_decks FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_decks_insert" ON public.user_decks;
CREATE POLICY "user_decks_insert" ON public.user_decks FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_decks_update" ON public.user_decks;
CREATE POLICY "user_decks_update" ON public.user_decks FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_decks_delete" ON public.user_decks;
CREATE POLICY "user_decks_delete" ON public.user_decks FOR DELETE USING (auth.uid() = user_id);

-- user_packs
DROP POLICY IF EXISTS "user_packs_select" ON public.user_packs;
CREATE POLICY "user_packs_select" ON public.user_packs FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_packs_insert" ON public.user_packs;
CREATE POLICY "user_packs_insert" ON public.user_packs FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_packs_update" ON public.user_packs;
CREATE POLICY "user_packs_update" ON public.user_packs FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_packs_delete" ON public.user_packs;
CREATE POLICY "user_packs_delete" ON public.user_packs FOR DELETE USING (auth.uid() = user_id);

-- ── 6. Nuovo utente: profilo con oro in base al tier ──────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tier text := COALESCE(NEW.raw_user_meta_data->>'tier', 'base');
  v_gold integer;
BEGIN
  v_gold := CASE v_tier WHEN '2' THEN 400 WHEN '3' THEN 600 ELSE 100 END;
  INSERT INTO public.profiles (id, username, avatar_url, gold, elo, wins, losses, starter_claimed)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username',
             NEW.raw_user_meta_data->>'full_name',
             split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    v_gold, 100, 0, 0, false
  )
  ON CONFLICT (id) DO UPDATE SET gold = EXCLUDED.gold WHERE profiles.gold = 0;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── 7. Nuovo utente: 2 pacchetti regalo ───────────────────────────
CREATE OR REPLACE FUNCTION public.grant_welcome_packs()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_packs (user_id, pack_type) VALUES (NEW.id, 'standard'), (NEW.id, 'standard');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_auth_user_created_grant_packs ON auth.users;
CREATE TRIGGER on_auth_user_created_grant_packs
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.grant_welcome_packs();

-- ── 8. Limite 5 mazzi per utente ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_deck_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.user_decks WHERE user_id = NEW.user_id) >= 5 THEN
    RAISE EXCEPTION 'Massimo 5 mazzi per utente raggiunto.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS check_user_deck_limit ON public.user_decks;
CREATE TRIGGER check_user_deck_limit
  BEFORE INSERT ON public.user_decks FOR EACH ROW EXECUTE FUNCTION public.check_deck_limit();

-- ── 9. RPC: elimina il proprio account (CASCADE su tutto) ─────────
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM auth.users WHERE id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.delete_own_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- ── 10. Realtime su profiles (oro/ELO live nel frontend) ──────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END $$;
