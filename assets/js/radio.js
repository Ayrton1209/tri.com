// Pagina Radio (usa STREAM da config.js)
var audio = document.getElementById("audio"), play = document.getElementById("play");
var box = document.getElementById("radio-box"), stato = document.getElementById("stato-radio");
var apri = document.getElementById("apri-radio");
var DEST = (typeof RADIO_PAGE !== "undefined" && RADIO_PAGE) ? RADIO_PAGE : STREAM;
apri.href = DEST;
if (DEST !== STREAM) apri.textContent = "Apri il player radio";
// Su una pagina HTTPS il browser blocca gli stream http://: in quel caso si apre in una nuova scheda
var MISTO = location.protocol === "https:" && STREAM.indexOf("http:") === 0;
if (MISTO) {
  apri.hidden = false;
  document.querySelector(".vol").hidden = true;
  stato.textContent = "Si apre in una nuova scheda";
}
function fermaRadio(msg) {
  audio.pause(); audio.removeAttribute("src"); audio.load(); // niente buffer vecchio al riavvio
  play.classList.remove("attivo"); box.classList.remove("in-onda");
  play.setAttribute("aria-label", "Avvia la radio");
  stato.textContent = msg || "Pronta all’ascolto";
  if (msg) apri.hidden = false;
}
play.onclick = function () {
  if (MISTO) { window.open(DEST, "_blank", "noopener"); return; }
  if (play.classList.contains("attivo")) { fermaRadio(); return; }
  stato.textContent = "Connessione in corso…";
  audio.src = STREAM;
  audio.play().then(function () {
    play.classList.add("attivo"); play.setAttribute("aria-label", "Metti in pausa la radio");
  }).catch(function () { fermaRadio("Impossibile avviare lo streaming. Riprova tra poco."); });
};
audio.addEventListener("playing", function(){ box.classList.add("in-onda"); stato.textContent = "● In onda adesso"; });
audio.addEventListener("waiting", function(){ stato.textContent = "Caricamento…"; });
audio.addEventListener("error", function(){ if (audio.getAttribute("src")) fermaRadio("Streaming non raggiungibile al momento."); });
document.getElementById("vol").oninput = function(){ audio.volume = this.value; };
audio.volume = .8;
