// Pagina Diretta e archivio (Teleradioimmagine)
// Legge in tempo reale da Supabase (se configurato in config.js) con ripiego automatico su data/stato.json e data/archivio.json.
var $ = function (id) { return document.getElementById(id); };
var liveFrame = $("live"), liveOff = $("live-off"), liveMsg = $("live-msg");
var archFrame = $("archivio-video"), archGrid = $("archivio-lista"), archPlayer = $("archivio-player");
var tabD = $("tab-diretta"), tabA = $("tab-archivio"), panD = $("pan-diretta"), panA = $("pan-archivio");

var cfgRuntime = {
  channelId: (typeof CHANNEL_ID !== "undefined" ? CHANNEL_ID : ""),
  stream: (typeof STREAM !== "undefined" ? STREAM : ""),
  radioPage: (typeof RADIO_PAGE !== "undefined" ? RADIO_PAGE : "")
};

var HAS_SB = (typeof SUPABASE_URL !== "undefined" && SUPABASE_URL && typeof SUPABASE_ANON_KEY !== "undefined" && SUPABASE_ANON_KEY);

function aggiornLinkCanale() {
  var hasCh = cfgRuntime.channelId && cfgRuntime.channelId.indexOf("UC") === 0;
  $("yt-canale").href = hasCh ? "https://www.youtube.com/channel/" + cfgRuntime.channelId + "/videos" : "https://www.youtube.com/";
}
aggiornLinkCanale();

function sbFetch(path) {
  var base = SUPABASE_URL.replace(/\/$/, "");
  return fetch(base + "/rest/v1/" + path, {
    headers: {
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": "Bearer " + SUPABASE_ANON_KEY
    },
    cache: "no-store"
  }).then(function (r) {
    if (!r.ok) throw new Error("Supabase HTTP " + r.status);
    return r.json();
  });
}

