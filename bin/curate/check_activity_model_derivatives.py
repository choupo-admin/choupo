#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the ideal, UNIQUAC, Wilson, UNIFAC and UNIFAC-Dortmund ANALYTIC d ln gamma / dn and d ln gamma / dT are right.

    bin/curate/check_activity_model_derivatives.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C545, 2026-11-29).  The column MESH
assembles its Jacobian by the chain rule from the activity model's analytic
derivatives.  A WRONG derivative (a dropped term in d ln gamma / dT, a sign in
the cross term of d ln gamma_i / dx_j) does not fail the run: Newton with an
inexact Jacobian still converges on an easy column, only slower, or stalls on a
hard one -- so the failure shows up months later as "this column needs 40
iterations".  Nothing downstream states which entry is wrong; the only place it
is visible is a comparison with finite differences on random states.

UNIQUAC and Wilson carry one more trap: their formulas as written are NOT
homogeneous of degree 0 in x (ln(phi_i/x_i) and ln S_i scale with sum x), so
the plain unconstrained x-partials break Gibbs-Duhem by exactly 1.  The
analytic override is the mole-number form M_ik = N d ln gamma_i/d n_k, which
carries the +1/X term; dropping it is the defect this gate also bites.

UNIFAC and UNIFAC-Dortmund (C545 slice, 2026-11-29) add a third trap: the
combinatorial part carries a homogeneity term (the leading 1 of ln(r_i/S_r)),
and Dortmund's r^(3/4) volume fraction can be mistaken for the plain r one
without any identity noticing (the result is the exact derivative of a
different, consistent model); only the finite difference sees that.  For them
the systems are acetone/nHexane, ethanol/water/benzene and a five-component
set, all from the component records; `--random` does not exist for them; the
"defaulted to IDEAL" tests do not apply (no pair catalogue), and a run that
prints `has no a_mn` is refused (a missing group pair would make part of the
system athermal and the check weaker).  An authorised GROUPLESS component
(UNIFAC only; r = q = 0, gamma pinned at 1) is a TRUE INERT DILUENT (C552): the
other components are priced on the groupless-free composition, so FD,
Gibbs-Duhem, Euler and symmetry hold on the `groupless` system (acetone,
water, H2), and the witness arm `inert` asserts that the grouped gammas do not
move with the groupless mole fraction at fixed grouped composition (< 1e-12)
and that the groupless gamma is exactly 1.  Before C552 that arm measured
percent-level dilution and Gibbs-Duhem failed.

WHAT IS CHECKED (test/activity_model_derivatives_check.cpp, built against
libchoupo in a mkdtemp, run from the repository root so the catalogue pairs
resolve), for each of UNIQUAC and Wilson:
  * 200 random (T in 280-400 K, x on the simplex) per system -- a binary
    (methanol-benzene), a ternary (methanol, benzene, isopropanol: all three
    pairs are catalogue records), a five-component catalogue system (some of
    its pairs are announced ideal defaults, so the guard branches are
    exercised) and a five-component system with RANDOM inline pair parameters
    (UNIQUAC with b_ij and c_ij too) -- the analytic M_ik against a 4th-order
    central difference of ln gamma perturbing the mole numbers, every entry,
    relative error (entry-wise, floor 1e-2) < 1e-6; d ln gamma/dT likewise;
  * the Gibbs-Duhem identity sum_i x_i M_ik = 0, the Euler identity
    sum_k x_k M_ik = 0 and the symmetry M_ik = M_ki below 1e-10;
  * the base-class DEFAULT (finite differences inside the model) agrees with
    the analytic derivatives below 1e-4;
  * no vacuous pass: the derivatives are not all ~0, and a catalogue system
    resolves at least one real pair record;
  * IDEAL (Raoult, gamma = 1): the model reports analytic derivatives and the
    n*n and n entries are exactly 0 (binary, ternary), so the column's analytic
    MESH Jacobian no longer refuses an ideal package.
The NRTL counterpart is check_activity_derivatives.py.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src/thermo/activityCoefficient", "test/activity_model_derivatives_check.cpp")
GROUP_SYSTEMS = [
    ("binary", ["acetone", "nHexane"]),
    ("ternary", ["ethanol", "water", "benzene"]),
    ("five", ["ethanol", "water", "acetone", "benzene", "nHexane"]),
    ("groupless", ["--groupless", "acetone", "water", "H2"]),
]
SYSTEMS = [
    ("binary", ["methanol", "benzene"]),
    ("ternary", ["methanol", "benzene", "isopropanol"]),
    ("five-catalogue", ["methanol", "ethanol", "benzene", "isopropanol", "nButanol"]),
    ("five-random", ["--random", "methanol", "ethanol", "benzene", "isopropanol", "nButanol"]),
]
MODELS = ("uniquac", "wilson", "unifac", "unifacDortmund")
GROUP_MODELS = ("unifac", "unifacDortmund")
LIMITS = {"dx_rel": 1e-6, "dT_rel": 1e-6, "default_vs_analytic": 1e-4, "euler": 1e-10, "gibbsDuhem": 1e-10, "symmetry": 1e-10, "inert": 1e-12}


