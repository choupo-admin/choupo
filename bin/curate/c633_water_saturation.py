#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c633_water_saturation -- writes gui/src/case/waterSaturationCurve.json from NATIVE runs.

    bin/curate/c633_water_saturation.py           run (needs a built choupoProps) and write the table
    bin/curate/c633_water_saturation.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED.  The saturation pressure of water against temperature as the
engine's `steamTables` operation prints it (IAPWS-IF97), on three stretches:
0.1 to 60 degC every 0.1 K (the room temperatures of the chapter
fault-diagnosis, one row per position of its temperature controls), 61 to
373 degC every 1 K and 373.1 to 373.9 degC every 0.1 K (the header and boiler
pressures of the chapter utilities-heat-quality).  Every stretch is one run
of a scratch COPY of `tutorials/props/steam/steam05_rigid_tank_isochore`
with the three scalars of its `dome` operation (from, to, n) changed; the
tracked case is not touched.  Nothing is computed here: each row is the
engine's (T in K, psat in MPa) pair as its CSV prints it.

The defect it removes (C633 criterion 6, items A2 and A4): the two chapters
evaluated a Wagner equation typed in TypeScript for a quantity the engine
publishes.

The binary: ./choupoProps of this tree when built, else $CHOUPO_BIN/choupoProps
(the primary checkout).  The catalogue is this tree's (CHOUPO_HOME).
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/props/steam/steam05_rigid_tank_isochore"
OUT = ROOT / "gui/src/case/waterSaturationCurve.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

# (name, from degC, to degC, number of points)
STRETCHES = [("room", "0.1", "60", 600), ("steam", "61", "373", 313), ("nearCritical", "373.1", "373.9", 9)]
DOME = ("from 100 degC;", "to   373.9 degC;", "n    111;")


def binary():
    for c in (ROOT / "choupoProps", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoProps"):
        if c.exists():
            return c
    sys.exit("no choupoProps: build this tree or set CHOUPO_BIN")


def stretch(t_from, t_to, n):
    tmp = Path(tempfile.mkdtemp(prefix="c633_"))
    dst = tmp / CASE.name
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("postProcessing", "*.csv"))
    f = dst / "system/propsDict"
    s = f.read_text()
    for old, new in zip(DOME, (f"from {t_from} degC;", f"to   {t_to} degC;", f"n    {n};")):
        if s.count(old) != 1:
            sys.exit(f"the dome operation of {CASE.name} changed ({old!r}): update this recorder")
        s = s.replace(old, new)
    f.write_text(s)
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"run of {CASE.name} failed (rc {p.returncode}): {(p.stdout + p.stderr)[-300:]}")
    rows = []
    for ln in (dst / "postProcessing/dome/saturation.csv").read_text().splitlines():
        c = ln.split(",")
        if c[0] == "psat":
            rows.append([float(c[1]), float(c[2])])
    shutil.rmtree(tmp, ignore_errors=True)
    if len(rows) != n:
        sys.exit(f"{len(rows)} psat rows where {n} were asked")
    return rows


def build():
    rows = []
    for _, a, b, n in STRETCHES:
        rows += stretch(a, b, n)
    if any(rows[i][0] >= rows[i + 1][0] or rows[i][1] >= rows[i + 1][1] for i in range(len(rows) - 1)):
        sys.exit("the recorded rows are not increasing in T and psat")
    data = {"_comment": "RECORDED native runs by bin/curate/c633_water_saturation.py; --check re-runs. Do not edit.",
            "case": "props/steam/steam05_rigid_tank_isochore",
            "operation": "dome (steamTables saturation, IAPWS-IF97), its from/to/n changed on a scratch copy",
            "stretches": [{"name": s, "from_degC": float(a), "to_degC": float(b), "n": n} for s, a, b, n in STRETCHES],
            "columns": ["T_K", "psat_MPa"],
            "rows": rows}
    return re.sub(r"\[\n\s+([-\d.e]+),\n\s+([-\d.e]+)\n\s+\]", r"[\1, \2]", json.dumps(data, indent=1)) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        print("c633_water_saturation: " + ("OK" if ok else f"{OUT.relative_to(ROOT)} differs from a fresh run"))
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print(f"wrote {OUT.relative_to(ROOT)}")
