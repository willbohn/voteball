// Checks the engine against the earlier analyses. node test_engine.js
const fs = require("fs"), path = require("path"), VB = require("./engine.js");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "data.json")));
const P = path.join(__dirname, "..");
let bad = 0; const chk = (ok, msg) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + msg); };
// presidential, historic
const sdsum = fs.readFileSync(P + "/stand-down/out/summary.csv", "utf8").trim().split("\n").slice(1).map(l => l.split(","));
for (const y of Object.keys(D.years)) {
  const yr = D.years[y], U = VB.historicUnits(yr);
  const r = ["S1", "S2", "S3"].map(s => VB.solvePres(U, s, 10));
  const row = sdsum.find(l => l[0] === y);
  const s4 = VB.solvePres(U, "S4", 10), s4f = VB.solvePres(U, "S4", 0);
  const dev = r.map((x, i) => (100 * (x.cost / yr.thesis[i] - 1)).toFixed(2));
  chk(Math.abs(dev[0]) < 0.011 && Math.abs(dev[1]) < 0.25 && Math.abs(dev[2]) < 0.8 && s4.cost == +row[9] && s4f.cost == +row[7],
    `${y} need ${r[0].need} S1/S2/S3 dev% ${dev} S4 ${s4.cost} full ${s4f.cost}`);
  for (const x of r.concat([s4])) { const t = VB.tally(U, new Set(x.units)); if (!t.blocked) chk(false, y + " plan does not block"); }
}
// 2028
const det = JSON.parse(fs.readFileSync(P + "/forecast-2028/out/ec_deterministic.json"));
det.forEach((d, i) => {
  const U = VB.projectedUnits(D.base28, i === 0 ? null : d.national_margin_D), t = VB.tally(U, new Set());
  const s1 = VB.solvePres(U, "S1", 10), s2 = VB.solvePres(U, "S2", 10), s4 = VB.solvePres(U, "S4", 10);
  chk(t.D === d.ev_D && s1.cost === d.S1_votes && s2.cost === d.S2_votes && s4.cost === d.S4_crossover && s1.units.sort().join(" ") === d.S1_states,
    `2028 D${d.national_margin_D} EV ${t.D}-${t.R} S1 ${s1.cost}/${d.S1_votes} S2 ${s2.cost}/${d.S2_votes} S4 ${s4.cost}/${d.S4_crossover}`);
});
// House
const rows = fs.readFileSync(path.join(__dirname, "seats.csv"), "utf8").trim().split("\n").slice(1).map(l => l.split(","));
const seats = {};
rows.forEach(a => (seats[a[0]] = seats[a[0]] || []).push(VB.priceSeat({ id: a[1] + "-" + (a[2] === "0" ? "AL" : a[2]), st: a[1], hold: a[3], W: +a[5], L: +a[6], O: +a[7], total: +a[8], safe15: a[9] === "1" })));
const blocs = fs.readFileSync(P + "/house-winnability/blocs_by_year.csv", "utf8").trim().split("\n").slice(1).map(l => l.match(/^(\d+),(\w+),(\w+),([\d.]+),(\d+)/));
for (const b of blocs) {
  const key = { unit: "unit", S1: "S1", SD: "SD", RT15: "RT" }[b[3]]; if (!key) continue;
  const r = VB.solveHouse(seats[b[1]], key, b[2], null);
  const t = VB.houseTally(seats[b[1]], new Set(r.seats));
  chk(r.cost === +b[4] && r.n === +b[5] && t.blocks && (b[2] === "block" || (t.electR && t.electD)), `house ${b[1]} ${b[2]} ${b[3]} ${r.cost} n=${r.n} (file ${b[4]}, ${b[5]})`);
}
const PORT = new Set("AK AR ID MS MT ND OK SD WV WY".split(" "));
chk(VB.solveHouse(seats[2024], "unit", "either", PORT).cost === 12, "2024 elect-either nested in S1 portfolio = 12");
// 2028 House
const hs = fs.readFileSync(P + "/forecast-2028/out/house_swing.csv", "utf8").trim().split("\n").slice(1).map(l => l.split(","));
for (const h of hs) {
  const s = +h[0];
  const S = D.house26.map(a => ({ id: a[0] + "-" + a[1], st: a[0], hold: a[2] - s > 0 ? "D" : "R", unit: 1 }));
  const b = VB.solveHouse(S, "unit", "block", null), e = VB.solveHouse(S, "unit", "either", null), t = VB.houseTally(S, new Set());
  if (s === Math.floor(s)) chk(b.cost === +h[8] && e.cost === +h[10] && t.base.D === +h[4] && t.base.R === +h[5], `2028 house swing ${s}: deleg D${t.base.D} R${t.base.R} block ${b.cost} either ${e.cost}`);
  else if (!(b.cost === +h[8] && e.cost === +h[10])) chk(false, "2028 house swing " + s);
}
console.log(bad ? bad + " FAILED" : "all checks passed");
