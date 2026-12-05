-- ============================================================================
-- SETUP DATABASE SUPABASE PER TELERADIOIMMAGINE (DIRETTA + ARCHIVIO + RUOLI)
-- Incolla tutto questo script nel "SQL Editor" di Supabase e premi RUN.
-- ============================================================================

-- 1. Tabella ruoli utenti ('admin' oppure 'programmatore')
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'programmatore')),
  created_at timestamptz default now()
);

-- 2. Stato della diretta (riga unica con id = 1)
create table if not exists public.diretta_stato (
  id int primary key check (id = 1),
  live boolean not null default false,
  titolo text not null default '',
  link text not null default '',
  messaggio text not null default '',
  aggiornato_at timestamptz default now()
);

insert into public.diretta_stato (id, live, titolo, link, messaggio)
values (1, false, '', '', 'In questo momento non siamo in diretta. Rivedi le sedute e gli eventi nell’archivio.')
on conflict (id) do nothing;

-- 3. Archivio video YouTube selezionabili
create table if not exists public.archivio_video (
  youtube_id text primary key,
  titolo text not null,
  data_pubblicazione date not null default current_date,
  categoria text not null default 'Consiglio Comunale',
  visibile boolean not null default true,
  created_at timestamptz default now()
);

-- 4. Configurazione tecnica del sito (modificabile SOLO dal programmatore)
create table if not exists public.site_config (
  id int primary key check (id = 1),
  channel_id text not null default 'UC9AGO4T4UjaQx_KNArPCwuQ',
  youtube_api_key text not null default '',
  stream_url text not null default 'http://95.231.252.179:3090/studio.mp3',
  radio_page text not null default ''
);

insert into public.site_config (id, channel_id, stream_url)
values (1, 'UC9AGO4T4UjaQx_KNArPCwuQ', 'http://95.231.252.179:3090/studio.mp3')
on conflict (id) do nothing;

-- ============================================================================
-- SICUREZZA ROW LEVEL SECURITY (RLS) - PERMESSI REALI LATO SERVER
-- ============================================================================
alter table public.user_roles enable row level security;
alter table public.diretta_stato enable row level security;
alter table public.archivio_video enable row level security;
alter table public.site_config enable row level security;

-- Funzione helper per controllare il ruolo dell'utente loggato
create or replace function public.has_role(target_roles text[])
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = any(target_roles)
  );
$$;

-- Policy user_roles: ogni utente loggato può leggere solo il proprio ruolo
drop policy if exists "Leggi proprio ruolo" on public.user_roles;
create policy "Leggi proprio ruolo" on public.user_roles
  for select to authenticated
  using (user_id = auth.uid());

-- Policy diretta_stato: tutti (anche visitatori non loggati) possono leggere; admin e programmatore possono modificare
drop policy if exists "Lettura pubblica diretta" on public.diretta_stato;
create policy "Lettura pubblica diretta" on public.diretta_stato
  for select to anon, authenticated
  using (true);

drop policy if exists "Modifica diretta admin e programmatore" on public.diretta_stato;
create policy "Modifica diretta admin e programmatore" on public.diretta_stato
  for update to authenticated
  using (public.has_role(array['admin', 'programmatore']))
  with check (public.has_role(array['admin', 'programmatore']));

-- Policy archivio_video: visitatori leggono solo i video visibili; admin e programmatore gestiscono tutto
drop policy if exists "Lettura pubblica video visibili" on public.archivio_video;
create policy "Lettura pubblica video visibili" on public.archivio_video
  for select to anon
  using (visibile = true);

drop policy if exists "Gestione completa archivio staff" on public.archivio_video;
create policy "Gestione completa archivio staff" on public.archivio_video
  for all to authenticated
  using (public.has_role(array['admin', 'programmatore']))
  with check (public.has_role(array['admin', 'programmatore']));

-- Policy site_config:
-- - Visitatori leggono la config base (esclusa la api key, protetta a livello applicativo o vista)
-- - SOLO il 'programmatore' può modificare site_config!
drop policy if exists "Lettura pubblica config" on public.site_config;
create policy "Lettura pubblica config" on public.site_config
  for select to anon, authenticated
  using (true);

drop policy if exists "Modifica config solo programmatore" on public.site_config;
create policy "Modifica config solo programmatore" on public.site_config
  for update to authenticated
  using (public.has_role(array['programmatore']))
  with check (public.has_role(array['programmatore']));

-- ============================================================================
-- DOPO AVER CREATO I 2 UTENTI IN SUPABASE (Authentication -> Users -> Add user):
-- Sostituisci gli UUID qui sotto con gli ID reali dei due utenti ed esegui:
--
-- insert into public.user_roles (user_id, role) values
--   ('UUID-UTENTE-PROGRAMMATORE', 'programmatore'),
--   ('UUID-UTENTE-ADMIN', 'admin');
-- ============================================================================

-- ============================================================================
-- 5. CONTATTI (vedi anche SUPABASE_CONTATTI.sql)
-- ============================================================================
create table if not exists public.site_contatti (
  id int primary key check (id = 1),
  telefono text not null default '',
  email text not null default '',
  sede text not null default E'Paola (CS)\nCalabria',
  chi_siamo text not null default 'Teleradioimmagine racconta il territorio con dirette televisive, archivio delle puntate e radio in streaming.',
  mostra_footer boolean not null default true,   -- contatti a fine pagina (footer di ogni pagina)
  mostra_pagina boolean not null default true,   -- pagina "Contatti" (menu, home e pagina stessa)
  aggiornato_at timestamptz default now()
);

insert into public.site_contatti (id) values (1) on conflict (id) do nothing;

alter table public.site_contatti enable row level security;

-- I visitatori leggono (i contatti sono pubblici per natura)
drop policy if exists "Lettura pubblica contatti" on public.site_contatti;
create policy "Lettura pubblica contatti" on public.site_contatti
  for select to anon, authenticated
  using (true);

-- Solo il programmatore può modificarli
drop policy if exists "Modifica contatti solo programmatore" on public.site_contatti;
create policy "Modifica contatti solo programmatore" on public.site_contatti
  for update to authenticated
  using (public.has_role(array['programmatore']))
  with check (public.has_role(array['programmatore']));
