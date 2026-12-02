// Pagina Radio: il pulsante rimanda allo streaming (RADIO_PAGE se presente, altrimenti STREAM da config.js)
document.getElementById("apri-radio").href = (typeof RADIO_PAGE !== "undefined" && RADIO_PAGE) ? RADIO_PAGE : STREAM;
