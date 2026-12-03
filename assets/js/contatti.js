// Contatti del sito: letti da Supabase (tabella site_contatti), modificabili dal pannello programmatore.
// - compila la pagina Contatti
// - mostra/nasconde i contatti a fine pagina (footer)
// - mostra/nasconde la pagina Contatti (menu, home, pagina stessa)
// Usa l'ultima versione salvata nel browser per evitare sfarfallii, poi si aggiorna dal database.
(function () {
  var d = document, KEY = "tri_contatti_v1";
  var main = d.getElementById("main-contatti");
  var HAS_SB = (typeof SUPABASE_URL !== "undefined" && SUPABASE_URL && typeof SUPABASE_ANON_KEY !== "undefined" && SUPABASE_ANON_KEY);
  var sbloccato = false;

  // Sulla pagina Contatti non mostro nulla finché non so se è visibile (massimo 2,5 s)
  if (main) {
    main.style.visibility = "hidden";
    setTimeout(sblocca, 2500);
  }
  function sblocca() { sbloccato = true; if (main) main.style.visibility = ""; }

  function righe(el, testo) {
    el.textContent = "";
    String(testo || "").split(/\r?\n/).forEach(function (r, i) {
      if (i) el.appendChild(d.createElement("br"));
      el.appendChild(d.createTextNode(r));
    });
  }
  function link(href, testo) {
    var a = d.createElement("a"); a.href = href; a.textContent = testo; return a;
  }
  function telHref(t) { return "tel:" + String(t).replace(/[^\d+]/g, ""); }

  function applica(c) {
    if (!c) return;
    var tel = (c.telefono || "").trim(), mail = (c.email || "").trim(), sede = (c.sede || "").trim();

    // 1. Pagina Contatti nascosta: tolgo i link e svuoto la pagina
    if (c.mostra_pagina === false) {
      [].forEach.call(d.querySelectorAll('a[href$="contatti/index.html"]'), function (a) { a.style.display = "none"; });
      if (main) {
        main.innerHTML = '<div class="pagehead"><div class="wrap"><p class="eyebrow">Informazioni</p><h1>Pagina non disponibile</h1>' +
          '<p class="lead">Questa pagina non è al momento disponibile.</p><div class="cta"><a class="btn primario" href="../index.html">Torna alla home</a></div></div></div>';
        var m = d.createElement("meta"); m.name = "robots"; m.content = "noindex"; d.head.appendChild(m);
        d.title = "Pagina non disponibile – Teleradioimmagine";
      }
    } else if (main) {
      // 2. Compilo la pagina Contatti
      var ct = d.getElementById("card-tel"), cm = d.getElementById("card-mail");
      if (ct) { ct.hidden = !tel; if (tel) { var a1 = d.getElementById("c-tel"); a1.href = telHref(tel); a1.textContent = tel; } }
      if (cm) { cm.hidden = !mail; if (mail) { var a2 = d.getElementById("c-mail"); a2.href = "mailto:" + mail; a2.textContent = mail; } }
      var s = d.getElementById("c-sede"); if (s && sede) righe(s, sede);
      var w = d.getElementById("c-chi"); if (w && (c.chi_siamo || "").trim()) righe(w, c.chi_siamo.trim());
    }

    // 3. Contatti a fine pagina (footer)
    var wrap = d.querySelector("footer .wrap");
    if (wrap) {
      var vecchio = wrap.querySelector(".foot-contatti"); if (vecchio) wrap.removeChild(vecchio);
      if (c.mostra_footer !== false && (tel || mail || sede)) {
        var box = d.createElement("div"); box.className = "foot-contatti";
        if (tel) box.appendChild(link(telHref(tel), "Tel. " + tel));
        if (mail) box.appendChild(link("mailto:" + mail, mail));
        if (sede) { var sp = d.createElement("span"); sp.textContent = sede.replace(/\s*\r?\n\s*/g, ", "); box.appendChild(sp); }
        wrap.appendChild(box);
      }
    }
    sblocca();
  }

  try { var salvato = localStorage.getItem(KEY); if (salvato) applica(JSON.parse(salvato)); } catch (e) {}

  if (!HAS_SB) { sblocca(); return; }
  fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/site_contatti?id=eq.1&select=telefono,email,sede,chi_siamo,mostra_footer,mostra_pagina", {
    headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY },
    cache: "no-store"
  }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (rows) {
      if (!rows || !rows[0]) { sblocca(); return; }
      try { localStorage.setItem(KEY, JSON.stringify(rows[0])); } catch (e) {}
      applica(rows[0]);
    })
    .catch(function () { sblocca(); });
})();
