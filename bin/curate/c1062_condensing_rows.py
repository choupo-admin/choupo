#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_condensing_rows -- writes gui/src/ui/methods/condensingThroughAirTable.json.

The chapter `condensing-through-air` (BACKLOG C1062) reads its numbers here.

THE ENGINE'S
  curve      steam with 0.1, 1, 2, 5 and 20 % of air cooled to a ladder of temperatures at 0.1 bar and at 1 bar: copies of
             steady/heat/condenser03_air_in_steam with one `condenser` (outletT) and one `isothermalFlash`.  Equilibrium, no area.
  pure       golden rows of condenser02_surface_vacuum and condenser01_film_nusselt: pure steam, three resistances in series.
  psat       vapor pressure, latent heat and heat capacity of water vapor, 1 K apart; conductivity and viscosity of the gas.
  wetBulb    golden rows of props/heat/psychro02_air_water.
  D, v       water vapor in air: READ from diffusionFilmsTable.json (key waterAir), the one home of these rows.

THE PAGE'S, NOT THE ENGINE'S
  balance    the balance at the surface of the condensate, one equation in the surface temperature T_i:
                 U (T_i - T_c) = latent * (c D / delta) * ln[(1 - psat(T_i)/P) / y_b]
             solved here by bisection, every term written.  No unit of the engine solves it: `model geometry;` refuses a feed
             with air, and this recorder FAILS on the day it answers, because the chapter must then be rebuilt on the engine.
  measured   the same balance turned round: the film that gives a measured heat flux.  Data typed below from the paper.

  python3 bin/curate/c1062_condensing_rows.py            write the table (about 150 runs, under a minute)
  python3 bin/curate/c1062_condensing_rows.py --check    run again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HEAT = ROOT / "tutorials/steady/heat"
AIR = HEAT / "condenser03_air_in_steam"
VACUUM, BAR = HEAT / "condenser02_surface_vacuum", HEAT / "condenser01_film_nusselt"
WATER = ROOT / "tutorials/props/transport/headNumbers01_water_nitrogen_20C"
CHART = ROOT / "tutorials/props/heat/psychro02_air_water"
DIFFUSION = ROOT / "gui/src/ui/methods/diffusionFilmsTable.json"
OUT = ROOT / "gui/src/ui/methods/condensingThroughAirTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

ATM = 101325.0
FEED = 5550.93                                              # mol/s, the feed of the shipped case: 100 kg/s if it were all steam
O2_IN_AIR = 0.21
FEEDS = (0.001, 0.01, 0.02, 0.05, 0.20)                      # mole fraction of air
LADDER = {
    "vacuum": (1.0e4, [318.9, 318.7, 318.5, 318, 317, 316, 314, 312, 310, 308, 306, 303, 300, 298, 293]),
    "bar": (1.0e5, [372.7, 372.4, 372, 371, 369, 367, 365, 360, 355, 350, 340, 330, 320, 310, 300]),
}
DELTA = (0.3e-3, 1e-3, 3e-3, 10e-3)                         # m, declared
Y = (0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5)
SHARE = [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.93, 0.95, 0.96, 0.97, 0.98, 0.985, 0.99]

# Hwang, J.-H.; Bang, J.; Jerng, D.-W., "Assessment of CUPID code used for condensation heat transfer analysis under steam-air
# mixture conditions", Nuclear Engineering and Technology 55 (2023) 1400-1409, doi 10.1016/j.net.2022.12.032, open access, read
# on 2026-12-24.  VESSEL: their own test, a tube 0.75 m high and 38.1 mm across in a closed vessel of steam and air; Table 2
# (pressure, bulk and wall temperature, mass fraction of air) and the black squares of Fig. 5, heat flux over (bulk - wall).
# PLATE: the COPAIN test as the same paper reports it, a vertical plate 2 m high with the gas blown down along it; Table 1 and
# the black squares of Fig. 4 at 0.9 m from the top, heat flux.  Points of the figures were read by the centers of the
# markers at 200 dots per inch; one dot is 3 to 4 W/(m2 K) in Fig. 5 and 30 to 50 W/m2 in Fig. 4.  The paper prints no
# uncertainty of the measurements.  The third COPAIN run (P0344) is left out: the wall temperature and the air fraction of
# Table 1 do not go with its curve in Fig. 4 (their own Uchida line there needs a fifth of the flux that Table 1 gives).
VESSEL = ((1.99, 387.24, 358.39, 0.252, 937.0), (2.04, 375.33, 343.24, 0.577, 406.0), (2.01, 363.64, 338.40, 0.746, 225.0),
          (3.96, 408.12, 379.57, 0.300, 1178.0), (3.96, 396.00, 365.01, 0.570, 569.0), (3.97, 382.84, 353.01, 0.743, 340.0))
