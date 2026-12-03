// Pannello Regia & Gestione con Supabase Auth e controllo ruoli ('admin' / 'programmatore')
// Compatibile sia con chiavi JWT (eyJ...) sia con nuove Publishable key (sb_publishable_...)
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

var HAS_SB = (typeof SUPABASE_URL !== "undefined" && SUPABASE_URL && typeof SUPABASE_ANON_KEY !== "undefined" && SUPABASE_ANON_KEY);
var SB_URL = HAS_SB ? SUPABASE_URL.replace(/\/$/, "") : "";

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

/* ---- Headers Supabase compatibili con sb_publishable_ e JWT ---- */
function buildHeaders(useUserToken, extra) {
  var h = {
    "apikey": SUPABASE_ANON_KEY,
    "Content-Type": "application/json"
  };
  var bearer = (useUserToken && SESSION && SESSION.access_token) ? SESSION.access_token : SUPABASE_ANON_KEY;
  if (bearer) h["Authorization"] = "Bearer " + bearer;
  if (extra) {
    Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
  }
  return h;
}

/* ---- Chiamate Supabase ---- */
function sbAuth(endpoint, body) {
  return fetch(SB_URL + "/auth/v1/" + endpoint, {
    method: "POST",
    headers: buildHeaders(false),
    body: JSON.stringify(body)
  }).then(function (r) {
    return r.json().then(function (data) {
      if (!r.ok) throw new Error(data.error_description || data.error || data.msg || "Credenziali non valide");
      return data;
    });
  });
}

function sbRest(path, opt) {
  opt = opt || {};
  var extra = {};
  if (opt.prefer) extra["Prefer"] = opt.prefer;

  return fetch(SB_URL + "/rest/v1/" + path, {
    method: opt.method || "GET",
    headers: buildHeaders(true, extra),
    body: opt.body ? JSON.stringify(opt.body) : undefined,
    cache: "no-store"
  }).then(function (r) {
    if (r.status === 401 || r.status === 403) {
      return r.text().then(function (txt) {
        var detail = "";
        try { var j = JSON.parse(txt); detail = j.message || j.msg || j.error_description || ""; } catch (e) {}
        throw new Error("Permessi insufficienti o sessione scaduta." + (detail ? " (" + detail + ")" : ""));
      });
    }
    if (!r.ok) {
      return r.text().then(function (txt) {
        throw new Error("Errore database (" + r.status + "): " + txt);
      });
    }
    if (r.status === 204) return null;
    return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
  });
}

/* ---- Sessione & Ruoli ---- */
function salvaSessione(sess) {
  SESSION = sess;
  try { sessionStorage.setItem("tri_sb_session", JSON.stringify(sess)); } catch (e) {}
}
function leggiSessione() {
  try {
    var s = sessionStorage.getItem("tri_sb_session");
    return s ? JSON.parse(s) : null;
  } catch (e) { return null; }
}
function cancellaSessione() {
  SESSION = null;
  try { sessionStorage.removeItem("tri_sb_session"); } catch (e) {}
}

