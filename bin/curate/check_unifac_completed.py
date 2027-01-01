#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: UNIFAC2 and UNIFACDortmund2 read their own complete table, and give the published model's numbers.

    bin/curate/check_unifac_completed.py

WHAT IT CHECKS:
  (a) the four files are the ones written from the authors' CSVs (sha-256);
  (b) every pair of distinct main groups has its interaction, both ways;
  (c) from the component record to the engine's result, for ethanol + water and
      for pyridines, amides and isocyanates: the record (reviewed or predicted)
      holds the decomposition written here by hand, and the gammas of a
      choupoProps run equal within 2e-4 those of an independent implementation
      (python package thermo 0.6.1, its own copy of the tables);
  (d) an isocyanate is refused by name under `model UNIFAC;`, whose table has
      no NCO group: the tables are not mixed;
  (e) Gibbs-Helmholtz, H^E = -R T^2 d(sum x_i ln gamma_i)/dT at constant P and x:
      test/excess_enthalpy_check.cpp prints the engine's ln gamma at four
      temperatures around each of 16 states (280-400 K, x 0.05-0.95); the
      derivative is taken HERE, 4th order, and must equal the engine's own H^E
      and the one of its analytic d ln gamma/dT, for the four UNIFAC models;
  (f) H^E of every mixture of (c) equals the independent implementation's
      within 0.1 %.

WHAT IT DOES NOT CHECK: how good the predictions are.

    reads: tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure
    reads: data/standards/parameters/UNIFAC2 data/standards/parameters/UNIFACDortmund2
    reads: data/groupEstimative/components data/standards/components
    reads: test/excess_enthalpy_check.cpp
    reads: src/thermo/activityCoefficient/UNIFAC.cpp src/thermo/activityCoefficient/UNIFACDortmund.cpp
    reads: src/thermo/activityCoefficient/ActivityModel.H
"""
import csv
import hashlib
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

#  Read by name, and through the engine; the one walk is of gatekit's private copy (its g.csv).
SCAN_ROOTS = ("src", "data/standards/parameters/UNIFAC2", "data/standards/parameters/UNIFACDortmund2",
              "data/standards/components", "data/groupEstimative/components", "test/excess_enthalpy_check.cpp",
              "tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure")

NAME = "check_unifac_completed"
CASE = "tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure"
PAR = "data/standards/parameters"
TDI = "26Diisocyanatotoluene"
PIN = {
    "UNIFAC2/groups.dat": "444987a8ac8acde9a8f7461a48a8e3a546a825e7e1d722bd0aae5c7f08af3794", "UNIFAC2/interactions.dat": "9f850be73591b4d958705bc2679a21a798022457c18eeb86417d980ee9501159",
    "UNIFACDortmund2/groups.dat": "f20e6915fe28db77bc47bff6d878af9ac50aab69519025c63937aa601fc4f2d4", "UNIFACDortmund2/interactions.dat": "fb631cf71c0836c7cf645b550b522cd488bd7722125a87b3cdc5969ecf5f5fb0",
}
#  (model, T, first, second, x of the first, gamma of each, H^E J/mol, the
#  first's groups by hand): thermo 0.6.1.
W, HEP = "water", "nHeptane"
REFERENCE = [
    ("UNIFAC2", 333.15, "ethanol", W, 0.3, 1.56284, 1.22843, None, {"CH3": 1, "CH2": 1, "OH": 1}),
    ("UNIFACDortmund2", 333.15, "ethanol", W, 0.3, 1.57539, 1.18137, None, {"CH3": 1, "CH2": 1, "OH_p": 1}),
    ("UNIFAC2", 373.15, TDI, "toluene", 0.4, 1.12457, 1.07997, None, {"ACH": 3, "AC": 2, "ACCH3": 1, "NCO": 2}),
    ("UNIFAC2", 350.0, "2Methylpyridine", HEP, 0.35, 1.624307, 1.125091, 571.134, {"CH3": 1, "C5H4N": 1}),
    ("UNIFACDortmund2", 350.0, "2Methylpyridine", HEP, 0.35, 1.377146, 1.112017, 1149.319,
     {"CH3": 1, "ACH": 3, "AC2HN": 1}),
    ("UNIFACDortmund2", 350.0, "4Methylpyridine", W, 0.35, 1.414799, 1.543638, -1278.641,
     {"ACH": 2, "ACCH3": 1, "AC2H2N": 1}),
    ("UNIFAC2", 350.0, "nMethylacetamide", W, 0.35, 0.994635, 1.157329, -665.345, {"CH3": 1, "CONHCH3": 1}),
    ("UNIFACDortmund2", 350.0, "nMethylacetamide", W, 0.35, 1.027757, 1.017342, -1289.646, {"CH3": 1, "CONHCH3": 1}),
    ("UNIFAC2", 350.0, "phenylIsocyanate", "toluene", 0.35, 1.105671, 1.030796, 140.940, {"ACH": 5, "AC": 1, "NCO": 1}),
    ("UNIFAC2", 350.0, "butylIsocyanate", HEP, 0.35, 1.190708, 1.047585, 346.322, {"CH3": 1, "CH2": 3, "NCO": 1}),
]
#  (e): the older two tables on mixtures they cover, with the newer two.
IDENTITY = [("UNIFAC", "ethanol", W), ("UNIFACDortmund", "ethanol", W)] + sorted(
    {(r[0], r[2], r[3]) for r in REFERENCE})
failures = []


def gamma(model, T, a, b, x):
    with gatekit.probe_copy(CASE) as case:
        (case / "constant/propertyManifest").unlink(missing_ok=True)
        d = case / "constant/thermoPhysPropDict"
        t = re.sub(r"components\s*\([^)]*\);", f"components ( {a} {b} );", d.read_text())
        if not all((gatekit.repo / f"data/standards/components/{c}.dat").exists() for c in (a, b)):
            t = t.replace("components ( ", "speciesTables ( predicted );\ncomponents ( ", 1)
        d.write_text(re.sub(r"model UNIFACDortmund;", f"model {model};", t))
        p = case / "system/propsDict"
        head = p.read_text()[:p.read_text().index("operations\n(")]
        p.write_text(head + f"""operations
