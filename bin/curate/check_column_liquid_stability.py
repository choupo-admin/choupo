#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Column liquid-stability gate (C538 slice A).

THE DEFECT IT NAMES (rule 4e-4): a column published ONE liquid on a stage
whose liquid the package's own liquid-liquid test splits -- K-values,
temperatures and duties of a liquid that cannot exist, at exit 0.

`column25_refused_two_liquids` (water + 1-butanol) is marked
`.expect-nonconvergence`, which makes `bin/runTests` SKIP it, so this gate
RUNS it and asserts the refusal:

  1. the run must FAIL;
  2. the message must name the stage, T, x, the trial liquid and a NEGATIVE
     tm below the threshold -1e-3, and the remedy (slice B / decanter);
and the mirror, so an engine that refused everything could not pass:

  3. `column01_benzene_toluene` (ideal liquid) must RUN and publish tpdMin
     >= -1e-9 with 0 unstable stages and the `tpd` profile.
"""
import re
import subprocess
import sys
import tempfile
import shutil
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOLVE = ROOT / "choupoSolve"
REFUSED = ROOT / "tutorials/steady/distillation/column25_refused_two_liquids"
STABLE = ROOT / "tutorials/steady/distillation/column01_benzene_toluene"
bad = []


def run(case):
    with tempfile.TemporaryDirectory() as d:          # leave no `converged/` in the tree
        dst = Path(d) / case.name
        shutil.copytree(case, dst, symlinks=True)
        p = subprocess.run([str(SOLVE), str(dst)], capture_output=True,
                           text=True, timeout=600)
    return p.returncode, p.stdout + p.stderr


rc, out = run(REFUSED)
if rc == 0:
    bad.append(f"{REFUSED.name}: exited 0 -- a stage liquid inside the gap must never be published as one liquid")
else:
    m = re.search(r"stage (\d+) liquid \(T = ([\d.]+) K, P = [\d.]+ bar, x = [^)]*\) is unstable as ONE "
                  r"liquid: a second liquid of composition y = \([^)]*\) lowers the Gibbs energy, "
                  r"tm = (-[\d.eE+-]+)", out)
    if not m:
        bad.append(f"{REFUSED.name}: refused, but not by the stage-liquid message (stage, T, x, trial y, tm).  Last line: "
                   f"{out.strip().splitlines()[-1][:200] if out.strip() else '(no output)'}")
    else:
        stage, T, tm = int(m.group(1)), float(m.group(2)), float(m.group(3))
        if not (1 <= stage <= 15):
            bad.append(f"stage {stage} outside the column")
        if not (330.0 < T < 400.0):
            bad.append(f"T = {T} K is not a water + butanol column temperature")
        if not tm < -1.0e-3:
            bad.append(f"tm = {tm} is not below the threshold -1e-3")
    if "C538 slice B" not in out or "decanter" not in out:
        bad.append(f"{REFUSED.name}: the refusal carries no remedy (slice B / decanter)")

#  ---- 2b. cross-check, two codes one verdict: the refused stage's (T, x) given
#  to the LL FLASH must split; a dilute water-rich liquid must not.
FLASH = ROOT / "tutorials/steady/flash/vlle01_waterButanol"


def flash_beta(T, xw, xb):
    with tempfile.TemporaryDirectory() as d:
        dst = Path(d) / "f"
        shutil.copytree(FLASH, dst, symlinks=True)
        (dst / "0/feed").write_text(
            "componentMolarFlows\n{\n    water    %.6f kmol/h;\n    nButanol    %.6f kmol/h;\n}\n"
            "T  %.4f K;\nP  101300 Pa;\n" % (100 * xw, 100 * xb, T))
        fd = dst / "system/flowsheetDict"
        fd.write_text(re.sub(r"T\s+320\.0 K;", "T          %.4f K;" % T, fd.read_text()))
        p = subprocess.run([str(SOLVE), str(dst)], capture_output=True, text=True, timeout=300)
    out = p.stdout + p.stderr
    m = re.search(r'"betaFraction": ([-\d.eE+]+)', out)
    return p.returncode, (float(m.group(1)) if m else None)


mx = re.search(r"stage \d+ liquid \(T = ([\d.]+) K, P = [\d.]+ bar, x = water ([\d.eE+-]+), nButanol ([\d.eE+-]+)\)", out)
if mx:
    Ts, xw, xb = (float(v) for v in mx.groups())
    rcf, beta = flash_beta(Ts, xw, xb)
    if rcf != 0 or beta is None or not (1e-4 < beta < 1 - 1e-4):
        bad.append(f"cross-check: the LL flash at the refused stage (T {Ts}, water {xw}) gave rc {rcf}, beta {beta}; "
                   f"the column's tangent-plane verdict and the flash's must agree (a split)")
    rcf, beta = flash_beta(Ts, 0.995, 0.005)
    if rcf != 0 or (beta is not None and 1e-4 < beta < 1 - 1e-4):
        bad.append(f"cross-check: a water-rich liquid (0.5 % butanol) must be ONE liquid in the LL flash; got rc {rcf}, beta {beta}")

#  ---- 2c. column20 (kinetic MTBE) is refused by name: methanol + C4 split
C20 = ROOT / "tutorials/steady/distillation/column20_mtbe_kinetic_mesh"
rc20, out20 = run(C20)
m20 = re.search(r"stage (\d+) liquid \(T = ([\d.]+) K, P = 7 bar, x = methanol .*is unstable as ONE liquid"
                r".*tm = (-[\d.eE+-]+)", out20)
if rc20 == 0 or not m20 or not (float(m20.group(3)) < -1e-3):
    bad.append("column20_mtbe_kinetic_mesh: expected the stage-liquid refusal (methanol + C4 second liquid), "
               f"got rc {rc20}: {out20.strip().splitlines()[-1][:160] if out20.strip() else '(no output)'}")

rc2, out2 = run(STABLE)
if rc2 != 0:
    bad.append(f"{STABLE.name}: exited {rc2} -- an ideal liquid must solve")
else:
    mt = re.search(r'"tpdMin": (\S+?)[,\s}]', out2)
    mu = re.search(r'"stagesUnstable": (\S+?)[,\s}]', out2)
    if not mt or not mu:
        bad.append(f"{STABLE.name}: tpdMin / stagesUnstable not published")
    elif float(mt.group(1)) < -1.0e-9 or float(mu.group(1)) != 0.0:
        bad.append(f"{STABLE.name}: an ideal liquid reads tpdMin {mt.group(1)}, {mu.group(1)} unstable")

if bad:
    print("column liquid-stability gate FAILED:")
    for b in bad:
        print("  " + b)
    sys.exit(1)
print("column liquid-stability gate: water + butanol refused by stage, T, x and tm; ideal liquid stable")
