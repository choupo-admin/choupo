#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: UNIFAC2 and UNIFACDortmund2 read their own complete table, and give the published model's numbers.

    bin/curate/check_unifac_completed.py

WHAT IT CHECKS:
  (a) the four files are the ones written from the authors' CSVs (sha-256);
  (b) every pair of distinct main groups has its interaction, both ways;
  (c) the engine's gamma of ethanol + water (333.15 K, x 0.3) under both
      models, and of 2,6-diisocyanatotoluene + toluene (373.15 K, x 0.4) under
      UNIFAC2, equal within 2e-4 those of an independent implementation
      (python package thermo 0.6.1, its own copy of the tables);
  (d) the same isocyanate is refused by name under `model UNIFAC;`, whose
      table has no NCO group: the tables are not mixed.

WHAT IT DOES NOT CHECK: how good the predictions are.

    reads: tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure
    reads: data/standards/parameters/UNIFAC2 data/standards/parameters/UNIFACDortmund2
    reads: data/groupEstimative/components/26Diisocyanatotoluene.dat
    reads: src/thermo/activityCoefficient/UNIFAC.cpp src/thermo/activityCoefficient/UNIFACDortmund.cpp
"""
import csv
import hashlib
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

NAME = "check_unifac_completed"
CASE = "tutorials/props/compare/unifacDortmund01_ethanol_water_reduced_pressure"
PAR = "data/standards/parameters"
TDI = "26Diisocyanatotoluene"
PIN = {
    "UNIFAC2/groups.dat": "444987a8ac8acde9a8f7461a48a8e3a546a825e7e1d722bd0aae5c7f08af3794", "UNIFAC2/interactions.dat": "9f850be73591b4d958705bc2679a21a798022457c18eeb86417d980ee9501159",
    "UNIFACDortmund2/groups.dat": "f20e6915fe28db77bc47bff6d878af9ac50aab69519025c63937aa601fc4f2d4", "UNIFACDortmund2/interactions.dat": "fb631cf71c0836c7cf645b550b522cd488bd7722125a87b3cdc5969ecf5f5fb0",
}
#  (model, T, first, second, x of the first, gamma of each): thermo 0.6.1.
REFERENCE = [
    ("UNIFAC2", 333.15, "ethanol", "water", 0.3, 1.56284, 1.22843),
    ("UNIFACDortmund2", 333.15, "ethanol", "water", 0.3, 1.57539, 1.18137),
    ("UNIFAC2", 373.15, TDI, "toluene", 0.4, 1.12457, 1.07997),
]
failures = []


def gamma(model, T, a, b, x):
    with gatekit.probe_copy(CASE) as case:
        (case / "constant/propertyManifest").unlink(missing_ok=True)
        d = case / "constant/thermoPhysPropDict"
        t = re.sub(r"components\s*\([^)]*\);", f"components ( {a} {b} );", d.read_text())
        if TDI in (a, b):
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
    for model, T, a, b, x, *want in REFERENCE:
        got, log = gamma(model, T, a, b, x)
        if got is None or any(abs(g / w - 1) > 2e-4 for g, w in zip(got, want)):
            failures.append(f"(c) {model} {a}+{b}: {got}, reference {want}" + ("" if got else f": {log[-400:]}"))
        elif f"{model}: " not in log:
            failures.append(f"(c) {model} did not announce that its parameters are predictions")
    got, log = gamma("UNIFAC", 373.15, TDI, "toluene", 0.4)
    if got is not None or "subgroup 'NCO'" not in log:
        failures.append(f"(d) model UNIFAC did not refuse the NCO group by name: {got} {log[-300:]}")
    return gatekit.verdict(NAME, failures, f"both tables as published and complete ({len(mains)} and {len(mains2)} main"
                           f" groups); {len(REFERENCE)} mixtures equal to an independent implementation; NCO refused by UNIFAC")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
        print(f"{NAME}: FAILED\n  - {e}")
        sys.exit(1)
