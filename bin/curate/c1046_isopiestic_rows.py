#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1046_isopiestic_rows -- writes gui/src/ui/methods/isopiesticTable.json from native runs.

The chapter `isopiestic-method` (BACKLOG C1046) reads here every number that the
engine gives it, all at 298.15 K unless a freezing point is meant:

  scans     phi, gamma and the water activity of NaCl, KCl and CaCl2 against the
            molality (ionActivity, pitzerHMW, the catalogue's pairs)
  line      for a ladder of NaCl molalities, the molality of KCl and of CaCl2 at
            the same water activity.  It is found on the scan (ln a_w linear
            between two points 0.001 mol/kg apart) and then RUN: the water
            activity stored is that of the engine at the molality found, and
            `residual` is the largest difference from the reference, over all rows
  stokes    the same for the measured NaCl molalities of Stokes (1945), with the
            CaCl2 molalities that he weighed, as tabulated by Staples and Nuttall
  dishes    three dishes that start at one molality with the same mass of water
            and share that water through the vapor until their activities agree
  gibbsDuhem  phi of NaCl integrated in sqrt(m) beside the engine's gamma and
            beside the measured rows shipped with pitzer_gamma_hamer_wu
  signal    1 - a_w of NaCl, the vapor pressure of water at 298.15 and 298.16 K
            (propertyPoint), and the depression of the freezing point
            (fpd01_nacl_freezing as shipped, and a copy that starts at 0.01 mol/kg)
  fit       electrolyteFit01_nacl as shipped, beside the catalogue's Na-Cl pair

  python3 bin/curate/c1046_isopiestic_rows.py            write the table
  python3 bin/curate/c1046_isopiestic_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import bisect
import csv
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
CASES = ROOT / "tutorials/props/electrolyte"
OUT = ROOT / "gui/src/ui/methods/isopiesticTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
T = 298.15
#  salt: cation, anion, ions per formula, top of the scan, mol/kg (KCl: its saturation, 4.80, on the pair record)
SALTS = {"NaCl": ("Na", "Cl", 2, 6.0), "KCl": ("K", "Cl", 2, 4.8), "CaCl2": ("Ca", "Cl", 3, 3.5)}
LADDER = (0.1, 0.2, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0)
STARTS = (0.5, 1.0, 1.5, 2.0, 2.5, 3.0)
SIGNAL = (0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0, 2.0, 4.0, 6.0)
#  Stokes 1945, NaCl against CaCl2 at 25 C, as printed in Table 2 of Staples and Nuttall 1977 (p. 395), read on the page image:
#  molality of NaCl, its osmotic coefficient, molality of CaCl2, its osmotic coefficient
STOKES = (
    (0.1255, 0.9294, 0.0908, 0.8564), (0.1586, 0.9263, 0.1148, 0.8532), (0.3034, 0.9207, 0.2156, 0.8637), (0.3901, 0.9202, 0.2742, 0.8728),
    (0.5617, 0.9223, 0.3875, 0.8913), (0.7366, 0.9266, 0.4968, 0.9159), (0.9232, 0.9327, 0.6090, 0.9426), (1.0460, 0.9374, 0.6808, 0.9601),
    (1.3250, 0.9492, 0.8382, 1.0003), (1.3500, 0.9504, 0.8503, 1.0059), (1.6830, 0.9666, 1.0280, 1.0550), (1.9630, 0.9816, 1.1700, 1.0980),
    (2.2440, 0.9977, 1.3070, 1.1420), (2.6110, 1.0200, 1.4820, 1.1981), (2.6120, 1.0201, 1.4830, 1.1978), (2.6220, 1.0207, 1.4870, 1.1999),
    (2.7240, 1.0272, 1.5350, 1.2153), (2.9880, 1.0444, 1.6570, 1.2556), (3.2410, 1.0615, 1.7720, 1.2943), (3.3020, 1.0657, 1.7980, 1.3048),
    (3.9370, 1.1109, 2.0770, 1.4039), (4.0840, 1.1218, 2.1400, 1.4272), (4.8650, 1.1810, 2.4670, 1.5527), (5.3420, 1.2182, 2.6580, 1.6322),
    (5.3840, 1.2215, 2.6760, 1.6384), (6.0080, 1.2706, 2.9210, 1.7423), (6.0280, 1.2722, 2.9280, 1.7461), (6.1470, 1.2815, 2.9780, 1.7635),
    (6.1660, 1.2830, 2.9810, 1.7693),
)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(case):
    p = subprocess.run([str(binary("choupoProps"))], cwd=case, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("choupoProps in %s failed (rc %d): %s" % (case, p.returncode, (p.stdout + p.stderr)[-600:]))
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
    return {o["name"]: o["diagnostics"] for o in json.loads(m.group(1))["operationResults"]}


def rows(path):
    with open(path) as f:
        return [{k: float(v) for k, v in r.items()} for r in csv.DictReader(f)]


def r6(v):
    return float("%.6g" % v)


def shipped(tmp, name, copy, edit=None):
    case = tmp / copy
    shutil.copytree(CASES / name, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected"))
    if edit:
        f = case / "system/propsDict"
        text = f.read_text()
        if edit[0] not in text:
            sys.exit("%s: `%s` left its propsDict" % (name, edit[0]))
        f.write_text(text.replace(*edit))
    return case, run(case)


def props(tmp, name, ops):
    case = tmp / name
    (case / "system").mkdir(parents=True)
    (case / "constant").mkdir()
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "%s";\nverbosity 1;\n' % name)
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    (case / "constant/thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( water );\nequilibrium { formulation gammaPhi; "
        "liquid { activityModel ideal; standardState pureLiquid; } vapour { fugacityModel idealGas; } }\n")
    return case, run(case)


def activity(name, salt, lo, hi, n):
    c, a = SALTS[salt][:2]
    return "{ name %s; type ionActivity; model pitzerHMW; cation %s; anion %s; temperature %s; molality { from %.12g; to %.12g; n %d; } output { file %s.csv; } }" % (
        name, c, a, T, lo, hi, n, name)


class Scan:
    """ln a_w against the molality, one engine point every 0.001 mol/kg."""

    def __init__(self, pts):
        self.m = [p["m"] for p in pts]
        self.y = [-math.log(p["a_w"]) for p in pts]

    def ln(self, m):
        i = min(max(bisect.bisect_left(self.m, m), 1), len(self.m) - 1)
        t = (m - self.m[i - 1]) / (self.m[i] - self.m[i - 1])
        return self.y[i - 1] + t * (self.y[i] - self.y[i - 1])

    def molality(self, y):
        if not self.y[0] <= y <= self.y[-1]:
            sys.exit("a water activity of %.6f lies outside the scan" % math.exp(-y))
        i = max(bisect.bisect_left(self.y, y), 1)
        t = (y - self.y[i - 1]) / (self.y[i] - self.y[i - 1])
        return self.m[i - 1] + t * (self.m[i] - self.m[i - 1])


def at(tmp, name, points):
    """The engine at each (salt, molality): the first row of a two-row operation."""
    case, _ = props(tmp, name, [activity("p%d" % i, s, m, m + 0.01, 2) for i, (s, m) in enumerate(points)])
    return [rows(case / ("p%d.csv" % i))[0] for i in range(len(points))]


def share(scan, start):
    """-ln a_w at which three dishes with 1 kg of water each, all at `start`, hold 3 kg again (the vapor's water is neglected)."""
    lo, hi = min(s.ln(start) for s in scan.values()), min(max(s.ln(start) for s in scan.values()), min(s.y[-1] for s in scan.values()))
    for _ in range(80):
        y = (lo + hi) / 2
        if sum(start / s.molality(y) for s in scan.values()) > 3:
            lo = y
        else:
            hi = y
    return y


def equilibria(tmp, scan):
    points, worst = [], 0.0
    for m in LADDER:
        points += [("NaCl", m)] + [(s, scan[s].molality(scan["NaCl"].ln(m))) for s in ("KCl", "CaCl2")]
    for q in STOKES:
        m = q[0]
        points += [("NaCl", m), ("CaCl2", scan["CaCl2"].molality(scan["NaCl"].ln(m)))]
    for m in STARTS:
        y = share(scan, m)
        points += [(s, m) for s in SALTS] + [(s, scan[s].molality(y)) for s in SALTS]
    got = iter(at(tmp, "points", points))
    line, stokes, dishes = [], [], []
    for m in LADDER:
        r, k, c = next(got), next(got), next(got)
        worst = max(worst, abs(k["a_w"] - r["a_w"]), abs(c["a_w"] - r["a_w"]))
        line.append({"aw": r6(r["a_w"]), "NaCl": {"m": m, "phi": r6(r["phi"])}, "KCl": {"m": r6(k["m"]), "phi": r6(k["phi"])}, "CaCl2": {"m": r6(c["m"]), "phi": r6(c["phi"])}})
    for m, phiR, mCa, phiCa in STOKES:
        r, c = next(got), next(got)
        worst = max(worst, abs(c["a_w"] - r["a_w"]))
        stokes.append({"mRef": m, "phiRef": phiR, "m": mCa, "phi": phiCa, "engineM": r6(c["m"]), "enginePhi": r6(c["phi"]), "enginePhiRef": r6(r["phi"]), "aw": r6(r["a_w"])})
    for m in STARTS:
        a = {s: next(got) for s in SALTS}
        b = {s: next(got) for s in SALTS}
        ref = b["NaCl"]["a_w"]
        worst = max(worst, *(abs(b[s]["a_w"] - ref) for s in SALTS))
        dishes.append({"start": m, "awStart": {s: r6(a[s]["a_w"]) for s in SALTS}, "aw": r6(ref), "m": {s: r6(b[s]["m"]) for s in SALTS}, "water": {s: r6(m / b[s]["m"]) for s in SALTS}})
    return {"residual": float("%.1e" % worst), "line": line, "stokes": stokes, "dishes": dishes}


def hamer_wu():
    text = (CASES / "pitzer_gamma_hamer_wu/constant/experiments/hamer_wu_1972.dat").read_text()
    block = re.search(r"^nacl\s*\((.*?)^\);", text, flags=re.S | re.M).group(1)
    return [tuple(map(float, r)) for r in re.findall(r"m\s+(\S+?);\s*gamma\s+(\S+?);\s*phi\s+(\S+?);", block)]


def gibbs_duhem(low, high):
    """ln gamma = phi - 1 + int 2 (phi - 1)/x dx, x = sqrt(m): trapezia on the engine's points; below the first one the integrand is held at its value there."""
    pts = low + high[1:]
    x = [math.sqrt(p["m"]) for p in pts]
    g = [2 * (p["phi"] - 1) / s for p, s in zip(pts, x)]
    total, cum = x[0] * g[0], [x[0] * g[0]]
    for i in range(1, len(x)):
        total += (x[i] - x[i - 1]) * (g[i] + g[i - 1]) / 2
        cum.append(total)
    m = [p["m"] for p in pts]

    def row(v):
        i = min(range(len(m)), key=lambda k: abs(m[k] - v))
        p = pts[i]
        return {"m": r6(v), "phi": r6(p["phi"]), "gamma": r6(p["gamma_pm"]), "integral": r6(cum[i]), "gammaGD": r6(math.exp(p["phi"] - 1 + cum[i]))}
    worst = max(abs(math.exp(p["phi"] - 1 + c) / p["gamma_pm"] - 1) for p, c in zip(pts, cum))
    out = []
    for mm, gm, ph in hamer_wu():
        out.append(dict(row(mm), gammaMeasured=gm, phiMeasured=ph))
    curve = [{"m": r6(m[i]), "x": r6(x[i]), "g": r6(g[i]), "gamma": r6(pts[i]["gamma_pm"])} for i in (min(range(len(x)), key=lambda k: abs(x[k] - v / 40)) for v in range(0, 99))]
    return {"limit": r6(g[0]), "mFirst": m[0], "residual": float("%.1e" % worst), "rows": out, "curve": curve}


def signal(tmp, scan_low, scan_high, psat):
    pick = {}
    for p in scan_low + scan_high:
        for m in SIGNAL:
            if abs(p["m"] - m) < 1e-6:
                pick[m] = p
    a, k = shipped(tmp, "fpd01_nacl_freezing", "fpd")
    b, _ = shipped(tmp, "fpd01_nacl_freezing", "fpdDilute", ("{ from 0.1; to 2.0; n 20; }", "{ from 0.01; to 0.1; n 10; }"))
    dep = {round(r["m"], 6): r["depression_K"] for r in rows(b / "fpd_nacl.csv") + rows(a / "fpd_nacl.csv")}
    return {"psat": psat, "fpdAAD": r6(k["fpd_nacl"]["theta_AAD_pct"]),
            "rows": [{"m": m, "gamma": r6(pick[m]["gamma_pm"]), "lowering": float("%.5g" % (1 - pick[m]["a_w"])), "depression": r6(dep[m]) if m in dep else None} for m in SIGNAL]}


def fit(tmp):
    _, k = shipped(tmp, "electrolyteFit01_nacl", "fit")
    p = k["fit_pitzer"]
    rec = (ROOT / "data/standards/parameters/Pitzer/pairs/Na-Cl.dat").read_text()
    names = ("beta0", "beta1", "Cphi")
    return {"fitted": {n: r6(p["param_" + n]) for n in names}, "record": {n: float(re.search(r"^\s*%s\s+(\S+);" % n, rec, flags=re.M).group(1)) for n in names},
            "points": int(p["nFit"]), "heldOut": int(p["nHeldOut"]), "maxPct": r6(p["inSample_max_pct"]), "heldOutMaxPct": r6(p["heldOut_max_pct"])}


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1046_"))
    try:
        ops = [activity("low", "NaCl", 1e-7, 0.01, 4001)] + [activity("s" + s, s, 0.01, top, round((top - 0.01) * 1000) + 1) for s, (_, _, _, top) in SALTS.items()]
        ops += [activity("top", "NaCl", 6.0, 6.2, 201)]
        ops += ["{ name w%d; type propertyPoint; state { T %.2f K; P 101325 Pa; composition { water 1.0; } } properties ( Psat_water ); }" % (i, T + 0.01 * i) for i in (0, 1)]
        case, k = props(tmp, "scans", ops)
        low = rows(case / "low.csv")
        pts = {s: rows(case / ("s%s.csv" % s)) for s in SALTS}
        scan = {s: Scan(pts[s] + (rows(case / "top.csv")[1:] if s == "NaCl" else [])) for s in SALTS}
        psat = [r6(k["w%d" % i]["Psat_water"]) for i in (0, 1)]
        curves = {s: [{"m": r6(p["m"]), "aw": r6(p["a_w"])} for i, p in enumerate(pts[s]) if i % 90 == 0 or i == len(pts[s]) - 1] for s in SALTS}
        return {"_comment": "RECORDED native runs by bin/curate/c1046_isopiestic_rows.py; --check re-runs. Do not edit.",
                "T": T, "nu": {s: v[2] for s, v in SALTS.items()}, "curves": curves, **equilibria(tmp, scan),
                "gibbsDuhem": gibbs_duhem(low, pts["NaCl"]), "signal": signal(tmp, low, pts["NaCl"], psat), "fit": fit(tmp)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([-0-9.,e\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1046_isopiestic_rows: %s is stale; run bin/curate/c1046_isopiestic_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
