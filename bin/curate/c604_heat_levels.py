#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c604_heat_levels -- writes gui/src/ui/methods/utilitiesHeatLevelsTable.json (BACKLOG C604).

    bin/curate/c604_heat_levels.py          run the case and write the module
    bin/curate/c604_heat_levels.py --check  run it and fail when the module on disk differs

The ladder of heat levels of the chapter utilities-heat-quality had two rungs, hot oil and a
furnace, whose temperature was typed on the page.  They are now two units of one run of
steady/utilities/utility04_heat_of_oil_and_furnace: the temperatures between which each stream
cools, its duty, and the entropy it loses, read from the entropy report of the run
(reports/balances/entropyBalance_byUnit.csv).  Nothing is computed here; the page divides the duty
by the entropy.

Binary: this tree's if built, else that of CHOUPO_BIN (default: the primary checkout).
"""
import csv
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/utilitiesHeatLevelsTable.json"
CASE = "steady/utilities/utility04_heat_of_oil_and_furnace"
UNITS = {"oil": "oilUser", "furnace": "furnace"}
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c.resolve())
    sys.exit(f"no {name}: build this tree or set CHOUPO_BIN")


def build():
    with tempfile.TemporaryDirectory(prefix="c604_") as tmp:
        d = Path(tmp) / "case"
        shutil.copytree(ROOT / "tutorials" / CASE, d, ignore=shutil.ignore_patterns("expected*", "reports", "postProcessing"))
        p = subprocess.run([binary("choupoSolve"), str(d)], env=dict(os.environ, CHOUPO_HOME=str(ROOT)), capture_output=True, text=True)
        if p.returncode != 0 or BEGIN not in p.stdout:
            sys.exit(f"{CASE}: rc {p.returncode}: {(p.stdout + p.stderr)[-900:]}")
        kpi = json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)], strict=False)["kpis"]
        with open(d / "reports/balances/entropyBalance_byUnit.csv") as f:
            entropy = {r["unit"]: r for r in csv.DictReader(f)}
    out = {"case": CASE, "levels": {}}
    for level, unit in UNITS.items():
        k, s = kpi[unit], entropy[unit]
        if s["outcome"] != "HOLDS":
            sys.exit(f"{CASE}: the second law of {unit} reads {s['outcome']} {s['reason']}")
        out["levels"][level] = {"T_in": round(k["T_in"], 4), "T_out": round(k["T_out"], 4), "Q_kW": k["Q_kW"],
                                "S_in_W_per_K": float(s["S_in_W_per_K"]), "S_out_W_per_K": float(s["S_out_W_per_K"])}
    return out


def same(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= 2e-6 * max(abs(a), abs(b))
    return a == b


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv[1:]:
        old = json.loads(OUT.read_text()) if OUT.exists() else None
        if not same(old, new):
            sys.exit(f"c604_heat_levels: {OUT.relative_to(ROOT)} differs from a fresh run")
        print("c604_heat_levels: OK, two levels as recorded")
    else:
        OUT.write_text(json.dumps(new, indent=1) + "\n")
        print("wrote", OUT.relative_to(ROOT))
