#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_lesson_notation_selftest -- the gate of the notation gate (C722, nightly tier).

    bin/curate/check_lesson_notation_selftest.py

Runs `check_lesson_notation.py --selftest`: eight synthetic entries, one per
family (gas constant in J/(kmol K), "specific enthalpy" in J/mol, Q in kW in a
dotQ domain, C_A in a lower-case domain, q in mg/g without the conversion,
N_{Re}), each must fire exactly its rule while its conforming twin stays quiet,
and the three arms of the ratchet (a new violation, a paid debt row, an allowed
row that matches nothing) must each fail.  A gate that cannot fail is not a
gate; this file exists only so that the NIGHTLY list of suite_lanes.txt, which
names a script by its stem, can carry the arm without deferring the gate itself.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_lesson_notation as g          # noqa: E402

if __name__ == "__main__":
    rc = g.selftest()
    print("check_lesson_notation_selftest: %s" % ("OK" if rc == 0 else "FAIL"))
    sys.exit(rc)
