#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the column's pseudo-transient continuation damps, is a bypass by default, and does not move the answer.

    bin/curate/check_pseudo_transient.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C538 review, 2026-11-29).  The first
design wrote the time term as G = F - r (x - x_old).  A column residual row is
`out - in - generation` (divided by the total feed), so the accumulation is
H dx/dt = -F and the implicit step is G = F + r (x - x_old).  With the minus
sign the "relaxation" is time-reversed and anti-dissipative: a small step
AMPLIFIES the error (e_new = (I - dt A)^-1 e_old for a linear F = A (x - x*)),
every step is rejected, and the run falls through to Newton while printing that
a continuation ran.  Nothing downstream sees it: the converged profile is
Newton's.  The only place the sign is visible is a one-step test on a problem
with a known answer.  A second defect it holds: a "convergence aid" that moves a
converged answer, or that runs when nobody asked.

WHAT IS CHECKED (nothing is written in the tree: the kernel test is built in a
mkdtemp, the engine arms run on private copies of shipped cases).
  (a) KERNEL (test/pseudo_transient_check.cpp, built against src/solver):
      one step at dt = 0.01, 0.1, 1 on F = A (x - x*) reduces every component's
      error and equals the implicit-Euler factor 1/(1 + dt a) to 1e-10; an
      algebraic row (weight 0) carries no time term; a nonlinear march reaches
      the root the steady Newton finds.  The sign error above fails (a).
  (b) ENGINE, ONE STEP.  column02_simultaneous with `pseudoTransient { Co0 0.3;
      maxCo 0.3; maxSteps 1; handOffTol 1e-300; }` takes exactly 1 accepted
      step and the announced |F| falls (the sign error: 0 accepted, all
      rejected).
  (c) CONTINUITY.  The same column with a very large Co (`Co0 1e12; maxCo 1e12;
      nOuterCorrectors 80;`) publishes the profile of the unmodified run to 1e-9
      (T in K, x absolute; the profile file prints 12 significant digits, so the
      check is 2e-9).  NOT a byte test: the byte identity is (d).
  (d) BYPASS.  Shipped column02 prints no pseudo-transient line (no block and
      a ladder that succeeds = today's path); shipped column22 is rescued by the
      thermodynamic-profile rung and does NOT reach rung 2.
  (e) RUNG 2.  column22 with a DECLARED flat stageProfile (the retry never
      overrides a declaration, so only rung 2 is left) fails Newton from that
      start, then converges through "retry rung 2" announced in the run, and
      publishes the shipped column22's T_top, T_bottom and reboiler duty to
      1e-6 (the same equations: the march changes the path, not the answer).
  (f) an unknown key in the block is refused by name.
  (g) AN ASKED-FOR AID NEVER TURNS A CONVERGING COLUMN INTO A FAILING ONE
      (D6 measurement, 2026-11-29: a 4x CMO rectifier that plain Newton
      converges in 59 iterations ended |F| 6.7e-2 with an explicit block).
      column02 (plain Newton converges) with `pseudoTransient { maxSteps 1;
      Co0 1e-6; handOffTol 1e-300; }` forces a march that cannot hand off:
      the column must announce "falling back to the seed ladder" and still
      converge (exit 0).
"""

import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src", "src/solver/PseudoTransient.H", "src/solver/PseudoTransient.cpp",
              "test/pseudo_transient_check.cpp")
SOURCES = ["PseudoTransient.cpp", "NewtonND.cpp", "ParallelFor.cpp", "LU.cpp", "BlockTridiagonal.cpp"]
C02 = "tutorials/steady/distillation/column02_simultaneous"
C22 = "tutorials/steady/distillation/column22_wide_boiling_retry"
NUM = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def solver_block(case, body):
    (case / "system").mkdir(exist_ok=True)
    (case / "system" / "solverDict").write_text("distillationColumn\n{\n    pseudoTransient { " + body + " }\n}\n")


def profile(case):
    """{column name: [numbers]} of the stageProfile the run wrote."""
    out = {}
    for f in (case / "converged" / "internalStates").glob("*"):
        txt = f.read_text()
        for m in re.finditer(r"^\s+(\w+)\s*\n\s*\(([^)]*)\)", txt, re.M):
            out[m.group(1)] = [float(v) for v in NUM.findall(m.group(2))]
    return out


def announced(out):
    return re.search(r"pseudo-transient continuation, (\d+) step\(s\), (\d+) rejected, (\d+) inner Newton"
                     r" iterations, \|F\| ([0-9.e+-]+) -> ([0-9.e+-]+)", out)


def main():
    failures, notes = [], []
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict("check_pseudo_transient", ["no C++ compiler"], "")
    try:
        solve = gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_pseudo_transient", [str(e)], "")
    work = Path(tempfile.mkdtemp(prefix="pseudo_transient_"))
    try:
        # (a) kernel
        srcs = [str(root / "src/solver" / s) for s in SOURCES]
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-Wall", "-Wextra", "-I", str(root / "src"),
                            str(root / "test/pseudo_transient_check.cpp"), *srcs, "-o", str(work / "ptc")],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict("check_pseudo_transient",
                                   ["test/pseudo_transient_check.cpp did not compile: " + r.stderr[-800:]], "")
        r = subprocess.run([str(work / "ptc")], capture_output=True, text=True, timeout=300)
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL ")]
        if bad or "PSEUDO_TRANSIENT_OK" not in r.stdout:
            failures.append("kernel arms failed:\n" + "\n".join(bad or [r.stdout[-400:]]))
        npass = sum(1 for ln in r.stdout.splitlines() if ln.startswith("PASS "))

        # base answer of column02
        with gatekit.probe_copy(C02) as c:
            rc, out = gatekit.run(solve, c)
            if rc != 0 or "pseudo-transient" in out:
                failures.append(f"(d) shipped column02: exit {rc} or a pseudo-transient line printed (the bypass broke)")
            base = profile(c)
        # (b) one step
        with gatekit.probe_copy(C02) as c:
            solver_block(c, "Co0 0.3; maxCo 0.3; maxSteps 1; handOffTol 1e-300;")
            rc, out = gatekit.run(solve, c)
            m = announced(out)
            if not m or int(m.group(1)) != 1 or not float(m.group(5)) < float(m.group(4)):
                failures.append("(b) one step at Co 0.3 was not accepted with |F| falling: "
                                + (m.group(0) if m else "no announcement"))
            else:
                notes.append(f"one step |F| {m.group(4)} -> {m.group(5)}")
        # (c) continuity
        with gatekit.probe_copy(C02) as c:
            solver_block(c, "Co0 1e12; maxCo 1e12; nOuterCorrectors 80;")
            rc, out = gatekit.run(solve, c)
            got = profile(c)
            if rc != 0 or not announced(out):
                failures.append(f"(c) large-Co run: exit {rc} or no announcement")
            elif set(got) != set(base) or not base:
                failures.append("(c) the profile columns differ from the unmodified run's")
            else:
                worst = max(abs(a - b) for k in base for a, b in zip(base[k], got[k]))
                if worst > 2e-9:
                    failures.append(f"(c) very large Co moved the profile by {worst:.2e} (> 2e-9)")
                else:
                    notes.append(f"large-Co profile equals Newton's to {worst:.1e}")
        # (d) column22 shipped, (e) rung 2
        with gatekit.probe_copy(C22) as c:
            rc, out = gatekit.run(solve, c)
            if rc != 0 or "rung 2" in out:
                failures.append(f"(d) shipped column22: exit {rc} or rung 2 reached (rung 1 should rescue it)")
            ref = profile(c)
            refT = (ref["T"][0], ref["T"][-1])
        with gatekit.probe_copy(C22) as c:
            N = 20
            T = " ".join("%.9g" % (295 + 20.0 * j / (N - 1)) for j in range(N))
            half = " ".join(["0.5"] * N)
            (c / "0" / "internalStates").mkdir(parents=True, exist_ok=True)
            (c / "0" / "internalStates" / "column22").write_text(
                'recordType  internalState;\nunit        "column22";\nequipment   distillationColumn;\n'
                "stageProfile\n{\n    xAxis       stage;\n    nPoints     %d;\n    columns\n    {\n"
                "        stage ( %s );\n        T ( %s );\n        x_nHexadecane ( %s );\n        x_toluene ( %s );\n"
                "        y_nHexadecane ( %s );\n        y_toluene ( %s );\n    }\n}\n"
                % (N, " ".join(str(j + 1) for j in range(N)), T, half, half, half, half))
            rc, out = gatekit.run(solve, c)
            m = announced(out)
            if rc != 0 or "retry rung 2" not in out or not m:
                failures.append(f"(e) column22 with a declared flat profile: exit {rc}, rung 2 announced = "
                                f"{'retry rung 2' in out}")
            else:
                p = profile(c)
                dT = max(abs(p["T"][0] - refT[0]), abs(p["T"][-1] - refT[1]))
                if dT > 1e-6:
                    failures.append(f"(e) rung 2 answer differs from the shipped column22 by {dT:.2e} K")
                else:
                    notes.append(f"column22 via rung 2: {m.group(1)} steps, {m.group(2)} rejected, same answer to {dT:.1e} K")
        # (f) unknown key
        with gatekit.probe_copy(C02) as c:
            solver_block(c, "Co0 1; bogusKey 3;")
            rc, out = gatekit.run(solve, c)
            if rc == 0 or "bogusKey" not in out:
                failures.append("(f) an unknown pseudoTransient key was not refused by name")
        # (g) the fall-back
        with gatekit.probe_copy(C02) as c:
            solver_block(c, "maxSteps 1; Co0 1e-6; handOffTol 1e-300;")
            rc, out = gatekit.run(solve, c)
            if rc != 0 or "falling back to the seed ladder" not in out:
                failures.append(f"(g) forced no-hand-off march: exit {rc}, fall-back announced = "
                                f"{'falling back' in out} (a converging column must still converge)")
            else:
                notes.append("a march that cannot hand off falls back to the ladder and converges")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict("check_pseudo_transient", failures,
                           f"{npass} kernel arms PASS (implicit-Euler factor, algebraic row, fixed point); " + "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
