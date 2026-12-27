#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c645_relief_rows -- writes gui/src/ui/methods/overpressureReliefTable.json from native runs.

The last example of the chapter `overpressure` (BACKLOG C645) reads here every number
the engine gives it.  Three shipped cases, each with relief valves whose causes are declared:

  items     every row of reports/equipment/reliefScenarios.csv of
            column17b_relief_scenarios (a column's shell), heatExchanger06b_relief_scenarios
            (the two sides of an exchanger) and letdown02_regulator_fails_open (a drum behind
            a pressure regulator), as shipped
  sweep     the column again with the design pressure of its shell at other values: the
            load, the dew point, the latent heat and the area of the failed condenser

  python3 bin/curate/c645_relief_rows.py            write the table (8 runs, seconds)
  python3 bin/curate/c645_relief_rows.py --check    run everything again and hold the table
                                                    to it (1e-6 relative)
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
OUT = ROOT / "gui/src/ui/methods/overpressureReliefTable.json"
CASES = {
    "column": "tutorials/steady/distillation/column17b_relief_scenarios",
    "exchanger": "tutorials/steady/heat/heatExchanger06b_relief_scenarios",
    "drum": "tutorials/steady/hydraulics/letdown02_regulator_fails_open",
}
DESIGN = (1.0, 2.0, 3.0, 5.0, 8.0)          # bar gauge
SHELL = "pressureDesign  2.0;        // bar (atmospheric column, x2 margin)"
NUMBERS = {"P_set_barg": "set", "W_kg_h": "W", "P1_bar_abs": "P1", "T1_K": "T1", "A_mm2": "A"}


def run(case, edit=None):
    """The rows of the table a run writes, and the text it prints."""
    with tempfile.TemporaryDirectory(prefix="c645_") as td:
        d = Path(td) / "case"
        shutil.copytree(ROOT / case, d, ignore=shutil.ignore_patterns("converged", "reports", "design", "expected"))
        if edit:
            f = d / "system" / "postDict"
            t = f.read_text(encoding="utf-8")
            if t.count(edit[0]) != 1:
                sys.exit("c645_relief_rows: %r is not once in %s" % (edit[0], case))
            f.write_text(t.replace(*edit), encoding="utf-8")
        r = subprocess.run([str(ROOT / "choupoSolve"), "."], cwd=d, capture_output=True, text=True,
                           env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
        if r.returncode:
            sys.exit("c645_relief_rows: %s stopped\n%s" % (case, (r.stdout + r.stderr)[-1500:]))
        with (d / "reports/equipment/reliefScenarios.csv").open(newline="", encoding="utf-8") as fh:
            return list(csv.DictReader(fh)), r.stdout


def row(r):
    o = {"valve": r["valve"], "cause": r["scenario"], "status": r["status"]}
    for k in ("bound", "stream", "phase"):
        if r[k]:
            o[k] = r[k]
    for k, n in NUMBERS.items():
        if r[k]:
            o[n] = float(r[k])
    return o


def table():
    items = {k: [row(r) for r in run(c)[0]] for k, c in CASES.items()}
    sweep = []
    for p in DESIGN:
        rows, text = run(CASES["column"], (SHELL, SHELL.replace("2.0", "%.1f" % p)))
        g = next(r for r in rows if r["prefix"] == "cooling")
        v = {n: float(re.search(r'"cooling_%s": ([0-9.eE+-]+)' % k, text).group(1))
             for n, k in (("lambda", "lambda"), ("overhead", "W_overhead"), ("bottomsT", "T_bottoms"),
                          ("steamT", "T_utility"))}
        sweep.append(dict(row(g), design=p, **v))
    return {"note": "written by bin/curate/c645_relief_rows.py; do not edit", "items": items, "sweep": sweep}


def same(a, b, where):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        return [m for k in a for m in same(a[k], b[k], "%s.%s" % (where, k))]
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return [m for i, (x, y) in enumerate(zip(a, b)) for m in same(x, y, "%s[%d]" % (where, i))]
    if isinstance(a, float) and isinstance(b, float):
        return [] if abs(a - b) <= 1e-6 * max(abs(a), abs(b)) else ["%s: %.9g in the table, %.9g now" % (where, a, b)]
    return [] if a == b else ["%s: %r in the table, %r now" % (where, a, b)]


def main():
    new = json.loads(json.dumps(table()))
    if "--check" in sys.argv[1:]:
        bad = same(json.loads(OUT.read_text(encoding="utf-8")), new, "table")
        if bad:
            print("c645_relief_rows: FAIL\n  " + "\n  ".join(bad[:20]))
            return 1
        print("c645_relief_rows: OK -- %d runs reproduce the table" % (len(CASES) + len(DESIGN)))
        return 0
    OUT.write_text(json.dumps(new, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("c645_relief_rows: wrote %s" % OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