def main():
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((root / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        return gatekit.verdict("check_activity_model_derivatives", ["no compiler or no libchoupo.so (make all)"], "")
    lib = libs[0]
    work = Path(tempfile.mkdtemp(prefix="actmodelderiv_"))
    failures, lines = [], []
    try:
        exe = work / "actmodelderiv"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/activity_model_derivatives_check.cpp"), "-L", str(lib.parent),
                            "-lchoupo", "-Wl,-rpath," + str(lib.parent), "-o", str(exe)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict("check_activity_model_derivatives",
                                   ["test/activity_model_derivatives_check.cpp did not compile: " + r.stderr[-800:]], "")
        #  IDEAL (Raoult): gamma = 1, every derivative exactly zero.  The model must REPORT
        #  analytic derivatives (analytic=1) so the column's analytic MESH Jacobian does not
        #  refuse an ideal package; a model that reports false, returns a wrong size or any
        #  non-zero entry fails, which also refuses a vacuous pass.
        for label, args in (("binary", ["a", "b"]), ("ternary", ["a", "b", "c"])):
            r = subprocess.run([str(exe), "ideal", label, "50", "545", "--names", *args], capture_output=True,
                               text=True, timeout=300, cwd=str(root))
            m = re.search(r"^RESULT ideal .*$", r.stdout, re.M)
            tag = f"ideal {label}"
            if not m:
                failures.append(f"{tag}: the check did not run: {(r.stdout + r.stderr)[-400:]}")
                continue
            if "analytic=1" not in m.group(0):
                failures.append(f"{tag}: IdealSolution does not report hasAnalyticDerivatives(): the column refuses an ideal package")
            if "sized=1" not in m.group(0):
                failures.append(f"{tag}: lnGammaDerivatives returned the wrong sizes (n*n and n expected)")
            if r.returncode != 0 or not re.search(r"maxAbs=0\.00e\+00", m.group(0)):
                failures.append(f"{tag}: a derivative of an ideal solution is not exactly zero: {m.group(0)}")
            lines.append(f"{tag}: analytic, all derivatives exactly 0")
        for model in MODELS:
            for label, args in (GROUP_SYSTEMS if model in GROUP_MODELS else SYSTEMS):
                if args[0] == "--groupless" and model != "unifac":
                    continue            # Dortmund refuses a groupless component outright
                r = subprocess.run([str(exe), model, label, "200", "545", *args], capture_output=True, text=True,
                                   timeout=300, cwd=str(root))
                m = re.search(r"^RESULT .*$", r.stdout, re.M)
                tag = f"{model} {label}"
                if r.returncode != 0 or not m:
                    failures.append(f"{tag}: the check did not run: {(r.stdout + r.stderr)[-400:]}")
                    continue
                vals = {k: float(v) for k, v in re.findall(r"(\w+)=([0-9.eE+-]+)", m.group(0)) if k in LIMITS}
                n = int(re.search(r" n=(\d+)", m.group(0)).group(1))
                npairs = n * (n - 1) // 2
                ideal = len(re.findall(r"defaulted to IDEAL", r.stdout))
                if model in GROUP_MODELS:
                    if "has no a_mn" in r.stdout + r.stderr:
                        failures.append(f"{tag}: a group pair has no a_mn (part of the system athermal): the check would be weaker")
                elif label != "five-random" and label != "five-catalogue" and ideal:
                    failures.append(f"{tag}: a pair was ideal-defaulted (catalogue not resolved): the check would be vacuous")
                if model not in GROUP_MODELS and label == "five-catalogue" and ideal >= npairs:
                    failures.append(f"{tag}: every pair was ideal-defaulted: the check would be vacuous")
                if not float(re.search(r"maxD=([0-9.eE+-]+)", m.group(0)).group(1)) > 0.05:
                    failures.append(f"{tag}: the derivatives are all ~0 (an ideal solution): the check is vacuous")
                bad = [f"{k} {vals[k]:.2e} >= {LIMITS[k]:.0e}" for k in LIMITS if not vals[k] < LIMITS[k]]
                if bad:
                    failures.append(f"{tag}: " + "; ".join(bad))
                lines.append(f"{tag}: dx {vals['dx_rel']:.1e}, dT {vals['dT_rel']:.1e}, "
                             f"Gibbs-Duhem {vals['gibbsDuhem']:.1e}")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict("check_activity_model_derivatives", failures,
                           "ideal (exactly 0, reported analytic), " + ", ".join({"uniquac": "UNIQUAC", "wilson": "Wilson", "unifac": "UNIFAC", "unifacDortmund": "UNIFAC-Dortmund"}[m] for m in MODELS) + " analytic mole-number-form d ln gamma/dn and d ln gamma/dT equal 4th-order central FD at 200 random states per system, "
                           "Gibbs-Duhem + Euler to 1e-10 (" + "; ".join(lines) + ")")


if __name__ == "__main__":
    sys.exit(main())
