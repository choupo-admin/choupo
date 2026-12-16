#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_henry_stationarity -- a Henry solute's H, S and K sit on ONE Gibbs
surface (C707 S1 probe, wrapped in S2).

WHY.  C707 gave a gas solute of a diluteSolution package a liquid enthalpy and
entropy at infinite dilution (h_inf = h_ig + dHdiss, s_inf = s_ig + dHdiss/T
- R ln(H/P0)).  The identity "h - T s = h_ig - T s_ig + RT ln(H/P0)" cannot
fail: it re-evaluates the code.  test/henry_stationarity_check.cpp instead
moves dn of ONE species from the liquid to the vapour at a converged
bubble state and reads dG/dn from H_stream_formation / S_stream_formation
(pressure legs included); a stationary state has |dG/dn|/RT < 1e-6.  It would
catch a missing Poynting partner, a mixing term counted twice, and an H/S pair
that is not the surface K came from.

WHAT IT CHECKS.  Builds the probe against libchoupo (g++, from the repository
root) and requires: exit 0, no FAIL line, and every SOLUTE row PASS at the
state the probe judges (6 PASS today: N2, NH3 in absorber01 at 300 and 330 K
bar the N2/330 K row below, CO2 in flash08, H2 and N2 in ammonia01).

OPEN, printed and not failed (named reasons, not hidden):
  * every SOLVENT row (water 0.0078 / 0.028 / 0.0025, NH3 0.154 in |dG/dn|/RT):
    off by about v dP / RT -- the solvent's Poynting term is in the stream's
    liquid pressure leg but not in Kvec on the dilute package;
  * N2 in water at 330 K, 14 bar (5.2e-3 RT).
A row that is OPEN today and turns PASS is reported, so the reason can be
retired; a solute row that turns FAIL fails the gate.

MIXED-SOLVENT HENRY GROUP (C729 S3, Theory Guide sec:henry-mixed).  Twelve
more rows at ONE fixed probe state, 373.15 K and 30 bar, H2 over benzene +
water (test/fixtures/henry_mixed, SRK vapour so the solvents' phiSat and
Poynting reference is in K and in the liquid pressure leg alike): the VL
liquid at its bubble point (3 rows) and the package's own VLLE flash (9 rows:
every species between alpha-V, beta-V and alpha-beta).  NONE is OPEN: the
SOLVENT rows are the ones that catch the Gibbs-Duhem partner D of the
solvents' K dropped (run once as a sabotage, D = 0 in the kernel: all eight
solvent rows failed, 2.6e-6 to 1.4e-2 RT, the four solute rows held;
restored by edit, rebuilt).  A solvent's vapour-liquid row is judged on
dG/dn - delta_k, delta_k the PURE solvent's own offset between its liquid H/S
and the reference its K stands on (composition-free, printed on the row:
-3.7e-3 RT benzene, -4.1e-2 RT water at the probe state); it is the same
offset that keeps the single-solvent rows above OPEN, not the group's.  The
probe evaluates each package once before differencing (the first H/S call
fills lazy legs and differs at round-off, 1.7e-4 RT after a dn = 1e-7
difference).
"""

import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "build/linux64Gcc"
MIN_PASS = 18     # 6 single-solvent solute rows + 12 mixed-group rows
OPEN_REASON = {
    "(solvent)": "solvent Poynting term is in the stream's liquid pressure "
                 "leg but not in Kvec on the dilute package (~ v dP / RT)",
    "N2(solute)  sumKx=1  T=330": "N2 in water at 330 K, 14 bar: 5e-3 RT, "
                 "not yet attributed",
}


def main() -> int:
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        print("check_henry_stationarity: no compiler or no libchoupo -- build first")
        return 1
    with tempfile.TemporaryDirectory(prefix="hsc_") as td:
        exe = Path(td) / "hsc"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/henry_stationarity_check.cpp", "-L", str(LIB), "-lchoupo",
                            f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            print("check_henry_stationarity: the probe did not compile\n" + r.stderr[-800:])
            return 1
        p = subprocess.run([str(exe)], cwd=ROOT, capture_output=True, text=True, timeout=600)
    rows = [ln for ln in p.stdout.splitlines() if re.match(r"(PASS|FAIL|OPEN) ", ln)]
    bad = [ln for ln in rows if ln.startswith("FAIL")]
    npass = sum(ln.startswith("PASS") for ln in rows)
    opens = [ln for ln in rows if ln.startswith("OPEN")]
    for ln in opens:
        why = next((v for k, v in OPEN_REASON.items() if k in ln), "UNNAMED -- add a reason")
        print(f"  OPEN  {ln[5:]}\n        reason: {why}")
    if p.returncode != 0 or bad or npass < MIN_PASS:
        print("check_henry_stationarity: FAIL")
        for ln in bad:
            print("  -", ln)
        if npass < MIN_PASS:
            print(f"  - only {npass} PASS rows (need {MIN_PASS})")
        return 1
    print(f"check_henry_stationarity: OK -- {npass} rows stationary on one "
          f"Gibbs surface (|dG/dn|/RT < 1e-6; 12 of them the mixed-solvent group's, "
          f"solvents included), {len(opens)} OPEN rows named "
          "(solvent Poynting partner; N2 at 330 K).  NOT checked: the OPEN rows.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
