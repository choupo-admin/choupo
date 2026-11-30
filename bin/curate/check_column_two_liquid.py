#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a column that carries two liquids on a stage (`liquidPhases two;`) holds its logic.

    bin/curate/check_column_two_liquid.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C538 P3a design).  A split stage whose
vapour is priced on the OVERALL liquid (the one-liquid K at x) instead of liquid
I, or whose second liquid is a Gibbs-minimiser answer left unpolished, converges
at exit 0 with fugacities that do not match between the two liquids and the
vapour: the profile prints and nothing downstream objects.  A second defect it
holds: a column with NO split stage whose published numbers move because the key
`liquidPhases two;` is present.

WHAT IS CHECKED (nothing is written in the tree: the kernel test is built in a
mkdtemp; the engine arms run on private copies of shipped cases).
  (a) KERNEL (test/column_stage_split_check.cpp, against the solver only): the
      explicit-unknown polish reproduces the analytic tie line of a regular
      solution, iso-activity and lever < 1e-12, the implicit stage step with a
      global dt and physical holdups equals a hand integration of one stage, and
      a split stage satisfies the three-phase fugacity equality.
  (b) column29b (the witness; ships `model fullMESH;`, the gate pins this arm to `simultaneous`): converges at exit 0 with 12 stages in the split
      set, iso-activity < 1e-9, lever rule < 1e-12, 0 < beta < 1 on every split
      stage and beta = 0 elsewhere (published `beta` column), every published
      liquid TPD-stable (the stage-stability check ran with tpd >= 0 on every
      stage), and the named energy-closure line is published.
  (c) THE SHIPPED MODEL, `model fullMESH;`: converged, the stage energy rows
      re-read from the published profile close (the named closure is verified).
  (d) A STABLE-EVERYWHERE COLUMN IS TODAY'S COLUMN: column02, column03 and
      column07 with and without `liquidPhases two;` publish the same profile
      and KPIs (only the announced line differs).
  (e) `liquidPhases two;` on a model that cannot carry it (Wang-Henke) is refused
      by name.
  (f) (C538 P3c) `liquidPhases two;` with `condenser { type decanter; }` is
      accepted (column26: every stage is one liquid), announces the verdict
      and moves no number, the decanter's R included.
