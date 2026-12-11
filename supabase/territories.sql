-- ═══════════════════════════════════════════════════════════════════
-- Mappa del regno (Task 5) — territori e premi settimanali.
-- NON APPLICATO: da eseguire a mano nell'editor SQL di Supabase quando
-- si passa dai dati di prova (src/services/territories.js) al server.
-- ═══════════════════════════════════════════════════════════════════

-- Territori: chi li tiene e quanto rendono ogni settimana.
create table if not exists public.territories (
  id           text primary key,                       -- 'T01'
  name         text not null,                          -- nome proprio, uguale in IT e EN
  owner        text check (owner in ('cavalieri', 'non_morti')),   -- null = terra contesa
  reward_gold  integer not null default 0 check (reward_gold >= 0),
  reward_cards integer not null default 0 check (reward_cards >= 0),
  updated_at   timestamptz not null default now()
);

-- Esagoni (coordinate assiali q, r) di ogni territorio: un esagono sta in un solo territorio.
create table if not exists public.territory_cells (
  q            integer not null,
  r            integer not null,
  territory_id text not null references public.territories(id) on delete cascade,
  primary key (q, r)
);
create index if not exists territory_cells_territory_idx on public.territory_cells (territory_id);

-- Impostazioni della mappa (una sola riga): dimensioni del mondo e raggio dell'esagono.
create table if not exists public.kingdom_settings (
  id         boolean primary key default true check (id),
  width      integer not null default 7680,
  height     integer not null default 4320,
  hex_size   integer not null default 150
);
insert into public.kingdom_settings (id) values (true) on conflict do nothing;

create or replace function public.touch_territory() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists territories_touch on public.territories;
create trigger territories_touch before update on public.territories
  for each row execute function public.touch_territory();

-- Lettura per chi ha fatto l'accesso; scrittura solo dal server (service role / funzioni).
alter table public.territories      enable row level security;
alter table public.territory_cells  enable row level security;
alter table public.kingdom_settings enable row level security;
drop policy if exists "territori leggibili" on public.territories;
create policy "territori leggibili" on public.territories for select to authenticated using (true);
drop policy if exists "esagoni leggibili" on public.territory_cells;
create policy "esagoni leggibili" on public.territory_cells for select to authenticated using (true);
drop policy if exists "impostazioni leggibili" on public.kingdom_settings;
create policy "impostazioni leggibili" on public.kingdom_settings for select to authenticated using (true);

-- Aggiornamenti in tempo reale sul cambio di proprietario (subscribe() del servizio).
alter publication supabase_realtime add table public.territories;
