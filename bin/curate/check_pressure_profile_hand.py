#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a column's declared pressure profile reaches every stage's equilibrium.

    bin/curate/check_pressure_profile_hand.py [--sabotage]

THE DEFECT IT CATCHES (C765 S2).  `pressureProfile { model linear; ... }`
publishes a `P` column per stage (C765 S1b).  A stage whose bubble point,
K values or enthalpies were still priced at the column's ONE pressure
(a scalar left behind in a signature, a callback that captured `P` instead of
`P_j`) would still publish the declared P beside a temperature that belongs
to another pressure: the golden pins what is printed, not that the two agree.
This gate recomputes the agreement in closed form, with no engine function.

WHAT IT CHECKS, on tutorials/steady/distillation/column40_pressure_profile_hand
(benzene/toluene, ideal liquid AND ideal-gas vapour -- phi = 1, no Poynting,
so y_i P = x_i Psat_i(T) exactly; 3 stages, total condenser, 101.325 kPa at
the top, 20 kPa per tray), run in a private copy under /tmp:

  (P) the published P column of converged/internalStates/column40 equals
      101.325 + 20 (j - 1) kPa (to 1e-9 kPa);
  (B) on every stage, sum_i x_ij Psat_i(T_j) / P_j - 1 = 0 to 1e-9, with
      Psat from the Antoine law of the two catalogue records the run consumed
      (log10 Psat[bar] = A - B / (T + C), parsed from data/standards), and the
      full-precision T_j and x_ij of the converged state.  The run's own
      ||F|| is printed beside (the summation row is unscaled).

SABOTAGE (`--sabotage`): the copy is run with `trayDrop 0 kPa` (every stage
priced at P_1) and judged against the declared 20 kPa profile; it must be red.
Observed 2026-12-17:

    check_pressure_profile_hand: FAILED (sabotage: every stage priced at P_1)
      (P) stage 2: published P 101.325 kPa, declared 121.325
      (B) stage 2: sum x Psat / P_j - 1 = -1.6485e-01 at P_j 121.325 kPa
      (P) stage 3: published P 101.325 kPa, declared 141.325
      (B) stage 3: sum x Psat / P_j - 1 = -2.8304e-01 at P_j 141.325 kPa

and green, the same day: worst |sum x Psat/P_j - 1| = 1.34e-11 against the
run's ||F|| = 2.802e-12 (stages 2 and 3 read at P_1 instead: +1.97e-01,
+3.95e-01).

NOT CHECKED: the enthalpies at P_j (an ideal liquid's pressure term is too
small for a closed form to see at this tolerance); the energy closure is the
suite's.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CASE = os.path.join(ROOT, "tutorials", "steady", "distillation",
                    "column40_pressure_profile_hand")
SOLVE = os.path.join(ROOT, "build", "linux64Gcc", "choupoSolve")
COMPS = ("benzene", "toluene")
P_TOP, DROP = 101.325, 20.0            # kPa, as declared in the case
TOL_P, TOL_B = 1.0e-9, 1.0e-9


def antoine(name):
    txt = open(os.path.join(ROOT, "data", "standards", "components", name + ".dat")).read()
    blk = txt[txt.index("vaporPressure"):]
    blk = blk[:blk.index("}")]
    if not re.search(r"model\s+Antoine\s*;", blk):
        sys.exit(f"check_pressure_profile_hand: FAILED -- {name}'s vaporPressure is not Antoine;"
                 " the closed form below no longer prices what the run prices")
    a, b, c = (float(v) for v in re.search(r"coefficients\s*\(([^)]*)\)", blk).group(1).split())
    return lambda T: 1.0e5 * 10.0 ** (a - b / (T + c))      # Pa


def column(text, name):
    m = re.search(r"\b" + name + r"\s*\(\s*([^)]*)\)", text)
    return [float(v) for v in m.group(1).split()] if m else None


def main():
    sabotage = "--sabotage" in sys.argv
    psat = {c: antoine(c) for c in COMPS}
    tmp = tempfile.mkdtemp(prefix="choupo_pphand_")
    try:
        case = os.path.join(tmp, "column40")
        # C421 exception: the copy's flowsheetDict is edited for the sabotage arm (debt_registry.OWN_CASE_COPY)
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("converged", "reports",
                                                                  "postProcessing", "expected"))
        if sabotage:
            fd = os.path.join(case, "system", "flowsheetDict")
            s = open(fd).read().replace("trayDrop 20 kPa;", "trayDrop 0 kPa;")
            open(fd, "w").write(s)
        env = dict(os.environ, CHOUPO_HOME=ROOT)
        p = subprocess.run([SOLVE], cwd=case, env=env, capture_output=True, text=True, timeout=600)
        out = p.stdout + p.stderr
        if p.returncode != 0:
            print(f"check_pressure_profile_hand: FAILED -- column40 exited {p.returncode}")
            print(out[-2000:])
            return 1
        m = re.search(r"\|\|F\|\| = ([0-9.eE+-]+)", out)
        normF = m.group(1) if m else "not printed"
        st = open(os.path.join(case, "converged", "internalStates", "column40")).read()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    Pp, T = column(st, "P"), column(st, "T")
    x = {c: column(st, "x_" + c) for c in COMPS}
    fails, lines = [], []
    if Pp is None or T is None or any(v is None for v in x.values()):
        print("check_pressure_profile_hand: FAILED -- the converged state lacks P, T or x columns")
        return 1
    worstP = worstB = 0.0
    for j in range(len(T)):
        Pj = P_TOP + DROP * j                                   # kPa, the declared profile
        dP = abs(Pp[j] - Pj)
        worstP = max(worstP, dP)
        if dP > TOL_P:
            fails.append(f"(P) stage {j + 1}: published P {Pp[j]:.9g} kPa, declared {Pj:.9g}")
        s = sum(x[c][j] * psat[c](T[j]) for c in COMPS) / (Pj * 1.0e3) - 1.0
        worstB = max(worstB, abs(s))
        lines.append(f"  stage {j + 1}: P_j {Pj:.3f} kPa  T_j {T[j]:.8f} K  "
                     f"sum x Psat / P_j - 1 = {s:+.3e};  at P_1 instead: "
                     f"{sum(x[c][j] * psat[c](T[j]) for c in COMPS) / (P_TOP * 1.0e3) - 1.0:+.3e}")
        if abs(s) > TOL_B:
            fails.append(f"(B) stage {j + 1}: sum x Psat / P_j - 1 = {s:.4e} at P_j {Pj:.3f} kPa")
    tag = " (sabotage: every stage priced at P_1)" if sabotage else ""
    if fails:
        print(f"check_pressure_profile_hand: FAILED{tag}")
        for f in fails:
            print("  " + f)
        print("\n".join(lines))
        return 1
    print(f"check_pressure_profile_hand: OK{tag} -- column40, 3 stages at 101.325/121.325/141.325 kPa:"
          f" published P equals the declared profile (worst {worstP:.1e} kPa); every stage boils at"
          f" its OWN pressure in closed form (Antoine, ideal liquid and vapour): worst"
          f" |sum x Psat/P_j - 1| = {worstB:.2e} (<= {TOL_B:g}; the run's ||F|| = {normF})")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
