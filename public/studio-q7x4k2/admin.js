// Pannello Regia & Gestione: login e dati tramite /api (Cloudflare Worker + D1), ruoli 'admin' / 'programmatore'
var $ = function (id) { return document.getElementById(id); };
var SESSION = null;
var USER_ROLE = "admin";
var archivio = [];
var filtroCorrente = "tutti";
var siteConfig = {
  channel_id: (typeof CHANNEL_ID !== "undefined" ? CHANNEL_ID : ""),
  youtube_api_key: (typeof YOUTUBE_API_KEY !== "undefined" ? YOUTUBE_API_KEY : ""),
  stream_url: (typeof STREAM !== "undefined" ? STREAM : ""),
  radio_page: (typeof RADIO_PAGE !== "undefined" ? RADIO_PAGE : "")
};

var HAS_SB = true;

function msg(t, ok) {
  var m = $("msg");
  m.textContent = t;
  m.className = ok ? "ok" : "err";
  m.hidden = false;
  if (ok) setTimeout(function () { m.hidden = true; }, 5000);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function show(id, on) { $(id).hidden = !on; }
function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : s; return d.innerHTML; }

function parseMedia(v) {
  return riconosciLink(v);
}

/* ---- Chiamate API (cookie di sessione HttpOnly: il browser non vede mai token) ---- */
function api(path, opt) {
  opt = opt || {};
  return fetch(path, {
    method: opt.method || "GET",
    headers: { "Content-Type": "application/json" },
    body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
    credentials: "same-origin",
    cache: "no-store"
  }).then(function (r) {
    return r.text().then(function (txt) {
      var data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
      if (!r.ok) {
        var detail = (data && data.error) || txt || ("HTTP " + r.status);
        if (r.status === 401 && path !== "/api/login") throw new Error("Sessione scaduta: effettua di nuovo il login.");
        throw new Error(detail);
      }
      return data;
    });
  });
}

/* ---- Avvio pannello dopo il login ---- */
function avviaPannello(me) {
  USER_ROLE = me.role;
  $("utente-email").textContent = me.email + " ";
  var badge = $("badge-ruolo");
  var prog = USER_ROLE === "programmatore";
  badge.textContent = prog ? "Programmatore" : "Admin";
  badge.className = prog ? "badge-ruolo prog" : "badge-ruolo";
  show("sez-programmatore", prog);
  show("sez-contatti", prog);
  show("sez-login", false);
  show("pannello", true);
  var caricamenti = [caricaStato(), caricaArchivio()];
  if (prog) { caricamenti.push(caricaConfigTecnica()); caricamenti.push(caricaContatti()); }
  return Promise.all(caricamenti);
}

/* ---- 1. Diretta ---- */
function aggiornaForm() {
  var on = $("f-live").checked;
  $("f-live-txt").textContent = on ? "IN DIRETTA (Attiva sul sito)" : "Diretta spenta (Offline)";
  show("blocco-on", on);
  show("blocco-off", !on);
}
function aggiornaRiconosci() {
  var v = $("f-link").value.trim(), r = $("f-riconosci");
  if (!v) { r.hidden = true; return; }
  var l = riconosciLink(v);
  r.hidden = false;
  r.className = "riconosci " + (l ? "ok" : "no");
  r.textContent = l ? "✓ Link " + l.nome + " valido" : "✗ Inserisci un link YouTube o Facebook valido";
}
$("f-live").onchange = aggiornaForm;
$("f-link").oninput = aggiornaRiconosci;

function caricaStato() {
  return api("/api/diretta").then(function (s) {
    s = s || {};
    $("f-live").checked = !!s.live;
    $("f-tit").value = s.titolo || "";
    $("f-link").value = s.link || "";
    $("f-msg").value = s.messaggio || "";
    aggiornaForm();
    aggiornaRiconosci();
  });
}

