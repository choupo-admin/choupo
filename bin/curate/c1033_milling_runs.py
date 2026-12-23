#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1033_milling_runs -- writes gui/src/case/particleSizeMillingTable.json (BACKLOG C1033, part 3).

    bin/curate/c1033_milling_runs.py           run the cases and the scratch copies, write the file
    bin/curate/c1033_milling_runs.py --check   do it again and fail when a number on disk differs

What the chapter `particle-size-milling` reads, in ONE file: native runs of the solids cases as they
stand and of scratch copies (the tracked tree is not touched).  Every number is taken from the result
JSON the engine prints; nothing is computed here except the bisection named below.

  * psd01, mill01, mill02, mill03, screen01, screen02, circuit01 as shipped.  Every KPI kept is held to
    the row of the case's `expected` (1e-4): the file cannot drift from the goldens.
  * `breakage`     mill01 with a residence time of 0.001 min: so little breaks that what appears in the
                   lower classes, over what the top class lost, IS the breakage function of the top class
                   (the error is of the order of the extent, below 1e-3).
  * `energySweep`  mill02 at five specific energies, both mills.
  * `open`         circuit01 without its classifier, its mixer and its recycle: the same fresh feed goes
                   once through the same two mill halves.  Twice: with the shipped power, and with the
                   power whose product has the d80 of the closed circuit's product (bisection on the
                   declared power, each step an engine run, to 1e-5 in d80).

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOLIDS = ROOT / "tutorials/steady/solids"
OUT = ROOT / "gui/src/case/particleSizeMillingTable.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
MILL01, MILL02 = "mill01_limestone_herbstFuerstenau", "mill02_bond_crosscheck"
CIRCUIT = "circuit01_herbstFuerstenau_closedCircuit"
SHORT_TAU_MIN = 0.001
ENERGIES = [0.5, 1.0, 2.0, 4.0, 8.0]          # kWh/t of mill feed
TOL_CHECK = 1e-6