PLATE = ((3.0, 1.02, 353.23, 307.40, 0.767, 5390.0), (1.0, 1.02, 352.33, 300.06, 0.772, 2850.0))
M_AIR, M_WATER = 28.96, 18.015


def r5(v):
    return float("%.5g" % v)


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c.resolve()
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


class Bench:
    """Copies of shipped cases, one process at a time."""

    def __init__(self):
        self.tmp, self.runs = Path(tempfile.mkdtemp(prefix="c1062_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def copy(self, source):
        case = self.tmp / "case"
        shutil.rmtree(case, ignore_errors=True)
        shutil.copytree(source, case, ignore=shutil.ignore_patterns("expected", "reports", "postProcessing", "propertyManifest"))
        return case

    def run(self, exe, case, refuse=False):
        self.runs += 1
        p = subprocess.run([str(binary(exe)), "."], cwd=case, env=ENV, capture_output=True, text=True)
        if refuse:
            return None if p.returncode == 0 else " ".join((p.stdout + p.stderr).split())
        m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
        if p.returncode != 0 or not m:
            sys.exit("%s did not run, rc %d: %s" % (case, p.returncode, (p.stdout + p.stderr)[-800:]))
        return json.loads(m.group(1))


def golden(case, *words):
    pattern = r"^" + r"\s+".join(re.escape(w) for w in words) + r"\s+(\S+)"
    m = re.search(pattern, (case / "expected").read_text(), flags=re.M)
    if not m:
        sys.exit("%s: %s left the golden rows" % (case.name, " ".join(words)))
    return float(m.group(1))


# ---- the engine's rows -----------------------------------------------------------------------------------------------

def exhaust(case, P, y):
    """Write the feed: the flow of the shipped case with a mole fraction y of air, superheated."""
    path, flow = case / "0/exhaust", {"O2": FEED * y * O2_IN_AIR, "N2": FEED * y * (1 - O2_IN_AIR), "water": FEED * (1 - y)}
    text = path.read_text()
    for key, v in flow.items():
        text, n = re.subn(r"^(\s*%s\s+)\S+( mol/s;)" % key, r"\g<1>%.8f\g<2>" % v, text, flags=re.M)
        if n != 1:
            sys.exit("0/exhaust lost its line for %s" % key)
    text = re.sub(r"^T\s+\S+ K;", "T               %g K;" % (330 if P < 5e4 else 380), text, flags=re.M)
    path.write_text(re.sub(r"^P\s+\S+ Pa;", "P               %.10g Pa;" % P, text, flags=re.M))


def cooled(bench, P, y, T):
    """The feed cooled to T: moles of vapor, steam per mole of air in it, heat removed."""
    case = bench.copy(AIR)
    exhaust(case, P, y)
    for name in ("drain", "ventCold", "ventOut"):
        (case / "0" / name).unlink()
    (case / "system/flowsheetDict").write_text(
        "units\n(\n    { name condenser;   type condenser;       in exhaust; outputs ( out );             operation { outletT %.10g K; } }\n"
        "    { name hotwellDrum; type isothermalFlash; in out;     outputs ( hotwell airVent ); operation { T %.10g K; P %.10g Pa; } }\n);\n" % (T, T, P))
    r = bench.run("choupoSolve", case)
    duty = -r["kpis"]["condenser"]["Q_kW"]
    vent = r["streams"]["airVent"]
    F = 1000 * vent["F"]
    if r["streams"]["airVent"]["F"] <= 0 or r["kpis"]["hotwellDrum"]["V_over_F"] >= 1 - 1e-9:
        return 1.0, None, duty
    w = vent["composition"]["water"]
    return F / FEED, w / (1 - w), duty


def curves(bench):
    out = {}
    for name, (P, ladder) in LADDER.items():
        feeds, ratio = {}, {}
        for y in FEEDS:
            rows = [cooled(bench, P, y, T) for T in ladder]
            condensed = [r5(max(0.0, 1 - ((v * (ra / (1 + ra))) if ra is not None else 1 - y) / (1 - y))) for v, ra, _ in rows]
            feeds["%g" % y] = {"vapor": [r5(v) for v, _, _ in rows], "condensed": condensed, "dutyMW": [r5(d / 1000) for _, _, d in rows]}
            for T, (_, ra, _) in zip(ladder, rows):
                if ra is not None:
                    if T in ratio and abs(ratio[T] / ra - 1) > 1e-3:
                        sys.exit("steam per air at %g K depends on the feed: %g against %g" % (T, ratio[T], ra))
                    ratio.setdefault(T, ra)
        out[name] = {"P": P, "T": ladder, "steamPerAir": [r5(ratio[T]) if T in ratio else None for T in ladder], "feeds": feeds}
    return out


def refusal(bench):
    """`model geometry;` with air in the feed: the engine must refuse; the day it answers this chapter is out of date."""
    case = bench.copy(AIR)
    for name in ("drain", "ventCold", "ventOut", "hotwell", "airVent"):
        (case / "0" / name).unlink()
    text = (VACUUM / "system/flowsheetDict").read_text()
    text, n = re.subn(r"in(\s+)steam;", r"in\1exhaust;", text)
    text, m = re.subn(r"outputs(\s+)\( condensate \);", r"outputs\1( out );", text)
    if (n, m) != (1, 1):
        sys.exit("condenser02_surface_vacuum changed the names of its streams")
    (case / "system/flowsheetDict").write_text(text)
    said = bench.run("choupoSolve", case, refuse=True)
    if said is None:
        sys.exit("`model geometry;` now takes a feed with air: rebuild the chapter condensing-through-air on the engine")
    words = "liquid density of the constituent set {N2, O2, water}: no method applies"
    if words not in said:
        sys.exit("the refusal changed its words: %s" % said[-700:])
    return words


def point(name, T, P, comp, props):
    return "{ name %s; type propertyPoint; state { T %.10g K; P %.10g Pa; composition { %s } } properties ( %s ); }" % (name, T, P, comp, " ".join(props))


def water_rows(bench):
    case, T = bench.copy(WATER), [293.15] + [float(t) for t in range(294, 382)]
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(point("t%d" % i, t, 1e4, "water 1;", ["Psat_water", "Hvap_water", "Cp_ig"]) for i, t in enumerate(T)))
    d = {o["name"]: o["diagnostics"] for o in bench.run("choupoProps", case)["operationResults"]}
    get = lambda key: [r7(d["t%d" % i][key]) for i in range(len(T))]
    return {"T": T, "p": get("Psat_water"), "latent": get("Hvap_water"), "cp": get("Cp_ig")}


def gas_rows(bench):
    case = bench.copy(CHART)
    states = {"vacuum": (318.0, 1e4, 0.99), "bar": (373.0, ATM, 0.99), "room": (298.15, ATM, 0.02)}
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(
        point(k, T, P, "air %g; water %g;" % (1 - w, w), ["thermalConductivity", "viscosity"]) for k, (T, P, w) in states.items()))
    d = {o["name"]: o["diagnostics"] for o in bench.run("choupoProps", case)["operationResults"]}
    return {k: {"T": T, "P": P, "k": r5(d[k]["thermalConductivity"]), "mu": r5(d[k]["viscosity"])} for k, (T, P, w) in states.items()}


