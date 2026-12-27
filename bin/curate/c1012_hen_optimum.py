#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_hen_optimum -- writes gui/src/case/henOptimumTable.json from NATIVE runs (BACKLOG C1012, S5b).

    bin/curate/c1012_hen_optimum.py             run the cases (needs ./choupoSolve) and write the table
    bin/curate/c1012_hen_optimum.py --check     run again and fail when the file on disk differs

WHAT IS RECORDED: tutorials/steady/heat/hen03_area_optimisation, the network of hen01 with its four
areas, its split and its three utility duties chosen by `method sqp` at the least annual cost.

  prices   the yearly charge on area at 0.6, 1.2 (the shipped case), 1.6 and 2.4 thousand EUR/m2
  starts   the shipped case from two other starting points (all areas 20 m2; all areas 2 m2)
  moved    the shipped case with one outlet temperature moved by +1 K and by -1 K (H2, C1), beside
           the price of that temperature the certificate prints

Every run must end CONVERGED with its KKT certificate, or the script stops.

THE SECOND ROUTE (`independent`): the same problem written in closed form, with the four constant
heat-capacity flow rates of the problem and A = Q / (U dT_lm), minimised by a direct search in four
unknowns (three exchanger duties and the split).  It uses no engine result, and the script stops if
its cost or its areas leave the engine's by more than 2 parts in a thousand of the total.

