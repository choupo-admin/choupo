#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""C721 G4 and G5: the numbers of the chapter `dimensionless-groups`.

Writes gui/src/ui/methods/dimensionlessGroupsTable.json:

  points   groups01_water_air_oil: every asked key of every point, one entry per operation
  scans    the four temperature scans of the same run: T, nu, alpha, Pr, Re each 5 K
  nusselt  heatTransferBench of moody02_correlation_sweeps, its list of Prandtl numbers replaced
           by the Pr of the four fluids at 25 C as the first run printed them: Nu against Re of
           Dittus-Boelter and Gnielinski, only the rows the correlation itself calls inside its
           window.  Kern is a SHELL-side correlation on the same grid and is left out.
  golden   rows of the `expected` files of shipped units: Nusselt, Sherwood, Damkohler, Hatta

No group is evaluated here: the script asks, selects and copies.

  python3 bin/curate/c721_groups_rows.py            write the table
  python3 bin/curate/c721_groups_rows.py --check    run again and refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TUT = ROOT / "tutorials"
OUT = ROOT / "gui/src/ui/methods/dimensionlessGroupsTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
WITNESS = "props/transport/groups01_water_air_oil"
BENCH = "props/hydraulics/moody02_correlation_sweeps"
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
FLUIDS = {"air": ("air_25C", "Pr"), "water": ("water_25C", "Pr_liquid"),
          "oil": ("oil_25C", "Pr_liquid"), "glycol": ("glycol_25C", "Pr_liquid")}
CORRELATIONS = ("DittusBoelter", "Gnielinski")
#  What `propertyPoint` adds to every point without being asked and no table of the chapter reads.
UNASKED = {"Cp_ig", "H_R", "H_ig", "H_real", "S_R", "S_ig", "S_real", "Z", "gamma", "v_molar", "surface_tension"}
GOLDEN = {
    "coolerTube": ("steady/heat/heatExchanger06_gas_cooler_in_tubes", "hx", ("Re_tube", "Pr_tube", "Nu_tube", "h_inner")),
    "waterTube": ("steady/heat/heatExchanger02_geometry_U", "hx", ("Re_tube", "Pr_tube", "Nu_tube", "h_inner")),
    "drop": ("steady/economics/economics05_books_working_capital", "dryer", ("Re", "Pr", "Sc", "Nu", "Sh")),
    "spacer": ("steady/electrodialysis/ed05_industrial_stack", "edStack", ("Re", "Sc", "Sh")),
    "cstr": ("steady/reactors/cstr01_first_order", "reactor", ("Da_kTau", "X_limiting", "k", "tau_s")),
    "pfr": ("steady/reactors/pfr01_first_order", "reactor", ("Da_kTau", "X_limiting", "tau_s")),
    "slowFilm": ("steady/absorption/packedAbsorber08_liquid_reaction", "absorber", ("Ha_min", "Ha_max")),
    "fastFilm": ("steady/absorption/packedAbsorber05_CO2_NaOH_reactive", "scrubber", ("Ha_min", "Ha_max", "E_min", "E_max")),
    "psychro": ("props/heat/psychro02_air_water", None, ("Lewis_last",)),
}


