#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1081_fitting_rows -- writes gui/src/ui/methods/modelFittingTable.json.

The chapter `model-fitting` (BACKLOG C1081) reads here every number it prints or draws.

NATIVE RUNS, each on a scratch copy of a shipped case:

  scan    tutorials/props/electrolyte/euniquac01_nacl_thomsen1996 with the closed set
          Thomsen1996 copied into the case and declared a variation of itself; the
          Na-Cl energy u0 at nine values, its slope ut at seven, the other numbers of
          the set untouched.  Read: the mean deviations that the run prints against the
          measured files of the case.  These are EVALUATIONS of a set with one number
          moved by hand.  The engine has no fitter for extended UNIQUAC.
  solid   euniquac05_halite_gypsum_leal2025, set Leal2025, the same energy at three
          values: NaCl left in solution beside halite at two temperatures.
  points  electrolyteFit01_nacl: the points of the table that the fit never saw, and the
          same fit beside a SECOND SOURCE of the same salt (Archer 1992, the rows
          shipped with euniquac01), at the five concentrations both tables hold.
  mixed   enrtl_mixed_nacl_ethanol_esteso: deviation against the ethanol content; and
          euniquac03_nacl_kcl_heater with ethanol declared, which a set refuses.

ARITHMETIC OF THIS FILE:

  mini    a SYNTHETIC liquid with one excess function of two numbers, exact fractions:
          four quantities, eight made-up measurements, the first step of the chain
          rule, eight fits, and two paths of steepest descent.
  salts   activity coefficients at 1 mol/kg and 25 C read from the transcribed tables
          of Hamer and Wu (1972) in data/curation/electrolytes: squares by hand, and
          every salt held out in turn.  THE FIT: ln gamma = mu + a_cation + b_anion +
          K products, least squares in ln gamma.  For a table with one hole the least
          squares are done exactly: a number v written in the hole makes the table
          full, the best model of a full table is known in closed form (row and column
          means, then the K largest singular terms), and v is chosen where the misfit
          of that model is smallest.  THE RULE for "no stable value": v can be doubled
          or halved and the 24 others are still matched within STABLE (root mean
          square of ln gamma).
  dh      the Debye-Hueckel term in Pitzer's form with the coefficient of each mixture
          of ethanol and water, beside the measured activity coefficient of NaCl.

  python3 bin/curate/c1081_fitting_rows.py            write the table
  python3 bin/curate/c1081_fitting_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from fractions import Fraction as F
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
PROPS = ROOT / "tutorials/props/electrolyte"
SETS = ROOT / "data/standards/parameters/ExtendedUNIQUAC"
SALTS = ROOT / "data/curation/electrolytes"
OUT = ROOT / "gui/src/ui/methods/modelFittingTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
R = 8.314462618
LEAVE = shutil.ignore_patterns("expected", "README.md", "reports", "postProcessing", "*.csv", "*.proposal.dat")


def r6(v):
    return float("%.6g" % round(float(v), 9))


def r4(v):
    """For the numbers that a search on singular values returns: fewer digits than the search holds."""
    return float("%.4g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def launch(program, case):
    p = subprocess.run([str(binary(program)), "."], cwd=case, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def run(case):
    """One choupoProps run: (diagnostics by operation name, text)."""
    rc, text = launch("choupoProps", case)
    if rc != 0:
        sys.exit("choupoProps failed (rc %d) in %s: %s" % (rc, case.name, text[-800:]))
    res = json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)])
    return {o["name"]: o["diagnostics"] for o in res["operationResults"]}, text


def data_rows(path):
    """The rows of the data block of a measured file."""
    text = path.read_text()
    rows = []
    for line in text[text.rindex("\ndata"):].splitlines():
        try:
            row = [float(v) for v in line.split()]
        except ValueError:
            continue
        if row:
            rows.append(row)
    return rows


# ---- one number of a published set moved by hand ------------------------------------------------------------

