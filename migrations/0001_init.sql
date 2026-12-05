-- Schema D1 (equivalente di SUPABASE_SETUP.sql + SUPABASE_CONTATTI.sql)
-- Autenticazione e ruoli: tabella "users" (sostituisce auth.users + user_roles).
-- I permessi (prima RLS) sono ora applicati dal Worker in src/worker.js.

create table if not exists users (
  id integer primary key autoincrement,
  email text not null unique,
  password_hash text not null,
  role text not null check (role in ('admin', 'programmatore')),
  created_at text not null default (datetime('now'))
);

create table if not exists login_fail (
  ip text not null,
  ts integer not null
);
create index if not exists idx_login_fail_ip on login_fail (ip);

create table if not exists diretta_stato (
  id integer primary key check (id = 1),
  live integer not null default 0,
  titolo text not null default '',
  link text not null default '',
  messaggio text not null default '',
  aggiornato_at text default (datetime('now'))
);
insert or ignore into diretta_stato (id, live, messaggio)
values (1, 0, 'In questo momento non siamo in diretta. Rivedi le sedute e gli eventi nell’archivio.');

create table if not exists archivio_video (
  youtube_id text primary key,
  titolo text not null,
  data_pubblicazione text not null default (date('now')),
  categoria text not null default 'Consiglio Comunale',
  visibile integer not null default 1,
  created_at text default (datetime('now'))
);
create index if not exists idx_archivio_data on archivio_video (visibile, data_pubblicazione desc);

create table if not exists site_config (
  id integer primary key check (id = 1),
  channel_id text not null default '',
  youtube_api_key text not null default '',
  stream_url text not null default '',
  radio_page text not null default ''
);
insert or ignore into site_config (id, channel_id, stream_url)
values (1, 'UC9AGO4T4UjaQx_KNArPCwuQ', 'http://95.231.252.179:3090/studio.mp3');

create table if not exists site_contatti (
  id integer primary key check (id = 1),
  telefono text not null default '',
  email text not null default '',
  sede text not null default 'Paola (CS)
Calabria',
  chi_siamo text not null default 'Teleradioimmagine racconta il territorio con dirette televisive, archivio delle puntate e radio in streaming.',
  mostra_footer integer not null default 1,
  mostra_pagina integer not null default 1,
  aggiornato_at text default (datetime('now'))
);
insert or ignore into site_contatti (id) values (1);
