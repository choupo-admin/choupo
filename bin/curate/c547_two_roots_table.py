#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c547_two_roots_table -- record the engine runs behind the EduTool chapter
"Why does a fluid have two roots?" (gui/src/ui/methods/TwoRootsTool.tsx).

    bin/curate/c547_two_roots_table.py               # six isotherms, seconds
    CHOUPO_PROPS=/path/to/choupoProps bin/curate/c547_two_roots_table.py

WHAT IT RECORDS.  For pure propane on Peng-Robinson under a `phiPhi` package
(one equation of state prices both phases), one `propertyScan1D` in pressure
per isotherm, 1 to 60 bar in steps of 0.5 bar:

  Z, v_molar     the compressibility factor and molar volume the engine
                 returns under the VAPOUR label (`thermo.eos().Z`,
                 PropertyEvaluator.cpp), the metastable vapour and the
                 spinodal pseudo-root included
  P_bubble       the bubble pressure of the pure fluid: the equation of
                 state's own saturation pressure (equal fugacities of its two
                 roots); nan above the critical temperature
  Psat_propane   the component record's vapour-pressure correlation (its
                 model word and fitted window `Trange` are copied beside it)
  engineCommit   the commit the engine's own banner prints (one for all six
                 runs, or the script stops), and `case`, the name of the
                 scratch case, so the page's recorded mark names its run
  advisories     every "[eos] ... PSEUDO-ROOT" line of the run's log, verbatim, in
                 the order printed (the engine announces each label once per
                 run: the vapour label from the scan of Z, and at some
                 temperatures the liquid label, which this case asks for only
                 through the bubble-pressure search)

Nothing in the output is computed by this script: it writes the scratch case,
runs `choupoProps`, and copies the CSV the engine wrote and one line of its
log.  The critical constants are copied from the component record so that the
page's own algebra (gui/src/case/twoRoots.ts) uses the numbers the engine
read.  A scan with a refused property exits 1 by the engine's contract (the
supercritical isotherm has no bubble pressure); the script accepts the exit
when the CSV was written and records the absent value as null.

Output: gui/src/case/twoRootsRecorded.json (held by gui/tests/twoRoots.test.ts).
"""
import csv
import json
import math
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "case", "twoRootsRecorded.json")
PROPS = os.environ.get("CHOUPO_PROPS", os.path.join(ROOT, "build", "linux64Gcc", "choupoProps"))

FLUID = "propane"
RECORD = os.path.join("data", "standards", "components", FLUID + ".dat")
TEMPERATURES = [280, 300, 320, 340, 360, 380]
P_FROM_BAR, P_TO_BAR, N_POINTS = 1, 60, 119

#  The name the page prints for the recorded run: a scratch case this script
#  writes (no tutorial holds it), one per isotherm.
CASE_NAME = ("scratch propertyScan1D in P, pure propane, formulation phiPhi, model PengRobinson "
             "(bin/curate/c547_two_roots_table.py)")

CONTROL = """application   choupoProps;
description   "C547 scratch: the vapour-label Z of pure propane on Peng-Robinson along one isotherm";
verbosity     3;
"""

THERMO = """recordType    thermophysicalPropertySystem;
schemaVersion 1;

components    ( %s );

