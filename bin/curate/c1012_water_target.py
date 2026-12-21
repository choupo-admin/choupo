#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_water_target -- writes gui/src/case/waterTarget.json (BACKLOG C1012, slice S6).

    bin/curate/c1012_water_target.py           compute, write the file
    bin/curate/c1012_water_target.py --check   compute again and fail when the file on disk differs

ARITHMETIC OF THE TARGET, NOT AN ENGINE RUN.  The engine prints no water target.  The table of the
chapter `water-network` (concentration intervals, cumulative load, fresh water needed at each
boundary) is mathematics on the numbers the case DECLARES, under the six conditions of
docs/architecture/settled-contracts.md ("RELAXATION ARITHMETIC"): the contaminant loads are read from
the case's named load streams (0/LA, 0/LB, 0/LC, kmol/h), the outlet limits and the inlet limit of B
from the constraints of system/outerDict (mole fractions), the inlet limits of A (fresh water, 0) and
of C (the outlet of A, whose limit the case holds) from the topology of system/flowsheetDict; no
molar mass, no property.  Everything is in kmol/h and mole parts per million (ppm, x * 1e6), exact
rational numbers.

Fixed contaminant load: operation j moves a load m_j between an inlet limit Cin_j and an outlet limit
Cout_j, so its limiting water flow is m_j / (Cout_j - Cin_j), and the load is spread uniformly over
[Cin_j, Cout_j] (the limiting composite curve of Wang and Smith, 1994).  With fresh water at 0 ppm the
minimum fresh flow is the largest ratio M(C) / C over the interval boundaries C, M the cumulative load
below C (a supply line from the origin that stays on or above the composite).

The engine rows beside it (the golden fresh flows of optim20_water_network_reuse) are read, and the
relation is recorded: the engine's mole fraction is m / (F + m), the target's m / F, so the engine's
fresh flow is below the target by the load's share of the stream (page arithmetic, asserted in
gui/tests/waterNetwork.test.ts, with the grid route that recomputes the target a second way).
"""
import json
import re
import sys
from fractions import Fraction as Fr
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/case/waterTarget.json"
CASE = ROOT / "tutorials/steady/optimisation/optim20_water_network_reuse"
PPM = Fr(10) ** 6


def fr(s):
    return Fr(str(s))


def stream_flow(name, comp):
    t = (CASE / "0" / name).read_text()
    m = re.search(r"\b" + comp + r"\s+([0-9.eE+-]+)\s*kmol/h", t)
    return fr(m.group(1)) if m else Fr(0)


def limits():
    t = (CASE / "system/outerDict").read_text()
    out = {}
    for m in re.finditer(r"kpi\s+(\w+)\.x_phenol;\s*atMost\s+([0-9.eE+-]+);", t):
        out[m.group(1)] = fr(m.group(2)) * PPM
    return out


def compute():
    lim = limits()
    assert set(lim) == {"oA", "iB", "oB", "oC"}, lim
    # the inlet of A is fresh water (0 ppm); the inlet of C is a branch of the outlet of A (same limit)
    ops = [
        ("A", Fr(0), lim["oA"], stream_flow("LA", "phenol")),
        ("B", lim["iB"], lim["oB"], stream_flow("LB", "phenol")),
        ("C", lim["oA"], lim["oC"], stream_flow("LC", "phenol")),
    ]
    bps = sorted({c for _, a, b, _ in ops for c in (a, b)})
    intervals, cum = [], Fr(0)
    for lo, hi in zip(bps, bps[1:]):
        per = []
        for n, a, b, m in ops:
            ov = max(Fr(0), min(hi, b) - max(lo, a))
            per.append(m * ov / (b - a))
        tot = sum(per)
        cum += tot
        intervals.append({"loPpm": float(lo), "hiPpm": float(hi), "loadByOp": [float(x) for x in per],
                          "load": float(tot), "cumulative": float(cum),
                          "freshNeeded": float(cum * PPM / hi), "_cum": cum, "_hi": hi})
    best = max(intervals, key=lambda r: r["_cum"] / r["_hi"])
    target = best["_cum"] * PPM / best["_hi"]
    noreuse = sum(m * PPM / (b - a) for _, a, b, m in ops)
    # the golden rows of the network case
    exp = (CASE / "expected").read_text() if (CASE / "expected").exists() else ""
    def gold(s):
        m = re.search(r"^stream\s+" + s + r"\s+F\s+([0-9.eE+-]+)", exp, re.M)
        return float(m.group(1)) * 3600.0 if m else None
    for r in intervals:
        r.pop("_cum"); r.pop("_hi")
    return {
        "_what": "ARITHMETIC OF THE TARGET, NOT AN ENGINE RUN (generator bin/curate/c1012_water_target.py)",
        "unit": {"flow": "kmol/h of water", "load": "kmol/h of phenol", "concentration": "ppm = mole fraction x 1e6"},
        "operations": [{"name": n, "cinPpm": float(a), "coutPpm": float(b), "load": float(m),
                        "limitingFlow": float(m * PPM / (b - a))} for n, a, b, m in ops],
        "intervals": intervals,
        "pinchPpm": float(best["hiPpm"]),
        "targetFresh": float(target),
        "noReuseFresh": float(noreuse),
        "saving": float(1 - target / noreuse),
        "goldenFlows": {k: gold(k) for k in ("WA", "WB", "LA", "LB", "LC", "oB", "oC")},
    }


def main():
    text = json.dumps(compute(), indent=1, sort_keys=False) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c1012_water_target: gui/src/case/waterTarget.json differs from a fresh run")
            return 1
        print("c1012_water_target: OK")
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