def varied(tmp, case_name, set_name):
    """A copy of a case that carries the whole set and declares each of its files a variation."""
    case = tmp / case_name
    shutil.copytree(PROPS / case_name, case, ignore=LEAVE)
    to = case / "constant/parameters/ExtendedUNIQUAC" / set_name
    to.mkdir(parents=True)
    for f in sorted((SETS / set_name).glob("*.dat")):
        text = re.sub(r"^(recordType .*)$", r'\1\nvariationOf %s;\nvariationReason "teaching: one pair energy moved by hand";' % f.stem, f.read_text(), count=1, flags=re.M)
        (to / f.name).write_text(text)
    return case, to / "interactions.dat"


PAIR = re.compile(r"\{ i Cl;\s+j Na;\s+u0 ([\d.]+);\s+ut ([\d.]+);\s+\}")
U0 = [1403.23, 1413.23, 1423.23, 1433.23, 1438.23, 1443.23, 1448.23, 1453.23, 1463.23]
UT = [14.635, 15.135, 15.385, 15.635, 15.885, 16.135, 16.635]


def pair_of(set_name):
    return tuple(float(v) for v in PAIR.search((SETS / set_name / "interactions.dat").read_text()).groups())


def scan(tmp):
    u0, ut = pair_of("Thomsen1996")
    if u0 not in U0 or ut not in UT:
        sys.exit("the Na-Cl pair of Thomsen1996 is (%g, %g), which the scan does not hold" % (u0, ut))
    case, path = varied(tmp, "euniquac01_nacl_thomsen1996", "Thomsen1996")
    base = path.read_text()

    def at(a, b):
        path.write_text(PAIR.sub("{ i Cl;  j Na;  u0 %.3f;  ut %.4f; }" % (a, b), base))
        d, _ = run(case)
        row = {"u0": a, "ut": b, "gamma25": d["nacl25_table53"]["gamma_AAD_pct"], "phi25": d["nacl25_table53"]["phi_AAD_pct"], "heat25": d["nacl25_phiL"]["Lphi_AAD_abs_Jmol"],
               "gamma50": d["nacl50_archer"]["gamma_AAD_pct"], "gamma100": d["nacl100_archer"]["gamma_AAD_pct"], "phi100": d["nacl100_archer"]["phi_AAD_pct"]}
        lines = [[float(v) for v in line.split(",")] for line in (case / "nacl25_table53.csv").read_text().splitlines()[1:]]
        m, g, phi, aw, heat = min(lines, key=lambda q: abs(q[0] - 2.44))
        return {k: r6(v) for k, v in row.items()}, {"u0": a, "m": r6(m), "gamma": r6(g), "phi": r6(phi), "aw": r6(aw), "heat": r6(heat)}
    rows_u, points = zip(*[at(a, ut) for a in U0])
    rows_t = [at(u0, b)[0] for b in UT]
    points = [p for p in points if p["u0"] in (u0, u0 + 10)]
    _, said = run(case)
    m = re.search(r"\[comparison\] (agreement with measured data\.\s+This does NOT establish that these data were independent of the fit that produced the parameters)", said)
    if not m:
        sys.exit("the run no longer says that a comparison is no held-out validation; section 2 quotes it")

    # the boxes: what the record holds for Na, Cl and water, and is not fixed by its authors
    species = re.findall(r"\{ name (\w+);\s+r ([\d.]+);\s+q ([\d.e-]+);", (SETS / "Thomsen1996/species.dat").read_text())
    sizes = {n: [float(r), float(q)] for n, r, q in species if n in ("Na", "Cl", "H2O")}
    pairs = re.findall(r"\{ i (\w+);\s+j (\w+);\s+u0 ([-\d.e]+);\s+ut ([-\d.e]+);\s*(fixed true;)?", (SETS / "Thomsen1996/interactions.dat").read_text())
    energies = [{"pair": [i, j], "u0": float(a), "ut": float(b)} for i, j, a, b, fixed in pairs if {i, j} <= {"Na", "Cl", "H2O"} and not fixed]
    return {"base": {"u0": u0, "ut": ut}, "u0": list(rows_u), "ut": rows_t, "points": points, "says": re.sub(r"\s+", " ", m.group(1)),
            "boxes": {"sizes": sizes, "energies": energies, "count": 2 * (len(sizes) - 1) + 2 * len(energies)}}