$("b-stato").onclick = function () {
  var live = $("f-live").checked;
  var titolo = $("f-tit").value.trim();
  var link = $("f-link").value.trim();
  if (live && !titolo) return msg("Inserisci il titolo della diretta.");
  if (live && !riconosciLink(link)) return msg("Inserisci un link valido di YouTube o Facebook.");
  var b = this; b.disabled = true;
  api("/api/admin/diretta", {
    method: "PUT",
    body: {
      live: live,
      titolo: titolo,
      link: link,
      messaggio: $("f-msg").value.trim()
    }
  }).then(function () {
    msg(live ? "Diretta avviata! È già visibile sul sito." : "Diretta terminata. Il sito mostra ora lo stato offline.", true);
  }).catch(function (e) {
    msg(e.message);
  }).then(function () { b.disabled = false; });
};

/* ---- 2. Archivio Video YouTube & Dirette Facebook ---- */
function aggiornaContatori() {
  var vis = archivio.filter(function (v) { return v.visibile; }).length;
  $("cnt-tutti").textContent = archivio.length;
  $("cnt-vis").textContent = vis;
  $("cnt-nas").textContent = archivio.length - vis;
}

function renderArchivio() {
  aggiornaContatori();
  var box = $("a-lista");
  var filtrati = archivio.filter(function (v) {
    if (filtroCorrente === "visibili") return !!v.visibile;
    if (filtroCorrente === "nascosti") return !v.visibile;
    return true;
  });

  if (!filtrati.length) {
    box.innerHTML = '<p class="nota">Nessun video o diretta in archivio. Usa "+ Aggiungi video o diretta (YouTube o Facebook)" oppure importa da YouTube.</p>';
    return;
  }

  box.innerHTML = filtrati.map(function (v) {
    var p = parseMedia(v.youtube_id);
    var isFb = p && p.tipo === "fb";
    var d = v.data_pubblicazione ? v.data_pubblicazione.slice(0, 10) : "";
    var plat = isFb ? "Facebook" : "YouTube";
    var cat = v.categoria ? " · " + v.categoria : "";
    var visClass = v.visibile ? "on" : "off";
    var visLabel = v.visibile ? "✓ Visibile sul sito" : "Nascosto";
    var thumbHtml = isFb
      ? '<div class="riga-thumb" style="display:flex;align-items:center;justify-content:center;background:#0E2E4F;color:#fff;font-family:Archivo,Arial,sans-serif;font-weight:700;font-size:.7rem;letter-spacing:.05em">FACEBOOK</div>'
      : '<img class="riga-thumb" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + esc(v.youtube_id) + '/mqdefault.jpg">';

    return '<div class="riga" data-id="' + esc(v.youtube_id) + '">' +
      '<div class="riga-info">' +
        thumbHtml +
        '<div class="riga-testo">' +
          '<div class="riga-tit">' + esc(v.titolo || v.youtube_id) + '</div>' +
          '<div class="riga-sub">' + esc(plat + cat + (d ? " · " + d : "")) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="riga-azioni">' +
        '<button type="button" class="pill-vis ' + visClass + '" data-act="toggle">' + visLabel + '</button>' +
        '<button type="button" class="btn s" style="padding:.28rem .55rem;font-size:.8rem" data-act="edit" title="Modifica titolo/categoria">✎</button>' +
        '<button type="button" class="btn s" style="padding:.28rem .55rem;font-size:.8rem;border-color:#DC2626;color:#DC2626" data-act="del" title="Elimina dalla lista">✕</button>' +
      '</div>' +
    '</div>';
  }).join("");
}

