#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1061_chiller_rows -- writes gui/src/ui/methods/absorptionChillerTable.json from native runs.

The chapter `absorption-chiller` (BACKLOG C1061) reads here every number that the
engine gives it.  All flowsheet runs are copies of the shipped case
steady/power/libr04_single_effect_chiller with one or two temperatures changed;
the weak solution (1 kg/s, w = 0.579, 40 degC) and the two pressures never change.

  shipped    the ten streams, the duties, the pump and the entropy that enters and
             leaves each unit (reports/balances/entropyBalance_byUnit.csv).  The
             report's own S_gen of the absorber counts its heat at the coldest
             inlet, the vapor at 5 degC; `reportSgen` keeps that number and the
             page counts the heat at the temperature of the unit's outlet
  generator  the machine for generator temperatures 81..98 degC, with the
             exchanger's effectiveness held at 0.6
  exchanger  the machine for an effectiveness 0.1..0.8, generator at 90 degC;
             effectiveness = (T_weakWarm - T_absorber) / (T_generator - T_absorber)
  stops      the runs the engine refuses (generator at 80 and at 99 degC,
             effectiveness 0 and 0.9), with its own words
  crossed    effectiveness 0.82: the engine returns numbers, and the strong
             solution leaves the exchanger colder than the weak one enters it
  solution   from saltSolutionTables: vapor pressure of water and of the weak and
             strong solutions, the boiling temperature against w at the two
             pressures, Boryta's crystallization points
  points     enthalpy and vapor pressure of the solution at four corners of the loop

Each row of a family carries the distance to the crystallization line at the two
places where the strong solution is coldest: behind the exchanger and behind the
valve, where a part of the water flashes and the liquid left is stronger.

  python3 bin/curate/c1061_chiller_rows.py            write the table
  python3 bin/curate/c1061_chiller_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/power/libr04_single_effect_chiller"
BENCH = ROOT / "tutorials/props/electrolyte/libr01_patek_absorption"
OUT = ROOT / "gui/src/ui/methods/absorptionChillerTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
K = 273.15
T_ABS, T_GEN, T_WARM = 313.15, 363.15, 343.15      # as typed in the shipped flowsheetDict
P_LOW, P_HIGH = 872.5748611, 7384.427487
W_WEAK = 0.579
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def result(text):
    return json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)])


# ---- the flowsheet ------------------------------------------------------------------------------------

