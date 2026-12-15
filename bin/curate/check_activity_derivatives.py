#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the NRTL and UNIQUAC models' ANALYTIC d ln gamma / dx and d ln gamma / dT are right.

    bin/curate/check_activity_derivatives.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C545, 2026-11-29).  The column MESH
assembles its Jacobian by the chain rule from the activity model's analytic
derivatives.  A WRONG derivative (a dropped term in d ln gamma / dT, a sign in
the cross term of d ln gamma_i / dx_j) does not fail the run: Newton with an
inexact Jacobian still converges on an easy column, only slower, or stalls on a
hard one -- so the failure shows up months later as "this column needs 40
iterations".  Nothing downstream states which entry is wrong; the only place it
is visible is a comparison with finite differences on random states.

WHAT IS CHECKED (test/nrtl_derivatives_check.cpp, built against libchoupo in a
mkdtemp, run from the repository root so the catalogue pairs resolve):
  * 200 random (T in 280-400 K, x on the simplex) per system -- a binary
    (ethanol-water), a ternary (ethanol-benzene-water), a five-component
    catalogue system (methanol, ethanol, acetone, benzene, water; 7 of its 10 pairs are catalogue records,
    the other 3 are announced ideal defaults) and a
    five-component system with RANDOM inline pair parameters (fully non-ideal), and UNIQUAC
    (the model of the two-liquid and decanter columns, whose analytic MESH Jacobian reads these
    derivatives) with RANDOM r, q and the full a + b T + c T^2 pair form, two and five components --
    analytic M_ik = N d ln gamma_i/d n_k (mole-number form: valid for every model, homogeneous in x
    or not) against a 4th-order central difference of ln gamma perturbing the mole numbers, every entry,
    relative error (entry-wise, floor 1e-2) < 1e-6;
  * the Gibbs-Duhem identity sum_i x_i M_ik = 0, the Euler identity sum_k x_k M_ik = 0 and the
    symmetry M_ik = M_ki below 1e-10;
  * the base-class DEFAULT (finite differences inside the model, what every
    other model gets) agrees with the analytic derivatives below 1e-4.

ARM enrtl-caloric (C715 E4-0e, test/enrtl_caloric_check.cpp): the enthalpy side
of the Austgen 1989 set.  The defect it would have caught: a d/dT of the set's
G* that drops the solvents' permittivity or density slope (or a sign) prices
H^ex wrong with every run still converging, and the heat of absorption of an
amine column moves by tens of kJ/mol with nothing failing.  Judged: H^ex
against a central FD of n G* / RT on T (1e-7), Gibbs-Helmholtz on every K the
set solves with (1e-7), the CO2 leg's dHdiss = R (C2 - C3 T - C4 T^2) of the
set's ln H, continuity to x_w -> 0, h^E,inf of MEA, the kernel cache.  PRINTED,
not judged (a prediction, nothing tuned): the differential heat of CO2
absorption at 40 C, 30 wt % MEA, beside Kim & Svendsen (2007) Table 1.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src", "src/thermo/activityCoefficient", "test/nrtl_derivatives_check.cpp",
              "src/thermo/electrolyte/ENRTLMixedAqueous.H", "src/thermo/electrolyte/ENRTLMixedAqueous.cpp",
              "test/enrtl_mixed_aqueous_check.cpp", "test/scratch/enrtl_eq9.py",
              "test/enrtl_speciation_check.cpp", "test/enrtl_caloric_check.cpp")
SYSTEMS = [
    ("binary", ["ethanol", "water"]),
    ("ternary", ["ethanol", "benzene", "water"]),
    ("five-catalogue", ["methanol", "ethanol", "acetone", "benzene", "water"]),
    ("five-random", ["--random", "5"]),
    ("uniquac-binary-random", ["--uniquac", "2"]),
    ("uniquac-five-random", ["--uniquac", "5"]),
]
LIMITS = {"dx_rel": 1e-6, "dT_rel": 1e-6, "default_vs_analytic": 1e-4, "euler": 1e-10, "gibbsDuhem": 1e-10, "symmetry": 1e-10}


