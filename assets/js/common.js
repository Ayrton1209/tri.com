// Comportamenti comuni: anno, comparsa allo scorrimento, barra di avanzamento, intestazione che si riduce, parallasse leggero
(function () {
  var d = document;
  var an = d.getElementById("anno"); if (an) an.textContent = new Date().getFullYear();
  var ridotto = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Comparsa a cascata (le card di una griglia entrano una dopo l'altra)
  var els = [].slice.call(d.querySelectorAll(".reveal, .griglia > *"));
  els.forEach(function (el, i) {
    if (el.parentElement && el.parentElement.classList.contains("griglia")) {
      var n = [].indexOf.call(el.parentElement.children, el);
      el.classList.add("rv"); el.style.transitionDelay = (n * 110) + "ms";
    }
  });
  function mostra(el) {
    el.classList.add("visibile");
    setTimeout(function () { el.classList.remove("rv", "reveal", "visibile"); el.style.transitionDelay = ""; }, 1500);
  }
  if ("IntersectionObserver" in window && !ridotto) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { mostra(e.target); io.unobserve(e.target); } });
    }, { threshold: .12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (el) { io.observe(el); });
  } else { els.forEach(function (el) { el.classList.remove("rv", "reveal"); }); }

  // Barra di avanzamento nell'intestazione + intestazione compatta + parallasse
  var hdr = d.querySelector("header"), bar = null;
  if (hdr) { bar = d.createElement("div"); bar.className = "progresso"; bar.setAttribute("aria-hidden", "true"); hdr.appendChild(bar); }
  var par = [].slice.call(d.querySelectorAll(".hero-logo, .sticker-wrap")), tick = false;
  function aggiorna() {
    tick = false;
    var y = window.pageYOffset, max = d.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";
    if (hdr) hdr.classList.toggle("scrolled", y > 24);
    if (!ridotto) par.forEach(function (el) { el.style.setProperty("--py", Math.min(y, 700) * .12 + "px"); });
  }
  window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(aggiorna); } }, { passive: true });
  aggiorna();
})();