def solid(tmp):
    u0, ut = pair_of("Leal2025")
    case, path = varied(tmp, "euniquac05_halite_gypsum_leal2025", "Leal2025")
    base, props = path.read_text(), case / "system/propsDict"
    text = props.read_text()
    ops = [re.search(r"\{\s+name\s+%s;.*?\n    \}" % n, text, flags=re.S).group(0) for n in ("halite_293p1", "halite_323p4")]
    props.write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    rows = []
    for a in (u0 - 10, u0, u0 + 10):
        path.write_text(PAIR.sub("{ i Cl;  j Na;  u0 %.3f;  ut %.4f; }" % (a, ut), base))
        d, _ = run(case)
        if min(d[n]["n_halite"] for n in d) <= 0:
            sys.exit("no halite is left beside the solution at u0 = %g" % a)
        rows.append({"u0": r6(a), "cold": r6(d["halite_293p1"]["m_Na"]), "warm": r6(d["halite_323p4"]["m_Na"])})
    return {"base": u0, "Tcold": 293.1, "Twarm": 323.4, "rows": rows}


# ---- points left out, and a second source --------------------------------------------------------------------

def points(tmp):
    case = tmp / "electrolyteFit01_nacl"
    shutil.copytree(PROPS / "electrolyteFit01_nacl", case, ignore=LEAVE)
    d, text = run(case)
    d = d["fit_pitzer"]
    said = re.search(r"HELD OUT \((\d+) interleaved points of the SAME source, never handed to the fitter; (not a validation)\)", text)
    if not said:
        sys.exit("the fit no longer says that its held-out points are no validation; section 7 quotes it")
    block = text[text.index("fit_pitzer"):text.index("fit_eNRTL")]
    rows = [[float(v) for v in m.groups()[:7]] + [m.group(8)] for m in
            re.finditer(r"^\s+(\d+\.\d+)\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+(fitted|held out)\s*$", block, flags=re.M)]
    second = data_rows(PROPS / "euniquac01_nacl_thomsen1996/constant/experiments/archer92_tables9_10_298K.dat")      # m, gamma, phi
    both = []
    for m, g, phi in second:
        own = next(r for r in rows if r[0] == m)
        both.append({"m": m, "first": own[1], "model": own[2], "second": g, "error": r6(100 * (own[2] / g - 1)),
                     "phiFirst": own[4], "phiModel": own[5], "phiSecond": phi, "phiError": r6(100 * (own[5] / phi - 1))})
    out = {"numbers": 3, "nSeen": int(d["nFit"]), "nHeld": int(d["nHeldOut"]), "says": said.group(0)}
    for k, q in (("seenGamma", "inSample_gamma_AAD_pct"), ("seenPhi", "inSample_phi_AAD_pct"), ("heldGamma", "heldOut_gamma_AAD_pct"), ("heldPhi", "heldOut_phi_AAD_pct"), ("heldMax", "heldOut_max_pct")):
        out[k] = r6(d[q])
    # sigma(gamma) of Hamer and Wu's own equation for NaCl, printed under their Table 16, p. 1067 (read on the page)
    return {**out, "rows": [{"m": r[0], "gamma": r[1], "model": r[2], "held": r[7] == "held out"} for r in rows], "second": both, "sigmaFirst": 4.90e-4}


# ---- the mixed solvent ------------------------------------------------------------------------------------------

DH_B = 1.2


def debye(a_phi, m):
    s = math.sqrt(m)
    return math.exp(-a_phi * (s / (1 + DH_B * s) + 2 / DH_B * math.log(1 + DH_B * s)))


