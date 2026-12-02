// Pagina Diretta e archivio (usa CHANNEL_ID da config.js)
var liveFrame = document.getElementById("live");
var archFrame = document.getElementById("archivio-video");
var archURL = "";
if (CHANNEL_ID.indexOf("UC") === 0) {
  liveFrame.src = "https://www.youtube.com/embed/live_stream?channel=" + CHANNEL_ID;
  archURL = "https://www.youtube.com/embed/videoseries?list=UU" + CHANNEL_ID.slice(2);
}

var tabD = document.getElementById("tab-diretta"), tabA = document.getElementById("tab-archivio");
var panD = document.getElementById("pan-diretta"), panA = document.getElementById("pan-archivio");
function mostra(archivio) {
  tabD.setAttribute("aria-selected", !archivio); tabA.setAttribute("aria-selected", archivio);
  tabD.tabIndex = archivio ? -1 : 0; tabA.tabIndex = archivio ? 0 : -1;
  panD.hidden = archivio; panA.hidden = !archivio;
  if (archivio && archURL && !archFrame.src) archFrame.src = archURL; // carica solo quando serve
  if (archivio && liveFrame.src) liveFrame.src = liveFrame.src;       // ferma la diretta
}
tabD.onclick = function(){ mostra(false); };
tabA.onclick = function(){ mostra(true); };
[tabD, tabA].forEach(function(t){
  t.addEventListener("keydown", function(e){
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { var a = t === tabD; mostra(a); (a ? tabA : tabD).focus(); }
  });
});
// Link diretto all'archivio: diretta/index.html#archivio
if (location.hash === "#archivio") mostra(true);
