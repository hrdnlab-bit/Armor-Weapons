-- ═══════════════════════════════════════════════════════════════════
-- Supporto: richieste (ticket), chat con l'operatore, schermate allegate, gestione admin.
-- Da eseguire nell'editor SQL di Supabase (tutto insieme). Si può rieseguire.
--
-- Come sono protetti i dati
--  · I client leggono soltanto (RLS): ognuno le proprie richieste, l'admin tutte.
--  · Nessun client scrive nelle tabelle: si passa dalle funzioni qui sotto, che decidono loro
--    autore, stato e priorità. Un utente non può fingersi operatore.
--  · Chi è admin sta nella tabella support_admins, che nessun client può leggere o modificare.
--  · Le schermate stanno in un archivio privato: si aprono solo con un collegamento a tempo.
--
-- DOPO averlo eseguito: aggiungere l'operatore (ultima sezione del file, da completare a mano).
-- ═══════════════════════════════════════════════════════════════════

-- ── 1. Tabelle ────────────────────────────────────────────────────
create table if not exists public.support_admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id            uuid primary key default gen_random_uuid(),
  number        bigint generated always as identity unique,
  user_id       uuid not null references auth.users(id) on delete cascade,
  kind          text not null default 'ticket' check (kind in ('ticket', 'chat')),
  subject       text not null check (char_length(subject) between 1 and 120),
  category      text not null default 'other' check (char_length(category) between 1 and 30),
  problems      text[] not null default '{}',
  status        text not null default 'open' check (status in ('open', 'progress', 'waiting', 'closed')),
  priority      text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  client        jsonb not null default '{}'::jsonb,     -- browser, schermo, lingua: dichiarati dal dispositivo
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  last_user_at  timestamptz,
  last_admin_at timestamptz,
  user_read_at  timestamptz,
  admin_read_at timestamptz
);
create index if not exists support_tickets_user_idx   on public.support_tickets (user_id, updated_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status, updated_at desc);

create table if not exists public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,      -- di chi è la richiesta
  author_id   uuid references auth.users(id) on delete set null,
  from_admin  boolean not null default false,
  body        text not null default '' check (char_length(body) <= 4000),
  attachments text[] not null default '{}',
  created_at  timestamptz not null default now(),
  check (body <> '' or cardinality(attachments) > 0)
);
create index if not exists support_messages_ticket_idx on public.support_messages (ticket_id, created_at);
create index if not exists support_messages_author_idx on public.support_messages (author_id, created_at desc);

-- ── 2. Chi è admin ────────────────────────────────────────────────
create or replace function public.is_support_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_admins a where a.user_id = (select auth.uid()));
$$;

-- ── 3. Permessi e RLS: solo lettura ───────────────────────────────
alter table public.support_admins   enable row level security;
alter table public.support_tickets  enable row level security;
alter table public.support_messages enable row level security;

revoke all on public.support_admins, public.support_tickets, public.support_messages from public, anon, authenticated;
grant select on public.support_tickets, public.support_messages to authenticated;

drop policy if exists "support_tickets_select" on public.support_tickets;
create policy "support_tickets_select" on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_support_admin()));

drop policy if exists "support_messages_select" on public.support_messages;
create policy "support_messages_select" on public.support_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_support_admin()));

-- ── 4. Archivio privato delle schermate ───────────────────────────
-- Percorso: <id di chi carica>/<nome casuale>.webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support', 'support', false, 4194304, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- al massimo 40 schermate al giorno per utente (l'admin non ha limite)
create or replace function public.support_can_upload()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    public.is_support_admin()
    or (select count(*) from storage.objects o
        where o.bucket_id = 'support'
          and (storage.foldername(o.name))[1] = (select auth.uid())::text
          and o.created_at > now() - interval '1 day') < 40
  );
$$;

-- si può aprire: ciò che ho caricato io, ciò che è allegato a una mia richiesta; l'admin tutto
create or replace function public.support_can_read_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = (select auth.uid())::text
      or public.is_support_admin()
      or exists (select 1 from public.support_messages m
                 where m.user_id = (select auth.uid()) and p_name = any (m.attachments));
$$;

drop policy if exists "support_files_insert" on storage.objects;
create policy "support_files_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'support'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.support_can_upload());

drop policy if exists "support_files_select" on storage.objects;
create policy "support_files_select" on storage.objects for select to authenticated
  using (bucket_id = 'support' and public.support_can_read_file(name));

