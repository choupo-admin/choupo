#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_two_rooms_decision -- record the engine run behind Example 2 of the
chapter "Equilibrium moisture content" (tool id `equilibrium-moisture`;
gui/src/ui/methods/whichTowelDecision.ts, docs/design/c535-drying-pilot.md
section 2.3).

    bin/curate/c535_two_rooms_decision.py            write the recording
    bin/curate/c535_two_rooms_decision.py --check    re-run; exit 1 when the file differs
    CHOUPO_BATCH=/path/to/choupoBatch bin/curate/c535_two_rooms_decision.py

ONE run of the case tutorials/batch/drying/dryer04_two_rooms (two batchDryer
units, dryRoom = room A, humidRoom = room B).  The humidity ratio and k_Y of
each room are READ from the case's flowsheetDict; the target moisture is the
decision's one declared assumption.  The script computes nothing: it copies
the KPIs and the X(t) column of each unit.  --check ignores `engineCommit`
(the commit that ran, which moves with every commit).

Writes gui/src/ui/methods/twoRoomsDecisionRecorded.json.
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
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "twoRoomsDecisionRecorded.json")
CASE_NAME = "batch/drying/dryer04_two_rooms"
CASE = os.path.join(ROOT, "tutorials", "batch", "drying", "dryer04_two_rooms")
BATCH = os.environ.get("CHOUPO_BATCH", os.path.join(ROOT, "choupoBatch"))
if not os.path.exists(BATCH):
    BATCH = "choupoBatch"

TARGET_X = 0.08   # kg/kg dry solid: the declared specification (above both floors)
ROOMS = [("dryRoom", "the dry room"), ("humidRoom", "the humid room")]
KEYS = ("R_constant", "X_equilibrium", "X_critical", "t_critical", "T_wb")


def unit_block(text, name):
    i = text.index("name        %s;" % name)
    j = text.find("name        ", i + 10)
    return text[i:j if j > 0 else len(text)]


def number(block, key):
    m = re.search(r"\b%s\s+(?:\[[^\]]*\]\s*)?([-0-9.eE+]+)" % key, block)
    return float(m.group(1))


def build():
    fs = open(os.path.join(CASE, "system", "flowsheetDict")).read()
    with tempfile.TemporaryDirectory() as tmp:
        dst = os.path.join(tmp, "case")
        shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged", "log.*", "trajectory.csv"))
        env = dict(os.environ, CHOUPO_HOME=ROOT)
        p = subprocess.run([BATCH, "."], cwd=dst, capture_output=True, text=True, env=env)
        if "<<<Choupo:result-begin>>>" not in p.stdout:
            raise RuntimeError("no result: " + (p.stdout + p.stderr)[-400:])
        res = json.loads(p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0])
        if not res.get("converged"):
            raise RuntimeError("not converged")
        lines = [ln for ln in open(os.path.join(dst, "trajectory.csv")).read().splitlines() if ln.strip()]
    head = lines[0].split(",")
    cols = {h: [] for h in head}
    for ln in lines[1:]:
        for h, v in zip(head, ln.split(",")):
            cols[h].append(float(v))
    rooms = []
    for unit, label in ROOMS:
        b = unit_block(fs, unit)
        k = res["kpis"][unit]
        rooms.append({"id": unit, "label": label, "Y": number(b, "Y"), "k_Y": number(b, "k_Y"),
                      "t": cols["t"], "X": cols[unit + ".X_kg_kg"],
                      "kpis": {key: k[key] for key in KEYS if key in k}})
    return {"about": "Recorded engine run for Example 2 of the equilibrium-moisture chapter; written by bin/curate/c535_two_rooms_decision.py; nothing here is computed by the script.",
            "case": CASE_NAME, "engineCommit": res["citation"]["commit"], "target": TARGET_X, "rooms": rooms}


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        try:
            old = json.load(open(OUT))
        except Exception:
            sys.exit(1)
        old.pop("engineCommit", None)
        new.pop("engineCommit", None)
        sys.exit(0 if old == new else 1)
    with open(OUT, "w") as fh:
        json.dump(new, fh, indent=1)
        fh.write("\n")
