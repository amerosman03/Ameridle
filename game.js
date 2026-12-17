export const site = "https://amerosman03.github.io/ameridle/";
const eastern = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function day(time = Date.now()) {
  const d = Object.fromEntries(
    eastern.formatToParts(time).map((x) => [x.type, x.value]),
  );
  return (
    1 + (Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(2026, 0, 1)) / 86400000
  );
}
export function resetAt(n) {
  const utc = Date.UTC(2026, 0, n + 1, 4);
  return day(utc) > n ? utc : utc + 3600000;
}
export function schedule(states) {
  let seed = 738493;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const items = Object.keys(states)
    .sort()
    .flatMap((c) => states[c].answers.map((id) => [c, id]));
  do {
    for (let i = items.length - 1; i > 0; i--) {
      let j = Math.floor(rand() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
  } while (items.some(([c], i) => c === items[(i + 1) % items.length][0]));
  return items;
}
export function fresh([code, id]) {
  return { code, id, states: [], cities: [] };
}
export const count = (g) => g.states.length + g.cities.length;
export const solved = (g) => g.states.includes(g.code);
export const won = (g) => g.cities.includes(g.id);
export function guess(g, id) {
  const list = solved(g) ? g.cities : g.states;
  if (!id || won(g) || list.includes(id)) return false;
  list.push(id);
  return true;
}
export function heat(d, city, hit) {
  if (hit) return 5;
  return (city ? [15, 40, 100, 200] : [25, 150, 400, 800]).filter(
    (limit) => d > limit,
  ).length;
}
export function measure([, x, y], [, a, b]) {
  const rad = Math.PI / 180,
    l = (a - x) * rad,
    p = y * rad,
    q = b * rad;
  const d =
    7917.6 *
    Math.asin(
      Math.sqrt(
        Math.sin((q - p) / 2) ** 2 +
          Math.cos(p) * Math.cos(q) * Math.sin(l / 2) ** 2,
      ),
    );
  const bearing =
    Math.atan2(
      Math.sin(l) * Math.cos(q),
      Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(l),
    ) / rad;
  return {
    d,
    dir: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
      Math.round(bearing / 45 + 8) % 8
    ],
  };
}
export const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(
      /\b(saint|fort|mount|sainte)\b/g,
      (w) => ({ saint: "st", fort: "ft", mount: "mt", sainte: "ste" })[w],
    )
    .replace(/[^a-z0-9]/g, "");
const alias = {
  "Urban Honolulu": "Honolulu",
  "Boise City": "Boise",
  "Nashville-Davidson": "Nashville",
  "Lexington-Fayette": "Lexington",
  "Louisville/Jefferson County": "Louisville",
  "Augusta-Richmond County": "Augusta",
  "Athens-Clarke County": "Athens",
  "Macon-Bibb County": "Macon",
  "Anaconda-Deer Lodge County": "Anaconda",
  "Hartsville/Trousdale County": "Hartsville",
  "Lynchburg, Moore County": "Lynchburg",
};
const nick = {
  "St. Petersburg": ["St Pete"],
  "Fort Worth": ["Ft Worth"],
  Juneau: ["Juneau City and Borough"],
  Anchorage: ["Anchorage Municipality"],
  "New York": ["New York City", "NYC"],
  "Los Angeles": ["LA"],
  Philadelphia: ["Philly"],
  "San Francisco": ["SF"],
  "Oklahoma City": ["OKC"],
  "Salt Lake City": ["SLC"],
  "Las Vegas": ["Vegas"],
  "St. Louis": ["STL"],
  Kailua: ["Kailua Kona"],
};
export function catalog(states) {
  const all = new Set(),
    byState = {},
    names = [];
  for (const [code, s] of Object.entries(states)) {
    names.push({ id: code, name: s.name, keys: [norm(s.name), norm(code)] });
    const seen = new Map();
    byState[code] = s.places.map((p) => {
      const [raw, x, y, id] = p;
      const name =
        id === "2148000"
          ? "Louisville (old city)"
          : (raw === "Boise City" && code !== "ID" ? raw : alias[raw]) || raw;
      let keys = [
        id === "2148000" ? "Louisville city" : raw,
        name,
        ...(raw === "Kailua" && id !== "1523000" ? [] : nick[raw] || []),
      ].map(norm);
      keys.forEach((k) => all.add(k));
      seen.set(keys[1], (seen.get(keys[1]) || 0) + 1);
      return { name, keys, id, p };
    });
    for (const item of byState[code])
      if (seen.get(item.keys[1]) > 1) {
        item.name +=
          " (" + item.p[2].toFixed(3) + ", " + item.p[1].toFixed(3) + ")";
        item.keys.push(norm(item.name));
      }
  }
  return {
    all,
    byState,
    names: names.sort((a, b) => a.name.localeCompare(b.name)),
  };
}
export function stats(history, today) {
  const played = Object.keys(history)
    .map(Number)
    .filter((i) => count(history[i]))
    .sort((a, b) => a - b);
  const done = played.filter((i) => won(history[i]));
  let run = 0,
    longest = 0,
    last = 0,
    best = Infinity,
    total = 0,
    states = 0,
    dist = {};
  for (const i of done) {
    let g = history[i],
      n = count(g);
    run = i === last + 1 ? run + 1 : 1;
    last = i;
    longest = Math.max(run, longest);
    best = Math.min(best, n);
    total += n;
    states += g.states.length;
    dist[n] = (dist[n] || 0) + 1;
  }
  const avg = (n) => (done.length ? (n / done.length).toFixed(1) : "–");
  return {
    played: played.length,
    done,
    run: last >= today - 1 ? run : 0,
    longest,
    best: done.length ? best : "–",
    avg: avg(total),
    state: avg(states),
    city: avg(total - states),
    dist,
  };
}
