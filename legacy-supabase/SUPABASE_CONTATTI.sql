-- ============================================================================
-- CONTATTI MODIFICABILI DAL PANNELLO PROGRAMMATORE
-- Incolla nel "SQL Editor" di Supabase e premi RUN (si può rilanciare senza danni).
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
