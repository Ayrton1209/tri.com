// Pagina Radio (usa STREAM da config.js)
var audio = document.getElementById("audio"), play = document.getElementById("play");
var box = document.getElementById("radio-box"), stato = document.getElementById("stato-radio");
var DEST = (typeof RADIO_PAGE !== "undefined" && RADIO_PAGE) ? RADIO_PAGE : STREAM;
// Su una pagina HTTPS il browser blocca gli stream http://: in quel caso l'audio parte in una piccola finestra dedicata
var MISTO = location.protocol === "https:" && STREAM.indexOf("http:") === 0;
var finestra = null, controllo = null;
if (MISTO) { document.querySelector(".vol").hidden = true; stato.textContent = "Premi play per ascoltare"; }

function ui(acceso, msg) {
  play.classList.toggle("attivo", acceso);
  box.classList.toggle("in-onda", acceso);
  play.setAttribute("aria-pressed", acceso ? "true" : "false");
  play.setAttribute("aria-label", acceso ? "Metti in pausa la radio" : "Avvia la radio");
  if (msg) stato.textContent = msg;
}
function fermaRadio(msg) {
  audio.pause(); audio.removeAttribute("src"); audio.load(); // niente buffer vecchio al riavvio
  clearInterval(controllo);
  if (finestra && !finestra.closed) finestra.close();
  finestra = null;
  ui(false, msg || "Pronta all’ascolto");
}
play.onclick = function () {
  if (play.classList.contains("attivo")) { fermaRadio(); return; }
  if (MISTO) {
    finestra = window.open(DEST, "radio_immagine", "popup=yes,width=440,height=260");
    if (!finestra) { ui(false, "Il browser ha bloccato la finestra: consenti i popup per questo sito"); return; }
    ui(true, "● In onda adesso");
    clearInterval(controllo);
    controllo = setInterval(function () { if (!finestra || finestra.closed) fermaRadio(); }, 700);
    return;
  }
  stato.textContent = "Connessione in corso…";
  audio.src = STREAM;
  audio.play().then(function () { ui(true); }).catch(function () { fermaRadio("Impossibile avviare lo streaming. Riprova tra poco."); });
};
audio.addEventListener("playing", function(){ box.classList.add("in-onda"); stato.textContent = "● In onda adesso"; });
audio.addEventListener("waiting", function(){ stato.textContent = "Caricamento…"; });
audio.addEventListener("error", function(){ if (audio.getAttribute("src")) fermaRadio("Streaming non raggiungibile al momento."); });
document.getElementById("vol").oninput = function(){ audio.volume = this.value; };
audio.volume = .8;
