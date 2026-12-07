#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the ANALYTIC MESH Jacobian of the two-liquid and decanter columns equals finite differences.

    bin/curate/check_column_analytic_jacobian.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  The analytic MESH Jacobian was switched
off for exactly the hard columns (a decanter column; a column whose stages carry
two liquids), which then paid a dense finite-difference Jacobian per Newton
iteration.  The chain rule now covers their rows: the vapour of a split stage
through the lever identity, the equal-activity rows, the identity rows of a
padded stage, the decanter's tail (R shifting every stage's traffic, the reflux
composition, the layers' equal-activity and lever rows).  ONE wrong term there
does not fail a run: the Newton converges more slowly, or stalls on the column
that was hard already, and nothing names the entry.  The only place it is
visible is the comparison with finite differences the solver makes on the first
iteration (NDResult::analyticMismatch), which the run prints.

WHAT IS CHECKED (private copies of shipped cases; nothing is written in the tree).
  (a) column29b (twelve split stages, `simultaneous`), (b) column26 (the decanter
      inside the Newton) and (c) a column that has BOTH (column26's own decanter
      with a wet feed on stage 2: seven split stages under the decanter) each:
        * take the analytic path and SAY so (the run's own line),
        * print a worst analytic-against-finite-difference departure below 1e-5
          of the row's largest entry (measured: 1e-7 to 1e-6, the central
          difference's own error),
        * converge, and publish the SAME KPIs and profile as the run under
          `distillationColumn { jacobian fd; }` within 1e-6 relative (a number
          below 1e-3 within 1e-9 absolute; both are solutions of the same rows
          to the solver's 1e-9).
  (d) SABOTAGE: CHOUPO_COLUMN_JACOBIAN_SABOTAGE=1 plants one wrong derivative
      term (d E_j / d T_j times 1.02) in the engine's assembler; the printed
      departure of each of the three columns must then EXCEED the 1e-5 limit --
      a measurement that cannot see a wrong term would pass (a)-(c) vacuously.
  (e) THE STEP MATRIX (C545, pseudo-transient rungs): the matrix the pseudo-transient step
      factorises is G' = F' + W/dt (the caller's analytic bands with the time weights added on
      the diagonal at the step's own dt, src/solver/PseudoTransient.cpp), which arms (a)-(c)
      never see: they audit F' on the steady Newton, and the rung's G' was audited by nobody.
      bin/curate/_stepMatrixProbe.cpp (built against libchoupo) recovers the matrix the first
      step uses, on BOTH Jacobian paths (block bands and dense), from a linear F with mixed
      dynamic and algebraic rows (one inner Newton iteration returns the exact inverse's
      columns), and compares it with a central finite difference of G; the worst entry,
      relative to its row's largest, must be below 1e-5 (measured 1e-13).  Its sabotage
      (planted in check_gate_selftest.py: the W/dt term dropped from the diagonal) must FAIL by
      name: the step is then rejected or its matrix is off by W/dt.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src", "src/unitOperations/distillation", "src/solver", "src/thermo/activityCoefficient",
              "bin/curate/_stepMatrixProbe.cpp")
C29B = "tutorials/steady/distillation/column29b_two_liquid_stages"
C26 = "tutorials/steady/distillation/column26_butanol_water_decanter"
LIMIT = 1.0e-5
STEP_LIMIT = 1.0e-5
AGREE = 1.0e-6
NUM = r"([-+]?\d+\.?\d*(?:[eE][-+]?\d+)?)"
SKIP = re.compile(r"[iI]ter|[eE]val|esidual|[cC]losure|imbalance|IsoActivity|Lever|tpd|tm|^column\d+$")   # ^column<n>$: the unit's residual history


def force_fd(case):
    p = case / "system" / "solverDict"
    t = p.read_text() if p.exists() else ""
    m = re.search(r"^\s*distillationColumn\s*\{", t, re.M)
    t = (t[:m.end()] + "\n    jacobian fd;" + t[m.end():]) if m else t + "\ndistillationColumn\n{\n    jacobian fd;\n}\n"
    p.write_text(t)


def simultaneous(case):
    """Pin the probe to `model simultaneous;`: the shipped witnesses run fullMESH (sliceB), whose
    own Newton is the rigorous answer, but the analytic-Jacobian subject of this gate is the
    `simultaneous` assembler, so the private copy keeps it (nothing is written in the tree)."""
    gatekit.edit(case / "system" / "flowsheetDict", r"model\s+fullMESH;", "model       simultaneous;", regex=True)


def both_probe(case):
    """column26 with a wet feed on stage 2 and `liquidPhases two;`: split stages under the decanter."""
    simultaneous(case)
    gatekit.edit(case / "system" / "flowsheetDict", r"feedStage\s+\d+;",
                 "feedStage      2;\n            liquidPhases   two;", regex=True)
    gatekit.edit(case / "system" / "flowsheetDict", r"distillateRate\s+[\d.]+", "distillateRate 88", regex=True)
    gatekit.edit(case / "0" / "feed", r"water\s+30 kmol/h", "water       90 kmol/h", regex=True)
    gatekit.edit(case / "0" / "feed", r"nButanol\s+70 kmol/h", "nButanol    10 kmol/h", regex=True)


def numbers(out):
    """Scalar KPIs and profile columns of the result JSON: {name: [floats]}."""
    vals = {}
    for m in re.finditer(r'"(\w+)": \[([^\]]*)\]', out):
        try:
            vals[m.group(1)] = [float(v) for v in m.group(2).split(",")]
        except ValueError:
            pass
    for m in re.finditer(r'"(\w+)": %s(?=[,\s}])' % NUM, out):
        vals.setdefault(m.group(1), [float(m.group(2))])
    return vals


def departures(out):
    return [float(v) for v in re.findall(r"first iteration = %s" % NUM, out)]


def step_matrix_arm(failures):
    """(e) The pseudo-transient step's matrix F' + W/dt against a finite difference of G."""
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((gatekit.repo / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        failures.append("(e) step matrix: no compiler or no libchoupo.so (make all)")
        return "step matrix not run"
    lib = libs[0]
    work = Path(tempfile.mkdtemp(prefix="stepmatrix_"))
    worst, parts = 0.0, []
    try:
        exe = work / "stepmatrix"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(gatekit.repo / "src"), "-I", str(gatekit.repo),
                            str(gatekit.repo / "bin/curate/_stepMatrixProbe.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            failures.append("(e) step matrix: _stepMatrixProbe.cpp did not compile: " + r.stderr[-600:])
            return "step matrix not run"
        for path in ("blockTri", "dense"):
            r = subprocess.run([str(exe), path], capture_output=True, text=True, timeout=300)
            m = re.search(r"^RESULT %s n=(\d+) worstRel=(\S+) steps=(\d+) rejected=(\d+)" % path, r.stdout, re.M)
            if not m:
                failures.append(f"(e) step matrix ({path}): the probe printed no result: {(r.stdout + r.stderr)[-300:]}")
                continue
            rel = float(m.group(2))
            if int(m.group(3)) != 1 or int(m.group(4)) != 0:
                failures.append(f"(e) step matrix ({path}): the first pseudo-transient step was not accepted as asked "
                                f"(accepted {m.group(3)}, rejected {m.group(4)}): its matrix is not the Jacobian of G")
            elif not rel < STEP_LIMIT:
                failures.append(f"(e) step matrix ({path}): the matrix the step factorises departs from a finite "
                                f"difference of G = F + W (u - u_old)/dt by {rel:.2e} (limit {STEP_LIMIT:.0e})")
            worst = max(worst, rel) if rel == rel else worst
            parts.append(f"{path} {rel:.1e}")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return f"pseudo-transient step matrix F' + W/dt against a finite difference of G, worst entry {worst:.1e} (limit {STEP_LIMIT:.0e}; {', '.join(parts)})"


def main():
    failures, notes = [], []
    try:
        solve = gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_column_analytic_jacobian", [str(e)], "")
    env = dict(os.environ, CHOUPO_HOME=str(gatekit.repo))
    env.pop("CHOUPO_COLUMN_JACOBIAN_SABOTAGE", None)
    sab = dict(env, CHOUPO_COLUMN_JACOBIAN_SABOTAGE="1")
    arms = [("(a) column29b", C29B, simultaneous, "ANALYTIC Jacobian of the padded system", False),
            ("(b) column26", C26, simultaneous, "the decanter's rows and unknowns are inside the analytic Jacobian", False),
            ("(c) split stages under a decanter", C26, both_probe, "the decanter's tail", True)]
    worst_all = 0.0
    for label, base, mutate, says, need_split in arms:
        outs = {}
        for mode in ("analytic", "fd", "sabotage"):
            with gatekit.probe_copy(base) as c:
                if mutate:
                    mutate(c)
                if mode == "fd":
                    force_fd(c)
                rc, out = gatekit.run(solve, c, env=sab if mode == "sabotage" else env)
                outs[mode] = (rc, out)
        rc, out = outs["analytic"]
        if rc != 0:
            failures.append(f"{label}: exit {rc} on the analytic Jacobian")
            continue
        if says not in out:
            failures.append(f"{label}: the run does not say it took the analytic path ('{says}' absent)")
            continue
        # Two wordings of a non-empty split set: the tangent-plane test's first
        # entry, and (C566 S12, DistillationColumn.cpp:2638) the set the phase
        # policy froze.  Either must name at least one stage.
        if need_split and not re.search(r"puts [1-9]\d* stage\(s\) in the split set"
                                        r"|the split set the phase\s+policy froze, [1-9]\d* stage\(s\)", out):
            failures.append(f"{label}: the probe has no split stage: the arm would be vacuous")
            continue
        dep = departures(out)
        if not dep:
            failures.append(f"{label}: no analytic-against-finite-difference departure printed")
            continue
        worst = max(dep)
        worst_all = max(worst_all, worst)
        if not worst < LIMIT:
            failures.append(f"{label}: analytic Jacobian departs from finite differences by {worst:.2e} (limit {LIMIT:.0e})")
        rcf, outf = outs["fd"]
        if rcf != 0 or "ANALYTIC" in outf:
            failures.append(f"{label}: the `jacobian fd;` reference did not run on finite differences (exit {rcf})")
            continue
        a, f = numbers(out), numbers(outf)
        diff, where, compared = 0.0, "", 0
        for name, fv in f.items():
            av = a.get(name)
            if SKIP.search(name) or av is None or len(av) != len(fv):
                continue
            for x, y in zip(av, fv):
                compared += 1
                d = abs(x - y) / max(abs(y), 1.0e-3)       # a number near zero is held absolutely (1e-9)
                if d > diff:
                    diff, where = d, name
        if compared < 20:
            failures.append(f"{label}: only {compared} published numbers compared: the agreement arm is vacuous")
        if not diff < AGREE:
            failures.append(f"{label}: analytic and finite-difference runs differ by {diff:.2e} in '{where}' (limit {AGREE:.0e})")
        rcs, outs_ = outs["sabotage"]
        deps = departures(outs_)
        if "SABOTAGED analytic Jacobian" not in outs_ or not deps or not max(deps) > LIMIT:
            failures.append(f"{label}: (d) the planted wrong term was NOT seen (departure "
                            f"{max(deps) if deps else float('nan'):.2e} against the limit {LIMIT:.0e})")
            continue
        notes.append(f"{label}: departure {worst:.1e}, fd agreement {diff:.1e} over {compared} numbers, sabotage {max(deps):.1e}")
    step_note = step_matrix_arm(failures)
    return gatekit.verdict("check_column_analytic_jacobian", failures,
                           f"analytic MESH Jacobian of the two-liquid and decanter columns against finite differences, "
                           f"worst departure {worst_all:.2e} (limit {LIMIT:.0e}); " + "; ".join(notes) + "; " + step_note)


if __name__ == "__main__":
    sys.exit(main())
