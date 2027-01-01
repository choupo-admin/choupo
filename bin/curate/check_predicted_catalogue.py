#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the PREDICTED catalogue is read only when the case declares it, and never outranks another record.

    bin/curate/check_predicted_catalogue.py

WHAT IT CHECKS, on private copies of flash01_benzene_toluene with toluene
replaced by 2-methoxypyridine, which only data/groupEstimative/ has:
  (a) without `speciesTables ( predicted );` the run is refused, by name;
  (b) with it the run ends and announces `[predicted]` with the name;
  (c) a record of the same name in the case is the one read: no announcement;
  (d) the shipped case, all standard, gives the same KPIs with and without it;
  (e) a compound whose record has no vapour pressure is refused by name;
and on every record of the catalogue:
  (f) no number is NaN or infinite; Tb, where present, is between 20 and
      850 K (the range in which the predictions were found usable, not a limit
      of physics) and below Tc; Pc is between 1 and 250 bar;
  (g) a record marked `jobackIncomplete true;` (its groups do not cover the
      whole molecule) holds no Joback value;
  (h) an absolute entropy is not below the molecule's own minimum, the column
      Smin298_JmolK of compounds.csv: translation (298.15 K, 1 bar) plus the
      rigid rotor with its three moments of inertia and symmetry number;
      vibration only adds to it.  A molecule with no such number is held to
      translation plus 40 J/(mol K), an empirical floor: over the 30 505
      molecules computed the least rotation was 56;
  (i) the atoms of the `unifac` groups add up to the formula.

WHAT IT DOES NOT CHECK: how good any prediction is; the rank of data/local/.

    reads: tutorials/steady/flash/flash01_benzene_toluene
    reads: data/groupEstimative/components
    reads: data/groupEstimative/compounds.csv
    reads: src/thermo/Database.cpp src/thermo/Database.H src/thermo/ThermoPackageBuilder.cpp