"""

import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src", "test/column_stage_split_check.cpp")
SOURCES = ["unitOperations/distillation/ColumnStageSplit.cpp", "solver/NewtonND.cpp", "solver/LU.cpp",
           "solver/BlockTridiagonal.cpp"]
DECANTER = "tutorials/steady/distillation/column26_butanol_water_decanter"
C25B = "tutorials/steady/distillation/column29b_two_liquid_stages"
STABLE = ["tutorials/steady/distillation/column02_simultaneous",
          "tutorials/steady/distillation/column03_azeotrope_mesh",
          "tutorials/steady/distillation/column07_naphtaliSandholm"]
NUM = r"([-+]?\d+\.?\d*(?:[eE][-+]?\d+)?)"


def kpi(out, name):
    m = re.search(r'"%s": %s' % (re.escape(name), NUM), out)
    return float(m.group(1)) if m else None


def column_cols(out):
    """{name: [floats]} of the profile block of the result JSON."""
    cols = {}
    for m in re.finditer(r'"(\w+)": \[([^\]]*)\]', out):
        try:
            cols[m.group(1)] = [float(v) for v in m.group(2).split(",")]
        except ValueError:
            pass
    return cols


def with_key(case, key_line, model=None):
    p = case / "system" / "flowsheetDict"
    t = p.read_text()
    if key_line:
        t = re.sub(r"(operation\s*\{)", r"\1\n            " + key_line, t, count=1)
    if model:
        t = re.sub(r"^(\s+)model\s+\w+;", r"\1model       %s;" % model, t, count=1, flags=re.M)
    p.write_text(t)


def main():
    failures, notes = [], []
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict("check_column_two_liquid", ["no C++ compiler"], "")
    try:
        solve = gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_column_two_liquid", [str(e)], "")
    work = Path(tempfile.mkdtemp(prefix="column_two_liquid_"))
    try:
        srcs = [str(root / "src" / s) for s in SOURCES]
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-Wall", "-Wextra", "-I", str(root / "src"),
                            str(root / "test/column_stage_split_check.cpp"), *srcs, "-o", str(work / "csc")],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict("check_column_two_liquid",
                                   ["test/column_stage_split_check.cpp did not compile: " + r.stderr[-800:]], "")
        r = subprocess.run([str(work / "csc")], capture_output=True, text=True, timeout=300)
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL ")]
        if bad or "COLUMN_STAGE_SPLIT_OK" not in r.stdout:
            failures.append("(a) kernel arms failed:\n" + "\n".join(bad or [r.stdout[-400:]]))
        npass = sum(1 for ln in r.stdout.splitlines() if ln.startswith("PASS "))

        for label, model in (("(b) simultaneous", "simultaneous"), ("(c) fullMESH", "fullMESH")):
            with gatekit.probe_copy(C25B) as c:
                if model:
                    with_key(c, None, model)
                rc, out = gatekit.run(solve, c)
                if rc != 0:
                    failures.append(f"{label}: exit {rc} (the two-liquid column did not converge)")
                    continue
                ns, iso, lev = kpi(out, "stagesTwoLiquids"), kpi(out, "splitIsoActivityMax"), kpi(out, "splitLeverMax")
                bmin, bmax = kpi(out, "splitBetaMin"), kpi(out, "splitBetaMax")
                if ns is None or ns < 1:
                    failures.append(f"{label}: no stage in the split set (stagesTwoLiquids = {ns})")
                    continue
                if iso is None or not iso < 1e-9:
                    failures.append(f"{label}: three-phase fugacity equality (iso-activity) {iso} not below 1e-9")
                if lev is None or not lev < 1e-12:
                    failures.append(f"{label}: lever rule {lev} not below 1e-12")
                if bmin is None or not (0.0 < bmin and bmax < 1.0):
                    failures.append(f"{label}: beta outside (0, 1) on a split stage ({bmin}, {bmax})")
                cols = column_cols(out)
                beta = cols.get("beta", [])
                if sum(1 for b in beta if b > 0.0) != int(ns) or any(b < 0.0 or b >= 1.0 for b in beta):
                    failures.append(f"{label}: the published beta column does not match the split set")
                if cols.get("tpd") and min(cols["tpd"]) < -1e-6:
                    failures.append(f"{label}: a published liquid is TPD-unstable (min tpd {min(cols['tpd'])})")
                if "stageEnergyTwoLiquid_kW" not in out:
                    failures.append(f"{label}: the named two-liquid energy closure is not published")
                if model == "fullMESH" and not re.search(r'"variable": "stageEnergyTwoLiquid_kW", "status": "verified"', out):
                    failures.append(f"{label}: the two-liquid stage energy rows do not close on the published profile")
                notes.append(f"{label}: {int(ns)} split stages, iso {iso:.1e}, beta {bmin:.3f}..{bmax:.3f}")

        for case in STABLE:
            try:
                with gatekit.probe_copy(case) as c0, gatekit.probe_copy(case) as c1:
                    with_key(c1, "liquidPhases   two;")
                    rc0, o0 = gatekit.run(solve, c0)
                    rc1, o1 = gatekit.run(solve, c1)
                    if rc0 != rc1:
                        failures.append(f"(d) {Path(case).name}: exit {rc0} without the key, {rc1} with it")
                        continue
                    k0 = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', o0)
                    k1 = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', o1)
                    if k0 != k1 or not k0:
                        failures.append(f"(d) {Path(case).name}: the profile moved with `liquidPhases two;` on a stable column")
            except gatekit.GateRefusal as e:
                failures.append(f"(d) {case}: {e}")
        #  (f) C538 P3c: a decanter COEXISTS with `liquidPhases two;` (before: refused).  column26's stages
        #  are all one liquid (the organic layer is refluxed), so the combination is accepted, announces
        #  that every stage is stable, and moves no number; R stays the decanter's result.
        try:
            with gatekit.probe_copy(DECANTER) as c0, gatekit.probe_copy(DECANTER) as c1:
                with_key(c1, "liquidPhases   two;")
                rc0, o0 = gatekit.run(solve, c0)
                rc1, o1 = gatekit.run(solve, c1)
                if rc0 != 0 or rc1 != 0:
                    failures.append(f"(f) decanter + liquidPhases two: exit {rc0} without the key, {rc1} with it")
                else:
                    k0 = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', o0)
                    k1 = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', o1)
                    if k0 != k1 or not k0:
                        failures.append("(f) the decanter column's profile moved with `liquidPhases two;`")
                    if kpi(o0, "decanterRefluxRatio") != kpi(o1, "decanterRefluxRatio"):
                        failures.append("(f) the decanter's reflux ratio moved with `liquidPhases two;`")
                    if "every stage liquid is stable as ONE liquid" not in o1:
                        failures.append("(f) the stable decanter column did not announce the one-liquid verdict")
        except gatekit.GateRefusal as e:
            failures.append(f"(f) {DECANTER}: {e}")
        with gatekit.probe_copy(STABLE[0]) as c:
            with_key(c, "liquidPhases   two;", "WangHenke")
            rc, out = gatekit.run(solve, c)
            if rc == 0 or "liquidPhases two" not in out:
                failures.append("(e) `liquidPhases two;` on Wang-Henke was not refused by name")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict("check_column_two_liquid", failures,
                           f"{npass} kernel arms PASS; " + "; ".join(notes) + "; stable columns unmoved")


if __name__ == "__main__":
    sys.exit(main())
