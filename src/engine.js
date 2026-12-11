/* Voteball simulator engine: pricing rules and exact solvers.
   Rules follow thesis Table 3.3 (S1, S2, S3), ../stand-down/standdown.py (S4),
   ../forecast-2028/ec_2028.py (2028 projection) and ../house-winnability/price_and_solve.py (House). */
var VB = (function () {
  const cdiv = (a, b) => Math.floor((a + b - 1) / b);

  /* ---------- presidential stage ---------- */
  // historic unit row: [name, ev, R, D, O, total, pool]   (pool -1 = no pool measured under the thesis rules)
  function historicUnits(yr) {
    return yr.units.map(function (a) {
      const R = a[2], D = a[3], O = a[4], N = a[6];
      const W = Math.max(R, D), L = Math.min(R, D);
      const u = { u: a[0], ev: a[1], R: R, D: D, O: O, total: a[5], pool: N, hold: R > D ? "R" : "D",
        m: 100 * (W - L) / a[5], target: true };
      if (a[0].indexOf("-") > 0) u.parent = a[0].slice(0, 2);
      u.S1 = Math.max(O + 1, cdiv(W + L + 2, 3), cdiv(W + 1, 2), cdiv(L + 1, 2));
      const k = Math.max(cdiv(W + 1, 4), cdiv(L + 1, 4), cdiv(O + 1, 3));
      u.S2 = (k <= L && k <= N) ? 3 * k : null;
      u.S2why = N < 0 ? "nopool" : (k > L ? "thin" : (k > N ? "pool" : null));
      const q3 = Math.max(W, L, O) + 1;
      u.S3 = q3 <= N ? q3 : null;
      u.S3why = N < 0 ? "nopool" : (q3 > N ? "pool" : null);
      let d = Math.max(0, Math.floor((W - L) / 2) + 1);
      d = Math.max(d, O + 1 - L);
      u.SDx = d <= W ? d : null; u.SDt = d <= W ? L + d : null;
      return u;
    });
  }
  // 2028 base row: [name, ev, trump24, harris24, pool]; nat = assumed national two-party margin, D minus R, points
  function nat24(base) {
    let h = 0, t = 0;
    base.forEach(function (a) { if (a[0].indexOf("-") < 0) { h += a[3]; t += a[2]; } });
    return 100 * (h - t) / (h + t);
  }
  function projectedUnits(base, nat) {
    const n24 = nat24(base);
    return base.map(function (a) {
      const T = a[2] + a[3];
      const m = 100 * (a[3] - a[2]) / T + (nat === null ? 0 : nat - n24);
      const w = 0.5 + Math.abs(m) / 200;
      const lead = Math.round(w * T), trail = T - lead;
      const isDist = a[0].indexOf("-") > 0, split = isDist || a[0] === "ME" || a[0] === "NE";
      const u = { u: a[0], ev: a[1], R: m > 0 ? trail : lead, D: m > 0 ? lead : trail, O: 0, total: T, pool: a[4],
        hold: m > 0 ? "D" : "R", m: Math.abs(m), target: !split };
      if (isDist) u.parent = a[0].slice(0, 2);
      u.S1 = Math.max(Math.ceil((T + 2) / 3), Math.ceil((w * T + 1) / 2));
      u.S2 = 3 * Math.ceil((w * T + 1) / 4);
      const q3 = Math.floor(w * T) + 1;
      u.S3 = (a[4] >= 0 && q3 <= a[4]) ? q3 : null; u.S3why = u.S3 === null ? "pool" : null;
      u.SDx = Math.floor(Math.abs(m) / 100 * T / 2) + 1; u.SDt = trail + u.SDx;
      return u;
    });
  }
  // price of one unit under a scenario; null when the unit cannot be bought that way
  function price(u, scen, safe) {
    if (!u.target) return null;
    if (scen === "S4") return (u.SDx === null || (safe && u.m < safe)) ? null : u.SDx;
    return u[scen];
  }
  function why(u, scen, safe) {
    if (!u.target) return "split";
    if (scen === "S4") return u.SDx === null ? "thin" : ((safe && u.m < safe) ? "contested" : null);
    if (scen === "S2") return u.S2 === null ? (u.S2why || "pool") : null;
    if (scen === "S3") return u.S3 === null ? (u.S3why || "pool") : null;
    return null;
  }
  // cost of a set of units; Maine/Nebraska packages: at-large + districts cost max(at-large, sum of districts)
  function planCost(units, sel, key) {
    const groups = {};
    units.forEach(function (u) { if (sel.has(u.u)) { const g = u.parent || u.u; (groups[g] = groups[g] || []).push(u); } });
    let tot = 0;
    Object.keys(groups).forEach(function (g) {
      let al = null, dc = 0, nd = 0;
      groups[g].forEach(function (u) { if (u.parent) { dc += key(u); nd++; } else al = u; });
      tot += al ? (nd ? Math.max(key(al), dc) : key(al)) : dc;
    });
    return tot;
  }
  function tally(units, sel) {
    const t = { R: 0, D: 0, T: 0, fromR: 0, fromD: 0 };
    units.forEach(function (u) {
      if (sel.has(u.u)) { t.T += u.ev; t[u.hold === "R" ? "fromR" : "fromD"] += u.ev; } else t[u.hold] += u.ev;
    });
    t.blocked = t.R < 270 && t.D < 270;
    return t;
  }
  // exact minimum-cost set of the leader's units that drops the leader to 269 or fewer
  function solvePres(units, scen, safe) {
    const base = tally(units, new Set());
    const lead = base.R >= 270 ? "R" : (base.D >= 270 ? "D" : null);
    if (!lead) return { need: 0, cost: 0, units: [] };
    const need = base[lead] - 269;
    const groups = {};
    units.forEach(function (u) {
      if (u.hold === lead && price(u, scen, safe) !== null) { const g = u.parent || u.u; (groups[g] = groups[g] || []).push(u); }
    });
    const pr = function (u) { return price(u, scen, safe); };
    let best = new Map([[0, [0, []]]]);
    Object.keys(groups).forEach(function (g) {
      const us = groups[g], opts = [];
      for (let mask = 1; mask < (1 << us.length); mask++) {
        const sub = us.filter(function (_, i) { return mask >> i & 1; });
        opts.push([sub.reduce(function (s, u) { return s + u.ev; }, 0),
          planCost(sub, new Set(sub.map(function (u) { return u.u; })), pr), sub.map(function (u) { return u.u; })]);
      }
      const nw = new Map(best);
      best.forEach(function (v, e0) {
        opts.forEach(function (o) {
          const e = Math.min(need, e0 + o[0]), c = v[0] + o[1];
          if (!nw.has(e) || c < nw.get(e)[0]) nw.set(e, [c, v[1].concat(o[2])]);
        });
      });
      best = nw;
    });
    const r = best.get(need);
    return r ? { need: need, lead: lead, cost: r[0], units: r[1] } : { need: need, lead: lead, cost: null, units: null };
  }

  /* ---------- House stage ---------- */
  // seat: {id, st, di, hold:'R'|'D', name, W, L, O, total, safe15, S1, SD, RT, unit}
  function priceSeat(s) {
    s.S1 = Math.max(s.O + 1, cdiv(s.W + s.L + 2, 3), cdiv(s.W + 1, 2), cdiv(s.L + 1, 2));
    s.SD = Math.max(Math.floor((s.W - s.L) / 2) + 1, s.O - s.L + 1, 1);
    s.RT = s.safe15 ? s.SD : s.S1; s.unit = 1;
    return s;
  }
  function win(r, d, t) { const n = r + d + t; return 2 * r > n ? "R" : (2 * d > n ? "D" : (2 * t > n ? "T" : null)); }
  function byState(seats) {
    const m = {};
    seats.forEach(function (s) { (m[s.st] = m[s.st] || []).push(s); });
    return m;
  }
  // delegation outcomes for a chosen bloc, under the three ways the bloc can vote
  function houseTally(seats, sel) {
    const st = byState(seats), out = { states: {}, own: { R: 0, D: 0, T: 0, none: 0 }, backR: { R: 0, D: 0, none: 0 }, backD: { R: 0, D: 0, none: 0 }, base: { R: 0, D: 0, none: 0 }, k: 0 };
    Object.keys(st).forEach(function (s) {
      let r = 0, d = 0, a = 0, b = 0;
      st[s].forEach(function (x) { if (sel.has(x.id)) { if (x.hold === "R") a++; else b++; } else if (x.hold === "R") r++; else d++; });
      const k = a + b, o = { r: r, d: d, k: k, base: win(r + a, d + b, 0), own: win(r, d, k), backR: win(r + k, d, 0), backD: win(r, d + k, 0) };
      out.states[s] = o; out.k += k;
      out.base[o.base || "none"]++; out.own[o.own || "none"]++; out.backR[o.backR || "none"]++; out.backD[o.backD || "none"]++;
    });
    out.blocks = out.own.R <= 25 && out.own.D <= 25 && out.own.T <= 25;
    out.electR = out.backR.R >= 26; out.electD = out.backD.D >= 26;
    return out;
  }
  // cheapest bloc. mode 'block': no one reaches 26 while the bloc votes its own candidate.
  // mode 'either': that, and the bloc can hand 26 states to either major candidate. allowed = Set of states or null.
  function solveHouse(seats, cost, mode, allowed) {
    const st = byState(seats);
    let dp = new Map([["0,0,0,0", [0, 0, [], [0, 0, 0, 0]]]]);
    Object.keys(st).sort().forEach(function (s) {
      const rs = st[s].filter(function (x) { return x.hold === "R"; }).sort(function (x, y) { return x[cost] - y[cost]; });
      const ds = st[s].filter(function (x) { return x.hold === "D"; }).sort(function (x, y) { return x[cost] - y[cost]; });
      const r = rs.length, d = ds.length, best = {};
      const ok = !allowed || allowed.has(s);
      let pa = 0;
      for (let a = 0; a <= r; a++) {
        if (a) pa += rs[a - 1][cost];
        let pc = 0;
        for (let c = 0; c <= d; c++) {
          if (c) pc += ds[c - 1][cost];
          const k = a + c; if (k && !ok) continue;
          const R = r - a, D = d - c, w = win(R, D, k);
          const sig = [w === "R" ? 1 : 0, w === "D" ? 1 : 0, win(R + k, D, 0) === "R" ? 1 : 0, win(R, D + k, 0) === "D" ? 1 : 0];
          const key = sig.join(""), p = pa + pc;
          if (!best[key] || p < best[key][0]) best[key] = [p, k, rs.slice(0, a).concat(ds.slice(0, c)).map(function (x) { return x.id; }), sig];
        }
      }
      const nd = new Map();
      dp.forEach(function (v) {
        Object.keys(best).forEach(function (key) {
          const o = best[key], g = o[3], q = v[3];
          const nk = mode === "either" ? [Math.min(q[0] + g[0], 26), Math.min(q[1] + g[1], 26), Math.min(q[2] + g[2], 26), Math.min(q[3] + g[3], 26)]
            : [Math.min(q[0] + g[0], 26), Math.min(q[1] + g[1], 26), 0, 0];
          const ks = nk.join(","), c = v[0] + o[0], n = v[1] + o[1], cur = nd.get(ks);
          if (!cur || c < cur[0] || (c === cur[0] && n < cur[1])) nd.set(ks, [c, n, o[1] ? v[2].concat(o[2]) : v[2], nk]);
        });
      });
      dp = nd;
    });
    let res = null;
    dp.forEach(function (v) {
      const q = v[3];
      if (q[0] <= 25 && q[1] <= 25 && (mode === "block" || (q[2] >= 26 && q[3] >= 26)))
        if (!res || v[0] < res[0] || (v[0] === res[0] && v[1] < res[1])) res = v;
    });
    return res ? { cost: res[0], n: res[1], seats: res[2] } : null;
  }
  return { historicUnits: historicUnits, projectedUnits: projectedUnits, nat24: nat24, price: price, why: why, planCost: planCost,
    tally: tally, solvePres: solvePres, priceSeat: priceSeat, houseTally: houseTally, solveHouse: solveHouse, win: win };
})();
if (typeof module !== "undefined") module.exports = VB;
