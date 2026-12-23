#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1034_freeze_drying_rows -- writes gui/src/ui/methods/freezeDryingTable.json from one native run.

The chapter `freeze-drying` (BACKLOG C1034) reads the vapour pressure of ice
from the sublimation line of props/scan/phase01_water_full (operation
purePhaseDiagram, file phase.csv).  Beside each point stands the ice law that
the record of water carries (Murphy & Koop 2005, eq. 7, coefficients read from
data/standards/components/water.dat): the distance between the two is the margin
the page states.  The molar volume of ice and the molar mass come from the same
record.

  python3 bin/curate/c1034_freeze_drying_rows.py            write the table
  python3 bin/curate/c1034_freeze_drying_rows.py --check    refuse a stale table

Binaries: this tree's choupoProps if built, else those of CHOUPO_BIN (default:
the primary checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = "props/scan/phase01_water_full"
RECORD = "data/standards/components/water.dat"
OUT = ROOT / "gui/src/ui/methods/freezeDryingTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def record():
    """Molar mass (kg/kmol), molar volume of ice (m3/mol) and the four coefficients of ln(p_ice/Pa)."""
    t = (ROOT / RECORD).read_text()

    def one(pattern):
        m = re.findall(pattern, t, flags=re.M)
        if len(m) != 1:
            sys.exit("%s: %r found %d times: update this recorder" % (RECORD, pattern, len(m)))
        return m[0]
    return {"MW": float(one(r"^\s*MW\s+([0-9.]+);")),
            "molarVolumeIce": float(one(r"molarVolume \{ model constant; value ([0-9.e+-]+); \}")),
            "iceLaw": [float(x) for x in one(r"^\s*ice\s+\(([^)]+)\);").split()]}


def sublimation():
    """(T in K, P in Pa) of the rows of phase.csv tagged sublimation; the last is the triple point."""
    src = ROOT / "tutorials" / CASE
    tmp = Path(tempfile.mkdtemp(prefix="c1034_"))
    dst = tmp / src.name
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("reports", "postProcessing", "phase.csv"))
    p = subprocess.run([str(binary("choupoProps"))], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("run of a copy of %s failed (rc %d): %s" % (CASE, p.returncode, (p.stdout + p.stderr)[-400:]))
    lines = [l.split(",") for l in (dst / "phase.csv").read_text().split()]
    shutil.rmtree(tmp, ignore_errors=True)
    if lines[0] != ["T", "P", "curve"]:
        sys.exit("phase.csv has the header %s: update this recorder" % lines[0])
    return [(float(l[0]), float(l[1])) for l in lines[1:] if l[2] == "sublimation"]


def build():
    r = record()
    a, b, c, d = r["iceLaw"]
    return {"_comment": "RECORDED native run by bin/curate/c1034_freeze_drying_rows.py; --check re-runs. Do not edit.",
            "case": CASE, "record": RECORD, "MW": r["MW"], "molarVolumeIce": r["molarVolumeIce"],
            "ice": [{"T": T, "P": P, "P_law": float("%.8e" % math.exp(a + b / T + c * math.log(T) + d * T))} for T, P in sublimation()]}


def main(argv):
    text = json.dumps(build(), indent=1) + "\n"
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1034_freeze_drying_rows: %s is stale; run bin/curate/c1034_freeze_drying_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