def pure(case):
    g = lambda *w: golden(case, "kpi", "condenser", *w)
    area, Tsat = g("area"), g("Tsat")
    q = -g("Q") / area
    U = g("U_overall")
    return {"case": case.name, "P": g("P"), "Tsat": r7(Tsat), "Twall": r7(g("T_wall")), "Tc": r7(Tsat - q / U), "U": r7(U), "h": r5(g("h_condensation")), "area": r5(area),
            "R": {"coolant": r5(g("R_coolant")), "wall": r5(g("R_wall")), "film": r5(g("R_film"))}, "q": r7(q),
            "latent": r7(-g("Q") / (1000 * golden(case, "stream", "condensate", "F") * (g("vf_in") - g("vf_out"))))}


# ---- the balance: the page's arithmetic, solved here --------------------------------------------------------------------

class Balance:
    def __init__(self, water, base, cD):
        self.w, self.b, self.cD, self.P = water, base, cD, base["P"]

    def read(self, key, T):
        t, v = self.w["T"], self.w[key]
        i = max(0, min(len(t) - 2, next((j for j, x in enumerate(t) if x > T), len(t)) - 1))
        s = (T - t[i]) / (t[i + 1] - t[i])
        return v[i] + s * (v[i + 1] - v[i])

    def psat(self, T):
        """Between two rows the logarithm of p is linear in 1/T."""
        t, p = self.w["T"], self.w["p"]
        i = max(0, min(len(t) - 2, next((j for j, x in enumerate(t) if x > T), len(t)) - 1))
        s = (1 / T - 1 / t[i]) / (1 / t[i + 1] - 1 / t[i])
        return math.exp(math.log(p[i]) + s * math.log(p[i + 1] / p[i]))

    def dew(self, y):
        return bisect(lambda T: self.psat(T) - (1 - y) * self.P, 293.15, 380.0)

    def supply(self, T, y, delta, cD=None):
        """Heat that arrives with the steam that diffuses through the air, W/m2."""
        return self.b["latent"] * (cD or self.cD) / delta * math.log((1 - self.psat(T) / self.P) / y)

    def solve(self, y, delta, cD=None, refined=False):
        b, dew = self.b, self.dew(y)

        def take(T):
            q = b["U"] * (T - b["Tc"])
            if refined:                       # Nusselt's film: its resistance goes with the cube root of the flux
                for _ in range(60):
                    q = (T - b["Tc"]) / (b["R"]["coolant"] + b["R"]["wall"] + b["R"]["film"] * (q / b["q"]) ** (1 / 3))
            return q

        def bring(T):
            q = self.supply(T, y, delta, cD)
            if refined:                       # latent heat at T, and the heat of the gas with the correction for the flow to the wall
                N = q / b["latent"]
                phi = N * self.read("cp", T) * delta / self.k
                q = N * (b["latent"] + self.read("latent", T) - self.read("latent", b["Tsat"])) + self.k / delta * (phi / (1 - math.exp(-phi)) if phi > 1e-9 else 1) * (dew - T)
            return q
        Ti = bisect(lambda T: take(T) - bring(T), b["Tc"], dew)
        q = take(Ti)
        return {"Tdew": r7(dew), "Ti": r7(Ti), "yi": r5(1 - self.psat(Ti) / self.P), "q": r5(q), "ratio": r5(q / b["q"])}


