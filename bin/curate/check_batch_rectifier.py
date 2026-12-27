#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a batch rectifier closes its cascade at any number of stages, on the right distillate (BACKLOG C1043).

    bin/curate/check_batch_rectifier.py

The case is still04 (benzene and toluene, Raoult's law, 1.013 bar, a pot of equal parts, a total condenser)
with other stages and reflux ratios, in private copies.  The distillate the engine prints at the start and at
the end of the run is compared with one computed HERE from the case's own composition and the two Antoine
records, by the opposite route: from the condenser DOWN, a dew point on each stage and the balance
y_(s-1) = (R x_s + x_D)/(R + 1), the light fraction x_D found by bisection on ln(1 - x_D) until the vapor
under the last stage is the vapor of the pot.  Going down an error shrinks; going up, as the engine's first
two phases do, it grows on every stage.

  (a) 3 and 5 stages at R = 3: the engine's upward sweep closes, and it agrees (1e-5 in x_D).
  (b) 6 stages at R = 3 and at R = 2, 10 stages at R = 5: the same agreement, at the start and at 600 s, and
      the run ends.  THE DEFECT IT NAMES: every one of these stopped with "rectifying cascade did not close"
      (R = 2 only after 380 s of batch) until 2026-12-26, although the cascade has one solution.
  (c) what left the pot is in the receiver (1e-10 kmol): the product drawn is the x_D that closed.

NOT CHECKED: a non-ideal mixture, a measured batch.

SABOTAGE (2026-12-26, BatchStill.cpp, restored after): the solve of all stages together never called.
Arm (b) FAILS three times, "rectifying cascade did not close" at 6/3, 6/2 and 10/5; arm (a) stays green.
"""
import csv
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

CASE = "tutorials/batch/still/still04_rectifier_benzene_toluene"
P = 1.013                                                  # bar, the case's
TOL = 1.0e-5


def antoine(name):
    text = (gatekit.repo / "data/standards/components" / (name + ".dat")).read_text()
    m = re.search(r"model\s+Antoine;[^(]*?(?://[^\n]*\n\s*)*coefficients\s*\(\s*([-\d.eE]+)\s+([-\d.eE]+)\s+([-\d.eE]+)\s*\)", text)
    if not m:
        raise gatekit.GateRefusal(f"no Antoine coefficients in {name}.dat -- re-point the gate")
    A, B, C = map(float, m.groups())
    return lambda T: 10.0 ** (A - B / (T + C))


def root(f, lo, hi):
    """The zero of a rising f."""
    for _ in range(100):
        mid = 0.5 * (lo + hi)
        lo, hi = (lo, mid) if f(mid) > 0.0 else (mid, hi)
    return 0.5 * (lo + hi)


def distillate(z, stages, R, b, t):
    """Light fraction of the distillate over a pot of light fraction z."""
    T = root(lambda T: z * b(T) + (1.0 - z) * t(T) - P, 300.0, 420.0)
    pot = z * b(T) / P

    def under_last_stage(lnh):
        d = y = 1.0 - math.exp(lnh)
        for _ in range(stages):
            Td = root(lambda T: 1.0 - y * P / b(T) - (1.0 - y) * P / t(T), 300.0, 420.0)
            y = (R * y * P / b(Td) + d) / (R + 1.0)
        return y
    return 1.0 - math.exp(root(lambda q: pot - under_last_stage(q), -30.0, math.log(1.0 - pot)))


def main():
    failures, notes = [], []
    try:
        b, t = antoine("benzene"), antoine("toluene")
        exe = gatekit.binary("choupoBatch")
        for arm, stages, R in (("a", 3, 3.0), ("a", 5, 3.0), ("b", 6, 3.0), ("b", 6, 2.0), ("b", 10, 5.0)):
            tag = f"({arm}) {stages} stages, R = {R:g}"
            with gatekit.probe_copy(CASE) as d:
                gatekit.edit(d / "system/flowsheetDict", r"^(\s*nStages\s+)3;", f"            nStages  {stages};", regex=True)
                gatekit.edit(d / "system/flowsheetDict", r"^(\s*refluxRatio\s+)3\.0;", f"            refluxRatio  {R};", regex=True)
                rc, out = gatekit.run(exe, d)
                if rc != 0:
                    why = next((q for q in out.splitlines() if "ERROR" in q), out[-200:])
                    failures.append(f"{tag}: exit {rc}, {why.strip()[:200]}")
                    continue
                rows = list(csv.DictReader((d / "trajectory.csv").open()))
            gap = 0.0
            for when, row in (("start", rows[0]), ("end", rows[-1])):
                nb, nt = float(row["still.n_benzene"]), float(row["still.n_toluene"])
                want, got = distillate(nb / (nb + nt), stages, R, b, t), float(row["still.xD_benzene"])
                gap = max(gap, abs(got - want))
                if not abs(got - want) <= TOL:
                    failures.append(f"{tag}, {when}: x_D {got:.6f}, the cascade stepped from the condenser down gives {want:.6f}")
            if float(rows[-1]["t"]) != 600.0:
                failures.append(f"{tag}: the batch ends at {rows[-1]['t']} s, not at 600")
            for c in ("benzene", "toluene"):
                lost = float(rows[0][f"still.n_{c}"]) - float(rows[-1][f"still.n_{c}"])
                kept = float(rows[-1][f"receiver.n_{c}"]) - float(rows[0][f"receiver.n_{c}"])
                if not abs(lost - kept) <= 1e-10:
                    failures.append(f"(c) {tag}: {lost:.6e} kmol of {c} left the pot and {kept:.6e} are in the receiver")
            notes.append(f"{stages}/{R:g}: {float(rows[0]['still.xD_benzene']):.6f} ({gap:.0e})")
    except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
        failures.append(str(e))
    return gatekit.verdict("check_batch_rectifier", failures,
                           "the distillate of still04 at the start and the end of the batch is the one stepped from the condenser"
                           " down, by stages/reflux: " + ", ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
