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
assets/js/link.js     Riconosce link YouTube/Facebook (sito e pannello)
assets/js/tv.js       Script pagina Diretta
assets/js/radio.js    Script pagina Radio
```

## Da fare prima di pubblicare

1. In `assets/js/config.js` inserisci `CHANNEL_ID` (ID canale YouTube, inizia con `UC`).
2. Radio: il pulsante apre lo streaming `http://` (o `RADIO_PAGE`) in una nuova scheda, perché GitHub Pages è in HTTPS e il browser blocca l'audio `http://` dentro la pagina.
3. In `contatti/index.html` sostituisci telefono ed email.

## Pubblicazione

Settings → Pages → Deploy from a branch → `main` / root.

I link sono tutti relativi, quindi il sito funziona sia su `utente.github.io/repo/` sia con dominio proprio.

## Diretta, archivio e pannello regia

- `data/stato.json` – stato della diretta (`live` true/false, `titolo`, `link` YouTube o Facebook, `messaggio`). Lo scrive il pannello.
- `data/archivio.json` – elenco puntate. Lo riempie la GitHub Action `.github/workflows/archivio.yml` (ogni 30 min, dal feed del canale) e si può modificare dal pannello. Se è vuoto il sito usa la playlist YouTube come ripiego.
- `studio-q7x4k2/` – pannello regia, raggiungibile dal lucchetto quasi invisibile nel piè di pagina (in basso a destra) e `noindex`. Rinomina la cartella se vuoi un indirizzo diverso (cambia anche il nome in `admin.js`, funzione `guess`). La vera protezione è il token GitHub (fine-grained, solo questo repository, *Contents: Read and write*), cifrato nel browser con una password.
- Dopo il primo caricamento: scheda Actions → "Aggiorna archivio YouTube" → Run workflow, per popolare subito l'archivio.
