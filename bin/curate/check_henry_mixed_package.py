#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_henry_mixed_package -- a PACKAGE built from the `solutes` group grammar
serves the mixed-solvent Henry rule on every equilibrium path, and each
consumer that cannot serve it refuses by name (C729 S2; Theory Guide
sec:henry-mixed).

DEFECTS IT CATCHES (the second was run once by hand as a sabotage: both
partner rows failed, 4.6e-3 and 2.2e-4, then restored by edit and rebuilt):
  * the solute's K formed from a Psat or from the single-solvent constant
    instead of gamma * H_r (the K rows fail);
  * the decorator returning the inner model's gamma for the solvents, i.e.
    the Gibbs-Duhem partner dropped on the K path (the partner rows fail);
  * the named liquid phases pricing the solute on the 1 Pa reference while
    the VL path uses H_mix (the named-phase rows fail);
  * a group read under a formulation that ignores it, a missing record or a
    record with v_inf (the refusal rows fail);
  * C729 S3: the caloric split of sec:henry-mixed broken -- the solute's leg
    not referenced to r, hHenry (the measured heat of the solvent change)
    dropped or put behind the calorimetric gate, the inner h^E weighted
    other than (x_S+ - x_H).  The served-value rows fail, and the PACKAGE-
    LEVEL Gibbs-Helmholtz rows (H = -T^2 d(G/T)/dT, S = -dG/dT by central
    difference at x_H = 0.02 over benzene (+6000 J/mol) and water (-4659))
    fail: run once as a sabotage with hHenry removed from H and S, restored
    by edit, rebuilt.  The uncalorimetric NRTL row asserts its gap IS the
    unfitted (x_S+ - x_H) h^E, the announced omission, and nothing else.
None of these moves a closure.  test/henry_mixed_package_check.cpp builds
the packages of test/fixtures/henry_mixed and forms every hand value from
the records and from a second package holding the solvents alone.

NOT checked: any measured solubility (the H2-benzene record is a fixture,
not data); the flash and the units end to end (a scratch VLLE flash closed
mass, element and energy when S3 landed; the witness case is S5).
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "build/linux64Gcc"

REQUIRED = (
    "predicates: isHenrySolute false, isMixedHenrySolute true, solventName empty",
    "K of H2 = H_mix/(phi P), benzene-rich",
    "K of H2 = H_mix/(phi P), water-rich",
    "partner term of the solvents' K, benzene-rich",
    "partner term of the solvents' K, water-rich",
    "K(i) equals Kvec for H2, benzene-rich",
    "sum x ln gamma identity, benzene-rich",
    "named phases: f_H2/x = H_mix in each liquid",
    "LL partition of H2 = H_mix(organic)/H_mix(aqueous)",
    "liquid reference fugacity of H2 = H in the first declared solvent",
    "LL stability with H2 present",
    "one declared solvent + a spectator: K of H2",
    "ideal inner model: modelName is never 'ideal'",
    "domain: gamma finite on x_H in [0, 1]",
    "refusal: a converged liquid with x_H > 0.5",
    "refusal: the group under phiPhi",
    "refusal: a missing (solute, solvent) record",
    "refusal: a record with v_inf / margulesA",
    "refusal: a solute that is also a solvent",
    "refusal: a key outside the grammar",
    "refusal: a solvents list under diluteSolution",
    "liquid enthalpy of a group solute: served (r-leg + hHenry), benzene-rich",
    "liquid enthalpy of a group solute: served (r-leg + hHenry), water-rich",
    "liquid entropy of a group solute: served (r-leg + hHenry/T), benzene-rich",
    "liquid entropy of a group solute: served (r-leg + hHenry/T), water-rich",
    "Gibbs-Helmholtz H = -T^2 d(G/T)/dT, ideal inner",
    "Gibbs-Helmholtz S = -dG/dT, ideal inner",
    "Gibbs-Helmholtz H = -T^2 d(G/T)/dT, calorimetric NRTL inner",
    "Gibbs-Helmholtz S = -dG/dT, calorimetric NRTL inner",
    "Gibbs-Helmholtz H = -T^2 d(G/T)/dT, uncalorimetric NRTL inner",
    "Gibbs-Helmholtz S = -dG/dT, uncalorimetric NRTL inner",
    "h - T s = sum x mu",
    "refusal: a one-solvent unit",
    "refusal: ion diffusivity factor with no composition",
)


def main() -> int:
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        print("check_henry_mixed_package: no compiler or no libchoupo -- build first")
        return 1
    with tempfile.TemporaryDirectory(prefix="hmp_") as td:
        exe = Path(td) / "hmp"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/henry_mixed_package_check.cpp",
                            "-L", str(LIB), "-lchoupo", f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            print("check_henry_mixed_package: the probe did not compile\n" + r.stderr[-1200:])
            return 1
        p = subprocess.run([str(exe)], cwd=ROOT, capture_output=True, text=True, timeout=300)
    rows = [ln for ln in p.stdout.splitlines() if re.match(r"(PASS|FAIL) ", ln)]
    bad = [ln for ln in rows if ln.startswith("FAIL")]
    passed = [ln[5:] for ln in rows if ln.startswith("PASS")]
    missing = [name for name in REQUIRED if not any(ln.startswith(name) for ln in passed)]
    if p.returncode != 0 or bad or missing or "HENRY_MIXED_PACKAGE_OK" not in p.stdout:
        print("check_henry_mixed_package: FAIL -- the package does not serve the mixed-solvent "
              "Henry group as its rule states, or a consumer no longer refuses it by name")
        for ln in bad:
            print("  -", ln)
        for name in missing:
            print("  - required row did not PASS:", name)
        if p.returncode != 0 and not bad:
            print("  - exit", p.returncode, (p.stderr or p.stdout)[-600:])
        return 1
    if "--rows" in sys.argv:
        print("\n".join(rows))

    def first(name):
        ln = next(ln for ln in passed if ln.startswith(name))
        return float(ln[len(name):].split()[0])

    worst_k = max(first(n) for n in REQUIRED if n.startswith("K of H2"))
    worst_p = max(first(n) for n in REQUIRED if n.startswith("partner term"))
    n_ref = sum(1 for n in REQUIRED if n.startswith("refusal"))
    print(f"check_henry_mixed_package: OK -- {len(passed)} rows on H2 + benzene + water (NRTL): K of the "
          f"solute equals H_mix/(phi P) within {worst_k:.1e} and the solvents' partner term within "
          f"{worst_p:.1e} in a benzene-rich and a water-rich liquid, against values formed from the "
          "records and the solvents' model alone; the named liquid phases and the LL partition on the "
          f"same fugacity; an ideal inner model is not 'ideal'; {n_ref} refusals trip by name.  NOT "
          "checked: any measured solubility (the H2-benzene record is a fixture); a flash end to end "
          "(the caloric leg of a group solute is refused).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