def solve(job):
    """One machine: (tag, generator temperature, temperature of the weak solution out of the exchanger), K."""
    tag, t_gen, t_warm = job
    tmp = Path(tempfile.mkdtemp(prefix="c1061_"))
    try:
        case = tmp / "case"
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("reports", "converged", "expected", "expected.props"))
        path = case / "system/flowsheetDict"
        head, units = path.read_text().split("units\n(", 1)
        for old, new in ((T_GEN, t_gen), (T_WARM, t_warm)):
            if units.count("T %.2f K" % old) != 1:
                sys.exit("libr04: `T %.2f K` left its flowsheetDict" % old)
            units = units.replace("T %.2f K" % old, "T <%s> K" % old)
            units = units.replace("<%s>" % old, "%.6f" % new)
        path.write_text(head + "units\n(" + units)
        p = subprocess.run([str(binary("choupoSolve")), str(case)], env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            words = re.search(r"^ERROR: (.*)$", p.stderr, flags=re.M)
            return tag, None, words.group(1) if words else (p.stdout + p.stderr)[-300:]
        with open(case / "reports/balances/entropyBalance_byUnit.csv") as f:
            entropy = {r["unit"]: r for r in csv.DictReader(f)}
        return tag, result(p.stdout), entropy
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def job(tag, t_gen, eff):
    return tag, t_gen + K, T_ABS + eff * (t_gen + K - T_ABS)


def family_row(res):
    """The numbers of one machine; temperatures in degC, heats in kW, flows in kg/s."""
    s, k = res["streams"], res["kpis"]
    strong = W_WEAK * s["weakLP"]["F_mass"] / s["strongHot"]["F_mass"]
    lp = strong / (1 - k["solutionValve"]["x_mass_out"])
    return {
        "Qg": k["generator"]["Q_kW"], "Qe": k["evaporator"]["Q_kW"], "Qc": -k["condenser"]["Q_kW"], "Qa": -k["absorber"]["Q_kW"],
        "Qx": k["shxCold"]["Q_kW"], "W": k["solutionPump"]["W_shaft"], "vapor": s["vapourHP"]["F_mass"], "wStrong": strong,
        "tWarm": s["weakWarm"]["T"] - K, "tCool": s["strongCool"]["T"] - K, "tValve": s["strongLP"]["T"] - K, "wValve": lp,
        "boils": s["weakWarm"]["vf"],
    }


def words_of(text):
    """The engine's sentence, cut to the part that names the state."""
    out = {"words": re.split(r", interpolated between| -- the solution|\.  The package", text)[0]}
    m = re.search(r"\(T = ([\d.]+) K, w = ([\d.]+) wt % LiBr\) is ([\d.]+) K BELOW the crystallisation line \(T_cryst = ([\d.]+) K", text)
    if m:
        t, w, below, line = map(float, m.groups())
        out.update(t=r7(t - K), w=r7(w / 100), below=below, tLine=r7(line - K))
    return out


# ---- the solution ---------------------------------------------------------------------------------------

def bench(ops):
    tmp = Path(tempfile.mkdtemp(prefix="c1061_"))
    try:
        case = tmp / "bench"
        shutil.copytree(BENCH, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "*.csv"))
        (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
        p = subprocess.run([str(binary("choupoProps"))], cwd=case, env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            sys.exit("saltSolutionTables failed (rc %d): %s" % (p.returncode, (p.stdout + p.stderr)[-600:]))
        tables = {f.stem: list(csv.DictReader(open(f))) for f in case.glob("*.csv")}
        return {o["name"]: o["diagnostics"] for o in result(p.stdout)["operationResults"]}, tables
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def point(name, t, w):
    return "{ name %s; type saltSolutionTables; point { T %.9g K; w %.10g; } }" % (name, t, w)


def boiling(rows, p):
    """T at which the solution of an isostere has the vapor pressure p: ln p linear in 1/T between two engine points."""
    for a, b in zip(rows, rows[1:]):
        if a["p"] and b["p"] and float(a["p"]) <= p <= float(b["p"]):
            x = (math.log(p / float(a["p"]))) / math.log(float(b["p"]) / float(a["p"]))
            return 1 / (1 / float(a["T"]) + x * (1 / float(b["T"]) - 1 / float(a["T"])))
    return None


def solution(strong):
    ladder = [0.48 + 0.01 * i for i in range(20)]
    ws = [0, W_WEAK, strong] + ladder
    iso = "{ name iso; type saltSolutionTables; isosteres { w ( %s ); from 274.15 K; to 374.15 K; n 101; } output { file iso.csv; } }" % " ".join("%.10g" % w for w in ws)
    cry = "{ name cry; type saltSolutionTables; crystallisation { } output { file cry.csv; } }"
    _, tab = bench([iso, cry])
    rows = [[r for r in tab["iso"] if abs(float(r["w"]) - w) < 1e-9] for w in ws]
    curve = lambda q: [{"t": r7(float(r["T"]) - K), "p": r7(float(r["p"]) / 1000)} for r in q if r["p"] and round(float(r["T"]) - K - 1) % 3 == 0]
    boil = {}
    for name, p in (("low", P_LOW), ("high", P_HIGH)):
        found = [(w, boiling(q, p)) for w, q in zip(ws[1:], rows[1:])]
        boil[name] = [{"w": r7(w), "t": r7(t - K)} for w, t in sorted((w, t) for w, t in found if t)]
    ends = [("low", W_WEAK), ("high", W_WEAK), ("high", strong)]
    t_of = {e: next(b["t"] for b in boil[e[0]] if abs(b["w"] - e[1]) < 1e-6) for e in ends}
    got, _ = bench([point("e%d" % i, t_of[e] + K, e[1]) for i, e in enumerate(ends)])
    residual = max(abs(got["e%d" % i]["p_kPa"] * 1000 / {"low": P_LOW, "high": P_HIGH}[e[0]] - 1) for i, e in enumerate(ends))
    line = sorted((float(r["w"]), float(r["T"]) - K) for r in tab["cry"])
    same = boiling(rows[0], next(float(r["p"]) for r in rows[1] if abs(float(r["T"]) - T_ABS) < 1e-6))
    return {
        "water": curve(rows[0]), "weak": curve(rows[1]), "strong": curve(rows[2]), "boil": boil, "boilResidual": float("%.1e" % residual),
        "waterLikeWeak": r7(same - K), "crystal": [{"w": w, "t": r7(t)} for w, t in line],
    }


# ---- the table --------------------------------------------------------------------------------------------

def shipped(res, entropy):
    molar = res["componentMolarMass"]
    streams = []
    for name in ("weakLP", "weakHP", "weakWarm", "strongHot", "strongCool", "strongLP", "vapourHP", "liquidHP", "twoPhaseLP", "vapourLP"):
        s = res["streams"][name]
        salt = s["composition"]["LiBr"] * molar["LiBr"]
        streams.append({"id": name, "t": r7(s["T"] - K), "p": r7(s["P"] / 1000), "flow": r7(s["F_mass"]),
                        "w": r7(salt / (salt + s["composition"]["water"] * molar["water"])), "vf": r7(s["vf"])})
    units = [{"unit": u, "sIn": float(r["S_in_W_per_K"]), "sOut": float(r["S_out_W_per_K"]), "Q": float(r["Q_heat_kW"]),
              "reportSgen": float(r["S_gen_W_per_K"])} for u, r in entropy.items() if u != "PLANT"]
    return {"streams": streams, "entropy": units}


def build():
    gen = [job(("generator", t), t, 0.6) for t in range(80, 100)]
    exc = [job(("exchanger", e), 90, e / 100) for e in (0, 10, 20, 30, 40, 50, 60, 70, 80, 82, 90)]
    base = [(("base", 0), T_GEN, T_WARM)]
    with ThreadPoolExecutor(3) as pool:
        got = {tag: (res, extra) for tag, res, extra in pool.map(solve, base + gen + exc)}
    expect = {("generator", 80), ("generator", 99), ("exchanger", 0), ("exchanger", 90)}
    refused = {tag for tag, (res, _) in got.items() if res is None}
    if refused != expect:
        sys.exit("the refused runs changed: %s, expected %s; the text of the chapter names them" % (sorted(refused), sorted(expect)))
    rows = {tag: family_row(res) for tag, (res, _) in got.items() if res is not None}
    ops = []
    for i, (tag, r) in enumerate(rows.items()):
        r["_id"] = i
        ops += [point("x%d" % i, r["tCool"] + K, r["wStrong"]), point("v%d" % i, r["tValve"] + K, r["wValve"])]
    base_row = rows[("base", 0)]
    corners = {"weakIn": (T_ABS, W_WEAK), "weakOut": (T_WARM, W_WEAK), "strongIn": (T_GEN, base_row["wStrong"]), "strongOut": (base_row["tCool"] + K, base_row["wStrong"])}
    margins, _ = bench(ops + [point(n, *v) for n, v in corners.items()])
    for r in rows.values():
        i = r.pop("_id")
        r["marginCool"], r["marginValve"] = margins["x%d" % i]["margin_K"], margins["v%d" % i]["margin_K"]
    out = {tag: {k: r7(v) for k, v in r.items()} for tag, r in rows.items()}
    res, entropy = got[("base", 0)]
    return {
        "_comment": "RECORDED native runs by bin/curate/c1061_chiller_rows.py; --check re-runs. Do not edit.",
        "pLow": P_LOW, "pHigh": P_HIGH, "wWeak": W_WEAK,
        "tCondenser": r7(res["kpis"]["condenser"]["Tsat"] - K), "tEvaporator": r7(res["kpis"]["evaporator"]["Tsat"] - K),
        "base": out[("base", 0)], **shipped(res, entropy),
        "generator": [dict(tGen=t, **out[("generator", t)]) for t in range(81, 99)],
        "exchanger": [dict(eff=e / 100, **out[("exchanger", e)]) for e in (10, 20, 30, 40, 50, 60, 70, 80)],
        "crossed": dict(eff=0.82, **out[("exchanger", 82)]),
        "stops": {"cold": dict(tGen=80, **words_of(got[("generator", 80)][1])), "hot": dict(tGen=99, **words_of(got[("generator", 99)][1])),
                  "none": dict(eff=0, **words_of(got[("exchanger", 0)][1])), "full": dict(eff=0.9, **words_of(got[("exchanger", 90)][1]))},
        "points": {n: {"t": r7(v[0] - K), "w": r7(v[1]), "h": r7(margins[n]["h"]), "p": r7(margins[n]["p_kPa"]), "margin": r7(margins[n]["margin_K"])} for n, v in corners.items()},
        "solution": solution(base_row["wStrong"]),
    }


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1061_chiller_rows: %s is stale; run bin/curate/c1061_chiller_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