-- ── 5. Scrittura: solo da queste funzioni ─────────────────────────
-- interna (nessun client può chiamarla): controlla testo, allegati e frequenza, poi aggiunge il messaggio
create or replace function public.support_add_message(p_ticket uuid, p_owner uuid, p_admin boolean, p_body text, p_files text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me    uuid   := (select auth.uid());
  v_body  text   := btrim(coalesce(p_body, ''));
  v_files text[] := coalesce(p_files, '{}');
  v_id    uuid;
begin
  if char_length(v_body) > 4000 then raise exception 'support:too_long'; end if;
  if cardinality(v_files) > 5 then raise exception 'support:too_many_files'; end if;
  if v_body = '' and cardinality(v_files) = 0 then raise exception 'support:empty'; end if;
  -- gli allegati devono esistere ed essere stati caricati da chi scrive
  if exists (
    select 1 from unnest(v_files) f
    where f is null
       or (storage.foldername(f))[1] is distinct from v_me::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'support' and o.name = f)
  ) then raise exception 'support:bad_file'; end if;
  if not p_admin and (select count(*) from public.support_messages m
                      where m.author_id = v_me and m.created_at > now() - interval '1 minute') >= 12
  then raise exception 'support:too_fast'; end if;

  insert into public.support_messages (ticket_id, user_id, author_id, from_admin, body, attachments)
  values (p_ticket, p_owner, v_me, p_admin, v_body, v_files)
  returning id into v_id;
  return v_id;
end $$;

-- nuova richiesta o nuova chat (se c'è già una chat aperta il messaggio va lì). Restituisce l'id.
create or replace function public.support_open(
  p_kind text, p_subject text, p_category text, p_problems text[], p_body text, p_files text[], p_client jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me       uuid   := (select auth.uid());
  v_problems text[] := coalesce(p_problems, '{}');
  v_client   jsonb  := coalesce(p_client, '{}'::jsonb);
  v_id       uuid;
begin
  if v_me is null then raise exception 'support:login'; end if;
  if p_kind is null or p_kind not in ('ticket', 'chat') then raise exception 'support:bad_kind'; end if;
  if cardinality(v_problems) > 12 or exists (select 1 from unnest(v_problems) x where x is null or char_length(x) > 40)
  then raise exception 'support:bad_problems'; end if;
  if jsonb_typeof(v_client) <> 'object' or char_length(v_client::text) > 2000 then v_client := '{}'::jsonb; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 7));      -- una richiesta per volta per utente

  if p_kind = 'chat' then
    select t.id into v_id from public.support_tickets t
    where t.user_id = v_me and t.kind = 'chat' and t.status <> 'closed'
    order by t.updated_at desc limit 1;
    if v_id is not null then
      perform public.support_reply(v_id, p_body, p_files);
      return v_id;
    end if;
  elsif (select count(*) from public.support_tickets t
         where t.user_id = v_me and t.kind = 'ticket' and t.status <> 'closed') >= 5
  then raise exception 'support:too_many_open'; end if;

  insert into public.support_tickets (user_id, kind, subject, category, problems, client, last_user_at, user_read_at)
  values (v_me, p_kind,
          left(coalesce(nullif(btrim(p_subject), ''), 'Chat'), 120),
          left(coalesce(nullif(btrim(p_category), ''), 'other'), 30),
          v_problems, v_client, now(), now())
  returning id into v_id;
  perform public.support_add_message(v_id, v_me, false, p_body, p_files);
  return v_id;
end $$;

