# Teleradioimmagine – Paola

Sito statico (HTML/CSS/JS, nessuna dipendenza), pronto per GitHub Pages.

## Struttura

```
index.html            Home
diretta/index.html    Diretta e archivio
radio/index.html      Radio in streaming
contatti/index.html   Contatti
404.html              Pagina di errore
assets/css/style.css  Stile comune
assets/js/config.js   Impostazioni (ID canale YouTube, URL radio)
assets/js/common.js   Script comune (anno, animazioni)
assets/js/tv.js       Script pagina Diretta
assets/js/radio.js    Script pagina Radio
assets/js/contatti.js Contatti da Supabase (pagina, footer, visibilità)
```

## Da fare prima di pubblicare

1. In `assets/js/config.js` inserisci `CHANNEL_ID` (ID canale YouTube, inizia con `UC`).
2. Lo stream radio deve essere `https://`: GitHub Pages è in HTTPS e il browser blocca l'audio `http://` (contenuto misto).
3. Esegui `SUPABASE_CONTATTI.sql` nel SQL Editor di Supabase, poi inserisci telefono, email, sede e testo "Chi siamo" dal pannello (account Programmatore → "Contatti e visibilità"). Da lì puoi anche nascondere i contatti a fine pagina o l'intera pagina Contatti.

## Pubblicazione

Settings → Pages → Deploy from a branch → `main` / root.

I link sono tutti relativi, quindi il sito funziona sia su `utente.github.io/repo/` sia con dominio proprio.
