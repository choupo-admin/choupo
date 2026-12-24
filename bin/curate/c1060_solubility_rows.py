#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1060_solubility_rows -- writes gui/src/ui/methods/electrolyteSolubilityTable.json.

The chapters `electrolyte-parameter-sets` (gypsum at 25 C) and
`electrolyte-temperature` (gypsum and halite against temperature) read here the
measured solubilities and the two models beside them (BACKLOG C1060).

READ FROM THE TREE:
  measured   the two tables shipped with the witness
             props/electrolyte/euniquac05_halite_gypsum_leal2025: gypsum, CRC Handbook
             82nd ed., p. 8-104 (a compilation); halite, Farelo et al. 1993, Table 1
  zen        gypsum in NaCl solutions at 35 C, typed below from Zen (1965), J. Petrology 6,
             124-164, Table 8, pp. 154-155, read on the page image: the runs that ended with
             gypsum among the solids (run 218, "A, G (?)", and the runs that ended with
             halite or anhydrite alone are left out)
  heats      formation enthalpy and heat capacity at 25 C of the ions, water and the two
             solids, from data/standards/parameters/ExtendedUNIQUAC/Leal2025/solids.dat

NATIVE RUNS of choupoProps (`speciate` with one solid allowed), each solid alone in
water, on pitzerHMW and on extendedUNIQUAC/Leal2025:
  rows       at the temperatures of the measured tables
  curve      on an even grid of temperature
  brine      gypsum at 35 C in 0 to 6.2 mol/kg of NaCl, on davies too, and at the NaCl of
             each row of Zen
Each result carries: s, what stays dissolved (the total offered less the amount the
engine precipitates); logK, the ion activity product at saturation, formed from the
activities the run writes, which there equals the constant; gamma, the mean activity
coefficient the run writes.

THE LINES of the run on the set about its solids are stored as printed.

  python3 bin/curate/c1060_solubility_rows.py            write the table
  python3 bin/curate/c1060_solubility_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
