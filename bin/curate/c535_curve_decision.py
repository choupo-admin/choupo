#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_curve_decision -- record the engine runs behind the DECISION of the
Curve chapter of Drying (C535 S6; gui/src/ui/methods/DryingCurveTool.tsx, the
"Decide" check; docs/design/c535-drying-pilot.md section 5.3).

    bin/curate/c535_curve_decision.py
    CHOUPO_BATCH=/path/to/choupoBatch bin/curate/c535_curve_decision.py

THE SITUATION.  The sucrose tray of the Curve chapter (the case
batch/drying/dryer01_sucrose_tray, copied to a scratch directory) must reach a
moisture TARGET inside a DEADLINE.  Two changes are on the table, each applied
alone to the case as it stands:
    halve   the tray loading L = m_s/A from 4 to 2 kg/m2 (the case's `area`
            written as m_s/L, the way the page's knob writes it);
    heat    the air's dry bulb T up by HEAT_K kelvin.
The target and the deadline are the decision's declared ASSUMPTIONS (below);
nothing else is typed.  The script copies the case, writes those inputs, runs
choupoBatch, and copies the KPIs and the X(t) column of each run.  It computes
nothing: the page orders the two times with `timeToReach`.  The engine commit
is read from the run's own citation block.

Writes gui/src/ui/methods/curveDecisionRecorded.json.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "curveDecisionRecorded.json")
CASE_NAME = "batch/drying/dryer01_sucrose_tray"
CASE = os.path.join(ROOT, "tutorials", "batch", "drying", "dryer01_sucrose_tray")
BATCH = os.environ.get("CHOUPO_BATCH", os.path.join(ROOT, "choupoBatch"))
if not os.path.exists(BATCH):
    BATCH = "choupoBatch"

# The decision's declared assumptions (the page reads them back from the JSON).
TARGET_X = 0.03          # kg/kg dry solid: the specification
DEADLINE_S = 1500.0      # s: the time the batch is allowed
TRAY_DRY_SOLID_KG = 2.0  # the case's own charge (header of dryer01)
LOADING_BASE = 4.0       # kg/m2: the case's own L = 2.0 kg / 0.5 m2
LOADING_HALVED = 2.0
HEAT_K = 20.0
END_TIME = 3000

SCENARIOS = [
    {"id": "base", "label": "as it stands", "set": {}},
    {"id": "halve", "label": "halve the loading", "set": {"area": TRAY_DRY_SOLID_KG / LOADING_HALVED}},
    {"id": "heat", "label": "heat the air by %g K" % HEAT_K, "set": {"T": 333.15 + HEAT_K}},
]


def setkey(path, key, value):
    t = open(path).read()
    t2, n = re.subn(r"(^\s*%s\s+)[-0-9.eE+]+" % re.escape(key), r"\g<1>%s" % value, t, count=1, flags=re.M)
    if n != 1:
        raise RuntimeError("key %s not found in %s" % (key, path))
    open(path, "w").write(t2)


def run(scn, tmp):
    dst = os.path.join(tmp, scn["id"])
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged", "log.*", "trajectory.csv"))
    for k, v in scn["set"].items():
        setkey(os.path.join(dst, "system", "flowsheetDict"), k, repr(float(v)))
    setkey(os.path.join(dst, "system", "controlDict"), "endTime", str(END_TIME))
    env = dict(os.environ, CHOUPO_HOME=ROOT)
    p = subprocess.run([BATCH, "."], cwd=dst, capture_output=True, text=True, env=env)
    if "<<<Choupo:result-begin>>>" not in p.stdout:
        raise RuntimeError("no result for %s: %s" % (scn["id"], (p.stdout + p.stderr)[-400:]))
    body = p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0]
    res = json.loads(body)
    if not res.get("converged"):
        raise RuntimeError("not converged: %s" % scn["id"])
    k = res["kpis"]["dryer"]
    lines = [ln for ln in open(os.path.join(dst, "trajectory.csv")).read().splitlines() if ln.strip()]
    head = lines[0].split(",")
    cols = {h: [] for h in head}
    for ln in lines[1:]:
        for h, v in zip(head, ln.split(",")):
            cols[h].append(float(v))
    row = {"id": scn["id"], "label": scn["label"], "set": scn["set"],
           "t": cols["t"], "X": cols["dryer.X_kg_kg"],
           "kpis": {key: k[key] for key in ("R_constant", "X_equilibrium", "X_critical", "t_critical", "T_wb") if key in k}}
    return row, res["citation"]["commit"]


def main():
    rows, commit = [], None
    with tempfile.TemporaryDirectory() as tmp:
        for s in SCENARIOS:
            r, commit = run(s, tmp)
            rows.append(r)
            print(r["id"], r["kpis"], flush=True)
    out = {"about": "Recorded engine runs for the decision of the Curve chapter; written by bin/curate/c535_curve_decision.py; nothing here is computed by the script.",
           "case": CASE_NAME, "engineCommit": commit,
           "target": TARGET_X, "deadline_s": DEADLINE_S,
           "loading": {"base_kg_m2": LOADING_BASE, "halved_kg_m2": LOADING_HALVED},
           "heat_K": HEAT_K,
           "runs": rows}
    with open(OUT, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")


if __name__ == "__main__":
    sys.exit(main())