Each case is copied to a scratch directory and run there; the tracked tree is not touched.
"""
import json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/case/henOptimumTable.json"
CASE = ROOT / "tutorials/steady/heat/hen03_area_optimisation"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (ROOT / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
HX = ("recH1C1", "recH1C2", "recH2C2", "recH2C1")
AREA_VAR = {"recH1C1": "A_E1", "recH1C2": "A_E2", "recH2C2": "A_E3", "recH2C1": "A_E4"}
UT = ("heaterC1", "heaterC2", "coolerH1")
VARS = ("A_E1", "A_E2", "A_E3", "A_E4", "f_a", "Q_hC1", "Q_hC2", "Q_cH1")
SHIPPED_AREA_PRICE = 1.2


def r(x, n=7):
    return float("%.*g" % (n, x)) if abs(x) > 1e-9 else 0.0


def edit(text, pattern, repl, count=1):
    new, n = re.subn(pattern, repl, text)
    if n != count:
        raise SystemExit("edit '%s' matched %d times (expected %d)" % (pattern, n, count))
    return new


def solve(change=lambda t: t):
    with tempfile.TemporaryDirectory(prefix="c1012hen_") as tmp:
        case = Path(tmp) / CASE.name
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("converged", "reports", "*.csv"))
        od = case / "system/outerDict"
        od.write_text(change(od.read_text()))
        run = subprocess.run([str(BIN), str(case)], capture_output=True, text=True, env=ENV, cwd=ROOT)
    log = run.stdout
    if run.returncode != 0 or "status:        CONVERGED" not in log:
        raise SystemExit("the run did not converge:\n" + log[-3000:] + run.stderr[-500:])
    res = json.loads(re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", log, re.S).group(1))
    k = res["kpis"]
    price = {m.group(1): float(m.group(2)) for m in re.finditer(r"d\(objective\)/d\((\w+)\.T = [0-9.e+]+\)\s+= ([-+0-9.e]+)", log)}
    best = {m.group(1): float(m.group(2)) for m in re.finditer(r"^    variables\.(\w+) = ([-0-9.]+)$", log, re.M)}
    heat = {u: r(k[u]["Q_kW"]) for u in UT}
    return {
        "objective": r(float(re.search(r"best objective:\s+([-0-9.e+]+)", log).group(1))),
        "iterations": int(re.search(r"iterations:\s+(\d+)", log).group(1)),
        "simulatorRuns": int(re.search(r"simulator runs: (\d+)", log).group(1)),
        "split": best["f_a"],
        "area": {x: r(k[x]["area"]) for x in HX},
        "exchangers": {x: {q: r(k[x][q]) for q in ("Q_kW", "T_hot_in", "T_hot_out", "T_cold_in", "T_cold_out", "LMTD")} for x in HX},
        "utilities": heat,
        "bill": {u["unit"]: {"utility": u["utility"], "eurPerHour": r(u["eur_h"])} for u in res["utilityAllocation"] if u["unit"] in UT},
        "price": price,
        "pinch": {q: r(k["pinch"][q]) for q in ("Q_H_min_kW", "Q_C_min_kW", "Q_heat_current_kW", "Q_cool_current_kW")},
    }


def area_price(p):
    return lambda t: edit(t, r"(\.area;\s+weight )1\.2;", lambda m: m.group(1) + "%g;" % p, 4)


def start(values):
    def change(t):
        for v, x in zip(VARS, values):
            t = edit(t, r"(variables\.%s;.*initial )[-0-9.]+" % v, lambda m: m.group(1) + "%g" % x)
        return t
    return change


def moved(stream, by):
    def change(t):
        old = float(re.search(r"kpi %s\.T; equals ([0-9.]+) K" % stream, t).group(1))
        return edit(t, r"(kpi %s\.T; equals )[0-9.]+" % stream, lambda m: m.group(1) + "%.2f" % (old + by))
    return change


# ---- the second route: closed form, no engine ----------------------------------------------------------------------------

H1, H2, C1, C2 = (2.0, 150.0, 60.0), (8.0, 90.0, 60.0), (2.5, 20.0, 125.0), (3.0, 25.0, 100.0)   # CP kW/K, supply, target C
U = 0.5                                       # kW/(m2 K)
A_MIN = 0.1


def weights():
    t = (CASE / "system/outerDict").read_text()
    w = lambda key: float(re.search(r"kpi %s;\s+weight ([-0-9.]+);" % re.escape(key), t).group(1))
    return {"heaterC1": w("heaterC1.Q_kW"), "heaterC2": w("heaterC2.Q_kW"), "coolerH1": -w("coolerH1.Q_kW")}


def lmtd(a, b):
    if a <= 0 or b <= 0:
        return None
    return a if abs(a - b) < 1e-9 else (a - b) / math.log(a / b)


def closed(x, w, p):
    """Cost of the network at the duties (cooler, H1-C1, H2-C2), kW, and the share of H2 sent to C2."""
    qc, q1, q3, f = max(0.0, x[0]), x[1], x[2], x[3]                      # the cooler may stop: the bound is a clamp
    q2 = H1[0] * (H1[1] - H1[2]) - q1 - qc
    q4 = H2[0] * (H2[1] - H2[2]) - q3                                     # H2 is cooled by the exchangers alone
    h1 = C1[0] * (C1[2] - C1[1]) - q1 - q4
    h2 = C2[0] * (C2[2] - C2[1]) - q2 - q3
    if min(q1, q2, q3, q4, qc, h1, h2) < 0 or not 0.05 < f < 0.95:
        return None
    hot1, hot2 = H1[1] - q1 / H1[0], H1[1] - (q1 + q2) / H1[0]
    ca, cb = C1[1] + q4 / C1[0], C1[1] + (q4 + q1) / C1[0]
    c2a, c2b = C2[1] + q2 / C2[0], C2[1] + (q2 + q3) / C2[0]
    ha, hb = H2[1] - q3 / (f * H2[0]), H2[1] - q4 / ((1 - f) * H2[0])
    d = {"recH1C1": (q1, lmtd(H1[1] - cb, hot1 - ca)), "recH1C2": (q2, lmtd(hot1 - c2a, hot2 - C2[1])),
         "recH2C2": (q3, lmtd(H2[1] - c2b, ha - c2a)), "recH2C1": (q4, lmtd(H2[1] - ca, hb - C1[1]))}
    if any(v[1] is None for v in d.values()):
        return None
    area = {n: q / (U * dt) for n, (q, dt) in d.items()}
    if min(area.values()) < A_MIN - 1e-9:
        return None
    return w["heaterC1"] * h1 + w["heaterC2"] * h2 + w["coolerH1"] * qc + p * sum(area.values()), area, {"heaterC1": h1, "heaterC2": h2, "coolerH1": -qc}


def independent(w, p):
    """Pattern search with a turning, shrinking set of directions; the seed is fixed, so the answer repeats."""
    import random
    rng = random.Random(1)
    x = [20.0, 150.0, 150.0, 0.6]
    best = closed(x, w, p)
    step = 8.0
    scale = (1.0, 1.0, 1.0, 0.01)
    while step > 1e-8:
        hit = False
        for _ in range(200):
            d = [rng.gauss(0, 1) for _ in x]
            n = math.sqrt(sum(v * v for v in d))
            y = [a + step * s * v / n for a, s, v in zip(x, scale, d)]
            c = closed(y, w, p)
            if c and c[0] < best[0]:
                x, best, hit = y, c, True
        step *= 1.3 if hit else 0.6
    return {"objective": r(best[0], 6), "area": {k: r(v, 4) for k, v in best[1].items()}, "utilities": {k: r(v, 4) for k, v in best[2].items()}, "split": r(x[3], 4)}


def build():
    w = weights()
    prices = []
    for p in (0.6, SHIPPED_AREA_PRICE, 1.6, 2.4):
        run = solve(area_price(p))
        run["areaPrice"] = p
        run["independent"] = ind = independent(w, p)
        if abs(ind["objective"] / run["objective"] - 1) > 2e-3:
            raise SystemExit("area price %g: the closed form gives %g and the engine %g" % (p, ind["objective"], run["objective"]))
        for x in HX:
            if abs(ind["area"][x] - run["area"][x]) > 2e-3 * sum(run["area"].values()):
                raise SystemExit("area price %g, %s: %g by the closed form, %g by the engine" % (p, x, ind["area"][x], run["area"][x]))
        prices.append(run)
    keep = lambda run: {k: run[k] for k in ("objective", "area", "utilities", "split", "iterations", "simulatorRuns")}
    starts = [dict(keep(solve(start(v))), initial=dict(zip(VARS, v)))
              for v in ((20, 20, 20, 20, 0.3, 150, 150, -100), (2, 2, 2, 2, 0.8, 60, 120, -100))]
    shifted = [{"stream": s, "by": by, "objective": solve(moved(s, by))["objective"]} for s in ("h2Out", "c1Out") for by in (1, -1)]
    return {
        "generator": "bin/curate/c1012_hen_optimum.py",
        "origin": "ENGINE: native runs of copies of hen03_area_optimisation; `independent` is a closed form with a direct search, no engine",
        "weights": dict(w, area=SHIPPED_AREA_PRICE),
        "areaMin": A_MIN,
        "prices": prices, "starts": starts, "moved": shifted,
    }


def differs(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        return next((d for d in (differs(a[k], b[k], path + "/" + k) for k in a) if d), None)
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return next((d for d in (differs(x, y, path + "/%d" % i) for i, (x, y) in enumerate(zip(a, b))) if d), None)
    if isinstance(a, float) and isinstance(b, (int, float)) and path.rsplit("/", 1)[-1] not in ("iterations", "simulatorRuns"):
        return None if abs(a - b) <= max(1e-5 * abs(b), 1e-3) else "%s: %r against %r" % (path, a, b)
    return None if a == b or path.endswith(("iterations", "simulatorRuns")) else "%s: %r against %r" % (path, a, b)


def main():
    new = build()
    if "--check" in sys.argv:
        d = "the file is missing" if not OUT.exists() else differs(json.loads(json.dumps(new)), json.loads(OUT.read_text()))
        if d:
            print("c1012_hen_optimum: gui/src/case/henOptimumTable.json is stale (%s); run bin/curate/c1012_hen_optimum.py" % d)
            return 1
        print("c1012_hen_optimum: ok")
        return 0
    OUT.write_text(json.dumps(new, indent=1, sort_keys=True) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
