#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c666_model_cost -- writes gui/src/ui/methods/modelCost.json.

    bin/curate/c666_model_cost.py            write the module (needs the built engine and valgrind)
    bin/curate/c666_model_cost.py --check    re-measure; fail when a ratio moved more than 10 %

WHY (C666 decision 7).  "Which model is worth its cost" needs a cost, and a wall time
is not one: it moves with the machine's load by factors of ten.  The cost of a model is
the number of INSTRUCTIONS its evaluation executes, which a loaded machine does not change.
Nothing in this file is a time.

WHAT IS MEASURED.  A bubble-point scan (T_bubble and y_eq of ethanol + water at 1 atm,
`propertyScan1D`, composition 0 to 1) run under `valgrind --tool=callgrind` at two sizes.
The cost of one point is (Ir(n_hi) - Ir(n_lo)) / (n_hi - n_lo): the start-up, the catalogue
reads and the report are in both runs and cancel.  Ratios are to NRTL.  The models:
ideal, Wilson, NRTL and UNIFAC on the copy of tutorials/props/compare/compare_vle_etoh_water
(3 and 41 points), COSMO-SAC on tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive
(3 and 7 points: a point costs 10^3 to 10^4 times a UNIFAC point).  The associating PC-SAFT
mixture (flash20_ethanol_water_pcsaft) is NOT measured: one bubble point takes longer than a
minute natively, so under callgrind it takes hours; the file records that, and the
chapter may say "more than a minute per point on a loaded machine" and nothing finer.
If valgrind is absent the generator refuses (it writes nothing and says why): it never
substitutes a wall time.

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  A cost row typed from one loaded session ("UNIFAC
is 2x NRTL") that a quiet session reverses.  `--check` (stage "build") re-measures and
fails when a ratio moves by more than 10 % (instruction counts are reproducible to well under
1 %, so a larger move is a change of the model's code path).
The JSON carries the tool and its version, the sizes, the counts and the ratios: no date,
no machine name, no commit.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/modelCost.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BIN = Path(os.environ.get("CHOUPO_PROPS") or (ROOT / "choupoProps"))   # a worktree without a build: CHOUPO_PROPS=<primary>/choupoProps
VLE = ROOT / "tutorials/props/compare/compare_vle_etoh_water"
COSMO = ROOT / "tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive"
TOLERANCE = 0.10

#  (key, source case, activity-model word or None for the case's own package, n_lo, n_hi)
MODELS = [
    ("ideal", VLE, "ideal", 3, 41),
    ("Wilson", VLE, "Wilson", 3, 41),
    ("NRTL", VLE, "NRTL", 3, 41),
    ("UNIFAC", VLE, "UNIFAC", 3, 41),
    ("COSMOSAC", COSMO, None, 3, 7),
]
NOT_MEASURED = {
    "PCSAFT_associating": "flash20_ethanol_water_pcsaft: one bubble point takes more than a minute "
                          "natively; under callgrind it is hours; no instruction count recorded",
}

OPS = """operations
(
    {
        name        scan;
        type        propertyScan1D;
        vary        { variable x[ethanol];  from 0.0;  to 1.0;  n %d; }
        state       { P 1.01325 bar;  composition { ethanol 0.5;  water 0.5; } }
%s        properties  ( T_bubble  y_eq_ethanol );
        output      { file scan.csv; }
    }
);
"""
THERMO = "        thermo      { equilibrium { liquid { activityModel { model %s; } } } }\n"


def callgrind_ir(case, model, n):
    tmp = Path(tempfile.mkdtemp(prefix="c666_"))
    try:
        dst = tmp / case.name
        shutil.copytree(case, dst, ignore=shutil.ignore_patterns("log.*", "reports", "*.csv"))
        pd = dst / "system/propsDict"
        head = re.split(r"^operations\s*\(", pd.read_text(), maxsplit=1, flags=re.M)[0]
        pd.write_text(head + OPS % (n, THERMO % model if model else ""))
        cmd = ["valgrind", "--tool=callgrind", "--callgrind-out-file=" + str(tmp / "cg.out"), str(BIN)]
        p = subprocess.run(cmd, cwd=dst, env=ENV, capture_output=True, text=True)
        m = re.search(r"Collected\s*:\s*(\d+)", p.stderr)
        if p.returncode != 0 or not m:
            raise SystemExit("%s n=%d under callgrind: exit %d, no 'Collected' line: %s" %
                             (case.name, n, p.returncode, (p.stderr or p.stdout)[-300:]))
        return int(m.group(1))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def measure():
    if not shutil.which("valgrind"):
        raise SystemExit("c666_model_cost: valgrind is not installed; no instruction count can be "
                         "recorded and a wall time is NOT a substitute (C666 decision 7). Nothing written.")
    if not BIN.is_file():
        raise SystemExit("c666_model_cost: %s is not built (make all, or CHOUPO_PROPS=<built choupoProps>)" % BIN)
    ver = subprocess.run(["valgrind", "--version"], capture_output=True, text=True).stdout.strip()
    rows = {}
    for key, case, model, lo, hi in MODELS:
        a, b = callgrind_ir(case, model, lo), callgrind_ir(case, model, hi)
        rows[key] = {"case": str(case.relative_to(ROOT)), "n_lo": lo, "n_hi": hi,
                     "Ir_lo": a, "Ir_hi": b, "Ir_per_point": round((b - a) / (hi - lo))}
    ref = rows["NRTL"]["Ir_per_point"]
    for r in rows.values():
        r["ratio_to_NRTL"] = round(r["Ir_per_point"] / ref, 4)
    return {"_note": "generated by bin/curate/c666_model_cost.py; instruction counts, never seconds",
            "tool": ver, "reference": "NRTL", "models": rows, "notMeasured": NOT_MEASURED}


def main():
    doc = measure()
    if "--check" in sys.argv:
        if not OUT.is_file():
            print("c666_model_cost --check FAILED: %s missing" % OUT.relative_to(ROOT))
            return 1
        old = json.loads(OUT.read_text())
        bad = []
        for k, r in doc["models"].items():
            o = old["models"].get(k)
            if not o:
                bad.append("%s: not in the file" % k)
            elif abs(r["ratio_to_NRTL"] - o["ratio_to_NRTL"]) > TOLERANCE * o["ratio_to_NRTL"]:
                bad.append("%s: ratio to NRTL %.4g now, %.4g recorded (> %d %%)" %
                           (k, r["ratio_to_NRTL"], o["ratio_to_NRTL"], TOLERANCE * 100))
        if set(old["models"]) != set(doc["models"]) or old.get("notMeasured") != doc["notMeasured"]:
            bad.append("the set of models or the not-measured note differs")
        if bad:
            print("c666_model_cost --check FAILED:\n  " + "\n  ".join(bad))
            return 1
        print("c666_model_cost --check OK")
        return 0
    OUT.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
    print("wrote %s" % OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