def bisect(f, a, b):
    """f grows from a to b."""
    for _ in range(80):
        m = 0.5 * (a + b)
        a, b = (m, b) if f(m) < 0 else (a, m)
    return 0.5 * (a + b)


def key(delta):
    return "%g" % (1000 * delta)


def balance(water, base, row, gas):
    cD = row["D"] / row["v"]
    B = Balance(water, base, cD)
    B.k = gas["k"]
    cells = {key(d): [dict(y=y, **B.solve(y, d)) for y in Y] for d in DELTA}
    out = {"cD": r5(cD), "y": list(Y), "cells": cells}
    grid = [t for t in water["T"] if base["Tc"] <= t < B.dew(0.01)][:: 1 if base["P"] < 5e4 else 3]
    out["lines"] = {"T": grid, "tube": [r5(base["U"] * (t - base["Tc"])) for t in grid], "supply": {key(d): [r5(B.supply(t, 0.01, d)) for t in grid] for d in DELTA}}
    one = B.solve(0.01, 1e-3)
    z = [i / 10 for i in range(11)]
    out["profile"] = {"z": z, "y": [r5(0.01 * (one["yi"] / 0.01) ** s) for s in z], "Tdew": [r7(B.dew(0.01 * (one["yi"] / 0.01) ** s)) for s in z]}
    out["bundle"] = {"feed": 0.01, "share": SHARE, "y": [r5(0.01 / (1 - 0.99 * s)) for s in SHARE], "ratio": {key(d): [B.solve(0.01 / (1 - 0.99 * s), d)["ratio"] for s in SHARE] for d in DELTA}}
    out["spread"] = {key(d): {"low": B.solve(0.01, d, 0.9 * cD)["ratio"], "high": B.solve(0.01, d, 1.1 * cD)["ratio"]} for d in DELTA}
    out["refined"] = {key(d): [B.solve(y, d, refined=True)["ratio"] for y in Y] for d in DELTA}
    return out


