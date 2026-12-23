#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1033_cyclone_runs -- writes gui/src/case/cycloneTable.json (BACKLOG C1033, part 2).

    bin/curate/c1033_cyclone_runs.py           run the cases and the scratch copies, write the file
    bin/curate/c1033_cyclone_runs.py --check   do it again and fail when a number on disk differs

What the chapter `cyclones` reads, in ONE file: native runs of the gas-solid cases as they stand and of
scratch copies (the tracked tree is not touched).  Every number is taken from the result JSON the engine
prints; nothing is computed here.

  * cyclone01, 02, 03, 04, 05, 06 and bagFilter01 as shipped.  Every KPI kept is held to the row of the case's
    `expected` (1e-4).
  * `models`     the cyclone and the gas of cyclone01 through the five models, with the seven lengths of the
                 standard design DECLARED (so every model reads one geometry), on a dust of many sizes, which
                 gives the grade-efficiency curves, and on the dust of the case, which gives the efficiencies.
  * `diameters`  cyclone01 (Lapple) at other body diameters.
  * `parallel`   the flow of cyclone01 shared by N equal cyclones of D/sqrt(N) (same inlet velocity) and of
                 three total inlet areas.
  * `loadings`   cyclone04 (Muschelknautz) at other flows of dust.
  * `fineDust`   cyclone01 on a finer dust.
  * `moreFlow`   cyclone01 with a body of 0.65 m, at its flow and at 1.2 times that flow.
  * `testGeometry` cyclone05 with the seven lengths of its high-efficiency design (the ratios its header lists) DECLARED.
  * `train`      the dust that escapes cyclone01, sent to the filter of bagFilter01.
  * `filterCurve` bagFilter01 on the dust of many sizes.

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import json, math, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c1033_milling_runs as runs  # noqa: E402
from c1033_milling_runs import ROOT, differ, rounded, set_key, sub  # noqa: E402

runs.SOLIDS = ROOT / "tutorials/steady/gas-solid"          # the case folder that solve() and kpis() read
solve, kpis = runs.solve, runs.kpis
OUT = ROOT / "gui/src/case/cycloneTable.json"
C1, C2, C3, C4 = "cyclone01_dust_removal", "cyclone02_leith_licht", "cyclone03_iozia_leith", "cyclone04_high_loading"
C5, C6, BAG = "cyclone05_dirgo_leith_validation", "cyclone06_barth", "bagFilter01_dust"
MODELS = ["Lapple", "LeithLicht", "IoziaLeith", "Barth", "Muschelknautz"]
#  The Lapple standard design, as ratios to the body diameter.  Its Leith-Licht constant computed from these seven
#  lengths is held below to the 402.88 the engine carries for that design.
STANDARD = {"inletHeight": 0.5, "inletWidth": 0.25, "exitDiameter": 0.5, "vortexLength": 0.625,
            "cylinderHeight": 2.0, "totalHeight": 4.0, "dustOutlet": 0.25}
#  The high-efficiency design of the cyclone of cyclone05, the ratios listed in the header of its flowsheetDict.
STAIRMAND = {"inletHeight": 0.5, "inletWidth": 0.2, "exitDiameter": 0.5, "vortexLength": 0.5,
             "cylinderHeight": 1.5, "totalHeight": 4.0, "dustOutlet": 0.375}
BODY = 0.5                                                  # m, cyclone01
GRID = [round(10 ** (-1 + 0.1 * i), 4) for i in range(31)]  # um, 0.1 to 100, ten sizes per decade
DIAMETERS = [0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8]    # m
NUMBERS = [1, 4, 16]
SHARES = [0.5, 0.65, 0.8]                                   # m: diameter of the single cyclone that N small ones replace
LOADS = [50.0, 200.0, 300.0, 500.0, 1000.0, 2000.0]         # kg/h of dust
FINE = [0.25, 0.30, 0.25, 0.15, 0.05, 0.0]                  # mass fractions on the six sizes of the case
KEYS = ("bodyDiameter", "Q_gas", "d50_micron", "efficiency", "dP_cyclone", "eulerNumber", "inletVelocity", "loading",
        "numberOfTurns", "rho_gas", "mu_gas", "rho_particle", "solidsIn_mass", "solidsCaptured_mass", "solidsEscaped_mass")
COLS = ("diameter_micron", "grade_efficiency", "massFrac_in", "massFrac_cleanGas", "massFrac_captured")


def chain(*edits):
    def edit(case):
        for e in edits:
            e(case)
    return edit


def dust(sizes_um, fractions):
    def edit(case):
        f = case / "0/feed"
        t = sub(f.read_text(), r"diameter\s+\([^)]*\)", "diameter  ( %s )" % " ".join("%.6e" % (d * 1e-6) for d in sizes_um), 1)
        f.write_text(sub(t, r"massFrac\s+\([^)]*\)", "massFrac  ( %s )" % " ".join(repr(x) for x in fractions), 1))
    return edit


def flows(gas=1.0, solid=1.0):
    """Every molar flow of the feed times a factor, the gas and the dust apart."""
    def edit(case):
        f = case / "0/feed"
        t = re.sub(r"(N2\s+)([0-9.]+)", lambda m: m.group(1) + repr(float(m.group(2)) * gas), f.read_text())
        f.write_text(re.sub(r"(silica\s+)([0-9.]+)", lambda m: m.group(1) + repr(float(m.group(2)) * solid), t))
    return edit


