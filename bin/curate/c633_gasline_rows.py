#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c633_gasline_rows -- writes gui/src/ui/methods/gasLineRecorded.json from native runs.

    bin/curate/c633_gasline_rows.py           run (needs a built choupoSolve) and write the table
    bin/curate/c633_gasline_rows.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (C633 criterion 6, item A5).  The engine's outlet pressure and
choking length of the isothermal gas line `hydraulics/pipe09_isothermal_gas_line`
at flows other than the case's own (multiples of 45 kmol/h) and at lengths that
are fractions of the engine's own L_max at that flow.  Scratch COPIES of the
case with the flow and the length edited as text; the tracked case is not
touched.  Nothing is computed here: each row is `P_out`, `L_max`, `P_in`,
`P_out_meanDensity` and the Reynolds number the engine printed.  The page's
P(x) off the defaults is HELD to these rows by tests/gasLine.test.ts.

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/hydraulics/pipe09_isothermal_gas_line"
OUT = ROOT / "gui/src/ui/methods/gasLineRecorded.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
FLOWS = [20, 45, 80, 120]            # kmol/h
SHARES = [0.1, 0.25, 0.5, 0.75, 0.9]  # of the engine's L_max at that flow


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def matching(s):
    start = s.index("{")
    depth = 0
    for i in range(start, len(s)):
        depth += (s[i] == "{") - (s[i] == "}")
        if depth == 0:
            return i + 1
    sys.exit("unbalanced JSON in the run output")


def run(flow, length):
    tmp = Path(tempfile.mkdtemp(prefix="c633g_"))
    dst = tmp / CASE.name
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md"))
    f = dst / "0/feed"
    s = f.read_text()
    if s.count("N2    45 kmol/h;") != 1:
        sys.exit("the feed of pipe09 changed: update this recorder")
    f.write_text(s.replace("N2    45 kmol/h;", "N2    %s kmol/h;" % flow))
    g = dst / "system/flowsheetDict"
    t = g.read_text()
    if t.count("L          300.0   m;") != 1:
        sys.exit("the length line of pipe09 changed: update this recorder")
    g.write_text(t.replace("L          300.0   m;", "L          %.9g   m;" % length))
    for sub in (["--init0"], []):
        p = subprocess.run([str(binary())] + sub, cwd=dst, env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            sys.exit("run of a copy of pipe09 (flow %s, L %s) failed (rc %d): %s" % (flow, length, p.returncode, (p.stdout + p.stderr)[-300:]))
    k0 = p.stdout.index('"kpis": {')
    kb = p.stdout[k0:]
    kp = json.loads("{" + kb[:matching(kb)] + "}")["kpis"]["P1"]
    shutil.rmtree(tmp, ignore_errors=True)
    return kp


def build():
    rows = []
    for flow in FLOWS:
        lmax = run(flow, 1.0)["L_max"]
        for sh in SHARES:
            L = float("%.6g" % (sh * lmax))
            k = run(flow, L)
            rows.append({"flow_kmolh": flow, "share_of_Lmax": sh, "L_m": L, "L_max_m": k["L_max"],
                         "P_in": k["P_in"], "P_out": k["P_out"], "P_out_meanDensity": k["P_out_meanDensity"]})
    data = {"_comment": "RECORDED native runs by bin/curate/c633_gasline_rows.py; --check re-runs. Do not edit.",
            "case": "steady/hydraulics/pipe09_isothermal_gas_line",
            "what": "the engine's outlet pressure at four flows and five lengths per flow (fractions of the engine's own L_max "
                    "at that flow); scratch copies with the feed and the length edited as text",
            "rows": rows}
    return json.dumps(data, indent=1) + "\n"


def main(argv):
    text = build()
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c633_gasline_rows: %s is stale; run bin/curate/c633_gasline_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
