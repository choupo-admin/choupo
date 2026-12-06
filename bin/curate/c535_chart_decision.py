#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_chart_decision -- record the engine runs behind the DECISION of the
Chart chapter of Drying (C535 S6; gui/src/ui/methods/PsychroTool.tsx, the
"Decide" check; docs/design/c535-drying-pilot.md section 5.3).

    bin/curate/c535_chart_decision.py
    CHOUPO_PROPS=/path/to/choupoProps bin/curate/c535_chart_decision.py

THE SITUATION.  A dryer's heater takes its intake from one of two days and
heats it to the SAME dry bulb, adding no water.  Two intake days are declared
(assumptions): a hot, muggy one and a cool, misty one.  The case
props/heat/psychro02_air_water (air + water, 101.325 kPa) is copied to a
scratch directory and its `state` (T, RH) rewritten; choupoProps reads the
state's diagnostics (humidity ratio, dew point, wet bulb).  Per day the script
records (1) the intake state, from the declared dry bulb and RH, and (2) the
heated state.  The heated state is entered by its dry bulb and the RH that
makes the engine's own Y equal the intake's: the RH is found by a fixed-point
iteration on the ENGINE's Y (RH <- RH Y_intake / Y), an INPUT search only;
the Y, the wet bulb, the dew point and the RH recorded are the engine's.
Nothing in the JSON is computed here beyond that input.

Writes gui/src/ui/methods/chartDecisionRecorded.json, with the engine commit.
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
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "chartDecisionRecorded.json")
CASE_NAME = "props/heat/psychro02_air_water"
CASE = os.path.join(ROOT, "tutorials", "props", "heat", "psychro02_air_water")
PROPS = os.environ.get("CHOUPO_PROPS", os.path.join(ROOT, "choupoProps"))
if not os.path.exists(PROPS):
    PROPS = "choupoProps"

# The decision's declared assumptions (the page reads them back from the JSON).
DAYS = [
    {"id": "A", "label": "the hot muggy day", "T_C": 35.0, "RH_pct": 60.0},
    {"id": "B", "label": "the cool misty day", "T_C": 10.0, "RH_pct": 80.0},
]
DRYER_T_C = 80.0


def run_state(tmp, T_C, RH_pct):
    dst = os.path.join(tmp, "c")
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged", "log.*"))
    pd = os.path.join(dst, "system", "propsDict")
    t = open(pd).read()
    t2, n = re.subn(r"state\s*\{\s*T\s+[-0-9.eE+]+;\s*RH\s+[-0-9.eE+]+;\s*\}",
                    "state            { T %r; RH %r; }" % (float(T_C), float(RH_pct)), t, count=1)
    if n != 1:
        raise RuntimeError("state block not found")
    open(pd, "w").write(t2)
    env = dict(os.environ, CHOUPO_HOME=ROOT)
    p = subprocess.run([PROPS, "."], cwd=dst, capture_output=True, text=True, env=env)
    if "<<<Choupo:result-begin>>>" not in p.stdout:
        raise RuntimeError("no result: " + (p.stdout + p.stderr)[-300:])
    res = json.loads(p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0])
    d = res["operationResults"][0]["diagnostics"]
    return {"T_C": d["state_T_C"], "RH_pct": d["state_RH_pct"], "Y": d["state_Y"],
            "dewPoint_C": d["state_dewPoint_C"], "wetBulb_C": d["state_wetBulb_C"]}, res["citation"]["commit"]


def main():
    days, commit = [], None
    with tempfile.TemporaryDirectory() as tmp:
        for day in DAYS:
            intake, commit = run_state(tmp, day["T_C"], day["RH_pct"])
            rh = day["RH_pct"] * 0.1                      # a starting guess for the search only
            for _ in range(12):
                heated, commit = run_state(tmp, DRYER_T_C, rh)
                if abs(heated["Y"] - intake["Y"]) < 1e-9 * intake["Y"]:
                    break
                rh = rh * intake["Y"] / heated["Y"]
            days.append({"id": day["id"], "label": day["label"], "intake": intake, "heated": heated})
            print(days[-1], flush=True)
    out = {"about": "Recorded engine runs for the decision of the Chart chapter; written by bin/curate/c535_chart_decision.py; the only input found by the script is the relative humidity that holds the humidity ratio constant on heating.",
           "case": CASE_NAME, "engineCommit": commit, "dryerT_C": DRYER_T_C, "days": days}
    with open(OUT, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")


if __name__ == "__main__":
    sys.exit(main())
