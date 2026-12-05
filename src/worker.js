// API del sito Teleradioimmagine (Cloudflare Worker + D1).
// I file statici in /public sono serviti direttamente da Cloudflare; il Worker risponde solo a /api/*.
// Sostituisce Supabase: autenticazione (cookie di sessione firmato), ruoli ('admin' / 'programmatore') e database.

const enc = new TextEncoder();
const dec = new TextDecoder();
const SESSIONE_SEC = 8 * 3600;
const COOKIE = "tri_sess";
// Hash fittizio per rendere uguale il tempo di risposta quando l'email non esiste
const HASH_FINTO = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

/* ---------- utilità ---------- */
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const bool = (v) => (v === true || v === 1 || v === "true" ? 1 : 0);
const oggi = () => new Date().toISOString().slice(0, 10);
const conVisibile = (rows) => rows.map((r) => ({ ...r, visibile: !!r.visibile }));

function b64u(buf) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64u(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/* ---------- password (PBKDF2-SHA256; 100.000 è il massimo consentito da Workers) ---------- */
async function pbkdf2(password, salt, iter) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256));
}
async function controllaPassword(password, stored) {
  const [tag, iter, salt, hash] = String(stored).split("$");
  if (tag !== "pbkdf2") return false;
  const calc = await pbkdf2(password, unb64u(salt), +iter);
  const atteso = unb64u(hash);
  if (calc.length !== atteso.length) return false;
  let diff = 0;
  for (let i = 0; i < calc.length; i++) diff |= calc[i] ^ atteso[i];
  return diff === 0;
}

