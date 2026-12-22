#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c633_exchanger_rows -- writes gui/src/ui/methods/exchangerRatingRecorded.json from native runs.

    bin/curate/c633_exchanger_rows.py           run (needs a built choupoSolve) and write the table
    bin/curate/c633_exchanger_rows.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (C633 criterion 6, item A3).  The engine RATES a declared area: the witness
`heat/heatExchanger01_water_water` (liquid water on both sides, 100 kmol/h at 360 K against
120 kmol/h at 300 K, U = 500 W/(m2 K), counter-current) is run again with only the declared
`area` of its `hx` unit edited, at eight areas.  Each row is what the engine printed for the
unit: duty, the two outlet temperatures, the log-mean difference, NTU, effectiveness and the
smallest temperature difference found along the exchanger (`dT_min_segments`).  Nothing is
computed here.  The example of the chapter `utilities-heat-quality` that used to DESIGN an
area for a chosen minimum difference at constant heat-capacity flows reads these rows instead.
Scratch COPIES of the case; the tracked tree is not touched.

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve.
"""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/heat/heatExchanger01_water_water"
OUT = ROOT / "gui/src/ui/methods/exchangerRatingRecorded.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
AREAS = [2, 5, 10, 20, 50, 100, 200, 500]   # m2
KEYS = ("area", "U", "Q_kW", "T_hot_in", "T_hot_out", "T_cold_in", "T_cold_out", "LMTD", "NTU", "effectiveness",
        "dT_min_segments", "C_hot", "C_cold")


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def run(area):
    tmp = Path(tempfile.mkdtemp(prefix="c633x_"))
    dst = tmp / CASE.name
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md"))
    g = dst / "system/flowsheetDict"
    t = g.read_text()
    if t.count("area     10.0 m2;") != 1:
        sys.exit("the area line of heatExchanger01 changed: update this recorder")
    g.write_text(t.replace("area     10.0 m2;", "area     %s m2;" % area))
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    shutil.rmtree(tmp, ignore_errors=True)
    if p.returncode != 0:
        sys.exit("run of a copy of heatExchanger01 (area %s) failed (rc %d): %s" % (area, p.returncode, (p.stdout + p.stderr)[-300:]))
    out = p.stdout
    a = out.index("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    d = json.loads(out[a:out.index("<<<Choupo:result-end>>>")], strict=False)
    k = d["kpis"]["hx"]
    return {key: k[key] for key in KEYS}


def build():
    data = {"_comment": "RECORDED native runs by bin/curate/c633_exchanger_rows.py; --check re-runs. Do not edit.",
            "case": "steady/heat/heatExchanger01_water_water",
            "what": "the engine's rating of the witness exchanger at eight declared areas; scratch copies with only the area of unit hx edited",
            "rows": [run(a) for a in AREAS]}
    return json.dumps(data, indent=1) + "\n"


def main(argv):
    text = build()
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c633_exchanger_rows: %s is stale; run bin/curate/c633_exchanger_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
