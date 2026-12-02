// Anno nel footer + comparsa delle sezioni
document.getElementById("anno").textContent = new Date().getFullYear();
var reveals = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add("visibile"); io.unobserve(e.target); } }); }, {threshold:.12});
  reveals.forEach(function(r){ io.observe(r); });
} else { reveals.forEach(function(r){ r.classList.add("visibile"); }); }
