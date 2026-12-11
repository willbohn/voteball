"""Presidential-stage data for the Voteball simulator. Reuses ../stand-down loaders and ../banzhaf turnout files.
Writes pres.json and prints checks against thesis Table 5.2 and ../stand-down/out/summary.csv."""
import sys, os, csv, json, math, collections
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "stand-down"))
import standdown as sd
B = os.path.join(HERE, "..", "banzhaf")
sys.path.insert(0, B)
os.chdir(B)
import history
votes, vep = history.load()
os.chdir(HERE)
data = sd.load(); dist = sd.load_districts()
# total ballots counted where the public US Elections Project tables give them (thesis rule: N = VEP - total ballots,
# falling back to VEP - presidential votes)
ballots = collections.defaultdict(dict)
num = lambda s: int(float(s.replace(",", "")))
for r in csv.DictReader(open(os.path.join(B, "data/turnout_1980_2014.csv"))):
    y = int(r["Year"])
    if y in sd.YEARS and r["State"] in history.N2P and r["Total Ballots Counted"].strip():
        ballots[y][history.N2P[r["State"]]] = num(r["Total Ballots Counted"])
for r in list(csv.reader(open(os.path.join(B, "data/turnout_2016.csv"))))[2:]:
    if r[0] in history.N2P and r[6].strip(): ballots[2016][history.N2P[r[0]]] = num(r[6])
# 2020 total ballots counted: UF Election Lab 2020 General Election Turnout page (v1.2), read 11 Dec 2026
ballots[2020] = dict(zip(history.PO, map(int, '2325000 361400 3420585 1223675 17785151 3295666 1861086 509241 346491 11144855 5023159 579784 878527 6050000 3068542 1700130 1375125 2150954 2169401 828305 3066945 3658005 5579317 3292997 1325000 3026028 612075 966920 1407754 814499 4635585 928230 8690139 5545848 364251 5974121 1565000 2413890 6958551 522488 2533010 427529 3065000 11350000 1515845 370968 4523142 4116894 802726 3310000 278503'.split())))
assert sum(ballots[2020].values()) == 159738337, sum(ballots[2020].values())
for y in sd.YEARS: print(y, "states with total ballots:", len(ballots[y]))
ceil = lambda a, b: -(-a // b)
def costs(W, L, O, N):
    """W = local leader, L = local runner-up major, O strongest other, N nonvoter pool (None unknown)."""
    s1 = sd.s1(W, L, O)
    k = max(ceil(W + 1, 4), ceil(L + 1, 4), ceil(O + 1, 3))
    s2 = 3 * k if (k <= L and (N is None or k <= N)) else None
    s3 = max(W, L, O) + 1
    s3 = s3 if (N is None or s3 <= N) else None
    x = sd.standdown(W, L, O)
    return dict(S1=s1, S2=s2, S3=s3, SDx=x["cross"] if x else None, SDt=x["total"] if x else None)
out = {}
for y in sd.YEARS:
    wn, ln, wev = sd.YEARS[y]
    units = []
    for s in sd.ST:
        r = data[y][s]; N = vep[y][s] - max(votes[y][s], ballots[y].get(s, 0))
        pool = N
        if s in ('ME', 'NE'): N = 0
        split = s in ("ME", "NE") and dist.get(y) and any(k.startswith(s) for k in dist[y])
        def unit(name, ev, u, N, parent=None):
            W, L = u["W"], u["L"]; hold = "W" if W > L else "L"
            lead, trail = max(W, L), min(W, L)
            c = costs(lead, trail, u["O"], N)
            d = dict(u=name, ev=ev, hold=hold, w=W, l=L, o=u["O"], t=u["total"], n=N, m=round(100.0 * (lead - trail) / u["total"], 2), **c)
            if parent: d["parent"] = parent
            return d
        if split:
            units.append(unit(s, 2, r, N))
            ds = {k: v for k, v in dist[y].items() if k.startswith(s + "-")}
            tot = sum(v["total"] for v in ds.values())
            for k, v in sorted(ds.items()):
                units.append(unit(k, 1, v, 0, parent=s))
        else:
            units.append(unit(s, sd.EV[y][s], r, N))
    evW = sum(u["ev"] for u in units if u["hold"] == "W")
    out[str(y)] = dict(year=y, winner=wn.title(), loser=ln.title(), evW_units=evW, evW_cast=wev,
                       nat=sum(votes[y].values()), units=units)
    print(y, "unit EV for winner", evW, "cast", wev)
json.dump(out, open("pres_raw.json", "w"))
