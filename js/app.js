import { estimate, gramsOf, LEGAL_LIMIT } from "./bac.js";

const DB = "https://india-abv-db.vercel.app/v1/drinks.json";
const KEY = "pegcount.v1";
const $ = (s) => document.querySelector(s);
const state = Object.assign({ profile: { sex: "male", age: 30, heightCm: 170, weightKg: 70 }, fed: false, drinks: [] },
  JSON.parse(localStorage.getItem(KEY) || "{}"));
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const fmtTime = (t) => new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
const fmtDay = (t) => {
  const d = new Date(t), today = new Date();
  return d.toDateString() === today.toDateString() ? fmtTime(t) : `${fmtTime(t)} tomorrow`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Drinks list from the ABV DB
let catalog = [];
fetch(DB).then((r) => r.json()).then(({ drinks }) => {
  catalog = drinks.map((d) => ({ ...d, name: `${d.brand} ${d.product}` }));
  $("#drink-list").innerHTML = catalog.map((d) => `<option value="${esc(d.name)}">${d.abv}%${d.abv_qualifier === "max" ? " max" : ""}</option>`).join("");
  $("[data-db-count]").textContent = `${catalog.length} drinks`;
  $("[data-db-rows]").innerHTML = catalog.slice().sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((d) => `<li><span>${esc(d.name)}</span><span class="muted">${esc(d.category)}</span><span class="abv">${d.abv_qualifier === "max" ? "≤" : ""}${d.abv}%</span></li>`).join("");
}).catch(() => { $("[data-db-count]").textContent = "offline"; $("[data-drink-note]").textContent = "Drinks list did not load; type the ABV from the label."; });

const SIZE_FOR = { beer: 650, wine: 150, "sparkling-wine": 150, rtd: 275, cider: 330 };
$("#drink").addEventListener("change", (e) => {
  const d = catalog.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
  const note = $("[data-drink-note]");
  if (!d) { note.textContent = e.target.value ? "Not in the list: type the ABV from the label." : ""; return; }
  $("#abv").value = d.abv;
  note.textContent = `${d.abv_qualifier === "max" ? "Label says up to" : "Label"} ${d.abv}%${d.verified ? "" : ", not yet checked against a bottle"}`;
  const ml = SIZE_FOR[d.category];
  if (ml) { $("#serve").value = String(ml); $("#ml").value = ml; }
  else if (+$("#ml").value > 120) { $("#serve").value = "60"; $("#ml").value = 60; }
});
$("#serve").addEventListener("change", (e) => { if (e.target.value !== "custom") $("#ml").value = e.target.value; else $("#ml").focus(); });
const nowHHMM = () => fmtTime(Date.now());
$("#when").value = nowHHMM();

// A time later than now is taken as yesterday evening (logging after midnight).
function timeToTs(hhmm) {
  const [h, m] = hhmm.split(":").map(Number), d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() > Date.now() + 5 * 60e3) d.setDate(d.getDate() - 1);
  return d.getTime();
}

$("[data-add]").addEventListener("submit", (e) => {
  e.preventDefault();
  const ml = +$("#ml").value, abv = +$("#abv").value;
  if (!(ml > 0) || !(abv > 0 && abv <= 80)) return;
  state.drinks.push({ name: $("#drink").value.trim() || "Drink", ml, abv, at: timeToTs($("#when").value) });
  save(); $("#drink").value = ""; $("[data-drink-note]").textContent = ""; $("#when").value = nowHHMM();
  render();
});
$("[data-log]").addEventListener("click", (e) => {
  const i = e.target.closest("[data-del]")?.dataset.del;
  if (i != null) { state.drinks.splice(+i, 1); save(); render(); }
});
$("[data-clear]").addEventListener("click", () => { state.drinks = []; save(); render(); });

