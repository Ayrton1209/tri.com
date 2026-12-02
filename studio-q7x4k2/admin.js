// Pannello regia: scrive data/stato.json e data/archivio.json nel repository tramite l'API di GitHub.
// Il token è cifrato (AES-GCM, chiave da password con PBKDF2) e resta solo in questo browser.
var $ = function (id) { return document.getElementById(id); };
var CFG = null, archivio = [], statoSha = null, archSha = null;
var KEY = "regia-cfg";

function msg(t, ok) { var m = $("msg"); m.textContent = t; m.className = ok ? "ok" : "err"; m.hidden = false; if (ok) setTimeout(function () { m.hidden = true; }, 6000); window.scrollTo(0, 0); }
function show(id, on) { $(id).hidden = !on; }
function idYT(v) { v = (v || "").trim(); if (/^[\w-]{11}$/.test(v)) return v; var m = v.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})/); return m ? m[1] : ""; }

/* ---- cifratura ---- */
var enc = new TextEncoder(), dec = new TextDecoder();
function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
function chiave(pass, salt) {
  return crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]).then(function (k) {
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 250000, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  });
}
function cifra(obj, pass) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return chiave(pass, salt).then(function (k) { return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, enc.encode(JSON.stringify(obj))); })
    .then(function (c) { return JSON.stringify({ s: b64(salt), i: b64(iv), c: b64(c) }); });
}
function decifra(txt, pass) {
  var o = JSON.parse(txt);
  return chiave(pass, unb64(o.s)).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.i) }, k, unb64(o.c)); })
    .then(function (p) { return JSON.parse(dec.decode(p)); });
}

