#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the chain-rule Jacobian of a Murphree column agrees with the dense finite differences of the composite residual.

    bin/curate/check_murphree_jacobian.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C603 S3).  The vapour's ideal-gas
enthalpy skips a component with y_i <= 0 (ThermoPackage.cpp:1912), so a stage's
energy row is piecewise linear in y at y = 0.  With a Murphree efficiency
E > 1 the map's (1 - E) < 0 alternates the sign of a probe's displacement down
the trays, and the dense finite differences cross the kink; the chain rule,
which took the slope on ONE side, departed from them by 0.24 of a row on
column14's energy rows.  The Newton then ran on a Jacobian that was wrong in
those rows: slower, or to a different iterate, with exit 0 and a smooth log.
Test case (4) of test/murphree_jacobian_check.cpp builds that kink on a
synthetic column and failed at 2.40e-02 on 0bc563010a (before the side-slope
step), against the 1e-6 it is held to.

WHAT THIS GATE CHECKS.  test/murphree_jacobian_check.cpp is built here in a
mkdtemp against src/unitOperations/distillation/ColumnMurphreeJacobian.cpp
(read-only; nothing is written in the tree), run, and its output read: exit 0,
no line starting FAIL, and the closing line "ALL PASS".  Cases (1)-(3): the
chain-rule Jacobian equals the dense central differences with E = 1.191 and
E = 0.6 (with a box), and the map equals the residual's recursion; case (4):
the kink.  It solves no column.
"""

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402


def main():
    failures, notes = [], []
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        failures.append("no C++ compiler to build test/murphree_jacobian_check.cpp")
        return gatekit.verdict("check_murphree_jacobian", failures, "")
    work = Path(tempfile.mkdtemp(prefix="murphree_jacobian_"))
    try:
        exe = work / "murphree_jacobian_check"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(root / "src"),
                            str(root / "test/murphree_jacobian_check.cpp"),
                            str(root / "src/unitOperations/distillation/ColumnMurphreeJacobian.cpp"),
                            "-o", str(exe)],
                           capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            failures.append("test/murphree_jacobian_check.cpp did not compile: " + r.stderr[-600:])
            return gatekit.verdict("check_murphree_jacobian", failures, "")
        r = subprocess.run([str(exe)], capture_output=True, text=True, timeout=600)
        out = r.stdout
        lines = out.splitlines()
        npass = sum(1 for ln in lines if ln.startswith("PASS"))
        bad = [ln for ln in lines if ln.startswith("FAIL")]
        if r.returncode != 0 or bad or "ALL PASS" not in out:
            failures.append("the Murphree chain-rule Jacobian departs from the dense finite "
                            "differences:\n" + "\n".join(bad or lines[-8:]))
        elif npass < 4:
            failures.append(f"only {npass} PASS rows (expected at least 4): a case was dropped")
        else:
            notes.append(f"{npass} checks PASS (chain rule = dense differences, kink case included)")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict("check_murphree_jacobian", failures, "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