def model(name):
    """`name` on the standard design with its seven lengths declared."""
    lengths = " ".join("%s %r m;" % (k, r * BODY) for k, r in STANDARD.items())

    def edit(case):
        f = case / "system/flowsheetDict"
        t = sub(f.read_text(), r"model(\s+)Lapple;", lambda m: "model%s%s;" % (m.group(1), name), 1)
        f.write_text(sub(t, r"numberOfTurns 5;", "numberOfTurns 5; geometry { %s }" % lengths, 1))
    return edit


def declare(ratios, body):
    """cyclone05 with its seven lengths written in the operation."""
    lengths = " ".join("%s %r m;" % (k, r * body) for k, r in ratios.items())

    def edit(case):
        f = case / "system/flowsheetDict"
        f.write_text(sub(f.read_text(), r"numberOfTurns 5;", "numberOfTurns 5; geometry { %s }" % lengths, 1))
    return edit


def row(j, keys, unit="cyclone"):
    k = j["kpis"][unit]
    return {q: k[q] for q in keys}


def columns(j, unit, keys):
    c = j["profiles"][unit]["columns"]
    return {k: c[k] for k in keys}


ALL_SIZES = dust(GRID, [1.0 / len(GRID)] * len(GRID))
SMALL = ("bodyDiameter", "Q_gas", "inletVelocity", "d50_micron", "efficiency", "dP_cyclone")


def one_model(name):
    curve, case = solve(C1, chain(model(name), ALL_SIZES)), solve(C1, model(name))
    k = row(case, ("d50_micron", "efficiency", "dP_cyclone", "eulerNumber", "inletVelocity"))
    c = columns(curve, "cyclone", ("diameter_micron", "grade_efficiency"))
    return {"model": name, **k, "size_um": c["diameter_micron"], "eta": c["grade_efficiency"]}


def build():
    j1, bag = solve(C1), solve(BAG)
    models = [one_model(m) for m in MODELS]
    #  Lapple with the standard lengths declared is cyclone01, and Leith-Licht with them is cyclone02: the seven ratios
    #  above are the design whose constants the engine carries.
    for name, case, at in ((C1, j1, 0), (C2, solve(C2), 1)):
        g = case["kpis"]["cyclone"]["d50_micron"]
        if abs(models[at]["d50_micron"] / g - 1) > 1e-3:
            sys.exit(f"the declared standard design gives d50 = {models[at]['d50_micron']} um against {g} of {name}")

    def body(d):
        return row(solve(C1, set_key("bodyDiameter", d, "m")), SMALL)

    def shared(d, n):
        j = solve(C1, chain(flows(1.0 / n, 1.0 / n), set_key("bodyDiameter", d / math.sqrt(n), "m")))
        return {"number": n, "single_m": d, **row(j, SMALL)}

    esc = columns(j1, "cyclone", COLS)
    k1 = j1["kpis"]["cyclone"]
    tr = solve(BAG, chain(dust(esc["diameter_micron"], esc["massFrac_cleanGas"]), flows(1.0, k1["solidsEscaped_mass"] / k1["solidsIn_mass"])))
    fine = solve(C1, dust(esc["diameter_micron"], FINE))
    fcol = [c for c in bag["profiles"]["baghouse"]["columns"]]
    ge = "grade_efficiency" if "grade_efficiency" in fcol else sys.exit(f"bagFilter01: profile columns are {fcol}")
    fk = ("efficiency", "dP_filter", "filterArea", "airToCloth_m_min", "arealDustLoad", "solidsIn_mass", "solidsCaptured_mass", "solidsEscaped_mass")
    return rounded({
        "standardDesign": STANDARD,
        "cyclone01": {"kpis": kpis(j1, C1, "cyclone", KEYS), "columns": esc},
        "shipped": {n: kpis(solve(n), n, "cyclone", ("d50_micron", "efficiency", "inletVelocity", "dP_cyclone", "eulerNumber", "bodyDiameter", "Q_gas"))
                    for n in (C2, C3, C4, C5, C6)},
        "models": models,
        "diameters": [body(d) for d in DIAMETERS],
        "parallel": [shared(d, n) for d in SHARES for n in NUMBERS],
        "loadings": [row(solve(C4, flows(1.0, x / 2000.0)), ("loading", "efficiency", "solidsIn_mass", "solidsEscaped_mass")) for x in LOADS],
        "fineDust": {"kpis": row(fine, ("d50_micron", "efficiency")), "columns": columns(fine, "cyclone", COLS)},
        "moreFlow": [row(solve(C1, chain(set_key("bodyDiameter", 0.65, "m"), flows(x, x))), SMALL) for x in (1.0, 1.2)],
        "testGeometry": row(solve(C5, declare(STAIRMAND, 0.305)), SMALL + ("eulerNumber",)),
        "bagFilter01": {"kpis": kpis(bag, BAG, "baghouse", fk), "columns": columns(bag, "baghouse", ("diameter_micron", ge))},
        "train": row(tr, fk, "baghouse"),
        "filterCurve": {k: v for k, v in columns(solve(BAG, ALL_SIZES), "baghouse", ("diameter_micron", ge)).items()},
    })


def main():
    new = {"_comment": "Written by bin/curate/c1033_cyclone_runs.py (C1033): native runs of the gas-solid cases cyclone01 to cyclone06 and "
                       "bagFilter01 and of scratch copies of cyclone01, cyclone04 and bagFilter01; --check does it again.", **build()}
    if "--check" in sys.argv:
        d = differ(json.loads(OUT.read_text()), new) if OUT.exists() else "no file"
        if d:
            print("gui/src/case/cycloneTable.json is stale (%s): python3 bin/curate/c1033_cyclone_runs.py" % d)
            return 1
        print("c1033_cyclone_runs: OK")
        return 0
    OUT.write_text(json.dumps(new, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