equilibrium
{
    formulation phiPhi;
    equationOfState { model PengRobinson; }
}
""" % FLUID

PROPS_DICT = """operations
(
    {
        name        isotherm;
        type        propertyScan1D;
        vary  { variable P;  from %d bar;  to %d bar;  n %d; }
        state { T %d K; composition { %s 1.0; } }
        properties  ( Z  v_molar  P_bubble  Psat_%s );
        output      { file isotherm.csv; }
    }
);
"""


def record_scalar(text, key):
    m = re.search(r"^%s\s+([-+0-9.eE]+)\s*;" % key, text, re.M)
    if not m:
        raise RuntimeError("no top-level '%s' in %s" % (key, RECORD))
    return float(m.group(1))


def num(s):
    v = float(s)
    return None if math.isnan(v) else v


def run_isotherm(T, tmp):
    case = os.path.join(tmp, "T%d" % T)
    os.makedirs(os.path.join(case, "system"))
    os.makedirs(os.path.join(case, "constant"))
    with open(os.path.join(case, "system", "controlDict"), "w") as fh:
        fh.write(CONTROL)
    with open(os.path.join(case, "constant", "thermoPhysPropDict"), "w") as fh:
        fh.write(THERMO)
    with open(os.path.join(case, "system", "propsDict"), "w") as fh:
        fh.write(PROPS_DICT % (P_FROM_BAR, P_TO_BAR, N_POINTS, T, FLUID, FLUID))
    run = subprocess.run([PROPS, "."], cwd=case, capture_output=True, text=True)
    path = os.path.join(case, "isotherm.csv")
    if not os.path.isfile(path):
        raise RuntimeError("choupoProps wrote no CSV at %d K (exit %d):\n%s"
                           % (T, run.returncode, run.stdout[-2000:]))
    with open(path) as fh:
        rows = list(csv.DictReader(fh))
    if len(rows) != N_POINTS:
        raise RuntimeError("%d rows at %d K, asked %d" % (len(rows), T, N_POINTS))
    advisories = [line.strip() for line in run.stdout.splitlines()
                  if line.startswith("[eos]") and "PSEUDO-ROOT" in line]
    stamp = re.search(r"\(commit ([0-9a-f]+)\)", run.stdout)
    if not stamp:
        raise RuntimeError("the engine's banner carries no commit at %d K" % T)
    bubbles = {r["P_bubble"] for r in rows}
    if len(bubbles) != 1:
        raise RuntimeError("P_bubble of a pure fluid moved along the isotherm at %d K" % T)
    psats = {r["Psat_" + FLUID] for r in rows}
    if len(psats) != 1:
        raise RuntimeError("Psat moved along the isotherm at %d K" % T)
    print("  %d K: exit %d, P_bubble %s Pa, Psat %s Pa, %d advisory line(s)"
          % (T, run.returncode, rows[0]["P_bubble"], rows[0]["Psat_" + FLUID],
             len(advisories)), flush=True)
    return {
        "engineCommit": stamp.group(1),
        "T_K": T,
        "P_bubble_Pa": num(rows[0]["P_bubble"]),
        "Psat_corr_Pa": num(rows[0]["Psat_" + FLUID]),
        "advisories": advisories,
        "points": [{"P_Pa": float(r["P"]), "Z": float(r["Z"]), "v_m3mol": float(r["v_molar"])}
                   for r in rows],
    }


def main():
    if not os.path.isfile(PROPS):
        sys.exit("no choupoProps at %s (make all, or set CHOUPO_PROPS)" % PROPS)
    with open(os.path.join(ROOT, RECORD)) as fh:
        text = fh.read()
    fluid = {"name": FLUID, "Tc_K": record_scalar(text, "Tc"),
             "Pc_Pa": record_scalar(text, "Pc") * 1.0e5,   # the record carries bar
             "omega": record_scalar(text, "omega"), "source": RECORD}
    #  The record's vapour-pressure correlation and the window it was fitted on.
    vp = re.search(r"^vaporPressure\s*\{(.*?)^\}", text, re.M | re.S).group(1)
    fluid["PsatModel"] = re.search(r"model\s+(\w+)\s*;", vp).group(1)
    lo, hi = re.search(r"Trange\s*\(\s*([-0-9.eE+]+)\s+([-0-9.eE+]+)\s*\)", vp).groups()
    fluid["PsatRange_K"] = [float(lo), float(hi)]
    with tempfile.TemporaryDirectory(prefix="c547_") as tmp:
        isotherms = [run_isotherm(T, tmp) for T in TEMPERATURES]
    commits = {iso.pop("engineCommit") for iso in isotherms}
    if len(commits) != 1:
        raise RuntimeError("the isotherms were run by more than one engine: %s" % sorted(commits))
    out = {
        "_comment": "RECORDED engine run: written by bin/curate/c547_two_roots_table.py "
                    "(choupoProps, propertyScan1D per isotherm). Do not edit by hand.",
        "case": CASE_NAME, "engineCommit": commits.pop(),
        "eos": "Peng-Robinson", "fluid": fluid, "isotherms": isotherms,
    }
    with open(OUT, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")
    print("wrote", os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    main()