"""
import csv
import json
import math
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

#  The glob reads the catalogue; the rglob walks only the gate's own scratch copy.
SCAN_ROOTS = ("data/groupEstimative/components", "tutorials/steady/flash/flash01_benzene_toluene",
              "src")

NAME = "check_predicted_catalogue"
CASE = "tutorials/steady/flash/flash01_benzene_toluene"
HOME = "data/groupEstimative/components"
PROBE = "2Methoxypyridine"
HEAVY = "124Triphenylbenzene"
failures = []

#  Atoms of each UNIFAC subgroup whose name is not itself its formula.
ATOMS = {
    "AC": "C", "ACH": "CH", "ACCH": "C2H", "ACCH2": "C2H2", "ACCH3": "C2H3", "ACCl": "CCl", "ACF": "CF",
    "ACNH2": "CNH2", "ACNO2": "CNO2", "ACOH": "COH", "ACRY": "C3H3N", "C=C": "C2", "CH2=C": "C2H2",
    "CH2=CH": "C2H3", "CH=C": "C2H", "CH=CH": "C2H2", "CH-O": "CHO", "CH_C": "C2H", "C_C": "C2",
    "Cl_C=C_": "Cl", "CH2SuCH": "C2H3SO2", "CH2SuCH2": "C2H4SO2", "CON_CH2_2": "C3H4NO",
    "CON_CH3_2": "C3H6NO", "DMF-1": "C3H7NO", "DMF-2": "C3H5NO", "FCH2O": "CH2O", "Furfural": "C5H4O2",
    "Me2SO": "C2H6OS", "Morpholine": "C4H9NO", "NMP": "C5H9NO", "_CH2OH_2": "C2H6O2",
}


def strip(text):
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", text, flags=re.S))


def atoms(formula):
    n = {}
    for e, k in re.findall(r"([A-Z][a-z]?)(\d*)", formula):
        e = "H" if e == "D" else e
        n[e] = n.get(e, 0) + int(k or 1)
    return n


def entropy_below_minimum(t, own=None):
    """(value, minimum) in J/(mol K) when a stripped record breaks (h), else None."""
    s = re.search(r"(?m)^\s*s_298\s+([-+.\deE]+)\s*;", t)
    mw = re.search(r"(?m)^MW\s+([-+.\deE]+)\s*;", t)
    if not s or not mw:
        return None
    least = own or 108.86 + 12.4717 * math.log(float(mw[1])) + 40.0
    return (float(s[1]), least) if float(s[1]) < least else None


def groups_miss_atoms(t):
    """(sum of the groups, formula) when a stripped record breaks (i), else None."""
    u = re.search(r"\bunifac\s*\((.*?)\)\s*;", t, re.S)
    f = re.search(r"(?m)^formula\s+(\S+?)\s*;", t)
    if not u or not f:
        return None
    total = {}
    for g, k in re.findall(r"group\s+(\S+?);\s*count\s+(\d+)", u[1]):
        for e, n in atoms(ATOMS.get(g, g)).items():
            total[e] = total.get(e, 0) + n * int(k)
    return (total, f[1]) if total != atoms(f[1]) else None


def solve(component, declared, own=False):
    with gatekit.probe_copy(CASE) as case:
        manifest = case / "constant/propertyManifest"
        if manifest.exists():
            manifest.unlink()
        for p in case.rglob("*"):
            if component and p.is_file() and p.suffix != ".csv":
                t = p.read_text(errors="replace")
                n = re.sub(r"\btoluene\b", component, t)
                if n != t:
                    p.write_text(n)
        if declared:
            gatekit.edit(case / "constant/thermoPhysPropDict", r"^components\b",
                         "speciesTables ( predicted );\ncomponents", regex=True)
        if own:
            d = case / "constant/components"
            d.mkdir(exist_ok=True)
            shutil.copy(gatekit.repo / HOME / f"{component}.dat", d)
        rc, log = gatekit.run(gatekit.binary("choupoSolve"), case)
        m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", log, re.S)
        return rc, log, json.loads(m.group(1)).get("kpis", {}) if m else {}


def records():
    n = 0
    with open(gatekit.repo / "data/groupEstimative/compounds.csv", newline="", encoding="utf-8") as f:
        own = {r["InChIKey"]: float(r["Smin298_JmolK"]) for r in csv.DictReader(f) if r["Smin298_JmolK"]}
    if len(own) < 1000:
        failures.append(f"(h) only {len(own)} molecules with their own minimum entropy")
    for p in sorted((gatekit.repo / HOME).glob("*.dat")):
        n += 1
        raw = re.sub(r"/\*.*?\*/", "", p.read_text(errors="replace"), flags=re.S)
        t = strip(raw)
        key = re.search(r"(?m)^InChIKey\s+(\S+?)\s*;", t)
        low, miss = entropy_below_minimum(t, own.get(key[1]) if key else None), groups_miss_atoms(t)
        if low:
            failures.append(f"(h) {p.name}: s_298 {low[0]} J/(mol K), below the physical minimum {low[1]:.1f}")
        if miss:
            failures.append(f"(i) {p.name}: the unifac groups add up to {miss[0]}, the formula is {miss[1]}")
        if re.search(r"(?i)(?<![\w.])[-+]?(nan|inf)(?![\w.])", t):
            failures.append(f"(f) {p.name}: a value is not a number")
        v = {k: float(x) for k, x in re.findall(r"(?m)^(Tb|Tc|Pc)\s+([-+.\deE]+)\s*;", t)}
        if "Tb" in v and not (20 <= v["Tb"] <= 850 and v["Tb"] < v.get("Tc", 1e9)):
            failures.append(f"(f) {p.name}: Tb {v['Tb']} K, Tc {v.get('Tc')} K")
        if not 1 <= v.get("Pc", 50) <= 250:
            failures.append(f"(f) {p.name}: Pc {v['Pc']} bar")
        if re.search(r"(?m)^jobackIncomplete\s+true", t) and re.search(r"method=joback[\]+]|joback_gc|AmbroseWalton", raw):
            failures.append(f"(g) {p.name}: a Joback value from groups that do not cover the molecule")
    return n


def main():
    rc, log, _ = solve(PROBE, False)
    if rc == 0 or PROBE not in log:
        failures.append(f"(a) an undeclared predicted component was not refused by name (exit {rc}): {log[-300:]}")
    rc, log, k = solve(PROBE, True)
    if rc != 0 or not k or f"[predicted] component '{PROBE}'" not in log:
        failures.append(f"(b) declared: exit {rc}, or not announced: {log[-300:]}")
    rc, log, _ = solve(PROBE, True, own=True)
    if rc != 0 or f"[predicted] component '{PROBE}'" in log:
        failures.append(f"(c) the case's own record is not the one read (exit {rc}): {log[-300:]}")
    ra, la, a = solve(None, False)
    rb, lb, b = solve(None, True)
    if ra or rb or not a or a != b:
        failures.append(f"(d) the declaration changes an all-standard case (exits {ra}, {rb}): {lb[-300:]}")
    rc, log, _ = solve(HEAVY, True)
    if rc == 0 or HEAVY not in log or "vaporPressure" not in log:
        failures.append(f"(e) no vapour pressure, not refused by name (exit {rc}): {log[-300:]}")
    n = records()
    if n < 1000:
        failures.append(f"(f) only {n} records read: the sweep proves nothing")
    return gatekit.verdict(NAME, failures[:20], f"refused undeclared, announced declared, never above another"
                           f" record; {n} records within the accepted ranges")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
        print(f"{NAME}: FAILED\n  - {e}")
        sys.exit(1)