def measured(water, row, gas):
    """The film that the balance needs to give each measured flux; the surface is at the wall temperature (thin condensate)."""
    out = {"vessel": [], "plate": []}
    cD0, T0 = row["D"] / row["v"], row["T"]

    def film(P, Tb, Tw, w, q):
        B = Balance(water, {"P": P * 1e5}, None)
        y = (w / M_AIR) / (w / M_AIR + (1 - w) / M_WATER)
        yi = 1 - B.psat(Tw) / (P * 1e5)
        cD, latent = cD0 * ((Tb + Tw) / 2 / T0) ** 0.75, B.read("latent", Tw)
        delta = latent * cD * math.log(yi / y) / q
        return {"P": P, "Tb": Tb, "Tw": Tw, "airMass": w, "y": r5(y), "yi": r5(yi), "cD": r5(cD), "latent": r5(latent), "q": r5(q), "delta": r5(delta), "sensible": r5(gas["k"] / delta * (Tb - Tw) / q)}
    for P, Tb, Tw, w, h in VESSEL:
        out["vessel"].append(dict(h=h, **film(P, Tb, Tw, w, h * (Tb - Tw))))
    for u, P, Tb, Tw, w, q in PLATE:
        out["plate"].append(dict(u=u, **film(P, Tb, Tw, w, q)))
    for P in (2, 4):
        rows = [r for r in out["vessel"] if round(r["P"]) == P]
        mean = sum(r["delta"] for r in rows) / len(rows)
        for r in rows:                                       # the coefficient that ONE film would give at this pressure
            r["predicted"] = r5(r["h"] * r["delta"] / mean)
    return out


def wet_bulb():
    g = lambda k: golden(CHART, "diag", "airWater", k)
    return {"T": g("state_T_C"), "RH": g("state_RH_pct"), "wetBulb": r7(g("state_wetBulb_C")), "adiabatic": r7(g("state_adiabaticSat_C")), "dewPoint": r7(g("state_dewPoint_C")), "Lewis": r5(g("Lewis_last"))}


def build(bench):
    rows = {(r["T"], r["P"]): r for r in json.loads(DIFFUSION.read_text())["waterAir"]}
    vacuum, atm = rows[(318.0, 1e4)], rows[(373.0, ATM)]
    water, gas = water_rows(bench), gas_rows(bench)
    bases = {"vacuum": pure(VACUUM), "bar": pure(BAR)}
    return {
        "_comment": "RECORDED by bin/curate/c1062_condensing_rows.py: native runs, golden rows, and the balance at the interface that the "
                    "recorder solves (the page's arithmetic, not the engine's). Do not edit.",
        "refusal": refusal(bench), "feed": FEED, "curve": curves(bench), "pure": bases, "psat": water, "gas": gas,
        "balance": {"vacuum": balance(water, bases["vacuum"], vacuum, gas["vacuum"]), "bar": balance(water, bases["bar"], atm, gas["bar"])},
        "measured": measured(water, atm, gas["bar"]), "wetBulb": wet_bulb(),
    }


def text_of(table):
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)).strip() + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def main(argv):
    bench = Bench()
    try:
        text = text_of(build(bench))
    finally:
        bench.close()
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c1062_condensing_rows: STALE %s; run bin/curate/c1062_condensing_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c1062_condensing_rows --check: every row the same (%d runs)" % bench.runs)
        return 0
    OUT.write_text(text)
    print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, bench.runs))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
