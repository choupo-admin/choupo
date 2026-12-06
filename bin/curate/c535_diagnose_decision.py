#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_diagnose_decision -- record the engine runs behind the DECISION of the
EduTool `why-did-it-not-dry` (gui/src/ui/methods/whyDidItNotDryDecision.ts).

    bin/curate/c535_diagnose_decision.py
    CHOUPO_SOLVE=/path/to/choupoSolve bin/curate/c535_diagnose_decision.py

THE QUESTION.  The co-current dryer of steady/drying/convDryer01_sugar_curve
leaves the sugar at X = 0.0236 kg/kg and the specification is 0.008.  Four
remedies are put to the student: double the air, double the contact area, dry
the intake air, or flow counter-current.  Each is one run of the SAME case
with ONE input moved (the case already holds its counter-current dryer, so
that option is the case as it is):

    double the air      every species of 0/hotAir x 2 (composition, T fixed)
    double the area     the first `area` of system/flowsheetDict (co) 300 -> 600 m2
    dry the intake      the water of 0/hotAir x 0.25 (the carrier unchanged)
    counter-current     the case's own `counter` unit, no change

Nothing in the JSON is computed here: every number is a KPI of a run, copied
as printed (X_final, X_equilibrium_inlet_air, Y_air_in, Y_air_out, T_air_out).
The inputs that were moved are named in each option.  Writes
gui/src/ui/methods/whyDidItNotDryDecisionRecorded.json with the engine commit.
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
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "whyDidItNotDryDecisionRecorded.json")
CASE_REL = "tutorials/steady/drying/convDryer01_sugar_curve"
CASE = os.path.join(ROOT, CASE_REL)
SOLVE = os.environ.get("CHOUPO_SOLVE", os.path.join(ROOT, "choupoSolve"))
if not os.path.exists(SOLVE):
    SOLVE = "choupoSolve"   # on PATH (source etc/bashrc)
SPEC = 0.008         # the declared specification, kg/kg dry solid
AIR_FILE = "0/hotAir"
SPECIES = ["water", "N2", "O2", "Ar"]
KPIS = ["X_final", "X_equilibrium_inlet_air", "Y_air_in", "Y_air_out", "T_air_out"]

# id, label, unit read, what moves
OPTIONS = [
    ("asIs", "Do nothing: the co-current dryer as it is", "co", "nothing"),
    ("air", "Double the air", "co", "every flow of hotAir x 2"),
    ("area", "Double the contact area", "co", "area of the co-current dryer 300 -> 600 m2"),
    ("dry", "Dry the intake air to a quarter of its water", "co", "the water of hotAir x 0.25"),
    ("counter", "Flow counter-current, same area and air", "counter", "the case's own counter-current dryer"),
]


def scale_species(path, factor, only=None):
    t = open(path).read()
    for sp in SPECIES:
        if only and sp != only:
            continue
        t, n = re.subn(r"(^\s*%s\s+)([-0-9.eE+]+)(\s+kmol/h)" % re.escape(sp),
                       lambda m: "%s%.9g%s" % (m.group(1), float(m.group(2)) * factor, m.group(3)),
                       t, count=1, flags=re.M)
        if n != 1:
            raise RuntimeError("species %s not found in %s" % (sp, path))
    open(path, "w").write(t)


def double_first_area(path):
    t = open(path).read()
    t2, n = re.subn(r"(area\s+)300(\s+m2)", r"\g<1>600\2", t, count=1)
    if n != 1:
        raise RuntimeError("first area 300 m2 not found")
    open(path, "w").write(t2)


def run(opt, tmp):
    oid = opt[0]
    dst = os.path.join(tmp, oid)
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged"))
    if oid == "air":
        scale_species(os.path.join(dst, AIR_FILE), 2.0)
    elif oid == "area":
        double_first_area(os.path.join(dst, "system", "flowsheetDict"))
    elif oid == "dry":
        scale_species(os.path.join(dst, AIR_FILE), 0.25, only="water")
    env = dict(os.environ, CHOUPO_HOME=ROOT)
    p = subprocess.run([SOLVE, dst], capture_output=True, text=True, env=env)
    if "<<<Choupo:result-begin>>>" not in p.stdout:
        raise RuntimeError("%s: no result: %s" % (oid, (p.stdout + p.stderr)[-400:]))
    res = json.loads(p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0])
    if not res.get("converged"):
        raise RuntimeError("%s: not converged" % oid)
    k = res["kpis"][opt[2]]
    return {"id": oid, "label": opt[1], "unit": opt[2], "moved": opt[3],
            "kpis": {n: k[n] for n in KPIS}}, res["citation"]["commit"]


def main():
    rows, commit = [], None
    with tempfile.TemporaryDirectory() as tmp:
        for o in OPTIONS:
            r, commit = run(o, tmp)
            rows.append(r)
            print(r, flush=True)
    out = {"about": "Recorded engine runs for the why-did-it-not-dry decision; written by bin/curate/c535_diagnose_decision.py; every number is a KPI copied as the engine printed it.",
           "engineCommit": commit, "case": CASE_REL, "specification": SPEC, "options": rows}
    with open(OUT, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")


if __name__ == "__main__":
    sys.exit(main())
