// Riconosce un link di YouTube o Facebook e restituisce l'indirizzo da incorporare nel sito.
// Usato sia dalla pagina Diretta sia dal pannello regia.
// Risultato: { tipo: "yt" | "fb", embed: "https://…", nome: "YouTube" | "Facebook" } oppure null.
function riconosciLink(url) {
  url = (url || "").trim();
  if (!url) return null;
  var u;
  try { u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url); } catch (e) { return null; }
  var host = u.hostname.toLowerCase().replace(/^(www|m|mbasic|web)\./, "");

  // YouTube (watch?v=, youtu.be, /live/, /embed/, /shorts/) o solo l'ID di 11 caratteri
  if (/^[\w-]{11}$/.test(url)) return ytEmbed(url);
  if (host === "youtu.be") return ytEmbed(u.pathname.slice(1, 12));
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    var id = u.searchParams.get("v");
    if (!id) { var m = u.pathname.match(/^\/(?:live|embed|shorts|v)\/([\w-]{11})/); id = m && m[1]; }
    return ytEmbed(id);
  }

  // Facebook (video, live, reel, watch, fb.watch)
  if (host === "facebook.com" || host === "fb.watch" || host === "fb.com") {
    return {
      tipo: "fb", nome: "Facebook",
      embed: "https://www.facebook.com/plugins/video.php?href=" + encodeURIComponent(u.href) +
             "&show_text=false&autoplay=true&allowfullscreen=true"
    };
  }
  return null;
}
function ytEmbed(id) {
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return { tipo: "yt", nome: "YouTube", id: id, embed: "https://www.youtube.com/embed/" + id + "?rel=0&autoplay=1&mute=1" };
}
