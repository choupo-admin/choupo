#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c570_merkel_hotday_table -- record the engine runs behind the "hot day"
card of the EduTool `merkel` (gui/src/ui/methods/merkelLesson.ts, step 6).

    bin/curate/c570_merkel_hotday_table.py
    CHOUPO_SOLVE=/path/to/choupoSolve bin/curate/c570_merkel_hotday_table.py

THE QUESTION.  One tower, fixed: rating mode, merkelNumber 1.5, the witness's
water flow (100 kmol/h) and hot-water temperature (45 C).  The weather moves:
the inlet air's dry bulb goes 18 -> 38 C at a CONSTANT relative humidity of
60 %.  The moisture written into the air stream is the one that holds 60 % at
each dry bulb on the witness's N2 carrier of 65 kmol/h at 101325 Pa, with the
saturation pressure of water from the Magnus formula (6.1094 mbar
exp(17.625 t / (243.04 + t)); an INPUT convention only: the wet bulb, the cold
water and the duty recorded are the engine's own, copied from its KPIs).
Nothing in the JSON is computed here beyond that input.  A point the engine does not solve
is recorded as unsolved with the engine message.

Writes gui/src/ui/methods/merkelHotDayRecorded.json, with the engine commit.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "merkelHotDayRecorded.json")
CASE = os.path.join(ROOT, "tutorials", "steady", "heat", "coolingTower01_merkel")
SOLVE = os.environ.get("CHOUPO_SOLVE", os.path.join(ROOT, "choupoSolve"))
if not os.path.exists(SOLVE):
    SOLVE = "choupoSolve"   # on PATH (source etc/bashrc)
RH = 0.60
P_PA = 101325.0
N2_KMOLH = 65.0
DRY_BULBS_C = [18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38]


def psat_pa(t_c):
    return 100.0 * 6.1094 * math.exp(17.625 * t_c / (243.04 + t_c))


def setkey(path, key, value):
    t = open(path).read()
    t2, n = re.subn(r"(^\s*%s\s+)[-0-9.eE+]+" % re.escape(key), r"\g<1>%s" % value, t, count=1, flags=re.M)
    if n != 1:
        raise RuntimeError("key %s not found in %s" % (key, path))
    open(path, "w").write(t2)


def run(tdb_c, tmp):
    dst = os.path.join(tmp, "c")
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged"))
    y = RH * psat_pa(tdb_c) / P_PA
    water = N2_KMOLH * y / (1.0 - y)
    air = os.path.join(dst, "0", "air")
    setkey(air, "T", "%.2f" % (tdb_c + 273.15))
    setkey(air, "water", "%.5f" % water)
    env = dict(os.environ, CHOUPO_HOME=ROOT)
    p = subprocess.run([SOLVE, dst], capture_output=True, text=True, env=env)
    row = {"dryBulb_C": tdb_c, "RH": RH, "airWater_kmolh": round(water, 5)}
    if "<<<Choupo:result-begin>>>" not in p.stdout:
        row["unsolved"] = True
        row["why"] = (p.stdout + p.stderr)[-400:].strip()
        return row
    body = p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0]
    res = json.loads(body)
    if not res.get("converged"):
        row["unsolved"] = True
        row["why"] = "not converged"
        return row
    k = res["kpis"]["tower01"]
    row.update({"Twb_C": k["T_wb_in"] - 273.15, "coldWater_C": k["T_water_out"] - 273.15,
                "approach_K": k["approach_K"], "range_K": k["range_K"], "Q_kW": k["Q_kW"],
                "evaporation_pct_of_L": k["evaporation_pct_of_L"]})
    return row, res["citation"]["commit"]


def main():
    rows, commit = [], None
    with tempfile.TemporaryDirectory() as tmp:
        for t in DRY_BULBS_C:
            r = run(t, tmp)
            if isinstance(r, tuple):
                r, commit = r
            rows.append(r)
            print(r, flush=True)
    out = {"about": "Recorded engine runs for the merkel EduTool hot-day card; written by bin/curate/c570_merkel_hotday_table.py; nothing here is computed by the script except the inlet-air moisture that holds the relative humidity.",
           "engineCommit": commit, "case": "tutorials/steady/heat/coolingTower01_merkel",
           "fixed": {"merkelNumber": 1.5, "hotWater_C": 45.0, "water_kmolh": 100, "dryAir_kmolh": N2_KMOLH},
           "airSweep": {"relativeHumidity": RH, "dryBulb_C": DRY_BULBS_C,
                        "psat": "Magnus, input convention only"},
           "rows": rows}
    with open(OUT, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")


if __name__ == "__main__":
    sys.exit(main())
