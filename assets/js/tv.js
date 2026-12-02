// Pagina Diretta e archivio (usa CHANNEL_ID da config.js)
// Stato della diretta: data/stato.json (lo cambia il pannello regia)
// Archivio: data/archivio.json (lo aggiorna la GitHub Action e il pannello admin)
var $ = function (id) { return document.getElementById(id); };
var liveFrame = $("live"), liveOff = $("live-off"), liveMsg = $("live-msg");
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
// stato.json: { live: true|false, titolo, link (YouTube o Facebook), messaggio }
var liveKey = "", liveUrl = "";
function mostraLive(acceso) {
  liveFrame.hidden = !acceso; liveOff.hidden = acceso;
  $("live-info").hidden = !acceso; $("live-origine").hidden = !acceso;
  document.querySelector(".tabs .pallino").classList.toggle("spento", !acceso);
}
function applicaStato(st) {
  st = st || {};
  var key = JSON.stringify([st.live, st.titolo, st.link, st.messaggio]);
  if (key === liveKey) return;          // niente cambiamenti: non ricaricare il player
  liveKey = key;
  liveFrame.removeAttribute("src");
  var l = st.live ? riconosciLink(st.link) : null;
  if (l) {
    liveUrl = l.embed; liveFrame.src = liveUrl;
    $("live-titolo").textContent = st.titolo || "Diretta in corso";
    $("live-apri").href = st.link; $("live-apri").textContent = "Non parte? Aprila su " + l.nome + " →";
    mostraLive(true);
  } else {
    liveUrl = "";
    liveMsg.textContent = st.messaggio || "In questo momento non siamo in diretta. Rivedi le puntate nell’archivio.";
    mostraLive(false);
  }
}
function aggiornaStato() {
  leggi("stato.json").then(applicaStato).catch(function () { if (!liveKey) applicaStato({ live: false }); });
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
    liveFrame.removeAttribute("src");                // ferma la diretta
  } else {
    if (liveUrl) liveFrame.src = liveUrl;            // riprende la diretta
    aggiornaStato();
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