$("a-lista").onclick = function (e) {
  var btn = e.target.closest("button[data-act]");
  if (!btn) return;
  var riga = btn.closest(".riga");
  var ytId = riga.dataset.id;
  var item = archivio.find(function (x) { return x.youtube_id === ytId; });
  if (!item) return;
  var act = btn.dataset.act;

  if (act === "toggle") {
    var nuovoStato = !item.visibile;
    btn.disabled = true;
    api("/api/admin/archivio?id=" + encodeURIComponent(ytId), {
      method: "PATCH",
      prefer: "return=minimal",
      body: { visibile: nuovoStato }
    }).then(function () {
      item.visibile = nuovoStato;
      renderArchivio();
      msg(nuovoStato ? "Elemento reso VISIBILE nell'archivio del sito." : "Elemento NASCOSTO dall'archivio del sito.", true);
    }).catch(function (err) { msg(err.message); btn.disabled = false; });
  } else if (act === "edit") {
    var nuovoTit = prompt("Modifica il titolo:", item.titolo || "");
    if (nuovoTit === null) return;
    var nuovaCat = prompt("Categoria (es. Consiglio Comunale, Eventi, Speciale):", item.categoria || "Consiglio Comunale");
    if (nuovaCat === null) return;
    api("/api/admin/archivio?id=" + encodeURIComponent(ytId), {
      method: "PATCH",
      prefer: "return=minimal",
      body: { titolo: nuovoTit.trim() || item.titolo, categoria: nuovaCat.trim() }
    }).then(function () {
      item.titolo = nuovoTit.trim() || item.titolo;
      item.categoria = nuovaCat.trim();
      renderArchivio();
      msg("Dettagli aggiornati.", true);
    }).catch(function (err) { msg(err.message); });
  } else if (act === "del") {
    if (!confirm("Vuoi rimuovere definitivamente questo elemento dall'archivio del sito?")) return;
    api("/api/admin/archivio?id=" + encodeURIComponent(ytId), {
      method: "DELETE"
    }).then(function () {
      archivio = archivio.filter(function (x) { return x.youtube_id !== ytId; });
      renderArchivio();
      msg("Elemento rimosso dall'archivio.", true);
    }).catch(function (err) { msg(err.message); });
  }
};

document.querySelectorAll(".filtri-arch button").forEach(function (b) {
  b.onclick = function () {
    document.querySelectorAll(".filtri-arch button").forEach(function (x) { x.classList.remove("attivo"); });
    b.classList.add("attivo");
    filtroCorrente = b.dataset.filtro;
    renderArchivio();
  };
});

function caricaArchivio() {
  return api("/api/admin/archivio").then(function (rows) {
    archivio = rows || [];
    renderArchivio();
  });
}

$("b-aggiungi").onclick = function () {
  var rawInput = $("a-link").value.trim();
  var parsed = parseMedia(rawInput);
  if (!parsed) return msg("Inserisci un link o ID YouTube valido oppure un link Facebook valido.");

  var storedId = parsed.tipo === "yt" ? parsed.id : parsed.url;
  if (archivio.some(function (v) { return v.youtube_id === storedId; })) {
    return msg("Questo video o diretta è già presente nell'archivio.");
  }

  var titolo = $("a-tit").value.trim() || (parsed.tipo === "fb" ? "Diretta Facebook – Seduta / Evento" : "Seduta / Evento");
  var dataPub = $("a-data").value || new Date().toISOString().slice(0, 10);
  var cat = $("a-cat").value;
  var b = this; b.disabled = true;

  var nuovo = {
    youtube_id: storedId,
    titolo: titolo,
    data_pubblicazione: dataPub,
    categoria: cat,
    visibile: true
  };

  api("/api/admin/archivio", {
    method: "POST",
    body: nuovo
  }).then(function (res) {
    archivio.unshift((res && res[0]) || nuovo);
    $("a-link").value = "";
    $("a-tit").value = "";
    renderArchivio();
    msg(parsed.tipo === "fb" ? "Diretta/video Facebook aggiunto all'archivio!" : "Video YouTube aggiunto all'archivio!", true);
  }).catch(function (e) {
    msg(e.message);
  }).then(function () { b.disabled = false; });
};

/* ---- Importazione video dal canale YouTube (eseguita dal server) ---- */
$("b-sync-yt").onclick = function () {
  var b = this; b.disabled = true;
  $("sync-info").textContent = "Recupero video dal canale in corso...";
  api("/api/admin/importa-youtube", { method: "POST", body: {} }).then(function (r) {
    if (!r.aggiunti) {
      $("sync-info").textContent = "Nessun nuovo video trovato.";
      msg("La lista è già aggiornata con gli ultimi video del canale.", true);
      return;
    }
    return caricaArchivio().then(function () {
      $("sync-info").textContent = "Importati " + r.aggiunti + " nuovi video (nascosti di default).";
      msg("Importati " + r.aggiunti + " nuovi video dal canale! Spunta quelli che vuoi rendere visibili sul sito.", true);
    });
  }).catch(function (e) {
    msg("Importazione non riuscita: " + e.message);
    $("sync-info").textContent = "";
  }).then(function () { b.disabled = false; });
};

