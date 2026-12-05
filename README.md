# Teleradioimmagine – Paola (Cloudflare Workers + D1)

Sito statico in `public/` + piccola API in `src/worker.js` (login, permessi, database D1).
Nessun servizio esterno: tutto su Cloudflare.

```
public/           sito (HTML/CSS/JS) servito direttamente da Cloudflare
src/worker.js     API /api/*  (login, ruoli admin/programmatore, diretta, archivio, config, contatti)
migrations/       schema database D1
scripts/          crea-utente.mjs, esporta-supabase.mjs
legacy-supabase/  vecchi SQL di Supabase (solo riferimento, non pubblicati)
wrangler.jsonc    configurazione Cloudflare
```

## Migrazione (una sola volta, dal PC)

Serve Node 20+. Nella cartella del progetto: `npm install`, poi `npx wrangler login`.

1. **Crea il database**
   `npx wrangler d1 create tri-com`
   Copia il `database_id` stampato in `wrangler.jsonc` (campo `database_id`).
2. **Crea le tabelle**
   `npx wrangler d1 migrations apply DB --remote`
3. **Porta i dati da Supabase**
   ```
   SUPABASE_URL=https://zhovlfbxncuoqbwhnehr.supabase.co SUPABASE_SERVICE_KEY=<service_role key> node scripts/esporta-supabase.mjs > migrazione-dati.sql
   npx wrangler d1 execute tri-com --remote --file migrazione-dati.sql
   ```
   La `service_role key` è in Supabase → Project Settings → API. Non va mai committata né messa nel sito.
4. **Ricrea gli utenti** (le password di Supabase non sono esportabili: se ne scelgono di nuove)
   ```
   node scripts/crea-utente.mjs tua@email.it programmatore > utente-prog.sql
   npx wrangler d1 execute tri-com --remote --file utente-prog.sql
   node scripts/crea-utente.mjs regia@email.it admin > utente-admin.sql
   npx wrangler d1 execute tri-com --remote --file utente-admin.sql
   ```
5. **Segreto di sessione**: `npx wrangler secret put JWT_SECRET` (incolla una stringa casuale lunga, es. `openssl rand -base64 48`).
6. **Pubblica**: `git push` (la build Cloudflare collegata a GitHub esegue `npx wrangler deploy`).
   Le migrazioni del database NON partono da sole: se in futuro cambi `migrations/`, lancia il punto 2.

Quando tutto funziona, puoi spegnere/eliminare il progetto Supabase.

## Sviluppo locale
```
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```
(per avere un utente in locale usa `--local` al posto di `--remote` nei comandi del punto 4)

## Note
- Il pannello è su `/studio-q7x4k2/` (non indicizzato). Sessione: cookie HttpOnly di 8 ore; dopo 8 login falliti l'IP è bloccato 15 minuti.
- La chiave API di YouTube ora non è più leggibile dai visitatori (con Supabase lo era).
- L'importazione dei video da YouTube ora è eseguita dal server (non serve più `rss2json`).
- Lo streaming radio è `http://`: su un sito HTTPS il browser lo blocca (vale come su GitHub Pages). Il sito usa già la finestra popup di ripiego; la soluzione definitiva è avere lo stream in `https://`.

## Percorso senza terminale (solo dal sito Cloudflare)
Utenti: imposta il segreto `SETUP_KEY`, apri `/setup/` sul sito e crea gli utenti dal browser; poi **elimina** `SETUP_KEY`.
