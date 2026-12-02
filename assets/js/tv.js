// Pagina Diretta e archivio (usa CHANNEL_ID da config.js)
// Stato della diretta: data/stato.json (lo cambia il pannello admin)
// Archivio: data/archivio.json (lo aggiorna la GitHub Action e il pannello admin)
var $ = function (id) { return document.getElementById(id); };
var liveFrame = $("live"), liveHls = $("live-hls"), liveOff = $("live-off"), liveMsg = $("live-msg");
var archFrame = $("archivio-video"), archGrid = $("archivio-lista"), archPlayer = $("archivio-player");
var tabD = $("tab-diretta"), tabA = $("tab-archivio"), panD = $("pan-diretta"), panA = $("pan-archivio");
var HAS_CH = CHANNEL_ID.indexOf("UC") === 0;
var YT_CANALE = HAS_CH ? "https://www.youtube.com/channel/" + CHANNEL_ID + "/videos" : "https://www.youtube.com/";
$("yt-canale").href = YT_CANALE;

function leggi(nome) {
  return fetch("../data/" + nome + "?t=" + Date.now(), { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
}
function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : s; return d.innerHTML; }

/* ---------- DIRETTA ---------- */
var liveKey = "", hlsObj = null;
function fermaHls() {
  if (hlsObj) { hlsObj.destroy(); hlsObj = null; }
  liveHls.pause(); liveHls.removeAttribute("src"); liveHls.load();
}
function mostraLive(cosa) { // "yt" | "hls" | "off"
  liveFrame.hidden = cosa !== "yt"; liveHls.hidden = cosa !== "hls"; liveOff.hidden = cosa !== "off";
  document.querySelector(".pallino").classList.toggle("spento", cosa === "off");
}
function avviaHls(url) {
  fermaHls();
  if (liveHls.canPlayType("application/vnd.apple.mpegurl")) { liveHls.src = url; liveHls.play().catch(function () {}); return; }
  var s = document.createElement("script");
  s.src = "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.8/hls.min.js";
  s.onload = function () {
    if (!window.Hls || !Hls.isSupported()) return;
    hlsObj = new Hls(); hlsObj.loadSource(url); hlsObj.attachMedia(liveHls);
    hlsObj.on(Hls.Events.MANIFEST_PARSED, function () { liveHls.play().catch(function () {}); });
  };
  document.head.appendChild(s);
}
function idYouTube(v) {
  v = (v || "").trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  var m = v.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : "";
}
function applicaStato(st) {
  st = st || {};
  var modo = st.modo || "auto", key = JSON.stringify([modo, st.link, st.hls, st.messaggio]);
  if (key === liveKey) return;          // niente cambiamenti: non ricaricare il player
  liveKey = key;
  fermaHls(); liveFrame.removeAttribute("src");
  var id = modo === "link" ? idYouTube(st.link) : "";
  if (modo === "link" && id) {
    liveFrame.src = "https://www.youtube.com/embed/" + id + "?rel=0"; mostraLive("yt");
  } else if (modo === "hls" && /^https:\/\//.test(st.hls || "")) {
    avviaHls(st.hls); mostraLive("hls");
  } else if (modo === "auto" && HAS_CH) {
    liveFrame.src = "https://www.youtube.com/embed/live_stream?channel=" + CHANNEL_ID; mostraLive("yt");
  } else {
    liveMsg.textContent = st.messaggio || "In questo momento non siamo in diretta. Rivedi le puntate nell’archivio.";
    mostraLive("off");
  }
}
function aggiornaStato() {
  leggi("stato.json").then(applicaStato).catch(function () { if (!liveKey) applicaStato({ modo: "auto" }); });
}
aggiornaStato();
setInterval(function () { if (!document.hidden && !panD.hidden) aggiornaStato(); }, 60000);
$("vai-archivio").onclick = function () { mostra(true); };

/* ---------- ARCHIVIO ---------- */
var archCaricato = false;
function playlistFallback() {
  archGrid.hidden = true;
  if (HAS_CH) archFrame.src = "https://www.youtube.com/embed/videoseries?list=UU" + CHANNEL_ID.slice(2);
  archPlayer.hidden = !HAS_CH;
}
function riproduci(v) {
  archPlayer.hidden = false;
  archFrame.src = "https://www.youtube.com/embed/" + v.id + "?autoplay=1&rel=0";
  $("arch-titolo").textContent = v.titolo || "";
  $("arch-yt").href = "https://www.youtube.com/watch?v=" + v.id;
  archPlayer.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function caricaArchivio() {
  if (archCaricato) return; archCaricato = true;
  leggi("archivio.json").then(function (lista) {
    lista = (lista || []).filter(function (v) { return v && idYouTube(v.id); });
    if (!lista.length) return playlistFallback();
    lista.sort(function (a, b) { return (b.data || "").localeCompare(a.data || ""); });
    archGrid.innerHTML = lista.map(function (v, i) {
      var d = v.data ? new Date(v.data).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "";
      return '<button class="vid" data-i="' + i + '"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(v.id) + '/mqdefault.jpg">' +
        '<span class="vt">' + esc(v.titolo || "Puntata") + '</span><span class="vd">' + esc(d) + '</span></button>';
    }).join("");
    archGrid.onclick = function (e) {
      var b = e.target.closest(".vid"); if (b) riproduci(lista[+b.dataset.i]);
    };
    $("arch-ps").hidden = false; // nota per la lista
    archPlayer.hidden = true;
  }).catch(playlistFallback);
}

/* ---------- SCHEDE ---------- */
function mostra(archivio) {
  tabD.setAttribute("aria-selected", !archivio); tabA.setAttribute("aria-selected", archivio);
  tabD.tabIndex = archivio ? -1 : 0; tabA.tabIndex = archivio ? 0 : -1;
  panD.hidden = archivio; panA.hidden = !archivio;
  if (archivio) {
    caricaArchivio();
    if (liveFrame.src) liveFrame.src = liveFrame.src; // ferma la diretta
    liveHls.pause();
  } else {
    aggiornaStato();
    if (!liveHls.hidden && liveHls.src) liveHls.play().catch(function () {});
    archFrame.removeAttribute("src");                // ferma l'archivio
  }
}
tabD.onclick = function () { mostra(false); };
tabA.onclick = function () { mostra(true); };
[tabD, tabA].forEach(function (t) {
  t.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { var a = t === tabD; mostra(a); (a ? tabA : tabD).focus(); }
  });
});
// Link diretto all'archivio: diretta/index.html#archivio
if (location.hash === "#archivio") mostra(true);
window.addEventListener("hashchange", function () { mostra(location.hash === "#archivio"); });
