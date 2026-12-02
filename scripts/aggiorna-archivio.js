// Legge il feed pubblico del canale YouTube e aggiunge i video nuovi a data/archivio.json.
// Uso: node scripts/aggiorna-archivio.js <CHANNEL_ID> [file-feed.xml]   (il secondo argomento serve solo per i test)
const fs = require("fs");
const path = require("path");
const canale = process.argv[2];
const FILE = path.join(__dirname, "..", "data", "archivio.json");
if (!/^UC[\w-]{20,}$/.test(canale || "")) { console.error("CHANNEL_ID mancante o non valido"); process.exit(1); }

const dec = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
async function feed() {
  if (process.argv[3]) return fs.readFileSync(process.argv[3], "utf8");
  const r = await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + canale);
  if (!r.ok) throw new Error("Feed YouTube: HTTP " + r.status);
  return r.text();
}
(async () => {
  const xml = await feed();
  const nuovi = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => {
    const e = m[1], g = (t) => (e.match(new RegExp("<" + t + ">([^<]*)</" + t + ">")) || [])[1];
    return { id: g("yt:videoId"), titolo: dec(g("title") || ""), data: g("published") };
  }).filter((v) => v.id);
  let lista = [];
  try { lista = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) {}
  const noti = new Set(lista.map((v) => v.id));
  const aggiunti = nuovi.filter((v) => !noti.has(v.id));
  if (!aggiunti.length) { console.log("Nessun video nuovo"); return; }
  lista = lista.concat(aggiunti).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  fs.writeFileSync(FILE, JSON.stringify(lista, null, 2) + "\n");
  console.log("Aggiunti " + aggiunti.length + " video");
})().catch((e) => { console.error(e.message); process.exit(1); });
