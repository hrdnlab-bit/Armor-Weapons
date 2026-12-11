-- ═══════════════════════════════════════════════════════════════════
-- Campagna della mappa — progressi e risorse di ogni giocatore.
-- NON APPLICATO: da rivedere e poi eseguire a mano nell'editor SQL di Supabase.
-- Finché non è applicato la campagna si salva nel browser (localStorage,
-- chiave aw.campaign.v1.<id utente>: vedi src/campaign/store.js).
--
-- Tre tabelle, ognuna visibile e modificabile solo dal proprio utente (RLS):
--   campaign_progress   una riga per utente: fazione, territori, guarnigioni, fortificazioni…
--   campaign_resources  una riga per utente: Stendardi, Ferro, Reliquie (con i limiti del gioco)
--   campaign_diary      il diario della campagna (le ultime voci)
-- L'oro NON sta qui: è quello di sempre, in profiles.gold. Pacchetti e carte vinti vanno nelle
-- tabelle già esistenti (user_packs, user_collection).
--
-- Nota sulla sicurezza: con queste policy il client scrive i propri valori, come oggi per l'oro.
-- Basta per giocare; per impedire i trucchi (es. Stendardi gonfiati a mano) il passo successivo è
-- spostare le azioni (apri cassa, risolvi battaglia, costruisci) in funzioni SQL "security definer"
-- e togliere al client il permesso di UPDATE diretto su campaign_resources.
-- ═══════════════════════════════════════════════════════════════════

-- ── 1. Progressi ──────────────────────────────────────────────────
create table if not exists public.campaign_progress (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  version       integer not null default 1,
  faction       text not null check (faction in ('cavalieri', 'non_morti')),
  cycle         integer not null default 0 check (cycle >= 0),       -- 0 = prima campagna, 1+ = leggendaria
  owned         text[] not null default '{}',                        -- id dei territori conquistati
  garrison      jsonb not null default '{}'::jsonb,                  -- { "V3": 1, "F2": 3, … } punti rimasti
  forts         jsonb not null default '{}'::jsonb,                  -- { "C1": "torre", … }
  active_forts  text[] not null default '{}' check (cardinality(active_forts) <= 3),
  tutorial      integer not null default 0 check (tutorial between 0 and 5),
  free_attack   boolean not null default true,
  battle        jsonb,                                               -- attacco pagato e non ancora giocato
  day           date not null default current_date,                  -- ultimo giorno di produzione contato
  chest_day     date,                                                -- giorno dell'ultima cassa aperta
  stats         jsonb not null default '{"wins":0,"losses":0,"conquered":0,"oro":0}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ── 2. Risorse ────────────────────────────────────────────────────
create table if not exists public.campaign_resources (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  stendardi   integer not null default 3 check (stendardi between 0 and 10),   -- tetto 10 (campaign/config.js BANNERS.max)
  ferro       integer not null default 0 check (ferro >= 0),
  reliquie    integer not null default 0 check (reliquie >= 0),
  updated_at  timestamptz not null default now()
);

-- ── 3. Diario ─────────────────────────────────────────────────────
create table if not exists public.campaign_diary (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('start','legendary','attack','conquer','hit','loss','production','chest','normalWin','fortify','craft','complete')),
  territory   text,
  data        jsonb not null default '{}'::jsonb,                    -- dettagli (Stendardi spesi, premi…)
  at          timestamptz not null default now()
);
create index if not exists campaign_diary_user_at_idx on public.campaign_diary (user_id, at desc);

-- ── 4. updated_at automatico ──────────────────────────────────────
create or replace function public.campaign_touch() returns trigger language plpgsql
  set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists campaign_progress_touch on public.campaign_progress;
create trigger campaign_progress_touch before update on public.campaign_progress
  for each row execute function public.campaign_touch();
drop trigger if exists campaign_resources_touch on public.campaign_resources;
create trigger campaign_resources_touch before update on public.campaign_resources
  for each row execute function public.campaign_touch();

-- ── 5. Permessi API ───────────────────────────────────────────────
grant select, insert, update, delete on public.campaign_progress, public.campaign_resources to authenticated;
grant select, insert, delete on public.campaign_diary to authenticated;

-- ── 6. Row Level Security: ognuno vede e scrive solo il proprio ──
alter table public.campaign_progress  enable row level security;
alter table public.campaign_resources enable row level security;
alter table public.campaign_diary     enable row level security;

drop policy if exists "campaign_progress_own" on public.campaign_progress;
create policy "campaign_progress_own" on public.campaign_progress
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "campaign_resources_own" on public.campaign_resources;
create policy "campaign_resources_own" on public.campaign_resources
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "campaign_diary_select_own" on public.campaign_diary;
create policy "campaign_diary_select_own" on public.campaign_diary
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "campaign_diary_insert_own" on public.campaign_diary;
create policy "campaign_diary_insert_own" on public.campaign_diary
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "campaign_diary_delete_own" on public.campaign_diary;
create policy "campaign_diary_delete_own" on public.campaign_diary
  for delete to authenticated using (auth.uid() = user_id);