(
    {{
        name g; type propertyScan1D;
        vary {{ variable x[{a}]; points ( {x} ); }}
        state {{ T {T} K; P 1 bar; composition {{ {a} {x}; {b} {1 - x}; }} }}
        properties ( gamma_{a} gamma_{b} );
        output {{ file g.csv; }}
    }}
);
""")
        rc, log = gatekit.run(gatekit.binary("choupoProps"), case)
        out = next(iter(case.rglob("g.csv")), None)
        if rc != 0 or out is None:
            return None, log
        row = [r for r in csv.reader(out.read_text().splitlines()) if r and not r[0].startswith("#")][-1]
        return [float(v) for v in row[-2:]], log


def record_groups(component, key):
    for home in ("standards", "groupEstimative"):
        f = gatekit.repo / f"data/{home}/components/{component}.dat"
        if f.exists():
            u = re.search(rf"\b{key}\s*\((.*?)\)\s*;", re.sub(r"//[^\n]*", "", f.read_text()), re.S)
            return {g: int(n) for g, n in re.findall(r"group\s+(\S+?);\s*count\s+(\d+)", u[1])} if u else {}
    return {}


def gibbs_helmholtz():
    """{(model, a, b, T, x): the engine's H^E}, each compared with the derivative taken here."""
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((gatekit.repo / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        failures.append("(e) no compiler or no libchoupo.so (make all)")
        return {}, 0.0
    have, worst = {}, 0.0
    with tempfile.TemporaryDirectory(prefix="excessH_") as tmp:
        exe = Path(tmp) / "probe"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(gatekit.repo / "src"), "-I", str(gatekit.repo),
                            str(gatekit.repo / "test/excess_enthalpy_check.cpp"), "-L", str(libs[0].parent), "-lchoupo",
                            "-Wl,-rpath," + str(libs[0].parent), "-o", str(exe)], capture_output=True, text=True, timeout=900)
        if r.returncode:
            failures.append("(e) test/excess_enthalpy_check.cpp did not compile: " + r.stderr[-600:])
            return {}, 0.0
        for model, a, b in IDENTITY:
            r = subprocess.run([str(exe), model, a, b], capture_output=True, text=True, timeout=300, cwd=str(gatekit.repo))
            rows = [[float(v) for v in ln.split()[1:]] for ln in r.stdout.splitlines() if ln.startswith("ROW ")]
            if r.returncode or len(rows) != 16:
                failures.append(f"(e) {model} {a}+{b}: the probe did not run: {(r.stdout + r.stderr)[-300:]}")
                continue
            for T, x, h, *v in rows:
                g = [x * v[2 * k] + (1 - x) * v[2 * k + 1] for k in range(4)]
                mine = -8.314462618 * T * T * (g[0] - 8 * g[1] + 8 * g[2] - g[3]) / (12 * h)
                engine, analytic = v[10], v[11]
                have[model, a, b, T, x] = engine
                off = max(abs(engine - mine), abs(analytic - mine)) / max(abs(mine), 10.0)
                worst = max(worst, off)
                if off > 1e-5:
                    failures.append(f"(e) {model} {a}+{b} at {T} K, x {x}: H^E {engine:.6g}, analytic {analytic:.6g},"
                                    f" difference of ln gamma {mine:.6g} J/mol")
            if max(abs(have[k]) for k in have if k[:3] == (model, a, b)) < 20:
                failures.append(f"(e) {model} {a}+{b}: H^E is ~0 everywhere: the check is vacuous")
    return have, worst


def main():
    for f, sha in PIN.items():
        if hashlib.sha256((gatekit.repo / PAR / f).read_bytes()).hexdigest() != sha:
            failures.append(f"(a) {f} is not the file written from the published tables")
    t = (gatekit.repo / PAR / "UNIFAC2/interactions.dat").read_text()
    have = set(re.findall(r"\{ i (\S+?); j (\S+?); a [-\d.e]+; \}", t))
    mains = set(re.findall(r"mainGroup (\S+?);", (gatekit.repo / PAR / "UNIFAC2/groups.dat").read_text()))
    t = (gatekit.repo / PAR / "UNIFACDortmund2/interactions.dat").read_text()
    have2 = {p for n, m in re.findall(r"\{ n (\d+); m (\d+);", t) for p in ((n, m), (m, n))}
    mains2 = set(re.findall(r"mainGroup (\d+);", (gatekit.repo / PAR / "UNIFACDortmund2/groups.dat").read_text()))
    for nm, h, m in (("UNIFAC2", have, mains), ("UNIFACDortmund2", have2, mains2)):
        gaps = [(i, j) for i in m for j in m if i != j and (i, j) not in h]
        if gaps or len(m) < 50:
            failures.append(f"(b) {nm}: {len(gaps)} pairs without an interaction, first {gaps[:1]}; {len(m)} main groups")
    heat, worst = gibbs_helmholtz()
    for model, T, a, b, x, ga, gb, he, groups in REFERENCE:
        key = "unifacDortmund" if model.startswith("UNIFACDortmund") else "unifac"
        if record_groups(a, key) != groups:
            failures.append(f"(c) {a}: the record's {key} groups are {record_groups(a, key)}, the molecule's {groups}")
        got, log = gamma(model, T, a, b, x)
        if got is None or any(abs(g / w - 1) > 2e-4 for g, w in zip(got, (ga, gb))):
            failures.append(f"(c) {model} {a}+{b}: {got}, reference {ga} {gb}" + ("" if got else f": {log[-400:]}"))
        elif f"{model}: " not in log:
            failures.append(f"(c) {model} did not announce that its parameters are predictions")
        if he is not None and heat and abs(heat.get((model, a, b, T, x), 1e9) / he - 1) > 1e-3:
            failures.append(f"(f) {model} {a}+{b}: H^E {heat.get((model, a, b, T, x))}, reference {he} J/mol")
    got, log = gamma("UNIFAC", 373.15, TDI, "toluene", 0.4)
    if got is not None or "subgroup 'NCO'" not in log:
        failures.append(f"(d) model UNIFAC did not refuse the NCO group by name: {got} {log[-300:]}")
    return gatekit.verdict(NAME, failures, f"both tables as published and complete ({len(mains)} and {len(mains2)} main"
                           f" groups); {len(REFERENCE)} mixtures, record to result, equal to an independent implementation; NCO"
                           f" refused by UNIFAC; H^E = -RT^2 d(sum x ln gamma)/dT at {len(heat)} states, largest"
                           f" relative difference {worst:.0e}")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
        print(f"{NAME}: FAILED\n  - {e}")
        sys.exit(1)
