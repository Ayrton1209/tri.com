// Esporta i dati da Supabase in un file SQL pronto per D1.
// Uso (da PC, NON committare la chiave):
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_KEY=... node scripts/esporta-supabase.mjs > migrazione-dati.sql
//   npx wrangler d1 execute tri-com --remote --file migrazione-dati.sql
// La service_role key è in Supabase → Project Settings → API (serve per leggere anche i video nascosti).
const URL_ = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY;
if (!URL_ || !KEY) { console.error("Imposta SUPABASE_URL e SUPABASE_SERVICE_KEY"); process.exit(1); }

const TABELLE = {
  diretta_stato: ["id", "live", "titolo", "link", "messaggio", "aggiornato_at"],
  archivio_video: ["youtube_id", "titolo", "data_pubblicazione", "categoria", "visibile", "created_at"],
  site_config: ["id", "channel_id", "youtube_api_key", "stream_url", "radio_page"],
  site_contatti: ["id", "telefono", "email", "sede", "chi_siamo", "mostra_footer", "mostra_pagina", "aggiornato_at"],
};
const sql = (v) => v === null || v === undefined ? "NULL" : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "number" ? v : "'" + String(v).replace(/'/g, "''") + "'";

for (const [tab, cols] of Object.entries(TABELLE)) {
  const r = await fetch(`${URL_}/rest/v1/${tab}?select=*`, { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
  if (!r.ok) { console.error(`Errore su ${tab}: HTTP ${r.status}`); process.exit(1); }
  const rows = await r.json();
  console.error(`${tab}: ${rows.length} righe`);
  for (const row of rows) {
    console.log(`insert or replace into ${tab} (${cols.join(", ")}) values (${cols.map((c) => sql(row[c])).join(", ")});`);
  }
}