function leggiLocale(nome) {
  return fetch("../data/" + nome + "?t=" + Date.now(), { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
}

function esc(s) {
  var d = document.createElement("div");
  d.textContent = s == null ? "" : s;
  return d.innerHTML;
}

function idValidoYT(val) {
  var l = riconosciLink(val);
  return (l && l.tipo === "yt") ? l.id : "";
}

/* ---------- CONFIGURAZIONE DINAMICA (opzionale da Supabase) ---------- */
function caricaConfigDinamica() {
  if (!HAS_SB) return Promise.resolve();
  return sbFetch("site_config?id=eq.1&select=channel_id,stream_url,radio_page").then(function (rows) {
    if (rows && rows[0]) {
      if (rows[0].channel_id) cfgRuntime.channelId = rows[0].channel_id;
      if (rows[0].stream_url) cfgRuntime.stream = rows[0].stream_url;
      if (rows[0].radio_page !== null) cfgRuntime.radioPage = rows[0].radio_page;
      aggiornLinkCanale();
    }
  }).catch(function () {});
}

/* ---------- DIRETTA ---------- */
var liveKey = "", liveUrl = "";
function mostraLive(acceso) {
  liveFrame.hidden = !acceso; liveOff.hidden = acceso;
  $("live-info").hidden = !acceso; $("live-origine").hidden = !acceso;
  document.querySelector(".tabs .pallino").classList.toggle("spento", !acceso);
}

function applicaStato(st) {
  st = st || {};
  var key = JSON.stringify([st.live, st.titolo, st.link, st.messaggio]);
  if (key === liveKey) return; // Nessun cambiamento: non ricarica l'iframe video
  liveKey = key;
  liveFrame.removeAttribute("src");
  var l = st.live ? riconosciLink(st.link) : null;
  if (l) {
    liveUrl = l.embed;
    liveFrame.src = liveUrl;
    $("live-titolo").textContent = st.titolo || "Diretta in corso";
    $("live-apri").href = st.link;
    $("live-apri").textContent = "Non parte? Aprila su " + l.nome + " →";
    mostraLive(true);
  } else {
    liveUrl = "";
    liveMsg.textContent = st.messaggio || "In questo momento non siamo in diretta. Rivedi le sedute e gli eventi nell’archivio.";
    mostraLive(false);
  }
}

function aggiornaStato() {
  var p = HAS_SB
    ? sbFetch("diretta_stato?id=eq.1&select=live,titolo,link,messaggio").then(function (rows) { return rows && rows[0] ? rows[0] : { live: false }; })
    : leggiLocale("stato.json");
  p.then(applicaStato).catch(function () {
    if (!liveKey) applicaStato({ live: false });
  });
}

caricaConfigDinamica().then(aggiornaStato);

// Controlla stato ogni ~60s + jitter casuale (0-15s) per distribuire le richieste se ci sono 1000 utenti connessi
var intervalloPoll = 60000 + Math.floor(Math.random() * 15000);
setInterval(function () {
  if (!document.hidden && !panD.hidden) aggiornaStato();
}, intervalloPoll);

$("vai-archivio").onclick = function () { mostra(true); };

/* ---------- ARCHIVIO ---------- */
var archCaricato = false;
function playlistFallback() {
  archGrid.hidden = true;
  var hasCh = cfgRuntime.channelId && cfgRuntime.channelId.indexOf("UC") === 0;
  if (hasCh) archFrame.src = "https://www.youtube.com/embed/videoseries?list=UU" + cfgRuntime.channelId.slice(2);
  archPlayer.hidden = !hasCh;
}

function riproduci(v) {
  archPlayer.hidden = false;
  archFrame.src = "https://www.youtube.com/embed/" + v.id + "?autoplay=1&rel=0";
  $("arch-titolo").textContent = v.titolo || "";
  $("arch-yt").href = "https://www.youtube.com/watch?v=" + v.id;
  archPlayer.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function caricaArchivio() {
  if (archCaricato) return;
  archCaricato = true;
  var p = HAS_SB
    ? sbFetch("archivio_video?visibile=eq.true&select=youtube_id,titolo,data_pubblicazione,categoria&order=data_pubblicazione.desc").then(function (rows) {
        return (rows || []).map(function (r) {
          return { id: r.youtube_id, titolo: r.titolo, data: r.data_pubblicazione, categoria: r.categoria, visibile: true };
        });
      })
    : leggiLocale("archivio.json");

  p.then(function (lista) {
    lista = (lista || []).filter(function (v) {
      return v && idValidoYT(v.id) && v.visibile !== false;
    });
    if (!lista.length) return playlistFallback();
    lista.sort(function (a, b) { return (b.data || "").localeCompare(a.data || ""); });
    archGrid.innerHTML = lista.map(function (v, i) {
      var d = v.data ? new Date(v.data).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "";
      var cat = v.categoria ? " · " + v.categoria : "";
      return '<button class="vid" data-i="' + i + '"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(v.id) + '/mqdefault.jpg">' +
        '<span class="vt">' + esc(v.titolo || "Seduta / Evento") + '</span><span class="vd">' + esc(d + cat) + '</span></button>';
    }).join("");
    archGrid.onclick = function (e) {
      var b = e.target.closest(".vid");
      if (b) riproduci(lista[+b.dataset.i]);
    };
    $("arch-ps").hidden = false;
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
    liveFrame.removeAttribute("src");
  } else {
    if (liveUrl) liveFrame.src = liveUrl;
    aggiornaStato();
    archFrame.removeAttribute("src");
  }
}
tabD.onclick = function () { mostra(false); };
tabA.onclick = function () { mostra(true); };
[tabD, tabA].forEach(function (t) {
  t.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { var a = t === tabD; mostra(a); (a ? tabA : tabD).focus(); }
  });
});
if (location.hash === "#archivio") mostra(true);
window.addEventListener("hashchange", function () { mostra(location.hash === "#archivio"); });