def r9(v):
    return float("%.9g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c.resolve())
    sys.exit(f"no {name}: build this tree or set CHOUPO_BIN")


def run(rel, edit=None):
    """A copy of the case, run: its results by operation and its CSV files."""
    with tempfile.TemporaryDirectory(prefix="c721_") as tmp:
        d = Path(tmp) / "case"
        shutil.copytree(TUT / rel, d, ignore=shutil.ignore_patterns("expected*", "postProcessing", "reports", "*.csv"))
        if edit:
            p = d / "system/propsDict"
            p.write_text(edit(p.read_text()))
        q = subprocess.run([binary("choupoProps"), str(d)], env=ENV, capture_output=True, text=True)
        if q.returncode != 0 or BEGIN not in q.stdout:
            sys.exit(f"{rel}: rc {q.returncode}: {(q.stdout + q.stderr)[-900:]}")
        res = json.loads(q.stdout[q.stdout.index(BEGIN) + len(BEGIN):q.stdout.index(END)], strict=False)
        files = {}
        for f in d.glob("*.csv"):
            with open(f) as h:
                files[f.stem] = list(csv.DictReader(h))
    return res, files


def golden(rel, name, keys):
    """The rows `kpi|diag <name> <key> <value>` of a case's expected file; without a name, the one row of the key."""
    rows = [ln.split() for ln in (TUT / rel / "expected").read_text().splitlines() if ln and ln[0] != "#"]
    out = {}
    for k in keys:
        hit = {float(r[3]) for r in rows if len(r) > 3 and r[0] in ("kpi", "diag") and r[2] == k and name in (None, r[1])}
        if len(hit) != 1:
            sys.exit(f"{rel}: {len(hit)} values of {name} {k}")
        out[k] = hit.pop()
    return out


def build():
    res, files = run(WITNESS)
    ops = {o["name"]: o for o in res["operationResults"]}
    points = {}
    for n, o in ops.items():
        if n.startswith("scan_"):
            continue
        points[n] = {k: r9(v) for k, v in o["diagnostics"].items() if k not in UNASKED}
    scans = {}
    for f in FLUIDS:
        rows = files[f]
        col = {re.sub("_liquid$", "", k): k for k in rows[0]}
        scans[f] = [[r9(float(r[col[k]])) for k in ("T", "kinematic_viscosity", "thermal_diffusivity", "Pr", "Re")] for r in rows]
    #  The bench: the Prandtl numbers at full precision, as printed.
    pr = {f: ops[op]["diagnostics"][k] for f, (op, k) in FLUIDS.items()}

    def edit(text):
        out, n = re.subn(r"Pr(\s+)\( 0\.7 7 70 \);", lambda m: f"Pr{m.group(1)}( {' '.join(repr(pr[f]) for f in FLUIDS)} );", text)
        if n != 1:
            sys.exit(f"{BENCH}: the list of Prandtl numbers is not where it was")
        return out
    _, bench = run(BENCH, edit)
    curves = []
    for f in FLUIDS:
        rows = [r for r in bench["nusseltSweep"] if abs(float(r["Pr"]) / pr[f] - 1) < 1e-6]
        if not rows:
            sys.exit(f"{BENCH}: no row at the Prandtl number of {f}")
        for c in CORRELATIONS:
            inside = [[r9(float(r["Re"])), r9(float(r[f"Nu_{c}"]))] for r in rows if float(r[f"in_{c}"]) == 1]
            curves.append({"fluid": f, "correlation": c, "Pr": r9(pr[f]), "asked": len(rows), "rows": inside})
    return {
        "case": WITNESS, "bench": BENCH, "points": points,
        "scanColumns": ["T", "nu", "alpha", "Pr", "Re"], "scans": scans, "nusselt": curves,
        "golden": {g: {"case": rel, **golden(rel, name, keys)} for g, (rel, name, keys) in GOLDEN.items()},
    }


def differs(a, b, where=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for k in sorted(set(a) | set(b)) for d in differs(a.get(k), b.get(k), f"{where}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        return [f"{where}: {len(a)} and {len(b)} entries"] if len(a) != len(b) else [d for i, (x, y) in enumerate(zip(a, b)) for d in differs(x, y, f"{where}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return [] if abs(a - b) <= 5e-6 * max(abs(a), abs(b)) else [f"{where}: {a} and {b}"]
    return [] if a == b else [f"{where}: {a!r} and {b!r}"]


def text_of(v, pad=""):
    """One line per point, scan and curve, so that a change of one is a change of one line."""
    if isinstance(v, dict) and any(isinstance(x, (dict, list)) for x in v.values()):
        flat = all(not isinstance(x, dict) for x in v.values()) and "rows" in v
        if flat:
            return json.dumps(v)
        return "{\n" + ",\n".join(f"{pad} {json.dumps(k)}: {text_of(x, pad + ' ')}" for k, x in v.items()) + f"\n{pad}}}"
    if isinstance(v, list) and v and isinstance(v[0], dict):
        return "[\n" + ",\n".join(f"{pad} {text_of(x, pad + ' ')}" for x in v) + f"\n{pad}]"
    return json.dumps(v)


def main():
    out = json.loads(json.dumps(build()))
    if "--check" in sys.argv[1:]:
        have = json.loads(OUT.read_text()) if OUT.exists() else None
        bad = differs(have, out) if have else ["no table"]
        for d in bad[:20]:
            print("c721_groups_rows:", d)
        print(f"c721_groups_rows: {len(out['points'])} points, {sum(map(len, out['scans'].values()))} scan rows, "
              f"{sum(len(c['rows']) for c in out['nusselt'])} rows of correlations, {len(bad)} difference(s)")
        sys.exit(1 if bad else 0)
    OUT.write_text(text_of(out) + "\n")
    print("wrote", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
