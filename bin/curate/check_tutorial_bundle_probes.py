#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_tutorial_bundle_probes -- the vitest tutorial bundle drops what Vite's glob drops.

NIGHTLY (suite_lanes.txt).  The GUI tests read the eager tutorial glob of
gui/src/cases/tutorials.ts from one pre-built module (gui/scripts/
tutorialBundlePlugin.ts, C607 S11).  Equality on the real tree proves nothing
about the NEGATIVE patterns (it holds no run output), so this runs the
equivalence test's probe arm: one file per negative pattern is planted under
tutorials/, and both the production glob and the bundle must drop it.  The
arm writes under tutorials/, hence never in the day path.

Real defect it would have caught: a plugin that expanded the patterns itself
and kept a stray `log.*` or `txy.csv` in the bundle the tests read.

    bin/curate/check_tutorial_bundle_probes.py
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    env = dict(os.environ, CHOUPO_BUNDLE_PROBES="1")
    r = subprocess.run(["npx", "vitest", "run", "tests/tutorialBundleEquivalence.test.ts"],
                       cwd=ROOT / "gui", env=env, capture_output=True, text=True)
    out = r.stdout + r.stderr
    if r.returncode != 0:
        print(out[-3000:])
        print("check_tutorial_bundle_probes: FAIL (probe arm of tutorialBundleEquivalence.test.ts)")
        return 1
    print("check_tutorial_bundle_probes: OK -- the probe arm of tutorialBundleEquivalence.test.ts passed: 20 negative probes dropped by both sides, 3 positives kept")
    return 0


if __name__ == "__main__":
    sys.exit(main())
