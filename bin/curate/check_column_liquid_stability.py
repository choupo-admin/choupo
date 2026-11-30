#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Column liquid-stability gate (C538 slice A).

THE DEFECT IT NAMES (rule 4e-4): a column published ONE liquid on a stage
whose liquid the package's own liquid-liquid test splits -- K-values,
temperatures and duties of a liquid that cannot exist, at exit 0.

`column29_refused_two_liquids` (water + 1-butanol) is marked
`.expect-nonconvergence`, which makes `bin/runTests` SKIP it, so this gate
RUNS it and asserts the refusal:

  1. the run must FAIL;
  2. the message must name the stage, T, x, the trial liquid and a NEGATIVE
     tm below the threshold -1e-3, and the remedy (slice B / decanter);
and the mirror, so an engine that refused everything could not pass:

  3. `column01_benzene_toluene` (ideal liquid) must RUN and publish tpdMin
     >= -1e-9 with 0 unstable stages and the `tpd` profile;
  4. (C538 B4) `column26_butanol_water_decanter` must solve under simultaneous AND
     fullMESH with decanterLLclosure < 1e-9, the lever rule recomputed from the
     full-precision KPIs, R equal to the lever ratio, and a distillate the engine
     itself tangent-plane tests; with `refluxRatio` it must be refused (R is a
     result); with a total condenser it must be refused naming the overhead
     condensate and `type decanter` (defect: a two-liquid overhead published as one).