-- risposta: dell'utente alla propria richiesta, oppure dell'admin a quella di chiunque
create or replace function public.support_reply(p_ticket uuid, p_body text, p_files text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me    uuid := (select auth.uid());
  v_owner uuid;
  v_admin boolean;
  v_id    uuid;
begin
  if v_me is null then raise exception 'support:login'; end if;
  select t.user_id into v_owner from public.support_tickets t where t.id = p_ticket for update;
  -- l'admin che scrive in una richiesta aperta da sé vale come utente
  v_admin := v_owner is distinct from v_me and public.is_support_admin();
  if v_owner is null or (v_owner <> v_me and not v_admin) then raise exception 'support:not_found'; end if;

  v_id := public.support_add_message(p_ticket, v_owner, v_admin, p_body, p_files);
  if v_admin then
    update public.support_tickets set status = 'waiting', updated_at = now(), last_admin_at = now(), admin_read_at = now() where id = p_ticket;
  else
    update public.support_tickets
    set status = case when status in ('waiting', 'closed') then 'open' else status end,
        updated_at = now(), last_user_at = now(), user_read_at = now()
    where id = p_ticket;
  end if;
  return v_id;
end $$;

-- segna come letta
create or replace function public.support_mark_read(p_ticket uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  update public.support_tickets set user_read_at = now()
  where id = p_ticket and user_id = v_me and (last_admin_at > user_read_at or user_read_at is null);
  if public.is_support_admin() then
    update public.support_tickets set admin_read_at = now()
    where id = p_ticket and user_id <> v_me and (last_user_at > admin_read_at or admin_read_at is null);
  end if;
end $$;

-- l'utente chiude la propria richiesta
create or replace function public.support_close(p_ticket uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.support_tickets set status = 'closed', updated_at = now()
  where id = p_ticket and user_id = (select auth.uid()) and status <> 'closed';
end $$;

-- ── 6. Solo admin ─────────────────────────────────────────────────
create or replace function public.support_admin_set(p_ticket uuid, p_status text, p_priority text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_support_admin() then raise exception 'support:forbidden' using errcode = '42501'; end if;
  update public.support_tickets
  set status = coalesce(p_status, status), priority = coalesce(p_priority, priority), updated_at = now()
  where id = p_ticket;
end $$;

-- le ultime 300 richieste con il nome di chi scrive e l'anteprima dell'ultimo messaggio
create or replace function public.support_admin_tickets()
returns table (
  id uuid, number bigint, user_id uuid, username text, avatar_url text, kind text, subject text, category text, problems text[],
  status text, priority text, client jsonb, created_at timestamptz, updated_at timestamptz,
  last_user_at timestamptz, last_admin_at timestamptz, user_read_at timestamptz, admin_read_at timestamptz, preview text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_support_admin() then raise exception 'support:forbidden' using errcode = '42501'; end if;
  return query
    select t.id, t.number, t.user_id, p.username, p.avatar_url, t.kind, t.subject, t.category, t.problems,
           t.status, t.priority, t.client, t.created_at, t.updated_at,
           t.last_user_at, t.last_admin_at, t.user_read_at, t.admin_read_at,
           (select left(m.body, 140) from public.support_messages m where m.ticket_id = t.id order by m.created_at desc limit 1)
    from public.support_tickets t
    left join public.profiles p on p.id = t.user_id
    order by t.updated_at desc
    limit 300;
end $$;

-- scheda di chi scrive
create or replace function public.support_admin_user(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_support_admin() then raise exception 'support:forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', u.id, 'email', u.email, 'provider', u.raw_app_meta_data ->> 'provider',
    'registered_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'username', p.username, 'avatar_url', p.avatar_url, 'faction', p.faction, 'level', p.level, 'gold', p.gold,
    'elo', p.elo, 'wins', p.wins, 'losses', p.losses, 'tier', p.subscription_tier,
    'cards', (select coalesce(sum(c.quantity), 0) from public.user_collection c where c.user_id = u.id),
    'decks', (select count(*) from public.user_decks d where d.user_id = u.id),
    'tickets', (select count(*) from public.support_tickets t where t.user_id = u.id)
  ) into v
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_user;
  return v;
end $$;

-- ── 7. Chi può chiamare le funzioni ───────────────────────────────
revoke all on function
  public.is_support_admin(), public.support_can_upload(), public.support_can_read_file(text),
  public.support_add_message(uuid, uuid, boolean, text, text[]),
  public.support_open(text, text, text, text[], text, text[], jsonb),
  public.support_reply(uuid, text, text[]), public.support_mark_read(uuid), public.support_close(uuid),
  public.support_admin_set(uuid, text, text), public.support_admin_tickets(), public.support_admin_user(uuid)
from public, anon, authenticated;
-- support_add_message resta esclusa di proposito
grant execute on function
  public.is_support_admin(), public.support_can_upload(), public.support_can_read_file(text),
  public.support_open(text, text, text, text[], text, text[], jsonb),
  public.support_reply(uuid, text, text[]), public.support_mark_read(uuid), public.support_close(uuid),
  public.support_admin_set(uuid, text, text), public.support_admin_tickets(), public.support_admin_user(uuid)
to authenticated;

-- ── 8. Tempo reale ────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_messages')
  then alter publication supabase_realtime add table public.support_messages; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_tickets')
  then alter publication supabase_realtime add table public.support_tickets; end if;
end $$;

-- Pallino verde "operatore online": canale privato `support-operators`.
-- Chi ha fatto l'accesso può guardare, solo l'admin può risultare presente.
drop policy if exists "support_operators_read" on realtime.messages;
create policy "support_operators_read" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'support-operators' and extension in ('presence', 'broadcast'));
drop policy if exists "support_operators_write" on realtime.messages;
create policy "support_operators_write" on realtime.messages for insert to authenticated
  with check ((select realtime.topic()) = 'support-operators' and extension = 'presence' and (select public.is_support_admin()));

-- ── 9. Operatore (DA COMPLETARE A MANO, non salvare l'indirizzo in questo file) ──
-- insert into public.support_admins (user_id)
-- select id from auth.users where email = 'INDIRIZZO_DELL_ACCOUNT_ADMIN'
-- on conflict do nothing;
--
-- Verifica: deve restituire una riga.
-- select count(*) from public.support_admins;