const P = { sex: "#sex", age: "#age", heightCm: "#height", weightKg: "#weight" };
for (const [k, s] of Object.entries(P)) {
  $(s).value = state.profile[k];
  $(s).addEventListener("input", (e) => { state.profile[k] = k === "sex" ? e.target.value : +e.target.value; save(); render(); });
}
$("#fed").checked = state.fed;
$("#fed").addEventListener("change", (e) => { state.fed = e.target.checked; save(); render(); });

function render() {
  const sorted = state.drinks.map((d, i) => ({ ...d, i })).sort((a, b) => a.at - b.at);
  $("[data-log]").innerHTML = sorted.length
    ? sorted.map((d) => `<li><span>${esc(d.name)}<br><span class="t-small">${d.ml} ml at ${d.abv}%, ${gramsOf(d.ml, d.abv).toFixed(0)} g</span></span><span class="t-small">${fmtTime(d.at)}</span><button type="button" data-del="${d.i}" aria-label="Remove ${esc(d.name)} at ${fmtTime(d.at)}">✕</button></li>`).join("")
    : `<li class="muted">Nothing logged yet.</li>`;
  const p = state.profile, valid = p.age >= 18 && p.heightCm >= 120 && p.weightKg >= 35;
  const est = valid ? estimate(p, state.drinks.map((d) => ({ at: d.at, grams: gramsOf(d.ml, d.abv) })), { fed: state.fed }) : null;
  if (!est) {
    $("[data-now]").textContent = valid ? "0.000%" : "Check your details";
    $("[data-under]").textContent = "–"; $("[data-zero]").textContent = "–"; $("[data-chart]").innerHTML = ""; return;
  }
  $("[data-now]").textContent = `${est.low.toFixed(3)}–${est.high.toFixed(3)}%`;
  $("[data-under]").textContent = est.high > LEGAL_LIMIT || est.underLimitAt ? (est.underLimitAt ? `about ${fmtDay(est.underLimitAt)}` : "over the limit") : "below, still an estimate";
  $("[data-zero]").textContent = est.soberAt ? `about ${fmtDay(est.soberAt)}` : est.high > 0 ? "soon" : "now";
  drawChart(est);
}

function drawChart(est) {
  const W = 640, H = 220, pad = 28;
  const end = est.slow.find((p, i) => i > 0 && p.bac === 0 && p.t > est.peak.t)?.t ?? est.slow.at(-1).t;
  const pts = est.slow.filter((p) => p.t <= end), lo = est.fast.filter((p) => p.t <= end);
  const t0 = pts[0].t, span = Math.max(end - t0, 3600e3);
  const ymax = Math.max(0.05, est.peak.bac * 1.15);
  const x = (t) => ((t - t0) / span) * W, y = (b) => H - pad - (b / ymax) * (H - 2 * pad);
  const line = (a) => a.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.bac).toFixed(1)}`).join("");
  const band = line(pts) + lo.slice().reverse().map((p) => `L${x(p.t).toFixed(1)} ${y(p.bac).toFixed(1)}`).join("") + "Z";
  const now = Date.now();
  const ticks = [];
  for (let t = Math.ceil(t0 / 3600e3) * 3600e3; t <= end; t += Math.max(1, Math.round(span / 3600e3 / 6)) * 3600e3)
    ticks.push(`<text x="${x(t)}" y="${H - 6}" text-anchor="middle">${fmtTime(t)}</text>`);
  $("[data-chart]").innerHTML = `<path class="band" d="${band}"/><path class="hi" d="${line(pts)}"/>
    <line class="lim" x1="0" x2="${W}" y1="${y(LEGAL_LIMIT)}" y2="${y(LEGAL_LIMIT)}"/><text x="4" y="${y(LEGAL_LIMIT) - 6}">0.03% limit</text>
    ${now >= t0 && now <= end ? `<line class="now" x1="${x(now)}" x2="${x(now)}" y1="${pad}" y2="${H - pad}"/><text x="${x(now) + 4}" y="${pad + 12}">now</text>` : ""}${ticks.join("")}`;
}

render();
setInterval(render, 60e3);
