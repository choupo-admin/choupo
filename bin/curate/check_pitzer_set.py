#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_pitzer_set -- the Pitzer parameter-SET home and its kernel leg (low-T L1a).

WHY.  A Pitzer set owns its records AND its Debye-Hueckel slope A_phi(T): its betas
were fitted against that slope, and a tree A_phi beside them is a hybrid of two fits.
The defects that are easy to write and invisible in a run: the set's A_phi missing at
one A site (F, the osmotic sum, E-theta), an invT2 derivative with the wrong power, a
closed set that silently reads a tree record, a refusal that never fires.  None moves
a closure.  test/pitzer_set_check.cpp writes the 1:1 single-salt Pitzer equations
itself (long double) and holds PitzerHMW(set) to them at 1e-13.

WHAT IT CHECKS.  Builds the probe against libchoupo, runs it from the repository root
(its fixture is the synthetic case tree test/fixtures/pitzerSet), and requires exit 0,
no FAIL row, PITZER_SET_OK, and every row named in REQUIRED: pinned equals the
hand-built kernel (ln gamma+- and phi), I1 (nine bases, invT2 against its closed form
and Richardson), I2 (A_phi(298.15 K) exactly 0.391475), and each refusal R-P1..R-P4
and the missing reason fired once, with a negative control.

NOT CHECKED: any measured value (the fixture's numbers are invented); a set shipped in
data/standards (none yet); the mixing terms theta/psi under a set (no member in the
fixture).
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
    "I2: aPhi(298.15 K) == 0.391475 exactly",
    "I1: every series is 0 at 298.15 K (9 bases)",
    "I1: dDelta vs Richardson, 9 bases x 3 T (relative)",
    "I1: d2Delta vs Richardson, 9 bases x 3 T (relative)",
    "I1: invT2 dDelta == -2/T^3 (relative)",
    "I1: invT2 d2Delta == 6/T^4 (relative)",
    "I1: the set's daPhi_dT vs Richardson of aPhi (relative)",
    "pinned: ln gamma+- of PitzerHMW(set) vs hand-built, 18 states",
    "pinned: osmotic coefficient of PitzerHMW(set) vs hand-built",
    "the set's A_phi and records move the answer vs the tree",
    "R-P1: a foreign ion (Mg) in a closed set refuses",
    "R-P1 control:",
    "R-P2: a member without the set's convention refuses at load",
    "R-P3: a second, different set refuses",
    "R-P3 control:",
    "R-P4: an unknown set refuses by name",
    "missing reason: select() with an empty reason refuses",
    "D6: ice toner32ToAnalytic vs ColdChem log K",
    "D6: ice toner32ToAnalytic vs eq 32 as printed",
    "D6: halite toner32ToAnalytic vs ColdChem log K",
    "D6: halite toner32ToAnalytic vs eq 32 as printed",
)


def main() -> int:
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        print("check_pitzer_set: no compiler or no libchoupo -- build first")
        return 1
    with tempfile.TemporaryDirectory(prefix="psc_") as td:
        exe = Path(td) / "psc"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/pitzer_set_check.cpp",
                            "-L", str(LIB), "-lchoupo", f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            print("check_pitzer_set: the probe did not compile\n" + r.stderr[-800:])
            return 1
        p = subprocess.run([str(exe), str(ROOT / "test/fixtures/pitzerSet")], cwd=ROOT,
                           capture_output=True, text=True, timeout=300)
    rows = [ln for ln in p.stdout.splitlines() if re.match(r"(PASS|FAIL) ", ln)]
    bad = [ln for ln in rows if ln.startswith("FAIL")]
    passed = [ln[5:] for ln in rows if ln.startswith("PASS")]
    missing = [n for n in REQUIRED if not any(ln.startswith(n) for ln in passed)]
    if p.returncode != 0 or bad or missing or "PITZER_SET_OK" not in p.stdout:
        print("check_pitzer_set: FAIL -- the Pitzer set leg left its hand-built kernel or a refusal is silent")
        for ln in bad:
            print("  -", ln)
        for n in missing:
            print("  - required row did not PASS:", n)
        if p.returncode != 0 and not bad:
            print("  - exit", p.returncode, (p.stderr or p.stdout)[-400:])
        return 1
    #  low-T L1b: the set-owned solids fixture, read from a run of choupoProps.
    with tempfile.TemporaryDirectory(prefix="psc_s_") as td:
        fx = Path(td) / "fx"
        #  C421 exception: the source is the fixture test/fixtures/pitzerSetSolids, not a catalogue case (see debt_registry.OWN_CASE_COPY)
        shutil.copytree(ROOT / "test/fixtures/pitzerSetSolids", fx)
        env = dict(__import__("os").environ, CHOUPO_HOME=str(ROOT))
        q = subprocess.run([str(LIB / "choupoProps")], cwd=fx, env=env,
                           capture_output=True, text=True, timeout=300)
    out = q.stdout
    si = [ln for ln in out.splitlines() if ln.startswith("  SI:")]
    names_ok = bool(si) and all(
        [t for t in ln.split()[1:] if not re.match(r"[-+]?\d", t)]
        == ["glauberite", "hydrohalite", "leonhardite"] for ln in si)
    l1b = {
        "the run exits 0": q.returncode == 0,
        "SI rows are exactly glauberite, hydrohalite, leonhardite (no other solid)": names_ok,
        "glauberite takes the set's log K(25 C) -5.2115": "SI_glauberite is on the constant of the Pitzer set Synth3: log K(25 C) -5.2115" in out,
        "leonhardite answers to the alias starkeyite": "(the set's name: starkeyite)" in out,
        "hydrohalite enters under the set (identity-only record)": "SI_hydrohalite is on the constant of the Pitzer set Synth3" in out,
        "no pH row under reportsPH no": "no pH -- the Pitzer set Synth3" in out,
        "an empty `complexes ( );` forms no complex": "no complex is formed" in out,
    }
    badl = [k for k, v in l1b.items() if not v]
    if badl:
        print("check_pitzer_set: FAIL -- L1b fixture (pitzerSetSolids):")
        for k in badl:
            print("  -", k)
        return 1
    pin = [ln for ln in passed if ln.startswith("pinned:")]
    worst = max(float(ln.split()[-2]) for ln in pin)
    print(f"check_pitzer_set: OK -- {len(passed)} rows: PitzerHMW(set) equals the hand-built 1:1 "
          f"single-salt kernel within {worst:.1e} (limit 1e-13) on a synthetic two-record closed set "
          "with an invT + invT2 A_phi; I1 (nine bases, invT2 against its closed form and Richardson) "
          "and I2 (A_phi(298.15 K) exact); R-P1, R-P2, R-P3, R-P4 and the missing reason each fire "
          "once.  NOT checked: any measured value; theta/psi under a set; a shipped set.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
