import json, itertools, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
def price(u, scen, safe=10):
    if scen == "S4":
        if u["SDx"] is None or (safe and u["m"] < safe): return None
        return u["SDx"]
    return u[scen]
def group_options(units, scen, side, safe=10):
    """per state group: list of (ev, cost, names) over subsets of units held by `side`"""
    groups = {}
    for u in units: groups.setdefault(u.get("parent", u["u"]), []).append(u)
    res = []
    for g, us in groups.items():
        us = [u for u in us if u["hold"] == side and price(u, scen, safe) is not None]
        opts = []
        for r in range(1, len(us) + 1):
            for sub in itertools.combinations(us, r):
                opts.append((sum(u["ev"] for u in sub), pkg_cost(sub, scen, safe), [u["u"] for u in sub]))
        if opts: res.append(opts)
    return res
def pkg_cost(sub, scen, safe=10, key=None):
    al = [u for u in sub if "parent" not in u]; ds = [u for u in sub if "parent" in u]
    p = lambda u: (u[key] if key else price(u, scen, safe))
    dc = sum(p(u) for u in ds)
    return max(p(al[0]), dc) if al and ds else (p(al[0]) if al else dc)
def solve(units, scen, need, side="W", safe=10):
    INF = float("inf"); best = {0: (0, [])}
    for opts in group_options(units, scen, side, safe):
        new = dict(best)
        for e0, (c0, p0) in best.items():
            for ev, c, names in opts:
                e = min(need, e0 + ev)
                if c0 + c < new.get(e, (INF,))[0]: new[e] = (c0 + c, p0 + names)
        best = new
    return best.get(need)
if __name__ == "__main__":
    D = json.load(open(os.path.join(HERE, "pres_raw.json")))
    ROB = {1992: (4435254, 5472447, 7355597), 1996: (5077992, 6497640, 8559674), 2000: (73974, 110961, 174853),
       2004: (663592, 873522, 1634812), 2008: (6679390, 8991951, 13723173), 2012: (3946088, 5362935, 7796093),
       2016: (1707049, 2488935, 3598376), 2020: (2341275, 3163974, 6112633), 2024: (2539741, 3598749, 5700286)}
    for y, d in D.items():
        need = d["evW_units"] - 269
        r = [solve(d["units"], s, need) for s in ("S1", "S2", "S3")]
        s4 = solve(d["units"], "S4", need); s4f = solve(d["units"], "S4", need, safe=0)
        print(y, need, [(x[0], round(100*(x[0]/ROB[int(y)][i]-1), 3)) for i, x in enumerate(r)], "S4", s4[0], s4f[0])
        print("   ", " ".join(r[0][1]), "|", " ".join(r[2][1]), "|", " ".join(s4[1]))
