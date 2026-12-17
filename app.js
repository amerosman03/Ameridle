import {
  site,
  day,
  resetAt,
  schedule,
  fresh,
  count,
  solved,
  won,
  guess,
  heat,
  measure,
  norm,
  catalog,
  stats,
} from "./game.js";
import { createMap } from "./map.js";
const $ = (id) => document.getElementById(id);
const icons = {
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.2Q12 12 12 14 M12 17v.2",
  stats: "M3 20V10h4v10zM10 20V4h4v16zM17 20V7h4v13z",
  settings:
    "M9 4l1-2h4l1 2 2 1 2-.3 2.3 3.6L20 10v4l1.3 1.7-2.3 3.6-2-.3-2 1-1 2h-4l-1-2-2-1-2 .3-2.3-3.6L4 14v-4L2.7 8.3 5 4.7 7 5zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  calendar:
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 15h2",
  infinity: "M12 12C7 4 2 7 2 12s5 8 10 0 10-5 10 0-5 8-10 0",
  target:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  reset:
    "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  arrow: "M3 12h17m-7-7 7 7-7 7",
  close: "M6 6l12 12M18 6 6 18",
};
document
  .querySelectorAll("[data-icon]")
  .forEach(
    (el) =>
      (el.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
        icons[el.dataset.icon] +
        '"/></svg>'),
  );
const input = $("input"),
  options = $("options"),
  dialog = document.querySelector("dialog");
const load = (key, def) => {
  try {
    return JSON.parse(localStorage.getItem("am-" + key)) ?? def;
  } catch {
    $("storageError").hidden = false;
    return def;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem("am-" + key, JSON.stringify(value));
  } catch {
    $("storageError").hidden = false;
  }
};
let prefs = load("prefs", { theme: "System", accessible: false });
const scheme = matchMedia("(prefers-color-scheme: dark)");
function theme() {
  document.documentElement.classList.toggle(
    "dark",
    prefs.theme === "Dark" || (prefs.theme === "System" && scheme.matches),
  );
}
theme();
scheme.onchange = theme;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw Error(url);
  return res.json();
}
const [states, geo] = await Promise.all([
  json("states.json"),
  json("map.json"),
]).catch((e) => {
  $("title").textContent = "Reconnect and reload to download the map.";
  throw e;
});
const map = createMap($("map"), geo),
  pool = schedule(states),
  db = catalog(states);
let today = day(),
  history = load("history", {}),
  practice = load("practice", null),
  training = load("mode", "daily") === "practice";
const puzzle = () => pool[(((today - 1) % 150) + 150) % 150];
const random = () => fresh(pool[Math.floor(Math.random() * pool.length)]);
const format = (n) => String(n).padStart(3, "0");
let game,
  list,
  rows,
  selected = -1,
  matches = [],
  timer;
