# Teleradioimmagine – Paola (Versione Dinamica Multi-Utente)

Portale ufficiale per le dirette del Consiglio Comunale, degli eventi cittadini e dell'archivio video YouTube.

## Novità di questa versione

1. **Login multi-utente con privilegi separati (`admin` e `programmatore`)** tramite **Supabase Auth + Row Level Security (RLS)**:
   - **Admin**: accende/spegne la diretta, imposta titolo e link (YouTube/Facebook), importa i video dal canale YouTube e spunta quali video rendere **visibili** o **nascosti** nell'archivio pubblico.
   - **Programmatore**: ha tutti i permessi dell'Admin più la sezione riservata **Configurazione Tecnica** (ID canale YouTube, YouTube API Key, URL streaming radio).
2. **Pubblicazione istantanea**: lo stato della diretta e la selezione dei video nell'archivio si aggiornano in tempo reale senza dover ricompilare GitHub Pages.
3. **Sostenibilità per 500–1.000+ spettatori contemporanei**:
   - Il flusso video resta su YouTube/Facebook (banda illimitata).
   - Il sito statico va su **Cloudflare Pages** (banda illimitata gratuita) o **GitHub Pages**.
   - Il polling di controllo stato diretta usa un intervallo sfalsato (jitter 60–75s) per evitare picchi simultanei sul database.

## File inclusi per il caricamento su GitHub

- `SUPABASE_SETUP.sql`: script da incollare una sola volta nell'SQL Editor di Supabase per creare tabelle e regole di sicurezza.
- `assets/js/config.js`: inserisci qui `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
- `assets/js/tv.js`: carica diretta e archivio filtrato (`visibile = true`) da Supabase (con ripiego sui JSON locali se Supabase non è ancora collegato).
- `studio-q7x4k2/index.html` e `studio-q7x4k2/admin.js`: nuovo pannello di regia con login email/password, gestione diretta, lista video YouTube con toggle visibilità e area riservata programmatore.