def mixed(tmp):
    case = tmp / "esteso"
    shutil.copytree(PROPS / "enrtl_mixed_nacl_ethanol_esteso", case, ignore=LEAVE)
    d, _ = run(case)
    weights = (0, 20, 40, 60, 70, 80, 90)
    systems = re.findall(r"wtAlcohol (\d+);\s+Aphi ([\d.]+);\s+data \((.*?)\);", (case / "system/propsDict").read_text(), flags=re.S)
    if [int(w) for w, _, _ in systems] != list(weights):
        sys.exit("the case no longer holds the seven mixtures of ethanol and water")
    water = float(systems[0][1])
    rows = []
    for w, a, block in systems[:5]:
        m, g = min(((float(x), float(y)) for x, y in re.findall(r"m ([\d.]+);\s+gamma ([\d.]+);", block)), key=lambda q: abs(q[0] - 0.2))
        rows.append({"w": int(w), "aPhi": float(a), "m": m, "gamma": g, "own": r6(debye(float(a), m)), "water": r6(debye(water, m))})

    heater = tmp / "ethanol"
    shutil.copytree(ROOT / "tutorials/steady/thermo/euniquac03_nacl_kcl_heater", heater)
    path = heater / "constant/thermoPhysPropDict"
    text, n = re.subn(r"^components\s+\( water  Na  K  Cl \);", "components ( water ethanol Na K Cl );", path.read_text(), flags=re.M)
    text, k = re.subn(r"set Thomsen1996; \}", "set Thomsen1996; molecular NRTL; }", text)
    path.write_text(text)
    rc, log = launch("choupoSolve", heater)
    said = re.search(r"^ERROR: \w+: (the extendedUNIQUAC set Thomsen1996 prices water and the ions of its tables only)", log, flags=re.M)
    if n != 1 or k != 1 or rc == 0 or not said:
        sys.exit("a set with ethanol declared beside water is no longer refused in the words of section 8 (rc %d)" % rc)
    return {"b": DH_B, "rows": rows, "byWeight": [{"w": w, "error": r6(d["esteso"]["AAD_wt%d_pct" % w])} for w in weights], "stopped": {"exit": rc, "says": said.group(1)}}


# ---- the synthetic liquid ------------------------------------------------------------------------------------------

T0, T1 = 300, 330
SCALE_LN, SCALE_J = F(1, 100), F(10)                    # what counts as one unit wrong: 0.01 in ln gamma, 10 J/mol in a heat
RQ = F(R).limit_denominator(10 ** 9)
XS_ACT, XS_HEAT = [F(2, 10), F(5, 10), F(8, 10)], [F(3, 10), F(5, 10)]


def bent(T):
    """The energy of the synthetic liquid, K, and its slope: it bends with temperature, and the model is a straight line."""
    d = T - T0
    return 300 + F(1, 2) * d + F(1, 50) * d * d, F(1, 2) + F(1, 25) * d


ACT = [(T, x, bent(T)[0] / T * (1 - x) ** 2) for T in (T0, T1) for x in XS_ACT]                      # ln gamma_1
HEAT = [(T0, x, (bent(T0)[0] - T0 * bent(T0)[1]) * x * (1 - x)) for x in XS_HEAT]                    # hE/R, K


def row_act(T, x):
    c = (1 - x) ** 2
    return F(T0, T) * c, F(T - T0, T) * c


def row_heat(x):
    c = T0 * x * (1 - x)
    return c, -c


def solve(w_act, w_heat):
    rows = [(row_act(T, x), y, w_act) for T, x, y in ACT] + [(row_heat(x), y, w_heat) for _, x, y in HEAT]
    s = lambda f: sum(w * f(r, y) for r, y, w in rows)
    a11, a12, a22 = s(lambda r, y: r[0] * r[0]), s(lambda r, y: r[0] * r[1]), s(lambda r, y: r[1] * r[1])
    b1, b2 = s(lambda r, y: r[0] * y), s(lambda r, y: r[1] * y)
    det = a11 * a22 - a12 * a12
    return (b1 * a22 - b2 * a12) / det, (a11 * b2 - a12 * b1) / det