def solve(name, edit=None):
    tmp = Path(tempfile.mkdtemp(prefix="c1033_"))
    try:
        case = tmp / name
        shutil.copytree(SOLIDS / name, case)
        if edit:
            edit(case)
        p = subprocess.run([str(BIN)], cwd=case, env=ENV, capture_output=True, text=True)
        out = p.stdout + p.stderr
        if p.returncode or "<<<Choupo:result-begin>>>" not in out:
            sys.exit(f"{name}: the engine did not finish\n{out[-1500:]}")
        j = json.loads(out.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end")[0])
        if not j["converged"]:
            sys.exit(f"{name}: not converged")
        return j
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def sub(text, pattern, value, count):
    new, n = re.subn(pattern, value, text)
    if n != count:
        sys.exit(f"{pattern}: found {n} times, expected {count}")
    return new


def set_key(key, value, unit, count=1):
    def edit(case):
        f = case / "system/flowsheetDict"
        f.write_text(sub(f.read_text(), r"(\b%s\s+)[-0-9.eE+]+(\s*%s;)" % (key, re.escape(unit)),
                         lambda m: m.group(1) + repr(value) + m.group(2), count))
    return edit


def open_circuit(half_kW):
    """circuit01 with the classifier, the mixer and the recycle taken out."""
    def edit(case):
        f = case / "system/flowsheetDict"
        t = f.read_text()
        t = sub(t, r"(?ms)^tearStreams.*?^recycleMaxIter[^\n]*\n", "", 1)
        for unit in ("feedMixer", "classifier"):
            t = sub(t, r"(?ms)^    \{\n        name        %s;.*?^    \}\n" % unit, "", 1)
        t = sub(t, r"in          millFeed;", "in          fresh;", 1)
        t = sub(t, r"\( millDischarge \)", "( product )", 1)
        t = sub(t, r"318\.5 kW", repr(half_kW) + " kW", 2)
        f.write_text(t)
        for n in ("recycle", "millFeed", "millDischarge"):
            (case / "0" / n).unlink()
    return edit


def goldens(name):
    rows = {}
    for line in (SOLIDS / name / "expected").read_text().splitlines():
        p = line.split()
        if len(p) >= 4 and p[0] == "kpi" and "anchor" not in p[5:]:
            rows[(p[1], p[2])] = float(p[3])
    return rows


def kpis(j, name, unit, keys):
    """KPIs of a shipped case, each held to its golden row."""
    gold, out = goldens(name), {}
    for k in keys:
        v = j["kpis"][unit][k]
        g = gold.get((unit, k))
        if g is None:
            sys.exit(f"{name}: no golden row {unit} {k}")
        if abs(v - g) > 1e-4 * max(abs(g), 1e-12):
            sys.exit(f"{name}: {unit} {k} = {v} against its golden {g}")
        out[k] = v
    return out


def measured_oversize(name):
    """The measured oversize over feed that the head of the case's `expected` records beside the model's value."""
    m = re.search(r"^#\s+oversize / feed \(Table 10\.1 balance\)\s+([0-9.]+)", (SOLIDS / name / "expected").read_text(), re.M)
    if not m:
        sys.exit(f"{name}: the measured oversize was not found in `expected`")
    return float(m.group(1))


def stream(j, n):
    s = j["streams"][n]
    m = s["psd"]["moments"]
    return {"kg_s": s["F_solid_mass"], "T_K": s["T"], "massFrac": s["psd"]["massFrac"],
            "edges_um": [e * 1e6 for e in s["psd"]["edges"]],
            **{f"{k}_um": m[k] * 1e6 for k in ("d10", "d50", "d80", "d90", "d32")}, "Sv_m2_m3": m["Sv"]}


def columns(j, unit, keys):
    c = j["profiles"][unit]["columns"]
    return {k: c[k] for k in keys}


MILL_COLS = ("x_um", "extent", "feed_passing", "product_passing", "product_massFrac")
SCREEN_COLS = ("x_um", "feed_massFrac", "partition_actual", "partition_corrected")


def energy_row(j, e):
    out = {"E_kWh_t": e}
    for tag, unit in (("plug", "millPlugFlow"), ("mixed", "millMixed")):
        k = j["kpis"][unit]
        out[tag] = {q: k[q] for q in ("product_d50_um", "product_d80_um", "product_d32_um", "product_Sv_m2_m3", "reductionRatio80",
                                      "topClassRemaining", "bond_specificEnergy_kWh_t", "bond_ratio", "dT_K")}
    return out


def open_row(half_kW):
    j = solve(CIRCUIT, open_circuit(half_kW))
    return {"W_kW": 2 * half_kW, "product": stream(j, "product")}


def build():
    psd = solve("psd01_grid_and_moments")
    kpis(psd, "psd01_grid_and_moments", "blender", ("psd_d50_um", "psd_d80_um", "psd_d32_um", "psd_Sv_m2_m3"))
    m1, m2, m3 = solve(MILL01), solve(MILL02), solve("mill03_impact_vogelPeukert")
    s1, s2 = solve("screen01_dolomite_karra"), solve("screen02_declared_rosinRammler")
    circ = solve(CIRCUIT)
    mk = ("topClassRemaining", "product_d50_um", "product_d80_um", "product_d32_um", "reductionRatio80")
    bk = mk + ("feed_d80_um", "feed_Sv_m2_m3", "product_Sv_m2_m3", "specificEnergy_kWh_t", "dT_K", "bond_specificEnergy_kWh_t",
               "bond_ratio", "bond_workIndex_kWh_t", "bond_operatingWorkIndex_kWh_t")
    short = solve(MILL01, set_key("residenceTime", SHORT_TAU_MIN, "min"))
    p = short["profiles"]["mill"]["columns"]["product_massFrac"]
    target = stream(circ, "product")["d80_um"]
    lo, hi = 318.5, 3000.0
    while True:
        mid = 0.5 * (lo + hi)
        row = open_row(mid)
        if abs(row["product"]["d80_um"] / target - 1) < 1e-5:
            break
        if hi - lo < 1e-6:
            sys.exit("open circuit: the bisection on the power did not reach the d80 of the closed circuit")
        lo, hi = (mid, hi) if row["product"]["d80_um"] > target else (lo, mid)
    data = {
        "psd01": {n: stream(psd, n) for n in ("powderA", "powderB", "blend")},
        "mill01": {"kpis": kpis(m1, MILL01, "mill", mk + ("feed_d80_um", "residenceTime_s")), "columns": columns(m1, "mill", MILL_COLS)},
        "breakage": {"residenceTime_min": SHORT_TAU_MIN, "x_um": short["profiles"]["mill"]["columns"]["x_um"],
                     "shares": [v / (1 - p[-1]) for v in p[:-1]]},
        "mill02": {u: {"kpis": kpis(m2, MILL02, u, bk), "columns": columns(m2, u, MILL_COLS)} for u in ("millPlugFlow", "millMixed")},
        "energySweep": [energy_row(solve(MILL02, set_key("specificEnergy", e, "kWh/t", 2)), e) for e in ENERGIES],
        "mill03": columns(m3, "impactMill", ("x_um", "extent")),
        "screen01": {"kpis": kpis(s1, "screen01_dolomite_karra", "screen",
                                  ("d50_um", "bypass", "areaUtilisationFactor", "screeningEfficiency", "solidsTo_oversize", "hT_mm",
                                   "undersizeTransmitted_t_h", "theoreticalUndersize_t_h", "imperfection")),
                     "measuredOversize": measured_oversize("screen01_dolomite_karra"),
                     "columns": columns(s1, "screen", SCREEN_COLS)},
        "screen02": {"kpis": kpis(s2, "screen02_declared_rosinRammler", "screen",
                                  ("d50_um", "d50c_um", "bypass", "solidsTo_oversize", "imperfection", "undersize_d80_um", "oversize_d80_um")),
                     "columns": columns(s2, "screen", SCREEN_COLS)},
        "circuit01": {"streams": {n: stream(circ, n) for n in ("fresh", "millFeed", "millDischarge", "recycle", "product")},
                      "kpis": {"classifier": kpis(circ, CIRCUIT, "classifier", ("bypass", "d50c_um", "solidsTo_coarse")),
                               "millFirstHalf": kpis(circ, CIRCUIT, "millFirstHalf", ("W_shaft_kW",)),
                               "millSecondHalf": kpis(circ, CIRCUIT, "millSecondHalf", ("W_shaft_kW",))}},
        "open": {"samePower": open_row(318.5), "sameD80": row},
    }
    return rounded(data)


def rounded(x):
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, list):
        return [rounded(v) for v in x]
    return float("%.8g" % x) if isinstance(x, float) else x


def differ(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        return next((d for k in a if (d := differ(a[k], b[k], f"{path}/{k}"))), None)
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return next((d for i, (u, v) in enumerate(zip(a, b)) if (d := differ(u, v, f"{path}/{i}"))), None)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return None if math.isclose(a, b, rel_tol=TOL_CHECK, abs_tol=1e-9) else f"{path}: {a} against {b}"
    return None if a == b else path or "/"


def main():
    new = {"_comment": "Written by bin/curate/c1033_milling_runs.py (C1033): native runs of the solids cases psd01, mill01 to "
                       "mill03, screen01, screen02 and circuit01, and of scratch copies of mill01, mill02 and circuit01; "
                       "--check does it again.", **build()}
    if "--check" in sys.argv:
        d = differ(json.loads(OUT.read_text()), new) if OUT.exists() else "no file"
        if d:
            print("gui/src/case/particleSizeMillingTable.json is stale (%s): python3 bin/curate/c1033_milling_runs.py" % d)
            return 1
        print("c1033_milling_runs: OK")
        return 0
    OUT.write_text(json.dumps(new, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
