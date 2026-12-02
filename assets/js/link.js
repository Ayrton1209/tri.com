// Riconosce un link di YouTube o Facebook e restituisce l'indirizzo da incorporare nel sito.
// Usato sia dalla pagina Diretta, sia dall'archivio, sia dal pannello regia.
// Risultato: { tipo: "yt" | "fb", id: "...", embed: "https://...", thumb: "...", url: "...", nome: "YouTube" | "Facebook" } oppure null.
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

  // Facebook (video, live, reel, watch, share/v, fb.watch)
  if (host === "facebook.com" || host === "fb.watch" || host === "fb.com") {
    var cleanUrl = u.href;
    // Se l'utente ha incollato un URL di plugin video già esistente, estrae href se presente
    if (u.pathname.indexOf("/plugins/video.php") !== -1 && u.searchParams.get("href")) {
      cleanUrl = u.searchParams.get("href");
    }
    var fbId = "fb_" + hashStr(cleanUrl);
    return {
      tipo: "fb",
      nome: "Facebook",
      id: fbId,
      url: cleanUrl,
      thumb: "",
      embed: "https://www.facebook.com/plugins/video.php?href=" + encodeURIComponent(cleanUrl) +
             "&show_text=false&autoplay=true&allowfullscreen=true"
    };
  }
  return null;
}

function ytEmbed(id) {
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return {
    tipo: "yt",
    nome: "YouTube",
    id: id,
    url: "https://www.youtube.com/watch?v=" + id,
    thumb: "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg",
    embed: "https://www.youtube.com/embed/" + id + "?rel=0&autoplay=1&mute=1"
  };
}

function hashStr(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