def errors(p, q):
    act = [float(row_act(T, x)[0] * p + row_act(T, x)[1] * q - y) for T, x, y in ACT]
    heat = [float(row_heat(x)[0] * p + row_heat(x)[1] * q - y) * R for _, x, y in HEAT]
    return act, heat


def fitted(p, q):
    act, heat = errors(p, q)
    return {"p": r6(p), "q": r6(q), "act": r6(sum(map(abs, act)) / 6), "heat": r6(sum(map(abs, heat)) / 2)}


def four(u0, ut, T, x=0.5, p1=40.0, p2=20.0, ideal=0.10):
    A = (u0 + ut * (T - T0)) / T
    g1, g2 = math.exp(A * (1 - x) ** 2), math.exp(A * x * x)
    lo, hi = 1e-9, ideal
    for _ in range(200):
        mid = (lo + hi) / 2
        lo, hi = (lo, mid) if mid * math.exp(A * (1 - mid) ** 2) > ideal else (mid, hi)
    return {"u0": u0, "ut": ut, "T": T, "A": r6(A), "gamma": r6(g1), "heat": r6(R * (u0 - ut * T0) * x * (1 - x)), "P": r6(x * g1 * p1 + (1 - x) * g2 * p2), "x": r6(lo)}


def descend(n, balanced, rate, last):
    """Steepest descent from the ideal liquid p = q = 0 with 6 n activity points and 2 heats."""
    w_act, w_heat = float(1 / SCALE_LN ** 2), float((RQ / SCALE_J) ** 2)
    a, h = (w_act / 6, w_heat / 2) if balanced else (w_act * n, w_heat)
    acts = [([float(v) for v in row_act(T, x)], float(y)) for T, x, y in ACT]
    heats = [([float(v) for v in row_heat(x)], float(y)) for _, x, y in HEAT]
    keep = sorted({round(10 ** (k / 12)) for k in range(0, 60)} | {0, 5, 20, 50, 100, 200, 500, 2000})
    p = q = 0.0
    rows = []
    for step in range(last + 1):
        g = [0.0, 0.0]
        loss = [0.0, 0.0]
        for k, (family, w) in enumerate(((acts, a), (heats, h))):
            for (rp, rq), y in family:
                e = rp * p + rq * q - y
                loss[k] += w * e * e
                g[0] += 2 * w * e * rp
                g[1] += 2 * w * e * rq
        if step in keep:
            # the typical error of a family, in units of its scale (root mean square): the same measure for both ways of adding
            unit = (loss[0] / (1 if balanced else 6 * n), loss[1] / (1 if balanced else 2))
            rows.append({"step": step, "p": r6(p), "q": r6(q), "lossAct": r6(loss[0]), "lossHeat": r6(loss[1]), "act": r6(math.sqrt(unit[0])), "heat": r6(math.sqrt(unit[1]))})
        p, q = p - rate * g[0], q - rate * g[1]
    return {"points": 6 * n, "balanced": balanced, "rate": rate, "rows": rows}