/* ---- API GitHub ---- */
function api(path, opt) {
  opt = opt || {};
  return fetch("https://api.github.com/repos/" + CFG.repo + "/contents/" + path + (opt.method === "PUT" ? "" : "?ref=" + encodeURIComponent(CFG.branch) + "&t=" + Date.now()), {
    method: opt.method || "GET",
    headers: { "Authorization": "Bearer " + CFG.token, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: opt.body, cache: "no-store"
  }).then(function (r) {
    if (r.status === 401) throw new Error("Token non valido o scaduto.");
    if (r.status === 403 || r.status === 404) throw new Error("Nessun accesso a " + CFG.repo + " (controlla repository e permesso Contents: Read and write).");
    if (r.status === 409 || r.status === 422) throw new Error("conflitto");
    if (!r.ok) throw new Error("GitHub ha risposto " + r.status);
    return r.json();
  });
}
function leggiFile(path) {
  return api(path).then(function (j) { return { sha: j.sha, dati: JSON.parse(dec.decode(unb64(j.content.replace(/\n/g, "")))) }; });
}
function scriviFile(path, dati, sha, testo) {
  var body = { message: testo, branch: CFG.branch, content: b64(enc.encode(JSON.stringify(dati, null, 2) + "\n")) };
  if (sha) body.sha = sha;
  return api("data/" + path, { method: "PUT", body: JSON.stringify(body) }).then(function (j) { return j.content.sha; });
}

/* ---- stato ---- */
function caricaStato() {
  return leggiFile("data/stato.json").then(function (r) {
    statoSha = r.sha; var s = r.dati;
    document.querySelector('input[name=modo][value="' + (s.modo || "auto") + '"]').checked = true;
    $("f-link").value = s.link || ""; $("f-hls").value = s.hls || ""; $("f-msg").value = s.messaggio || "";
  });
}
$("b-stato").onclick = function () {
  var modo = document.querySelector("input[name=modo]:checked").value, link = $("f-link").value.trim(), hls = $("f-hls").value.trim();
  if (modo === "link" && !idYT(link)) return msg("Il link YouTube non è valido.");
  if (modo === "hls" && !/^https:\/\/.+/.test(hls)) return msg("L’indirizzo HLS deve iniziare con https://");
  var b = this; b.disabled = true;
  var dati = { modo: modo, link: link, hls: hls, messaggio: $("f-msg").value.trim(), aggiornato: new Date().toISOString() };
  scriviFile("stato.json", dati, statoSha, "Stato diretta: " + modo)
    .then(function (sha) { statoSha = sha; msg("Pubblicato. Sul sito tra circa 1–2 minuti.", true); })
    .catch(function (e) { if (e.message === "conflitto") { return caricaStato().then(function () { msg("Il file era cambiato: ricarico i valori, riprova."); }); } msg(e.message); })
    .then(function () { b.disabled = false; });
};

/* ---- archivio ---- */
function disegnaArchivio() {
  archivio.sort(function (a, b) { return (b.data || "").localeCompare(a.data || ""); });
  var box = $("a-lista"); box.textContent = "";
  if (!archivio.length) { box.textContent = "Nessun video in lista."; return; }
  archivio.forEach(function (v, i) {
    var r = document.createElement("div"); r.className = "riga";
    var s = document.createElement("span"); s.textContent = (v.data ? v.data.slice(0, 10) + " · " : "") + (v.titolo || v.id);
    var x = document.createElement("button"); x.className = "btn s"; x.textContent = "Togli";
    x.onclick = function () { archivio.splice(i, 1); disegnaArchivio(); };
    r.appendChild(s); r.appendChild(x); box.appendChild(r);
  });
}
function caricaArchivio() {
  return leggiFile("data/archivio.json").then(function (r) { archSha = r.sha; archivio = r.dati || []; disegnaArchivio(); });
}
$("b-aggiungi").onclick = function () {
  var id = idYT($("a-link").value);
  if (!id) return msg("Il link YouTube non è valido.");
  if (archivio.some(function (v) { return v.id === id; })) return msg("Questo video è già in lista.");
  archivio.push({ id: id, titolo: $("a-tit").value.trim() || "Puntata", data: $("a-data").value || new Date().toISOString().slice(0, 10) });
  $("a-link").value = $("a-tit").value = ""; disegnaArchivio();
  msg("Aggiunto alla lista. Premi “Pubblica archivio” per salvarlo.", true);
};
$("b-archivio").onclick = function () {
  var b = this; b.disabled = true;
  scriviFile("archivio.json", archivio, archSha, "Archivio aggiornato dal pannello")
    .then(function (sha) { archSha = sha; msg("Archivio pubblicato.", true); })
    .catch(function (e) { if (e.message === "conflitto") { return caricaArchivio().then(function () { msg("Un nuovo video è stato aggiunto in automatico: ricontrolla la lista e ripubblica."); }); } msg(e.message); })
    .then(function () { b.disabled = false; });
};

/* ---- accesso ---- */
function entra() {
  show("sez-setup", false); show("sez-login", false); show("pannello", true);
  return Promise.all([caricaStato(), caricaArchivio()]).catch(function (e) { msg(e.message); });
}
function guess() { var m = location.hostname.match(/^([^.]+)\.github\.io$/), p = location.pathname.split("/")[1]; return m && p && p !== "studio-q7x4k2" ? m[1] + "/" + p : ""; }
var salvato = null; try { salvato = localStorage.getItem(KEY); } catch (e) {}
if (salvato) show("sez-login", true); else { show("sez-setup", true); $("s-repo").value = guess(); }

$("b-setup").onclick = function () {
  var c = { repo: $("s-repo").value.trim(), branch: $("s-branch").value.trim() || "main", token: $("s-token").value.trim() }, pass = $("s-pass").value;
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo) || !c.token || pass.length < 6) return msg("Compila repository e token, e scegli una password di almeno 6 caratteri.");
  CFG = c;
  api("data/stato.json").then(function () { return cifra(c, pass); }).then(function (t) {
    try { localStorage.setItem(KEY, t); } catch (e) { msg("Il browser non permette di salvare: dovrai reinserire il token ogni volta.", true); }
    $("s-token").value = $("s-pass").value = ""; return entra();
  }).catch(function (e) { CFG = null; msg(e.message); });
};
$("b-login").onclick = function () {
  decifra(salvato, $("l-pass").value).then(function (c) { CFG = c; $("l-pass").value = ""; return entra(); })
    .catch(function () { msg("Password errata."); });
};
$("l-pass").addEventListener("keydown", function (e) { if (e.key === "Enter") $("b-login").click(); });
$("b-esci").onclick = function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); };
