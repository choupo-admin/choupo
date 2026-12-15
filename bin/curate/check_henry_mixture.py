#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_henry_mixture -- the mixed-solvent Henry kernel is the derivative of
ONE Gibbs function (C729 S1).

WHY.  src/thermo/henrysLaw/HenryMixture.cpp writes the Henry constant of a gas
in a MIXED solvent,  ln H_mix = sum x'_j ln H_j - g^E(x'')/RT  (Poling,
Prausnitz & O'Connell 5th ed., Eq. 8-11.8), and the term Gibbs-Duhem then puts
in every solvent's activity coefficient.  The two defects that are easy to
write and invisible in a run are:
  * the SIGN of g^E (plus instead of minus): H_mix off by exp(2 g^E/RT) exactly
    where the solvents are far from ideal, the liquid-liquid case;
  * a MISSING PARTNER TERM in the solvents' gamma: the solute's K and the
    solvents' K then stand on two different surfaces (0.06-0.08 in ln gamma of
    a solvent at 5 % solute).
Neither moves a closure.  test/henry_mixture_check.cpp writes the Gibbs
function itself (closed-form g^E, long double, never the kernel) and holds the
kernel's chemical potentials to its finite-difference derivative.

WHAT IT CHECKS.  Builds the probe with the kernel's SOURCE (so a stale library
cannot answer for it) against libchoupo (for HenrysLaw, the single-solvent
reference), runs it from the repository root, and requires exit 0, no FAIL
row, the final HENRY_MIXTURE_OK line, and every row named in REQUIRED:
mu = dG/dn for solutes and solvents (1e-9) and Euler's sum (1e-13) on a
Margules pair inside its liquid-liquid region, on three solvents, and on three
solvents + a spectator; the Margules closed form; ONE SOLVENT bit-equal to the
single-solvent formula (H_mix = H_r, gamma = 1, partner = 0, hHenry = 0); the
domain (finite on x_S+ in [0, 1], x_S = 0 and x_H > 0.5 refused by name, the
malformed calls refused by name); the size of the partner term; the caloric
split by Gibbs-Helmholtz.

VERIFIED AGAINST (by hand, 2026-12-15): `- r.gE` -> `+ r.gE` in evaluate()
fails the solute mu rows (1.07), Euler, both Margules rows and the
Gibbs-Helmholtz row; deleting the partner (`d += 0.0 * xi * term`) fails the
three solvent mu rows (0.081, 0.041, 0.048) and the size row, and NOT Euler:
the partner adds exactly zero to sum x ln gamma, which is why a direct-G
objective cannot see it.

NOT CHECKED: any measured solubility (no anchor in this slice), and nothing of
ThermoPackage: no package reads the kernel yet.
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
    "margulesLLE mu=dG/dn solutes",
    "margulesLLE mu=dG/dn solvents",
    "margulesLLE Euler G-sum(n mu)",
    "threeSolvents mu=dG/dn solvents",
    "spectator mu=dG/dn solutes",
    "spectator mu=dG/dn solvents",
    "spectator Euler G-sum(n mu)",
    "margules closed form x1 lnH1+x3 lnH3-a x1 x3",
    "one solvent bit-equal (H_mix=H_r, gamma=1, D=0, hHenry=0)",
    "domain: finite on x_S+ in [0,1], both ends",
    "domain: x_S = 0 and x_H > 0.5 refused by name",
    "partner size at x_H=0.05 in [0.055, 0.085]",
    "gibbs-helmholtz h_excess (relative)",
)


def main() -> int:
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        print("check_henry_mixture: no compiler or no libchoupo -- build first")
        return 1
    with tempfile.TemporaryDirectory(prefix="hmc_") as td:
        exe = Path(td) / "hmc"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/henry_mixture_check.cpp",
                            "src/thermo/henrysLaw/HenryMixture.cpp",
                            "-L", str(LIB), "-lchoupo", f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            print("check_henry_mixture: the probe did not compile\n" + r.stderr[-800:])
            return 1
        p = subprocess.run([str(exe)], cwd=ROOT, capture_output=True, text=True, timeout=300)
    rows = [ln for ln in p.stdout.splitlines() if re.match(r"(PASS|FAIL) ", ln)]
    bad = [ln for ln in rows if ln.startswith("FAIL")]
    passed = [ln[5:] for ln in rows if ln.startswith("PASS")]
    missing = [name for name in REQUIRED if not any(ln.startswith(name) for ln in passed)]
    if p.returncode != 0 or bad or missing or "HENRY_MIXTURE_OK" not in p.stdout:
        print("check_henry_mixture: FAIL -- the kernel is not the derivative of its Gibbs function "
              "(a wrong sign of g^E fails the solute rows, a missing partner term the solvent rows)")
        for ln in bad:
            print("  -", ln)
        for name in missing:
            print("  - required row did not PASS:", name)
        if p.returncode != 0 and not bad:
            print("  - exit", p.returncode, (p.stderr or p.stdout)[-400:])
        return 1

    def value(name):
        ln = next(ln for ln in passed if ln.startswith(name))
        return float(ln[len(name):].split()[0])

    worst_mu = max(abs(value(n)) for n in REQUIRED if "mu=dG/dn" in n)
    worst_euler = max(abs(value(n)) for n in REQUIRED if "Euler" in n)
    print(f"check_henry_mixture: OK -- {len(passed)} rows: mu = dG/dn of solutes and solvents within "
          f"{worst_mu:.1e} (limit 1e-9) and Euler within {worst_euler:.1e} on a Margules pair inside "
          "its LL region, three solvents, and three solvents + a spectator; Margules closed form; one "
          "solvent bit-equal to the single-solvent formula; domain finite on x_S+ in [0, 1] and "
          "refused by name; partner term 0.06-0.08 at 5 % solute.  NOT checked: any measured "
          "solubility; no package reads the kernel yet.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