def mini():
    w_act, w_heat = 1 / SCALE_LN ** 2, (RQ / SCALE_J) ** 2
    hand = []
    for T, x, y in ACT:
        (a, b), e, w = row_act(T, x), -y, w_act / 6
        hand.append({"kind": "act", "T": T, "x": float(x), "dp": r6(a), "dq": r6(b), "error": r6(e), "w": r6(w), "toP": r6(2 * w * e * a), "toQ": r6(2 * w * e * b)})
    for T, x, y in HEAT:
        (a, b), e, w = row_heat(x), -y, w_heat / 2
        hand.append({"kind": "heat", "T": T, "x": float(x), "dp": r6(a), "dq": r6(b), "error": r6(e), "w": r6(w), "toP": r6(2 * w * e * a), "toQ": r6(2 * w * e * b)})
    fits = []
    for n in (1, 10, 100, 1000):
        for balanced in (False, True):
            p, q = solve(w_act / 6, w_heat / 2) if balanced else solve(w_act * n, w_heat)      # balanced: 6 n rows, each divided by 6 n
            fits.append({"points": 6 * n, "balanced": balanced, **fitted(p, q)})
    warm = bent(T1)[0] / T0
    big = descend(1, True, 1.0e-4, 1)["rows"][1]
    return {
        "T0": T0, "T1": T1, "R": R, "scaleLn": float(SCALE_LN), "scaleHeat": float(SCALE_J), "P1s": 40, "P2s": 20, "xIdeal": 0.1,
        "four": [four(300, 0.5, 300), four(330, 0.5, 300), four(300, 0.6, 300), four(300, 0.5, 330), four(300, 0.6, 330)],
        "act": [{"T": T, "x": float(x), "y": r6(y)} for T, x, y in ACT], "heat": [{"T": T, "x": float(x), "y": r6(float(y) * R), "K": r6(y)} for T, x, y in HEAT],
        "asks": {"cold": 1.0, "warm": r6(warm), "heat": r6((bent(T0)[0] - T0 * bent(T0)[1]) / T0)},
        "hand": hand, "slope": [r6(sum(F(h["toP"]) for h in hand)), r6(sum(F(h["toQ"]) for h in hand))],
        "alone": {"act": fitted(*solve(w_act, F(1, 10 ** 30))), "heat": fitted(*solve(w_act / 10 ** 12, w_heat))},
        "fits": fits, "paths": {"balanced": descend(1, True, 2.0e-5, 2000), "plain": descend(100, False, 2.0e-7, 2000)}, "bigStep": {"rate": 1.0e-4, **big},
    }


# ---- a table of salts ------------------------------------------------------------------------------------------------

CATIONS, ANIONS = ["Li", "Na", "K", "Rb", "Cs"], ["Cl", "Br", "I", "NO3", "Acetate"]
STABLE = 0.01


def gamma_at_one(salt):
    f = SALTS / salt / "constant/experiments" / (salt + ".dat")
    row = next(r for r in data_rows(f) if r[0] == 1.0)
    return row[1], re.search(r'location\s+"(Table \d+, p\. [\d-]+)', f.read_text()).group(1)


