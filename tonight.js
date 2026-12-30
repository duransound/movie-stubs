// "What can we see?": showtimes we can make, with watchlist films flagged.
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const load = (url, fallback) =>
  fetch(url, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : fallback));
const laNow = () =>
  new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).replace(" ", "T").slice(0, 16);
const dayName = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
const clock = (t) => {
  const [h, m] = t.split(":");
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
};

// Weeknights from 5pm, any time on weekends, nothing from 10pm on.
function weCanMakeIt(start) {
  const day = new Date(start.slice(0, 10) + "T12:00:00Z").getUTCDay();
  const hour = +start.slice(11, 13);
  return hour < 22 && (day === 0 || day === 6 || hour >= 17);
}

const lookups = {};
async function omdb(title, year) {
  if (typeof OMDB_API_KEY === "undefined") return null;
  const key = `tonight:${title}:${year || ""}`;
  try {
    const hit = localStorage.getItem(key);
    if (hit) return JSON.parse(hit);
  } catch (e) {}
  const q = new URLSearchParams({ apikey: OMDB_API_KEY, t: title.replace(/\.+$/, "") });
  if (year) q.set("y", year);
  lookups[key] ??= fetch("https://www.omdbapi.com/?" + q).then((r) => r.json()).catch(() => null);
  const m = await lookups[key];
  if (m?.Response === "True") {
    try { localStorage.setItem(key, JSON.stringify(m)); } catch (e) {}
    return m;
  }
  return null;
}

async function decorate(card, body, title, note) {
  const m = await omdb(title, note?.year);
  if (!m) return;
  if (!note?.about && m.Plot && m.Plot !== "N/A") body.querySelector(".about").textContent = m.Plot;
  if (m.Runtime && m.Runtime !== "N/A") body.querySelector(".flag").append(` · ${m.Runtime}`);
  if (m.imdbID) {
    const img = el("img");
    img.alt = `Poster for ${title}`;
    img.onload = () => card.prepend(img);
    img.src = "https://img.omdbapi.com/?" + new URLSearchParams({ apikey: OMDB_API_KEY, i: m.imdbID, h: 600 });
  }
}

async function main() {
  const [data, watch, notes] = await Promise.all([
    load("data/showtimes.json"),
    load("data/watchlist.json", []),
    load("data/film-notes.json", {}),
  ]);
  const saved = new Set(watch.map((w) => norm(w.title)));
  const noteFor = Object.fromEntries(Object.entries(notes).map(([t, n]) => [norm(t), n]));
  $("updated").textContent = "Listings updated " +
    new Date(data.updated).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" });

  function draw() {
    const now = laNow();
    const days = {};
    for (const s of data.shows) {
      if (s.start < now || (!$("all").checked && !weCanMakeIt(s.start))) continue;
      const day = (days[s.start.slice(0, 10)] ??= {});
      (day[`${s.theater}|${s.title}`] ??= []).push(s);
    }
    $("list").replaceChildren();
    const dates = Object.keys(days).sort().slice(0, 14);
    if (!dates.length) $("list").textContent = "Nothing coming up. Try showing all times.";
    for (const date of dates) {
      $("list").append(el("h2", dayName(date)));
      const films = Object.values(days[date]).sort((a, b) => saved.has(norm(b[0].title)) - saved.has(norm(a[0].title)));
      for (const shows of films) {
        const { title, theater } = shows[0];
        const note = noteFor[norm(title)];
        const onList = saved.has(norm(title));
        const card = el("article", "", onList ? "saved" : "");
        const body = el("div");
        body.append(
          el("h3", title),
          el("div", (onList ? "On our watchlist · " : "") + data.theaters[theater].name, "flag"),
          el("p", note?.about || "", "about")
        );
        const times = el("div", "", "times");
        for (const s of shows) {
          const a = el("a", clock(s.start.slice(11)));
          a.href = data.theaters[theater].url;
          times.append(a);
        }
        body.append(times);
        card.append(body);
        $("list").append(card);
        if (!/^(live music|comedy):/i.test(title)) decorate(card, body, title, note);
      }
    }
  }
  $("all").onchange = draw;
  draw();
}

main().catch(() => { $("list").textContent = "Couldn't load showtimes. Try again shortly."; });