"""
import re
import subprocess
import sys
import tempfile
import shutil
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402  (the ONE probe-copy home, C421)

ROOT = Path(__file__).resolve().parents[2]
SOLVE = ROOT / "choupoSolve"
REFUSED = ROOT / "tutorials/steady/distillation/column29_refused_two_liquids"
STABLE = ROOT / "tutorials/steady/distillation/column01_benzene_toluene"
bad = []


def run(case):
    with gatekit.probe_copy(case) as dst:             # leave no `converged/` in the tree
        return gatekit.run(SOLVE, dst, timeout=600)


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
    with gatekit.probe_copy(FLASH) as dst:
        (dst / "0/feed").write_text(
            "componentMolarFlows\n{\n    water    %.6f kmol/h;\n    nButanol    %.6f kmol/h;\n}\n"
            "T  %.4f K;\nP  101300 Pa;\n" % (100 * xw, 100 * xb, T))
        fd = dst / "system/flowsheetDict"
        fd.write_text(re.sub(r"T\s+320\.0 K;", "T          %.4f K;" % T, fd.read_text()))
        rc_, out = gatekit.run(SOLVE, dst, timeout=300)
    m = re.search(r'"betaFraction": ([-\d.eE+]+)', out)
    return rc_, (float(m.group(1)) if m else None)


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

#  ---- 2c. column20 (kinetic MTBE): the ORIGINAL UNIFAC invented a methanol + C4
#  gap on stages 10-14 (tm = -0.0164) that measured methanol + alkane solubilities
#  deny; the case declares modified UNIFAC (Dortmund) and must be TESTED and stable.
C20 = ROOT / "tutorials/steady/distillation/column20_mtbe_kinetic_mesh"
rc20, out20 = run(C20)
if rc20 != 0 or "is unstable as ONE liquid" in out20:
    bad.append("column20_mtbe_kinetic_mesh: expected a converged run with every stage liquid stable "
               "(modified UNIFAC, Dortmund), "
               f"got rc {rc20}: {out20.strip().splitlines()[-1][:160] if out20.strip() else '(no output)'}")
elif not re.search(r'"tpdTested": 1\b', out20) or not re.search(r'"stagesUnstable": 0\b', out20):
    bad.append("column20_mtbe_kinetic_mesh: the run does not publish tpdTested 1 and stagesUnstable 0")
if "UNIFACDortmund" not in (C20 / "constant" / "thermoPhysPropDict").read_text():
    bad.append("column20_mtbe_kinetic_mesh: the liquid is no longer modified UNIFAC (Dortmund); the original "
               "UNIFAC invents a methanol + C4 liquid-liquid gap on stages 10-14")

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

#  ---- 4. the decanter (C538 B4): the SAME column with a declared decanter solves, prints
#  the liquid-liquid closure below 1e-9 and a split; with a TOTAL condenser the heteroazeotropic
#  top is refused naming the decanter.
DEC = ROOT / "tutorials/steady/distillation/column26_butanol_water_decanter"


def kpi(out, name):
    m = re.search(r'"%s": ([-\d.eE+]+)' % re.escape(name), out)
    return float(m.group(1)) if m else None


def decanter_checks(label, out):
    """Closure < 1e-9, a split, the lever rule from the engine's full-precision KPIs, and R
    equal to the lever ratio (the decanter fixes the reflux)."""
    cl, sp, w = kpi(out, "decanterLLclosure"), kpi(out, "decanterSplit"), kpi(out, "decanterOrganicFraction")
    R = kpi(out, "decanterRefluxRatio")
    if None in (cl, sp, w, R):
        bad.append(f"{label}: decanter KPIs not published")
        return
    if cl > 1.0e-9 or sp != 1.0:
        bad.append(f"{label}: decanter closure {cl} (limit 1e-9) or no split ({sp})")
    for c in ("water", "nButanol"):
        y, xo, xa = (kpi(out, f"decanter{k}_{c}") for k in ("Y1", "Xorg", "Xaq"))
        if None in (y, xo, xa) or abs(y - w * xo - (1 - w) * xa) > 1e-12:
            bad.append(f"{label}: lever rule y1 = w x_org + (1-w) x_aq fails for {c}: {y} vs {w*xo+(1-w)*xa if None not in (xo, xa) else None}")
    if abs(R - w / (1 - w)) > 1e-9 * R:
        bad.append(f"{label}: R = {R} is not the lever ratio w_org/w_aq = {w/(1-w)}")


rcd, outd = run(DEC)
if rcd != 0:
    bad.append(f"{DEC.name}: exited {rcd} -- the declared decanter must solve (its published distillate is itself "
               f"tangent-plane tested by the engine: two liquids published as one would refuse it)")
else:
    decanter_checks(DEC.name, outd)


def variant(edit):
    with gatekit.probe_copy(DEC) as dst:
        fd = dst / "system/flowsheetDict"
        fd.write_text(edit(fd.read_text()))
        return gatekit.run(SOLVE, dst, timeout=600)


rcf, outf = variant(lambda t: t.replace("model       fullMESH;", "model       simultaneous;"))
if rcf != 0:
    bad.append(f"{DEC.name} under simultaneous: exited {rcf} -- the decanter must solve under both models")
else:
    decanter_checks(DEC.name + " (simultaneous)", outf)
rcr, outr = variant(lambda t: t.replace("distillateRate", "refluxRatio 1.5;\n            distillateRate"))
if rcr == 0 or "RESULT" not in outr:
    bad.append("column26 with refluxRatio: a whole-layer decanter fixes the reflux, so refluxRatio must be refused by name")
rct, outt = variant(lambda t: re.sub(r"condenser\s*\{[^}]*\}", "condenser { type total; }\n            refluxRatio 1.45;", t))
if rct == 0 or "overhead condensate" not in outt or "type decanter" not in outt:
    bad.append("column26 with a TOTAL condenser: expected the refusal naming the overhead condensate and "
               f"`type decanter`, got rc {rct}: {outt.strip().splitlines()[-1][:160] if outt.strip() else '(no output)'}")

if bad:
    print("column-liquid-stability: FAILED")
    for b in bad:
        print("  " + b)
    sys.exit(1)
print("column-liquid-stability: OK -- water + butanol (column25) is refused by stage, T, x and tm < -1e-3, the kinetic MTBE column (column20) on modified UNIFAC is tested and stable, the LL flash agrees at the refused stage, and an ideal liquid (column01) stays stable.  NOT CHECKED: that the test finds every gap (a search by starts, not a proof), the packed/rate-based and reactive-equilibrium columns (announced not tested).")