function start() {
  clearTimeout(timer);
  dialog.close();
  game = training
    ? (practice ??= random())
    : (history[today] ??= fresh(puzzle()));
  if (training) save("practice", practice);
  save("mode", training ? "practice" : "daily");
  clear();
  render(false);
}
function clear() {
  input.value = "";
  $("message").textContent = "";
  hide();
}
function hide() {
  options.replaceChildren();
  input.setAttribute("aria-expanded", "false");
  selected = -1;
  matches = [];
  input.removeAttribute("aria-activedescendant");
}
function color(i) {
  return (
    prefs.accessible
      ? ["#35136d", "#365fbd", "#21b2e3", "#fc993a", "#ffea9a", "#009651"]
      : ["#9e1327", "#f0423e", "#ff852e", "#ffbe3f", "#ffeb94", "#15a76a"]
  )[i];
}
function feedback(g) {
  const places = db.byState[g.code],
    target = places.find((x) => x.id === g.id);
  return [
    g.states.map((c) => {
      const correct = c === g.code,
        d = states[c].miles[g.code] ?? 0;
      return {
        name: states[c].name,
        id: c,
        d,
        correct,
        level: heat(d, false, correct),
      };
    }),
    g.cities.map((id) => {
      const { name, p } = places.find((x) => x.id === id),
        { d, dir } = measure(p, target.p),
        correct = id === g.id;
      return { name, p, d, dir, correct, level: heat(d, true, correct) };
    }),
  ];
}
function section(title, items) {
  return (
    '<div class="heading">' +
    title +
    " guesses<span>" +
    (items.length ? "Closest first" : "") +
    "</span></div>" +
    (!items.length
      ? '<div class="empty">Your guesses will appear here.</div>'
      : [...items]
          .sort((a, b) => a.d - b.d || b.correct - a.correct)
          .map(
            (x) =>
              '<div class="row"><b class="dot" style="background:' +
              color(x.level) +
              '"></b>' +
              x.name +
              "<span>" +
              (x.correct
                ? "✓ Correct"
                : (x.d > 0 && x.d < 0.5
                    ? "&lt;1"
                    : Math.round(x.d).toLocaleString("en-US")) +
                  " mi" +
                  (x.dir ? " · " + x.dir : "")) +
              "</span></div>",
          )
          .join(""))
  );
}
function render(animate = true) {
  const city = solved(game),
    done = won(game),
    state = states[game.code].name,
    n = count(game);
  list = city ? db.byState[game.code] : db.names;
  $("daily").setAttribute("aria-pressed", !training);
  $("practice").setAttribute("aria-pressed", training);
  $("number").textContent = "#" + format(today);
  $("stage").innerHTML =
    '<b></b><b style="background:' +
    (city ? "currentColor" : "var(--line)") +
    '"></b>' +
    (done ? "Complete" : "Stage " + (city ? 2 : 1) + " of 2");
  $("title").textContent = done
    ? list.find((x) => x.id === game.id).name + ", " + state
    : city
      ? "Guess the city in " + state
      : "Guess the mystery state";
  $("count").textContent = n;
  $("unit").textContent = n === 1 ? "guess" : "guesses";
  $("form").hidden = done;
  input.disabled = $("submit").disabled = done;
  input.placeholder = city ? "Enter a city…" : "Enter a state…";
  $("legend").innerHTML =
    "<span>Far</span>" +
    [4, 3, 2, 1, 0]
      .map((i) => '<b style="background:' + color(i) + '"></b>')
      .join("") +
    '<span>Close</span><em></em><b style="background:' +
    color(5) +
    '"></b><span>Correct</span>';
  rows = feedback(game);
  map(
    Object.fromEntries(rows[0].map((x) => [x.id, color(x.level)])),
    city ? game.code : null,
    rows[1].map((x) => ({ ...x, color: color(x.level) })),
    animate,
  );
  $("history").innerHTML =
    (city ? section("City", rows[1]) : "") + section("State", rows[0]);
  $("actions").innerHTML =
    (done ? '<button class="primary" id="results">Results</button>' : "") +
    (training ? '<button id="new">New practice</button>' : "");
  if (done) $("results").onclick = victory;
  if (training) $("new").onclick = next;
}
function next() {
  practice = random();
  start();
}
function tick() {
  if (day() !== today) {
    today = day();
    if (!training) start();
    else $("number").textContent = "#" + format(today);
    return true;
  }
  if ($("clock"))
    $("clock").textContent = new Date(Math.max(0, resetAt(today) - Date.now()))
      .toISOString()
      .slice(11, 19);
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tick();
});
window.onstorage = (e) => {
  if (["am-history", "am-practice"].includes(e.key)) {
    history = load("history", {});
    practice = load("practice", null);
    start();
  }
};
function submit(item) {
  if (tick() || won(game)) return;
  const key = norm(input.value),
    city = solved(game);
  const error = (text) => {
    input.focus();
    $("message").textContent = text;
  };
  if (!item) {
    const exact = list.filter((x) => x.keys.includes(key));
    if (exact.length > 1) {
      suggest();
      return error("Several places match. Select a location above.");
    }
    item = exact[0];
  }
  if (!item) {
    hide();
    return error(
      !city
        ? "Enter a U.S. state or its two-letter abbreviation."
        : db.all.has(key)
          ? "That is not a city in " + states[game.code].name + "."
          : "We couldn’t find that city. Try another spelling or select a suggestion.",
    );
  }
  if (!guess(game, item.id)) {
    hide();
    return error("You already guessed " + item.name + ".");
  }
  if (training) save("practice", game);
  else save("history", history);
  clear();
  input.blur();
  render();
  if (won(game)) timer = setTimeout(victory, 750);
}
function suggest() {
  hide();
  $("message").textContent = "";
  const key = norm(input.value);
  if (!key) return;
  matches = list
    .filter((x) => x.keys.some((k) => k.startsWith(key)))
    .sort((a, b) => Number(b.keys.includes(key)) - Number(a.keys.includes(key)))
    .slice(0, 8);
  matches.forEach((x, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.role = "option";
    btn.id = "opt" + i;
    btn.textContent = x.name;
    btn.tabIndex = -1;
    btn.onmousedown = (e) => e.preventDefault();
    btn.onclick = () => submit(x);
    options.append(btn);
  });
  input.setAttribute("aria-expanded", !!matches.length);
}
input.oninput = suggest;
input.onfocus = () => {
  if (input.value) suggest();
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".field")) hide();
});
input.onkeydown = (e) => {
  if (e.key === "Escape") hide();
  if (matches.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    selected =
      (selected + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
      matches.length;
    Array.from(options.children).forEach((b, i) =>
      b.setAttribute("aria-selected", i === selected),
    );
    input.setAttribute("aria-activedescendant", "opt" + selected);
    options.children[selected].scrollIntoView({ block: "nearest" });
  }
};
$("form").onsubmit = (e) => {
  e.preventDefault();
  submit(matches[selected]);
};
$("daily").onclick = () => {
  training = false;
  start();
};
$("practice").onclick = () => {
  training = true;
  start();
};
function modal(title, body) {
  clearTimeout(timer);
  $("content").innerHTML = "<h2>" + title + "</h2>" + body;
  dialog.showModal();
  dialog.scrollTop = 0;
}
$("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
$("help").onclick = () =>
  modal(
    "How to play",
    `<h3>1. Find the state</h3><p>Enter a state name or abbreviation. Distances are measured between the nearest borders. Neighbors show 0 miles.</p><h3>2. Find the city</h3><p>The answer is one of the state’s three largest cities. Try any Census place, including smaller towns. Each pin and compass direction guides you toward the answer.</p><h3>Read the colors</h3><p>From closest to farthest, in miles. Only green means correct.</p>${[0, 1, 2, 3, 4].map((i) => '<div class="row"><b class="dot" style="background:' + color(i) + '"></b>State ' + ["≤25", "≤150", "≤400", "≤800", ">800"][i] + "<span>City " + ["≤15", "≤40", "≤100", "≤200", ">200"][i] + "</span></div>").join("")}<p>Pinch or drag to explore. Guess as often as you like. Lower combined scores win. Invalid and repeat guesses are free.</p><p>Daily resets at midnight Eastern. Practice is unlimited and separate.</p><p>On iPhone, open in Safari and choose Share → Add to Home Screen.</p>`,
  );
$("settings").onclick = () => {
  modal(
    "Settings",
    '<div class="setting">Appearance<select id="theme" aria-label="Appearance"><option>System</option><option>Light</option><option>Dark</option></select></div><div class="setting">Colorblind palette<input type="checkbox" id="accessible" aria-label="Colorblind palette"></div><p>Progress is saved on this device. Practice games do not change daily statistics.</p>',
  );
  $("theme").value = prefs.theme;
  $("accessible").checked = prefs.accessible;
  $("theme").onchange = $("accessible").onchange = () => {
    prefs = { theme: $("theme").value, accessible: $("accessible").checked };
    save("prefs", prefs);
    theme();
    render();
  };
};
function grid(entries) {
  return (
    '<div class="grid">' +
    Object.entries(entries)
      .map(
        ([k, v]) =>
          "<div><strong>" + v + "</strong><small>" + k + "</small></div>",
      )
      .join("") +
    "</div>"
  );
}
function report() {
  const s = stats(history, today);
  return (
    grid({
      Played: s.played,
      Completed: s.done.length,
      "Current streak": s.run,
      "Longest streak": s.longest,
      "Average guesses": s.avg,
      "Best score": s.best,
      "State average": s.state,
      "City average": s.city,
    }) +
    "<h3>Guess distribution</h3>" +
    (!s.done.length
      ? "<p>Complete a daily puzzle to see your scores.</p>"
      : Object.entries(s.dist)
          .map(
            ([n, v]) =>
              '<div class="bar" style="width:' +
              (100 * v) / Math.max(...Object.values(s.dist)) +
              '%">' +
              n +
              " guesses · " +
              v +
              "×</div>",
          )
          .join("") +
        "<details><summary>Daily history</summary>" +
        [...s.done]
          .reverse()
          .map(
            (i) =>
              '<div class="row">#' +
              format(i) +
              " · " +
              db.byState[history[i].code].find((x) => x.id === history[i].id)
                .name +
              ", " +
              history[i].code +
              "<span>" +
              count(history[i]) +
              "</span></div>",
          )
          .join("") +
        "</details>")
  );
}
$("stats").onclick = () => modal("Daily statistics", report());
function victory() {
  modal(
    training ? "Practice complete!" : "You got it!",
    "<h3>" +
      $("title").textContent +
      "</h3><p><strong>" +
      count(game) +
      " guesses</strong> · State " +
      game.states.length +
      " · City " +
      game.cities.length +
      "</p>" +
      (training
        ? '<button id="again" class="primary">Play again</button>'
        : '<p>Next puzzle in <b id="clock"></b></p>') +
      '<button class="primary" id="share">Share results</button><div id="copied" role="status"></div>' +
      (training ? "" : "<h3>Daily statistics</h3>" + report()),
  );
  tick();
  if (training) $("again").onclick = next;
  $("share").onclick = async () => {
    const line = (i) =>
      rows[i]
        .map((x) => ["🟥", "🟥", "🟧", "🟨", "🟨", "🟩"][x.level])
        .join("");
    const text = `Ameridle ${training ? "Practice" : "#" + format(today)}

Total: ${count(game)} guesses
State: ${game.states.length} guesses
City: ${game.cities.length} guesses

State: ${line(0)}
City: ${line(1)}
${site}`;
    if (navigator.share)
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(text);
      $("copied").textContent = "Copied to clipboard!";
    } catch {
      window.prompt("Copy your results", text);
    }
  };
}
start();
