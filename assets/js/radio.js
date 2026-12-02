// Pagina Radio: legge config.js e, se presente, aggiorna da Supabase site_config
(function () {
  var btn = document.getElementById("apri-radio");
  var dest = (typeof RADIO_PAGE !== "undefined" && RADIO_PAGE) ? RADIO_PAGE : STREAM;
  btn.href = dest;

  if (typeof SUPABASE_URL !== "undefined" && SUPABASE_URL && typeof SUPABASE_ANON_KEY !== "undefined" && SUPABASE_ANON_KEY) {
    fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/site_config?id=eq.1&select=stream_url,radio_page", {
      headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY }
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
      if (rows && rows[0]) {
        var s = rows[0].radio_page || rows[0].stream_url;
        if (s) btn.href = s;
      }
    }).catch(function () {});
  }
})();