def main():
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((root / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        return gatekit.verdict("check_activity_derivatives", ["no compiler or no libchoupo.so (make all)"], "")
    lib = libs[0]
    work = Path(tempfile.mkdtemp(prefix="actderiv_"))
    failures, lines = [], []
    try:
        exe = work / "nrtlderiv"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/nrtl_derivatives_check.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict("check_activity_derivatives",
                                   ["test/nrtl_derivatives_check.cpp did not compile: " + r.stderr[-800:]], "")
        for label, args in SYSTEMS:
            r = subprocess.run([str(exe), label, "200", "545", *args], capture_output=True, text=True,
                               timeout=300, cwd=str(root))
            m = re.search(r"^RESULT .*$", r.stdout, re.M)
            if r.returncode != 0 or not m:
                failures.append(f"{label}: the check did not run: {(r.stdout + r.stderr)[-400:]}")
                continue
            vals = {k: float(v) for k, v in re.findall(r"(\w+)=([0-9.eE+-]+)", m.group(0))
                    if k in LIMITS}
            if label != "five-catalogue" and "defaulted to IDEAL" in r.stdout:
                failures.append(f"{label}: a pair was ideal-defaulted (catalogue not resolved): the check would be vacuous")
            if not float(re.search(r"maxD=([0-9.eE+-]+)", m.group(0)).group(1)) > 0.05:
                failures.append(f"{label}: the derivatives are all ~0 (an ideal solution): the check is vacuous")
            bad = [f"{k} {vals[k]:.2e} >= {LIMITS[k]:.0e}" for k in LIMITS if not vals[k] < LIMITS[k]]
            if bad:
                failures.append(f"{label}: " + "; ".join(bad))
            lines.append(f"{label}: dx {vals['dx_rel']:.1e}, dT {vals['dT_rel']:.1e}, "
                         f"Gibbs-Duhem {vals['gibbsDuhem']:.1e}")
        # ARM enrtl-mixed-aqueous (C715 E4-0c).
        exe2, states = work / "enrtlmixed", work / "states.json"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/enrtl_mixed_aqueous_check.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe2)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            failures.append("enrtl-mixed-aqueous: test/enrtl_mixed_aqueous_check.cpp did not compile: "
                            + r.stderr[-800:])
        else:
            r = subprocess.run([str(exe2), str(states)], capture_output=True, text=True, timeout=300,
                               cwd=str(root))
            bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")]
            if r.returncode != 0 or bad or "PASS: 0 failure(s)" not in r.stdout:
                failures.append("enrtl-mixed-aqueous: " + ("; ".join(bad) or (r.stdout + r.stderr)[-400:]))
            r2 = subprocess.run([sys.executable, str(root / "test/scratch/enrtl_eq9.py"), str(states)],
                                capture_output=True, text=True, timeout=300, cwd=str(root))
            if r2.returncode != 0:
                failures.append("enrtl-mixed-aqueous: numpy eq 9 oracle: " + (r2.stdout + r2.stderr)[-400:])
            m = re.search(r"worst ([0-9.eE+-]+)", r2.stdout)
            lines.append("eNRTL Austgen kernel: "
                         + str(sum(ln.startswith("PASS ") for ln in r.stdout.splitlines()))
                         + " checks, numpy served " + (m.group(1) if m else "?"))
        # ARM enrtl-speciation (C715 E4-0d): the Austgen set inside the SpeciationSolver, warm
        # against cold, the solver/factory refusals, and the three builder-level refusals
        # (R-A4 NaOH bridging to a master the set lacks, R-A5 a molecular backbone beside the
        # set, R-A6 a case-local Henry pair beside the set) run on a minimal flash case.
        exe3 = work / "enrtlspec"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/enrtl_speciation_check.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe3)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            failures.append("enrtl-speciation: test/enrtl_speciation_check.cpp did not compile: " + r.stderr[-800:])
        else:
            r = subprocess.run([str(exe3), str(work / "spec_states.json")], capture_output=True, text=True,
                               timeout=600, cwd=str(root))
            bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")]
            if r.returncode != 0 or bad or "PASS: 0 failure(s)" not in r.stdout:
                failures.append("enrtl-speciation: " + ("; ".join(bad) or (r.stdout + r.stderr)[-400:]))
            lines.append("eNRTL Austgen speciation: "
                         + str(sum(ln.startswith("PASS ") for ln in r.stdout.splitlines())) + " checks")
        # ARM enrtl-caloric (C715 E4-0e): the identities of the set's enthalpy side; the heat of
        # absorption against Kim & Svendsen 2007 is read back into the summary, not judged.
        exe4 = work / "enrtlcal"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/enrtl_caloric_check.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe4)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            failures.append("enrtl-caloric: test/enrtl_caloric_check.cpp did not compile: " + r.stderr[-800:])
        else:
            r = subprocess.run([str(exe4)], capture_output=True, text=True, timeout=600, cwd=str(root))
            bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")]
            if r.returncode != 0 or bad or "RESULT pass=" not in r.stdout:
                failures.append("enrtl-caloric: " + ("; ".join(bad) or (r.stdout + r.stderr)[-400:]))
            q = re.findall(r"DHABS_L([0-9.]+)\s+-dH_abs ([0-9.]+) kJ/mol CO2.*Kim & Svendsen 2007: ([0-9.]+)",
                           r.stdout)
            lines.append("eNRTL Austgen caloric: "
                         + str(sum(ln.startswith("PASS ") for ln in r.stdout.splitlines())) + " checks; "
                         "-dH_abs 40 C 30 wt % (prediction vs Kim & Svendsen 2007) "
                         + ", ".join(f"L {a}: {b} vs {c}" for a, b, c in q))
        solve = sorted((root / "build").glob("*/choupoSolve"))
        if solve:
            probes = [("R-A4", "monoethanolamine CO2 water NaOH", "ionic eNRTL; set Austgen1989;", False),
                      ("R-A5", "monoethanolamine CO2 water", "ionic eNRTL; molecular NRTL; set Austgen1989;", False),
                      ("R-A6", "monoethanolamine CO2 water", "ionic eNRTL; set Austgen1989;", True)]
            nref = 0
            for tag, comps, am, henry in probes:
                d = work / ("ref_" + tag)
                for sub in ("0", "constant", "system"):
                    (d / sub).mkdir(parents=True)
                (d / (d.name + ".cho")).write_text("")
                (d / "constant/thermoPhysPropDict").write_text(
                    "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( " + comps + " );\n"
                    "equilibrium\n{\n    formulation electrolyteGammaPhi;\n    aqueous { activityModel { " + am + " } }\n"
                    "    vapour { fugacityModel idealGas; }\n    volatiles ( CO2 water monoethanolamine );\n}\n")
                if henry:
                    (d / "constant/parameters/Henry").mkdir(parents=True)
                    shutil.copy(root / "data/standards/parameters/Henry/CO2-water.dat",
                                d / "constant/parameters/Henry/CO2-water.dat")
                (d / "system/controlDict").write_text("application choupoSolve;\nverbosity 1;\n")
                (d / "system/flowsheetDict").write_text(
                    "units\n(\n    { name flash01; type isothermalFlash; in feed; outputs ( liquid vapor );\n"
                    "      operation { T 313.15 K; P 10.0 atm; } }\n);\n")
                feed = ("componentMolarFlows\n{\n    monoethanolamine 7.016 kmol/h;\n    CO2 3.0 kmol/h;\n"
                        "    water 55.508 kmol/h;\n" + ("    NaOH 0.1 kmol/h;\n" if "NaOH" in comps else "")
                        + "}\nT 313.15 K;\nP 1013250 Pa;\n")
                for st in ("feed", "liquid", "vapor"):
                    (d / "0" / st).write_text(feed)
                r = subprocess.run([str(solve[0])], capture_output=True, text=True, timeout=300, cwd=str(d))
                if r.returncode == 0 or ("[" + tag + "]") not in (r.stdout + r.stderr):
                    failures.append(f"enrtl-speciation: refusal {tag} did not fire by name (exit {r.returncode})")
                else:
                    nref += 1
            lines.append(f"eNRTL Austgen builder refusals R-A4/5/6: {nref}/3 fire by name")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict("check_activity_derivatives", failures,
                           "NRTL and UNIQUAC analytic mole-number-form d ln gamma/dn and d ln gamma/dT equal 4th-order central FD at 200 random states per system, "
                           "Gibbs-Duhem + Euler to 1e-10 (" + "; ".join(lines) + ")")


if __name__ == "__main__":
    sys.exit(main())
