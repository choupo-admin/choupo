#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_uniquac_caloric -- a UNIQUAC liquid takes its heat of mixing exactly as an
NRTL liquid does, and only when every pair was fitted to measured heats (lote 56).

    bin/curate/check_uniquac_caloric.py [--rows]

WHY.  Lote 56 promoted UNIQUAC pairs fitted to bubble temperatures AND heats of
mixing, marked `calorimetricFit true;`.  The engine's switch existed only in
NRTL (src/thermo/activityCoefficient/NRTL.H), so the UNIQUAC records carried a
mark nothing read: the record said its heats entered the enthalpy, and they did
not.  UNIQUAC.H now carries the same switch.

DEFECT IT CATCHES.  The switch absent or wrong (the `switch` rows: before lote 56
the marked UNIQUAC binary and ternary read `off`); h^E entering H but not S, or
S but not H (the Gibbs-Helmholtz rows, the NRTL route's own test pattern of
check_henry_mixed_package, 1e-7); the package serving an h^E that is not the
model's -R T^2 d(sum x ln gamma)/dT (the `served` rows); a mixture with ONE
unmarked pair switched on (dict.uniquacMixed).  NRTL runs beside it as the
control.  MEASURED: for two promoted UNIQUAC records, read by name from the
catalogue, the mean |h^E(package) - h^E(measured)| over every heat of their
cases' articles (fetched, sha256-checked) must equal the record's own
`heatMeanAbsError` (the fit's figure, 1 J/mol or 2 %) and be at most 0.7 of
`heatMeanAbsErrorBefore`.

test/uniquac_caloric_check.cpp builds the packages of test/fixtures/
uniquac_caloric against build/ libchoupo.  NOT checked: any heat of mixing
outside the two pairs' measured span; a flash end to end (flash24-like cases
are NRTL).
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "build" / "linux64Gcc"
#  (catalogue record stem, the fixture dict, the component whose x the series gives)
MEASURED = (("benzene-ethanol", "dict.catalogue.benzene-ethanol", "ethanol"),
            ("nHeptane-nPropylAcetate", "dict.catalogue.nHeptane-nPropylAcetate", "nPropylAcetate"))
REQUIRED = tuple(f"switch dict.{d}" for d in ("uniquacCal", "uniquacUncal", "uniquacMixed",
                                              "uniquacAll3", "nrtlCal", "nrtlUncal")) + tuple(
    f"{w}, {c}" for c in ("calorimetric UNIQUAC", "uncalorimetric UNIQUAC",
                          "calorimetric UNIQUAC ternary", "calorimetric NRTL", "uncalorimetric NRTL")
    for w in ("Gibbs-Helmholtz H = -T^2 d(G/T)/dT", "Gibbs-Helmholtz S = -dG/dT",
              "served h^E = model h^E"))


def word(text, key):
    m = re.search(r"(^|\s)%s\s+\"?([^;\"]+?)\"?\s*;" % re.escape(key), text)
    return m.group(2).strip() if m else None


def heat_series(stem, comp, td):
    """One file of `T x h^E` rows from every heat extract of the pair's case."""
    case = ROOT / "data" / "curation" / "heats" / stem
    p = subprocess.run([sys.executable, "-I", str(ROOT / "bin" / "choupo-curate"), "fetch", str(case)],
                       capture_output=True, text=True, timeout=900)
    if p.returncode != 0:
        return None, f"fetch of {case.relative_to(ROOT)} exited {p.returncode}"
    rows = []
    for f in sorted((case / "constant" / "archiveExtracts").glob("*-HE-*.dat")):
        t = f.read_text()
        cols = re.findall(r"name\s+([^;\s]+)\s*;", t[t.index("columns"):t.index("\ndata")])
        if cols[:3] != ["T", f"x[{comp}]", "H_E"]:
            return None, f"{f.name}: columns {cols[:3]}, expected T x[{comp}] H_E"
        body = t[t.index("\ndata"):]
        rows += [l.split()[:3] for l in body.splitlines() if l.strip() and l.strip()[0].isdigit()]
    out = Path(td) / f"{stem}.he"
    out.write_text("".join(" ".join(r) + "\n" for r in rows))
    return out, len(rows)


def main() -> int:
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        print("check_uniquac_caloric: FAIL -- no compiler or no libchoupo; build first")
        return 1
    fails = []
    with tempfile.TemporaryDirectory(prefix="ucc_") as td:
        args = []
        for stem, d, comp in MEASURED:
            f, n = heat_series(stem, comp, td)
            if f is None:
                fails.append(n)
                continue
            args += [d, comp, str(f)]
        exe = Path(td) / "ucc"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/uniquac_caloric_check.cpp", "-L", str(LIB), "-lchoupo",
                            f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            print("check_uniquac_caloric: FAIL -- the probe did not compile\n" + r.stderr[-1200:])
            return 1
        p = subprocess.run([str(exe)] + args, cwd=ROOT, capture_output=True, text=True, timeout=600)
    rows = [l for l in p.stdout.splitlines() if re.match(r"(PASS|FAIL) ", l)]
    fails += [l for l in rows if l.startswith("FAIL")]
    passed = [l[5:] for l in rows if l.startswith("PASS")]
    fails += [f"required row did not PASS: {n}" for n in REQUIRED
              if not any(l.startswith(n) for l in passed)]
    measured = []
    for stem, d, comp in MEASURED:
        ln = next((l for l in passed if l.startswith(f"measured heats, {d} ")), None)
        if ln is None:
            fails.append(f"{stem}: no measured row")
            continue
        got = float(re.search(r"meanAbs (\S+)", ln).group(1))
        omit = float(re.search(r"h\^E omitted: (\S+)", ln).group(1))
        rec = (ROOT / "data" / "standards" / "parameters" / "UNIQUAC" / f"{stem}.dat").read_text()
        cur = rec[rec.index("\ncuration"):]
        want = float(word(cur, "heatMeanAbsError").split()[0])
        before = float(word(cur, "heatMeanAbsErrorBefore").split()[0])
        if abs(got - want) > max(1.0, 0.02 * want):
            fails.append(f"{stem}: the package's h^E misses the measured heats by {got:.1f} J/mol, the "
                         f"record's fit says {want:.1f} J/mol -- the switch serves another h^E")
        if got > 0.7 * before:
            fails.append(f"{stem}: {got:.1f} J/mol against {before:.1f} J/mol before the joint fit")
        measured.append(f"{stem} {got:.1f} J/mol (record {want:.1f}, h^E omitted {omit:.0f}, "
                        f"bubble-only record {before:.0f})")
    if p.returncode != 0 or fails or "UNIQUAC_CALORIC_OK" not in p.stdout:
        print("check_uniquac_caloric: FAIL")
        for f in fails:
            print("  -", f)
        if p.returncode not in (0, 1):
            print("  - exit", p.returncode, (p.stderr or p.stdout)[-600:])
        return 1
    if "--rows" in sys.argv:
        print("\n".join(rows))
    print(f"check_uniquac_caloric: OK -- {len(passed)} rows: the UNIQUAC switch is on only when every "
          "pair is marked (binary, ternary with one unmarked pair off), as NRTL's; H = -T^2 d(G/T)/dT "
          "and S = -dG/dT of the liquid to 1e-7 for UNIQUAC and the NRTL control, the unmarked gap "
          "exactly h^E, the served h^E the model's own; measured heats of mixing, mean |dH| of the "
          "package: " + "; ".join(measured) + ".  NOT checked: heats outside the measured span; a "
          "UNIQUAC flash end to end.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
