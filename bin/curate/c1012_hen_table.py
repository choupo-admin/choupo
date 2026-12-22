#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_hen_table -- writes gui/src/case/henNetworkTable.json (BACKLOG C1012, slice S5).

    bin/curate/c1012_hen_table.py           read the goldens, write the file
    bin/curate/c1012_hen_table.py --check   read them again and fail when the file on disk differs

The chapter `heat-exchanger-network` reads the two network cases hen01_four_stream_mer and
hen02_cross_pinch.  Every number of the table is a ROW OF THE CASE'S `expected` (the golden master
written by `bin/runTests --record`): the duty, the four terminal temperatures and the area of each
exchanger the design specification solved, the duty and terminal temperatures of each utility unit,
and the pinch pass's own KPIs (targets, pinch temperatures, current duties).  The topology (which
stream enters and leaves each unit) is read from the case's flowsheetDict.  Nothing is computed
here and no engine is run: a golden is what a run PRINTED, and the page arithmetic (counts, the
CP rule, the crossing heat) is done in gui/src/ui/methods/henNetworkFacts.ts.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui" / "src" / "case" / "henNetworkTable.json"
HEAT = ROOT / "tutorials" / "steady" / "heat"
CASES = ["hen01_four_stream_mer", "hen02_cross_pinch"]
PINCH_KEYS = ["Q_H_min_kW", "Q_C_min_kW", "T_pinch_K", "T_pinch_hot_K", "T_pinch_cold_K",
              "Q_heat_current_kW", "Q_cool_current_kW"]
HX_KEYS = ["Q_kW", "area", "U", "T_hot_in", "T_hot_out", "T_cold_in", "T_cold_out", "dT_min_segments"]
UT_KEYS = ["Q_kW", "T_in", "T_out", "F"]


def goldens(case):
    rows = {}
    for line in (HEAT / case / "expected").read_text().splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        f = line.split()
        if len(f) >= 4 and f[0] == "kpi":
            rows.setdefault(f[1], {})[f[2]] = float(f[3])
    return rows


def topology(case):
    text = (HEAT / case / "system" / "flowsheetDict").read_text()
    body = text[text.index("units\n("):]
    out = []
    for blk in re.findall(r"\{\n(.*?)\n    \}", body, re.S):
        name = re.search(r"name\s+(\w+);", blk).group(1)
        typ = re.search(r"type\s+(\w+);", blk).group(1)
        ins = re.search(r"inputs\s+\(\s*([^)]*)\)", blk) or re.search(r"\bin\s+(\w+);", blk)
        outs = re.search(r"outputs\s+\(\s*([^)]*)\)", blk)
        out.append({"name": name, "type": typ, "in": ins.group(1).split(),
                    "out": outs.group(1).split()})
    return out


def build():
    cases = {}
    for case in CASES:
        g = goldens(case)
        pinch = {k: g["pinch"][k] for k in PINCH_KEYS}
        exch, util = [], []
        for u in topology(case):
            if u["type"] == "heatExchanger":
                exch.append({**u, **{k: g[u["name"]][k] for k in HX_KEYS}})
            elif u["type"] == "heater":
                util.append({**u, **{k: g[u["name"]][k] for k in UT_KEYS}})
        cases[case] = {"pinch": pinch, "exchangers": exch, "utilities": util,
                       "energyClosure": "HOLDS"}
    return {
        "generator": "bin/curate/c1012_hen_table.py",
        "origin": "ENGINE goldens (`expected` of each case, written by bin/runTests --record); no engine is run here",
        "dTmin_K": 20.0,
        "cases": cases,
    }


def main():
    text = json.dumps(build(), indent=2, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c1012_hen_table: gui/src/case/henNetworkTable.json is stale; run bin/curate/c1012_hen_table.py")
            return 1
        print("c1012_hen_table: ok")
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