/* ---------- sessione: JWT HS256 in cookie HttpOnly ---------- */
async function chiave(secret) {
  if (!secret) throw new HttpError(500, "JWT_SECRET non configurato");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function firma(payload, secret) {
  const h = b64u(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const b = b64u(enc.encode(JSON.stringify(payload)));
  const s = await crypto.subtle.sign("HMAC", await chiave(secret), enc.encode(h + "." + b));
  return h + "." + b + "." + b64u(s);
}
async function verifica(token, secret) {
  const [h, b, s] = String(token || "").split(".");
  if (!s) return null;
  const ok = await crypto.subtle.verify("HMAC", await chiave(secret), unb64u(s), enc.encode(h + "." + b));
  if (!ok) return null;
  const p = JSON.parse(dec.decode(unb64u(b)));
  return p.exp > Date.now() / 1000 ? p : null;
}
const cookie = (valore, età) => `${COOKIE}=${valore}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=${età}`;

async function utenteCorrente(req, env) {
  const m = (req.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)"));
  if (!m) return null;
  const p = await verifica(m[1], env.JWT_SECRET);
  if (!p) return null;
  // Ruolo riletto dal database: se un utente viene tolto o cambiato, vale subito
  return env.DB.prepare("select id, email, role from users where id = ?").bind(p.sub).first();
}

function controllaRichiesta(req, url) {
  const o = req.headers.get("origin");
  if (o && new URL(o).host !== url.host) throw new HttpError(403, "Origine non consentita");
  if (!(req.headers.get("content-type") || "").includes("application/json")) throw new HttpError(415, "Content-Type non valido");
}
async function corpo(req) {
  try { return await req.json(); } catch (e) { throw new HttpError(400, "JSON non valido"); }
}
const serveStaff = (u) => { if (!u) throw new HttpError(401, "Sessione scaduta o non valida"); };
const serveProg = (u) => {
  serveStaff(u);
  if (u.role !== "programmatore") throw new HttpError(403, "Azione consentita solo al programmatore");
};

/* ---------- lettura pubblica ---------- */
async function getDiretta(env) {
  const r = await env.DB.prepare("select live, titolo, link, messaggio from diretta_stato where id = 1").first();
  return r ? { ...r, live: !!r.live } : { live: false, titolo: "", link: "", messaggio: "" };
}
async function getArchivioPubblico(env) {
  const { results } = await env.DB.prepare(
    "select youtube_id, titolo, data_pubblicazione, categoria, visibile from archivio_video where visibile = 1 order by data_pubblicazione desc"
  ).all();
  return conVisibile(results);
}
// Nota: la chiave API di YouTube NON è mai esposta pubblicamente (con Supabase lo era)
const getConfigPubblica = (env) =>
  env.DB.prepare("select channel_id, stream_url, radio_page from site_config where id = 1").first();
async function getContatti(env) {
  const r = await env.DB.prepare(
    "select telefono, email, sede, chi_siamo, mostra_footer, mostra_pagina from site_contatti where id = 1"
  ).first();
  return r ? { ...r, mostra_footer: !!r.mostra_footer, mostra_pagina: !!r.mostra_pagina } : null;
}

/* ---------- radio: ripropone in HTTPS lo stream (anche se la sorgente è http://) ---------- */
async function proxyRadio(env) {
  const cfg = await env.DB.prepare("select stream_url from site_config where id = 1").first();
  const sorgente = cfg && cfg.stream_url;
  if (!/^https?:\/\//i.test(sorgente || "")) throw new HttpError(404, "Streaming non configurato");
  let up;
  try { up = await fetch(sorgente, { headers: { "user-agent": "teleradioimmagine-sito" } }); }
  catch (e) { throw new HttpError(502, "Streaming non raggiungibile"); }
  if (!up.ok || !up.body) throw new HttpError(502, "Streaming non disponibile (HTTP " + up.status + ")");
  return new Response(up.body, {
    headers: {
      "content-type": up.headers.get("content-type") || "audio/mpeg",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

/* ---------- login ---------- */
async function login(req, env) {
  const ip = req.headers.get("cf-connecting-ip") || "?";
  const ora = Math.floor(Date.now() / 1000);
  await env.DB.prepare("delete from login_fail where ts < ?").bind(ora - 900).run();
  const n = await env.DB.prepare("select count(*) as n from login_fail where ip = ?").bind(ip).first();
  if (n.n >= 8) throw new HttpError(429, "Troppi tentativi. Riprova tra 15 minuti.");

  const b = await corpo(req);
  const email = str(b.email, 200).toLowerCase();
  const password = String(b.password || "").slice(0, 200);
  const riga = await env.DB.prepare("select id, email, role, password_hash from users where email = ?").bind(email).first();
  const ok = riga ? await controllaPassword(password, riga.password_hash) : (await controllaPassword("x", HASH_FINTO), false);
  if (!ok) {
    await env.DB.prepare("insert into login_fail (ip, ts) values (?, ?)").bind(ip, ora).run();
    throw new HttpError(401, "Credenziali non valide");
  }
  await env.DB.prepare("delete from login_fail where ip = ?").bind(ip).run();
  const token = await firma({ sub: riga.id, exp: ora + SESSIONE_SEC }, env.JWT_SECRET);
  return json({ email: riga.email, role: riga.role }, 200, { "set-cookie": cookie(token, SESSIONE_SEC) });
}

/* ---------- creazione utenti dal browser (attiva solo finché esiste il segreto SETUP_KEY) ---------- */
async function creaUtente(req, env) {
  if (!env.SETUP_KEY) throw new HttpError(404, "Risorsa non trovata");
  const b = await corpo(req);
  const a = enc.encode(String(b.key || "")), k = enc.encode(env.SETUP_KEY);
  let diff = a.length ^ k.length;
  for (let i = 0; i < k.length; i++) diff |= (a[i] || 0) ^ k[i];
  if (diff !== 0) throw new HttpError(403, "Chiave di setup errata");
  const email = str(b.email, 200).toLowerCase();
  const password = String(b.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Email non valida");
  if (!["admin", "programmatore"].includes(b.role)) throw new HttpError(400, "Ruolo non valido");
  if (password.length < 10) throw new HttpError(400, "La password deve avere almeno 10 caratteri");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, 100000);
  const stored = `pbkdf2$100000$${b64u(salt)}$${b64u(hash)}`;
  await env.DB.prepare("insert into users (email, password_hash, role) values (?, ?, ?) on conflict(email) do update set password_hash = excluded.password_hash, role = excluded.role")
    .bind(email, stored, b.role).run();
  return json({ ok: true });
}

/* ---------- archivio ---------- */
function normalizzaVideo(v) {
  const id = str(v && v.youtube_id, 500);
  if (!id) throw new HttpError(400, "Video senza identificativo");
  const data = /^\d{4}-\d{2}-\d{2}$/.test(v.data_pubblicazione || "") ? v.data_pubblicazione : oggi();
  return {
    youtube_id: id,
    titolo: str(v.titolo, 300) || "Seduta / Evento",
    data_pubblicazione: data,
    categoria: str(v.categoria, 100) || "Consiglio Comunale",
    visibile: v.visibile === false ? false : true,
  };
}
function inserisciVideo(env, v) {
  return env.DB.prepare(
    "insert or ignore into archivio_video (youtube_id, titolo, data_pubblicazione, categoria, visibile) values (?, ?, ?, ?, ?)"
  ).bind(v.youtube_id, v.titolo, v.data_pubblicazione, v.categoria, v.visibile ? 1 : 0);
}

async function aggiornaVideo(req, env, id) {
  if (!id) throw new HttpError(400, "Parametro id mancante");
  const b = await corpo(req);
  const sets = [], vals = [];
  if ("visibile" in b) { sets.push("visibile = ?"); vals.push(bool(b.visibile)); }
  if ("titolo" in b) { sets.push("titolo = ?"); vals.push(str(b.titolo, 300)); }
  if ("categoria" in b) { sets.push("categoria = ?"); vals.push(str(b.categoria, 100)); }
  if (!sets.length) throw new HttpError(400, "Nessun campo da aggiornare");
  await env.DB.prepare(`update archivio_video set ${sets.join(", ")} where youtube_id = ?`).bind(...vals, id).run();
  return json({ ok: true });
}

/* ---------- importazione dal canale YouTube (lato server: niente servizi esterni dal browser) ---------- */
const decodificaXml = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function videoDaYouTube(cfg) {
  if (cfg.youtube_api_key) {
    const url = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=UU" +
      cfg.channel_id.slice(2) + "&key=" + encodeURIComponent(cfg.youtube_api_key);
    const r = await fetch(url);
    if (!r.ok) throw new HttpError(502, "YouTube API: HTTP " + r.status);
    const data = await r.json();
    return (data.items || []).map((it) => {
      const sn = it.snippet || {};
      return { youtube_id: sn.resourceId && sn.resourceId.videoId, titolo: sn.title, data_pubblicazione: (sn.publishedAt || "").slice(0, 10) };
    });
  }
  const r = await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + cfg.channel_id);
  if (!r.ok) throw new HttpError(502, "Feed YouTube non raggiungibile (HTTP " + r.status + ")");
  const xml = await r.text();
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => {
    const g = (t) => (m[1].match(new RegExp("<" + t + ">([^<]*)</" + t + ">")) || [])[1];
    return { youtube_id: g("yt:videoId"), titolo: decodificaXml(g("title") || ""), data_pubblicazione: (g("published") || "").slice(0, 10) };
  });
}

async function importaYouTube(env) {
  const cfg = await env.DB.prepare("select channel_id, youtube_api_key from site_config where id = 1").first();
  if (!cfg || !/^UC[\w-]{20,}$/.test(cfg.channel_id || "")) throw new HttpError(400, "Channel ID YouTube non configurato (chiedi al programmatore)");
  const items = (await videoDaYouTube(cfg)).filter((v) => v.youtube_id).map((v) => normalizzaVideo({ ...v, visibile: false }));
  if (!items.length) return { aggiunti: 0 };
  const res = await env.DB.batch(items.map((v) => inserisciVideo(env, v)));
  return { aggiunti: res.reduce((n, r) => n + (r.meta && r.meta.changes ? r.meta.changes : 0), 0) };
}

/* ---------- router ---------- */
async function route(req, env, url) {
  const p = url.pathname.replace(/\/+$/, "");
  const m = req.method;
  if (m !== "GET" && m !== "HEAD") controllaRichiesta(req, url);

  if (m === "GET") {
    if (p === "/api/diretta") return json(await getDiretta(env));
    if (p === "/api/archivio") return json(await getArchivioPubblico(env));
    if (p === "/api/config") return json(await getConfigPubblica(env));
    if (p === "/api/contatti") return json(await getContatti(env));
    if (p === "/api/radio") return proxyRadio(env);
  }
  if (p === "/api/setup" && m === "POST") return creaUtente(req, env);
  if (p === "/api/login" && m === "POST") return login(req, env);
  if (p === "/api/logout" && m === "POST") return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });

  const u = await utenteCorrente(req, env);
  if (p === "/api/me" && m === "GET") { serveStaff(u); return json({ email: u.email, role: u.role }); }

  // --- staff (admin + programmatore)
  if (p === "/api/admin/diretta" && m === "PUT") {
    serveStaff(u);
    const b = await corpo(req);
    await env.DB.prepare("update diretta_stato set live = ?, titolo = ?, link = ?, messaggio = ?, aggiornato_at = datetime('now') where id = 1")
      .bind(bool(b.live), str(b.titolo, 200), str(b.link, 500), str(b.messaggio, 500)).run();
    return json({ ok: true });
  }
  if (p === "/api/admin/archivio") {
    serveStaff(u);
    if (m === "GET") {
      const { results } = await env.DB.prepare("select * from archivio_video order by data_pubblicazione desc").all();
      return json(conVisibile(results));
    }
    if (m === "POST") {
      const b = await corpo(req);
      const items = (Array.isArray(b) ? b : [b]).map(normalizzaVideo);
      await env.DB.batch(items.map((v) => inserisciVideo(env, v)));
      return json(items, 201);
    }
    if (m === "PATCH") return aggiornaVideo(req, env, url.searchParams.get("id"));
    if (m === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) throw new HttpError(400, "Parametro id mancante");
      await env.DB.prepare("delete from archivio_video where youtube_id = ?").bind(id).run();
      return json({ ok: true });
    }
  }
  if (p === "/api/admin/importa-youtube" && m === "POST") { serveStaff(u); return json(await importaYouTube(env)); }

  // --- solo programmatore
  if (p === "/api/admin/config") {
    serveProg(u);
    if (m === "GET") return json(await env.DB.prepare("select channel_id, youtube_api_key, stream_url, radio_page from site_config where id = 1").first());
    if (m === "PUT") {
      const b = await corpo(req);
      const canale = str(b.channel_id, 60);
      if (canale && !/^UC[\w-]{20,}$/.test(canale)) throw new HttpError(400, "Channel ID non valido (deve iniziare con UC)");
      const web = (v) => { v = str(v, 500); if (v && !/^https?:\/\//i.test(v)) throw new HttpError(400, "Gli indirizzi devono iniziare con http:// o https://"); return v; };
      await env.DB.prepare("update site_config set channel_id = ?, youtube_api_key = ?, stream_url = ?, radio_page = ? where id = 1")
        .bind(canale, str(b.youtube_api_key, 200), web(b.stream_url), web(b.radio_page)).run();
      return json({ ok: true });
    }
  }
  if (p === "/api/admin/contatti") {
    serveProg(u);
    if (m === "GET") return json(await getContatti(env));
    if (m === "PUT") {
      const b = await corpo(req);
      await env.DB.prepare("update site_contatti set telefono = ?, email = ?, sede = ?, chi_siamo = ?, mostra_footer = ?, mostra_pagina = ?, aggiornato_at = datetime('now') where id = 1")
        .bind(str(b.telefono, 50), str(b.email, 200), str(b.sede, 300), str(b.chi_siamo, 2000), bool(b.mostra_footer), bool(b.mostra_pagina)).run();
      return json({ ok: true });
    }
  }
  throw new HttpError(404, "Risorsa non trovata");
}

export default {
  async fetch(req, env) {
    try {
      const resp = await route(req, env, new URL(req.url));
      return resp;
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Errore interno" }, 500);
    }
  },
};
