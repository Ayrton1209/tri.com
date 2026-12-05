// Lettore radio (pagina Radio).
// Se lo streaming è http:// (il browser lo bloccherebbe su un sito https) l'audio passa da /api/radio, che lo ripropone in https.
// Se anche così non parte, si apre la piccola finestra dedicata (come prima).
(function () {
  var audio = document.getElementById("audio"), play = document.getElementById("play");
  var box = document.getElementById("radio-box"), stato = document.getElementById("stato-radio");
  if (!audio || !play || !box) return;

  var stream = (typeof STREAM !== "undefined" ? STREAM : "");
  var pagina = (typeof RADIO_PAGE !== "undefined" ? RADIO_PAGE : "");
  var finestra = null, controllo = null;
  var volBox = document.querySelector(".vol");

  // Indirizzi aggiornati dal pannello (Configurazione tecnica)
  fetch("/api/config", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
    if (!c) return;
    if (c.stream_url) stream = c.stream_url;
    if (c.radio_page !== null && c.radio_page !== undefined) pagina = c.radio_page;
  }).catch(function () {});

  function sorgente() { return /^https:/i.test(stream) ? stream : "/api/radio"; }

  function ui(acceso, msg) {
    play.classList.toggle("attivo", acceso);
    box.classList.toggle("in-onda", acceso);
    play.setAttribute("aria-pressed", acceso ? "true" : "false");
    play.setAttribute("aria-label", acceso ? "Metti in pausa la radio" : "Avvia la radio");
    if (msg) stato.textContent = msg;
  }
  function svuotaAudio() { audio.pause(); audio.removeAttribute("src"); audio.load(); }
  function ferma(msg) {
    svuotaAudio();
    clearInterval(controllo);
    if (finestra && !finestra.closed) finestra.close();
    finestra = null;
    if (volBox) volBox.hidden = false;
    ui(false, msg || "Pronta all’ascolto");
  }
  function apriFinestra() {
    var dest = pagina || stream;
    if (!dest) { ferma("Streaming non disponibile al momento."); return; }
    finestra = window.open(dest, "radio_immagine", "popup=yes,width=440,height=260");
    if (!finestra) { ui(false, "Il browser ha bloccato la finestra: consenti i popup per questo sito"); return; }
    if (volBox) volBox.hidden = true; // nella finestra dedicata il volume si regola lì
    ui(true, "● In onda adesso");
    clearInterval(controllo);
    controllo = setInterval(function () { if (!finestra || finestra.closed) ferma(); }, 700);
  }
  // Il lettore integrato non è riuscito a partire
  function ripiego() {
    if (!audio.getAttribute("src")) return; // già gestito
    svuotaAudio();
    if (!/^https:/i.test(stream) && (pagina || stream)) apriFinestra();
    else ferma("Streaming non raggiungibile al momento.");
  }

  play.onclick = function () {
    if (play.classList.contains("attivo")) { ferma(); return; }
    stato.textContent = "Connessione in corso…";
    audio.src = sorgente();
    audio.play().then(function () { ui(true); }).catch(ripiego);
  };
  audio.addEventListener("playing", function () { box.classList.add("in-onda"); stato.textContent = "● In onda adesso"; });
  audio.addEventListener("waiting", function () { stato.textContent = "Caricamento…"; });
  audio.addEventListener("error", ripiego);
  var vol = document.getElementById("vol");
  if (vol) vol.oninput = function () { audio.volume = this.value; };
  audio.volume = .8;
})();