function verificaRuoloECarica() {
  if (!SESSION || !SESSION.user || !SESSION.user.id) {
    return Promise.reject(new Error("Sessione non valida. Effettua nuovamente il login."));
  }
  return sbRest("user_roles?user_id=eq." + encodeURIComponent(SESSION.user.id) + "&select=role")
    .then(function (rows) {
      if (!rows || !rows.length) {
        throw new Error("Nessun ruolo trovato in 'user_roles' per l'utente " + SESSION.user.email + ".");
      }
      USER_ROLE = rows[0].role;
      $("utente-email").textContent = SESSION.user.email + " ";
      var badge = $("badge-ruolo");
      if (USER_ROLE === "programmatore") {
        badge.textContent = "Programmatore";
        badge.className = "badge-ruolo prog";
        show("sez-programmatore", true);
        show("sez-contatti", true);
      } else {
        badge.textContent = "Admin";
        badge.className = "badge-ruolo";
        show("sez-programmatore", false);
        show("sez-contatti", false);
      }
      show("sez-login", false);
      show("pannello", true);
      var caricamenti = [caricaStato(), caricaArchivio(), caricaConfigTecnica()];
      if (USER_ROLE === "programmatore") caricamenti.push(caricaContatti());
      return Promise.all(caricamenti);
    });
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
  return sbRest("diretta_stato?id=eq.1&select=*").then(function (rows) {
    var s = (rows && rows[0]) || {};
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
  sbRest("diretta_stato?id=eq.1", {
    method: "PATCH",
    prefer: "return=minimal",
    body: {
      live: live,
      titolo: titolo,
      link: link,
      messaggio: $("f-msg").value.trim(),
      aggiornato_at: new Date().toISOString()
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
    sbRest("archivio_video?youtube_id=eq." + encodeURIComponent(ytId), {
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
    sbRest("archivio_video?youtube_id=eq." + encodeURIComponent(ytId), {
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
    sbRest("archivio_video?youtube_id=eq." + encodeURIComponent(ytId), {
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
  return sbRest("archivio_video?select=*&order=data_pubblicazione.desc").then(function (rows) {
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

  sbRest("archivio_video", {
    method: "POST",
    prefer: "return=representation",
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

/* ---- Importazione video dal canale YouTube ---- */
$("b-sync-yt").onclick = function () {
  var chId = siteConfig.channel_id;
  if (!chId || chId.indexOf("UC") !== 0) {
    return msg("Channel ID YouTube non configurato (chiedi al programmatore).");
  }
  var b = this; b.disabled = true;
  $("sync-info").textContent = "Recupero video dal canale in corso...";

  if (siteConfig.youtube_api_key) {
    var uploadsId = "UU" + chId.slice(2);
    var apiUrl = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=" +
      encodeURIComponent(uploadsId) + "&key=" + encodeURIComponent(siteConfig.youtube_api_key);
    fetch(apiUrl).then(function (r) {
      if (!r.ok) throw new Error("YouTube API HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      var items = (data.items || []).map(function (it) {
        var sn = it.snippet || {};
        var vid = sn.resourceId && sn.resourceId.videoId;
        return vid ? {
          youtube_id: vid,
          titolo: sn.title || "Video YouTube",
          data_pubblicazione: (sn.publishedAt || "").slice(0, 10),
          categoria: "Consiglio Comunale",
          visibile: false
        } : null;
      }).filter(Boolean);
      return salvaNuoviDaYouTube(items);
    }).catch(function (e) {
      msg("Errore importazione YouTube API: " + e.message);
      $("sync-info").textContent = "";
    }).then(function () { b.disabled = false; });
  } else {
    var feedUrl = "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(chId);
    fetch("https://api.rss2json.com/v1/api.json?rss_url=" + encodeURIComponent(feedUrl))
      .then(function (r) {
        if (!r.ok) throw new Error("Feed YouTube non raggiungibile");
        return r.json();
      })
      .then(function (data) {
        if (data.status !== "ok") throw new Error("Impossibile leggere il feed del canale");
        var items = (data.items || []).map(function (it) {
          var p = parseMedia(it.link);
          var id = p && p.tipo === "yt" ? p.id : "";
          return id ? {
            youtube_id: id,
            titolo: it.title || "Video YouTube",
            data_pubblicazione: (it.pubDate || "").slice(0, 10),
            categoria: "Consiglio Comunale",
            visibile: false
          } : null;
        }).filter(Boolean);
        return salvaNuoviDaYouTube(items);
      })
      .catch(function (e) {
        msg("Importazione automatica non riuscita (" + e.message + "). Puoi inserire il link manualmente qui sotto oppure chiedere al programmatore di inserire la YouTube API Key.");
        $("sync-info").textContent = "";
      })
      .then(function () { b.disabled = false; });
  }
};

function salvaNuoviDaYouTube(items) {
  var esistenti = new Set(archivio.map(function (v) { return v.youtube_id; }));
  var nuovi = items.filter(function (v) { return !esistenti.has(v.youtube_id); });
  if (!nuovi.length) {
    $("sync-info").textContent = "Nessun nuovo video trovato.";
    msg("La lista è già aggiornata con gli ultimi video del canale.", true);
    return Promise.resolve();
  }
  return sbRest("archivio_video", {
    method: "POST",
    prefer: "return=representation",
    body: nuovi
  }).then(function (inseriti) {
    archivio = (inseriti || nuovi).concat(archivio);
    archivio.sort(function (a, b) { return (b.data_pubblicazione || "").localeCompare(a.data_pubblicazione || ""); });
    renderArchivio();
    $("sync-info").textContent = "Importati " + nuovi.length + " nuovi video (nascosti di default).";
    msg("Importati " + nuovi.length + " nuovi video dal canale! Spunta quelli che vuoi rendere visibili sul sito.", true);
  });
}

/* ---- 3. Sezione Tecnica Programmatore ---- */
function caricaConfigTecnica() {
  return sbRest("site_config?id=eq.1&select=*").then(function (rows) {
    if (rows && rows[0]) {
      siteConfig.channel_id = rows[0].channel_id || siteConfig.channel_id;
      siteConfig.stream_url = rows[0].stream_url || siteConfig.stream_url;
      siteConfig.radio_page = rows[0].radio_page || "";
      if (rows[0].youtube_api_key) siteConfig.youtube_api_key = rows[0].youtube_api_key;
    }
    if (USER_ROLE === "programmatore") {
      $("p-channel").value = siteConfig.channel_id || "";
      $("p-ytkey").value = siteConfig.youtube_api_key || "";
      $("p-stream").value = siteConfig.stream_url || "";
      $("p-radiopage").value = siteConfig.radio_page || "";
    }
  }).catch(function () {});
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
  sbRest("site_config?id=eq.1", {
    method: "PATCH",
    prefer: "return=minimal",
    body: payload
  }).then(function () {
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
  return sbRest("site_contatti?id=eq.1&select=*").then(function (rows) {
    var c = (rows && rows[0]) || null;
    if (!c) {
      msg("Tabella contatti non trovata o vuota: esegui SUPABASE_CONTATTI.sql nel SQL Editor di Supabase.");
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
  sbRest("site_contatti?id=eq.1", {
    method: "PATCH",
    prefer: "return=representation",
    body: {
      telefono: $("c-tel").value.trim(),
      email: mail,
      sede: $("c-sede").value.trim(),
      chi_siamo: $("c-chi").value.trim(),
      mostra_footer: $("c-foot").checked,
      mostra_pagina: $("c-pag").checked,
      aggiornato_at: new Date().toISOString()
    }
  }).then(function (res) {
    if (!res || !res.length) throw new Error("Nessuna riga aggiornata: esegui SUPABASE_CONTATTI.sql su Supabase e controlla di avere il ruolo programmatore.");
    msg("Contatti salvati. Sono già aggiornati sul sito.", true);
  }).catch(function (e) {
    msg(e.message);
  }).then(function () { b.disabled = false; });
};

/* ---- Avvio ---- */
if (!HAS_SB) {
  show("sez-no-sb", true);
} else {
  var saved = leggiSessione();
  if (saved && saved.access_token && saved.user) {
    SESSION = saved;
    verificaRuoloECarica().catch(function () {
      cancellaSessione();
      show("sez-login", true);
    });
  } else {
    cancellaSessione();
    show("sez-login", true);
  }
}

$("b-login").onclick = function () {
  var email = $("l-email").value.trim();
  var pass = $("l-pass").value;
  if (!email || !pass) return msg("Inserisci email e password.");
  var b = this; b.disabled = true;
  sbAuth("token?grant_type=password", { email: email, password: pass })
    .then(function (sess) {
      salvaSessione(sess);
      $("l-pass").value = "";
      return verificaRuoloECarica();
    })
    .catch(function (e) {
      cancellaSessione();
      msg(e.message);
    })
    .then(function () { b.disabled = false; });
};

$("l-pass").addEventListener("keydown", function (e) { if (e.key === "Enter") $("b-login").click(); });
$("b-esci").onclick = function () {
  cancellaSessione();
  location.reload();
};