"""
import csv
import json
import math
import re
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c1049_ruler_rows import ROOT, bare, pack, r6, run  # noqa: E402

CASE = ROOT / "tutorials/props/electrolyte/euniquac05_halite_gypsum_leal2025"
SOLIDS = ROOT / "data/standards/parameters/ExtendedUNIQUAC/Leal2025/solids.dat"
OUT = ROOT / "gui/src/ui/methods/electrolyteSolubilityTable.json"
MODELS = {"pitzer": "pitzerHMW", "set": "extendedUNIQUAC/Leal2025"}
BRINE_MODELS = {**MODELS, "davies": "davies"}
#  solid: measured table, its columns, cation, anion, waters of the reaction, total offered in mol/kg, grid in C
SOLID = {
    "gypsum": ("CaSO4-water-CRC82.dat", "Ca", "SO4", 2, 0.2, range(0, 101, 5)),
    "halite": ("NaCl-water-Farelo1993-T1.dat", "Na", "Cl", 0, 9.0, range(15, 96, 5)),
}
BRINE = (0, 0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6.2)
T_BRINE = 308.15
M_CASO4, M_NACL = 136.14, 58.44      # g/mol
#  run, g CaSO4 and g NaCl per kg of water.  The three columns after them in the table (sum, ratio) were checked:
#  run 85 is printed 3.30 with a sum of 3.02 and a ratio of 0.761, which only 2.30 satisfies, and is taken as 2.30.
ZEN = (
    (17, 2.41, 0), (29, 2.20, 0), (35, 2.79, 0), (36, 2.28, 0), (37, 2.67, 0), (43, 2.64, 0), (45, 5.76, 31.76), (46, 3.21, 5.42),
    (47, 4.60, 17.40), (56, 2.81, 3.23), (57, 4.05, 7.58), (62, 3.97, 0.17), (83, 2.43, 1.20), (84, 3.41, 1.19), (85, 2.30, 0.72),
    (90, 2.56, 13.37), (94, 3.64, 10.40), (95, 5.00, 38.57), (96, 4.13, 15.36), (97, 6.94, 84.70), (98, 4.88, 25.52), (99, 3.91, 10.13),
    (100, 3.39, 5.25), (101, 2.72, 1.18), (119, 2.56, 1.77), (126, 2.89, 1.43), (127, 2.32, 0.42), (128, 8.04, 125.85), (135, 6.30, 360.34),
    (137, 5.56, 360.43), (159, 6.21, 53.69), (160, 6.48, 59.71), (167, 7.84, 70.31), (176, 2.75, 1.91), (177, 2.72, 0.62), (185, 7.96, 182.84),
    (186, 7.06, 362.58), (188, 6.81, 58.29), (189, 7.82, 144.85), (190, 7.38, 101.93), (214, 6.58, 347.37), (215, 8.18, 238.89),
    (219, 7.66, 102.51), (220, 5.29, 32.65), (221, 5.86, 91.60), (228, 2.63, 1.01), (229, 2.37, 0.16), (235, 6.15, 41.78),
)


def measured(name):
    text = bare((CASE / "constant/experiments" / SOLID[name][0]).read_text())
    body = text[re.search(r"\bdata\s*\(", text).end():]
    rows = [[float(x) for x in l.split()] for l in body[:body.index(")")].strip().splitlines()]
    return [(r[0], r[2]) for r in rows]


def operation(tag, model, solid, T, brine=0.0):
    _, c, a, _, total, _ = SOLID[solid]
    amounts = {c: total, a: total}
    if brine:
        amounts.update(Na=brine, Cl=brine)
    totals = " ".join("%s %.12g mol/kg;" % x for x in amounts.items())
    return ("{ name %s; type speciate; activityModel %s; temperature %.6g; totals { %s } pH 7; diagSpecies ( %s ); "
            "equilibrate { minerals ( %s ); } output { file %s.csv; } }" % (tag, model, T, totals, c, solid, tag))


def runs(tmp, model, points):
    """One case per model; points: (tag, solid, T, brine)."""
    case = tmp / model
    shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("*.csv", "expected"))
    (case / "system/propsDict").write_text("operations\n(\n" + "\n".join(operation(t, BRINE_MODELS[model], *p) for t, *p in points) + "\n);\n")
    result, log = run("choupoProps", case)
    diag = {o["name"]: o["diagnostics"] for o in result["operationResults"]}
    out = {}
    for tag, solid, T, _ in points:
        _, c, a, water, total, _ = SOLID[solid]
        left = diag[tag]["n_" + solid]
        if left <= 0:
            sys.exit("%s on %s: nothing precipitates, so the solution is not saturated" % (tag, model))
        with open(case / (tag + ".csv")) as f:
            row = {r["species"]: r for r in csv.DictReader(f)}
        act = math.log10(float(row[c]["activity"])) + math.log10(float(row[a]["activity"])) + water * math.log10(diag[tag]["aw"])
        gamma = math.sqrt(float(row[c]["gamma"]) * float(row[a]["gamma"]))
        out[tag] = {"s": r6(total - left), "logK": round(act, 4), "gamma": round(gamma, 4)}
        if "SI_anhydrite" in diag[tag]:
            out[tag]["siAnhydrite"] = round(diag[tag]["SI_anhydrite"], 3)
    return out, log


def heats():
    text = bare(SOLIDS.read_text())

    def of(name):
        m = re.search(r"\b%s\s*\{\s*DfG\s+(\S+);\s*DfH\s+(\S+);\s*Cp25\s+(\S+);" % name, text)
        return {"H": float(m.group(2)), "Cp": float(m.group(3))}
    return {n: of(n) for n in ("H2O", "Ca", "SO4", "Na", "Cl", "gypsum", "halite")}


def line(log, start):
    return next(x.strip() for x in log.splitlines() if x.strip().startswith(start))


def build():
    points = []
    for solid, (_, _, _, _, _, grid) in SOLID.items():
        points += [("%s_m%d" % (solid, i), solid, T, 0) for i, (T, _) in enumerate(measured(solid))]
        points += [("%s_c%d" % (solid, t), solid, t + 273.15, 0) for t in grid]
    zen = sorted(((n / M_NACL, c / M_CASO4) for _, c, n in ZEN))
    brine = [("brine_%d" % i, "gypsum", T_BRINE, m) for i, m in enumerate(BRINE)]
    points += brine + [("zen_%d" % i, "gypsum", T_BRINE, n) for i, (n, _) in enumerate(zen)]
    tmp = Path(tempfile.mkdtemp(prefix="c1060_"))
    try:
        with ThreadPoolExecutor(3) as pool:
            jobs = {m: pool.submit(runs, tmp, m, brine if m == "davies" else points) for m in BRINE_MODELS}
            got = {m: j.result() for m, j in jobs.items()}
        davies = got["davies"][0]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    def pair(tag):
        return {m: got[m][0][tag] for m in MODELS}
    table = {"_comment": "RECORDED native runs and records by bin/curate/c1060_solubility_rows.py; --check re-runs. Do not edit."}
    for solid, (_, _, _, _, _, grid) in SOLID.items():
        table[solid] = {
            "rows": [{"T": T, "measured": s, **pair("%s_m%d" % (solid, i))} for i, (T, s) in enumerate(measured(solid))],
            "curve": [{"T": round(t + 273.15, 2), **pair("%s_c%d" % (solid, t))} for t in grid],
        }
    table["brine"] = {
        "T": T_BRINE,
        "curve": [{"nacl": m, **{k: got[k][0]["brine_%d" % i]["s"] for k in MODELS}, "davies": davies["brine_%d" % i]["s"]} for i, m in enumerate(BRINE)],
        "zen": [{"nacl": r6(n), "measured": r6(c), **{k: got[k][0]["zen_%d" % i]["s"] for k in MODELS}} for i, (n, c) in enumerate(zen)],
    }
    table["heats"] = heats()
    log = got["set"][1]
    table["lines"] = {"constant": line(log, "[chemistry] SI_gypsum is on the constant"), "closed": line(log, "[chemistry] extended UNIQUAC set Leal2025 is closed")}
    return table


def main(argv):
    text = pack(build()) + "\n"
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c1060_solubility_rows: %s is stale; run bin/curate/c1060_solubility_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