def salts():
    read = {c + "-" + a: gamma_at_one(c + "-" + a) for c in CATIONS for a in ANIONS}
    hydroxides = [{"cation": c, "gamma": gamma_at_one(c + "-OH")[0], "where": gamma_at_one(c + "-OH")[1]} for c in ("Li", "Na", "K", "Cs")]
    G = np.array([[read[c + "-" + a][0] for a in ANIONS] for c in CATIONS])
    Y, J = np.log(G), np.eye(5) - 0.2
    every = {**{k: v[0] for k, v in read.items()}, **{h["cation"] + "-OH": h["gamma"] for h in hydroxides}}

    def misfit(K, k, v):
        """Sum of the squared errors of the 24 others when each number of v is written in hole k."""
        v = np.atleast_1d(v)
        Z = np.repeat(Y[None], len(v), 0)
        Z[:, k // 5, k % 5] = v
        return (np.linalg.svd(J @ Z @ J, compute_uv=False)[:, K:] ** 2).sum(1)

    def best(K, k):
        lo, hi = -8.0, 8.0
        for _ in range(14):
            v = np.linspace(lo, hi, 401)
            i, h = int(np.argmin(misfit(K, k, v))), v[1] - v[0]
            lo, hi = v[i] - 2 * h, v[i] + 2 * h
        return float(v[i])

    def full(K):
        mu, a, b = Y.mean(), Y.mean(1, keepdims=True) - Y.mean(), Y.mean(0, keepdims=True) - Y.mean()
        U, S, V = np.linalg.svd(Y - mu - a - b)
        return mu + a + b + (U[:, :K] * S[:K]) @ V[:K, :]

    flat = Y.reshape(25)
    one = [(flat.sum() - flat[k]) / 24 for k in range(25)]
    rms = lambda K, k, v: math.sqrt(float(misfit(K, k, v)[0]) / 24)
    steps = []

    def add(key, numbers, seen, unseen, loose):
        s = 100 * np.abs(np.exp(seen - flat) - 1)
        e = 100 * np.abs(np.exp(np.array(unseen) - flat) - 1)
        w = int(e.argmax())
        steps.append({"id": key, "numbers": numbers, "seenMean": r4(s.mean()), "seenMax": r4(s.max()), "heldMedian": r4(np.median(e)), "heldMean": r4(e.mean()), "heldMax": r4(e.max()),
                      "worst": CATIONS[w // 5] + "-" + ANIONS[w % 5], "loose": sum(loose), "held": [{"gamma": r4(math.exp(v)), "loose": bool(t)} for v, t in zip(unseen, loose)]})
    add("one", 1, np.full(25, flat.mean()), one, [False] * 25)
    for K, numbers in ((0, 9), (1, 16), (2, 21), (3, 24)):
        v = [best(K, k) for k in range(25)]
        add("K%d" % K, numbers, full(K).reshape(25), v, [max(rms(K, k, v[k] + math.log(2)), rms(K, k, v[k] - math.log(2))) < STABLE for k in range(25)])

    def square(c1, c2, a1, a2):
        """Salt c2-a2 from c2-a1, c1-a2 and c1-a1: product over quotient."""
        p = every[c2 + "-" + a1] * every[c1 + "-" + a2] / every[c1 + "-" + a1]
        m = every[c2 + "-" + a2]
        return {"salt": [c2, a2], "from": [c1, a1], "right": every[c2 + "-" + a1], "above": every[c1 + "-" + a2], "corner": every[c1 + "-" + a1], "predicted": r6(p), "measured": m, "error": r6(100 * (p / m - 1))}
    ion = [100 * (math.exp(Y[i, :4].mean() - Y[i, 4]) - 1) for i in range(5)]
    return {"cations": CATIONS, "anions": ANIONS, "m": 1, "gamma": G.tolist(), "where": [[read[c + "-" + a][1] for a in ANIONS] for c in CATIONS], "hydroxides": hydroxides,
            "squares": [square(*q) for q in (("Na", "K", "Cl", "Br"), ("Na", "K", "Br", "I"), ("K", "Rb", "Cl", "Br"), ("Na", "K", "Cl", "Acetate"), ("Li", "Cs", "Cl", "I"), ("Li", "Cs", "Cl", "Acetate"))],
            "problems": {"near": square("K", "Rb", "Br", "I"), "far": square("Li", "Rb", "Cl", "I"), "hydroxide": square("Li", "Cs", "Cl", "OH")},
            "stable": STABLE, "steps": steps, "freeTable": 25, "ion": {"anion": "Acetate", "errors": [r4(v) for v in ion]}}


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1081_"))
    try:
        return {"_comment": "RECORDED native runs, transcribed measured rows and declared arithmetic by bin/curate/c1081_fitting_rows.py; --check re-runs. Do not edit.",
                "scan": scan(tmp), "solid": solid(tmp), "points": points(tmp), "mixed": mixed(tmp), "mini": mini(), "salts": salts()}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def pack(value, depth=0):
    """JSON with every innermost list or object on one line."""
    flat = json.dumps(value, ensure_ascii=False)
    if not isinstance(value, (dict, list)) or len(flat) < 190:
        return flat
    pad = " " * (depth + 1)
    items = ([json.dumps(k) + ": " + pack(v, depth + 1) for k, v in value.items()] if isinstance(value, dict) else [pack(v, depth + 1) for v in value])
    a, b = "{}" if isinstance(value, dict) else "[]"
    return a + "\n" + ",\n".join(pad + s for s in items) + "\n" + " " * depth + b


def main(argv):
    text = pack(build()) + "\n"
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1081_fitting_rows: %s is stale; run bin/curate/c1081_fitting_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