/* ---- 3. Sezione Tecnica Programmatore ---- */
function caricaConfigTecnica() {
  return api("/api/admin/config").then(function (c) {
    c = c || {};
    $("p-channel").value = c.channel_id || "";
    $("p-ytkey").value = c.youtube_api_key || "";
    $("p-stream").value = c.stream_url || "";
    $("p-radiopage").value = c.radio_page || "";
  }).catch(function (e) { msg("Configurazione non caricata: " + e.message); });
}

$("b-salva-prog").onclick = function () {
  if (USER_ROLE !== "programmatore") return msg("Azione consentita solo al programmatore.");
  var b = this; b.disabled = true;
  var payload = {
    channel_id: $("p-channel").value.trim(),
    youtube_api_key: $("p-ytkey").value.trim(),
    stream_url: $("p-stream").value.trim(),
    radio_page: $("p-radiopage").value.trim()
  };
  api("/api/admin/config", { method: "PUT", body: payload }).then(function () {
    Object.assign(siteConfig, payload);
    msg("Configurazione tecnica salvata con successo.", true);
  }).catch(function (e) {
    msg(e.message);
  }).then(function () { b.disabled = false; });
};

/* ---- 4. Contatti e visibilità (solo programmatore) ---- */
function aggiornaInterruttoriContatti() {
  $("c-foot-txt").textContent = $("c-foot").checked ? "Contatti a fine pagina visibili" : "Contatti a fine pagina nascosti";
  $("c-pag-txt").textContent = $("c-pag").checked ? "Pagina Contatti visibile" : "Pagina Contatti nascosta";
}
$("c-foot").onchange = aggiornaInterruttoriContatti;
$("c-pag").onchange = aggiornaInterruttoriContatti;

function caricaContatti() {
  return api("/api/admin/contatti").then(function (c) {
    c = c || null;
    if (!c) {
      msg("Contatti non trovati nel database: controlla la migrazione D1.");
      c = { telefono: "", email: "", sede: "", chi_siamo: "", mostra_footer: true, mostra_pagina: true };
    }
    $("c-tel").value = c.telefono || "";
    $("c-mail").value = c.email || "";
    $("c-sede").value = c.sede || "";
    $("c-chi").value = c.chi_siamo || "";
    $("c-foot").checked = c.mostra_footer !== false;
    $("c-pag").checked = c.mostra_pagina !== false;
    aggiornaInterruttoriContatti();
  }).catch(function (e) {
    msg("Contatti non caricati: " + e.message);
  });
}

$("b-salva-contatti").onclick = function () {
  if (USER_ROLE !== "programmatore") return msg("Azione consentita solo al programmatore.");
  var mail = $("c-mail").value.trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return msg("L'indirizzo email non sembra valido.");
  var b = this; b.disabled = true;
  api("/api/admin/contatti", {
    method: "PUT",
    body: {
      telefono: $("c-tel").value.trim(),
      email: mail,
      sede: $("c-sede").value.trim(),
      chi_siamo: $("c-chi").value.trim(),
      mostra_footer: $("c-foot").checked,
      mostra_pagina: $("c-pag").checked
    }
  }).then(function (res) {
    msg("Contatti salvati. Sono già aggiornati sul sito.", true);
  }).catch(function (e) {
    msg(e.message);
  }).then(function () { b.disabled = false; });
};

/* ---- Avvio ---- */
api("/api/me").then(avviaPannello).catch(function () { show("sez-login", true); });

$("b-login").onclick = function () {
  var email = $("l-email").value.trim();
  var pass = $("l-pass").value;
  if (!email || !pass) return msg("Inserisci email e password.");
  var b = this; b.disabled = true;
  api("/api/login", { method: "POST", body: { email: email, password: pass } })
    .then(function (me) {
      $("l-pass").value = "";
      return avviaPannello(me);
    })
    .catch(function (e) { msg(e.message); })
    .then(function () { b.disabled = false; });
};

$("l-pass").addEventListener("keydown", function (e) { if (e.key === "Enter") $("b-login").click(); });
$("b-esci").onclick = function () {
  api("/api/logout", { method: "POST", body: {} }).catch(function () {}).then(function () { location.reload(); });
};
