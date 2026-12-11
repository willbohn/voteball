"""Assemble the simulator's embedded data: data.json (presidential units, 2028 base, 2026 House margins, map)
and seats.csv (House seats 1992-2024). Run build_pres.py first."""
import json, csv, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(HERE, "..")
sys.path.insert(0, os.path.join(P, "banzhaf")); import data_2024 as d24
raw = json.load(open(os.path.join(HERE, "pres_raw.json")))
WINP = {1992: "D", 1996: "D", 2000: "R", 2004: "R", 2008: "D", 2012: "D", 2016: "R", 2020: "D", 2024: "R"}
OTHER = {1992: "Perot", 1996: "Perot", 2000: "Nader", 2004: "Nader", 2008: "Nader", 2012: "Johnson", 2016: "Johnson", 2020: "Jorgensen", 2024: "Stein / Kennedy"}
ROB = {1992: (4435254, 5472447, 7355597), 1996: (5077992, 6497640, 8559674), 2000: (73974, 110961, 174853),
       2004: (663592, 873522, 1634812), 2008: (6679390, 8991951, 13723173), 2012: (3946088, 5362935, 7796093),
       2016: (1707049, 2488935, 3598376), 2020: (2341275, 3163974, 6112633), 2024: (2539741, 3598749, 5700286)}
years = {}
for y, d in raw.items():
    wp = WINP[int(y)]
    us = []
    for u in d["units"]:
        R, D = (u["w"], u["l"]) if wp == "R" else (u["l"], u["w"])
        pool = -1 if (u["u"][:2] in ("ME", "NE")) else u["n"]
        us.append([u["u"], u["ev"], R, D, u["o"], u["t"], pool])
    years[y] = dict(R=d["winner"] if wp == "R" else d["loser"], D=d["winner"] if wp == "D" else d["loser"],
                    other=OTHER[int(y)], nat=d["nat"], thesis=ROB[int(y)], units=us)
# 2028 base: 2024 two-party votes (ex-ante-2024 file) + 2024 ME/NE districts, 2020-census electors
ev_of = {r["unit"]: int(r["evs"]) for r in csv.DictReader(open(os.path.join(P, "ex-ante-2024/data/fte_states_final_2024.csv")))}
res = {r["unit"]: (int(r["trump"]), int(r["harris"])) for r in csv.DictReader(open(os.path.join(P, "ex-ante-2024/data/results_2024_two_party.csv")))}
for r in csv.DictReader(open(os.path.join(P, "stand-down/data/me_ne_districts.csv"))):
    if r["year"] == "2024": res[r["unit"]] = (int(r["W"]), int(r["L"]))
assert set(ev_of) == set(res) and sum(ev_of.values()) == 538
order = [u[0] for u in years["2024"]["units"]]
assert set(order) == set(ev_of), set(order) ^ set(ev_of)
base28 = [[u, ev_of[u], res[u][0], res[u][1], (d24.VEP[u] - d24.VOTES[u]) if u in d24.VEP and u not in ("ME", "NE") else -1] for u in order]
house26 = [[r["state"], 0 if r["district"] == "at-large" else int(r["district"]), float(r["margin"])] for r in csv.DictReader(open(os.path.join(P, "forecast-2028/data/house_2026_districts.csv")))]
assert len(house26) == 435
m = json.load(open("/tmp/map/map.json")) if os.path.exists("/tmp/map/map.json") else json.load(open(os.path.join(HERE, "map.json")))
json.dump(m, open(os.path.join(HERE, "map.json"), "w"), separators=(",", ":"))
json.dump(dict(years=years, base28=base28, nat28=155238302, house26=house26, map=m), open(os.path.join(HERE, "data.json"), "w"), separators=(",", ":"))
# House seats 1992-2024
n = 0
with open(os.path.join(HERE, "seats.csv"), "w", newline="") as f:
    w = csv.writer(f, lineterminator="\n"); w.writerow("year state district holder winner W L O total safe15".split())
    for r in csv.DictReader(open(os.path.join(P, "house-winnability/seats_all_years_priced.csv"))):
        w.writerow([r["year"], r["state"], r["district"], r["holder"], r["winner"].title().replace(",", "").replace('"', "'"), r["W"], r["L"], r["O"], r["total"], int(float(r["margin"]) >= 15)])
        assert int(float(r["RT15"])) == (int(r["SD"]) if float(r["margin"]) >= 15 else int(r["S1"])); n += 1
print("seats", n, "data.json", os.path.getsize(os.path.join(HERE, "data.json")), "seats.csv", os.path.getsize(os.path.join(HERE, "seats.csv")))
