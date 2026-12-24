#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a component's vapour-pressure curve gives 1 atm at the component's own Tb.

    bin/curate/check_psat_at_boiling_point.py [--list]

WHY.  Glycerol's estimated curve gave 0.052 atm at the boiling point printed three
lines above it, and ozone's gave 4.3.  Both numbers sit in ONE record, so no
measurement is needed to see that they cannot both be right.

WHAT.  Every record of data/standards/components with a `vaporPressure` block and
a Tb: |Psat(Tb) / 101325 Pa - 1| <= 5 %, computed here from the record's text
(record_psat.py; the Ambrose-Walton equations below), not by the engine.

A record whose Tb line says `nominal: not a boiling point` is skipped and counted:
it says itself that the number is not one.  Every other miss is NAMED in KNOWN with
its reason and the largest miss it may show.  An entry that is no longer needed is
a failure too, so the list can only shrink.
"""
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import record_psat  # noqa: E402

ATM = 101325.0
TOL = 0.05

#  name: (largest |miss| allowed, reason)
KNOWN = {
    "1Phenylnaphthalene": (0.055, "curve fitted to measurements, Tb from the ChemSep import; they differ by 2.5 K"),
    "2Ethoxyethanol": (0.075, "curve and Tb both measured, by different laboratories; they differ by 1.9 K"),
    "NO2": (0.355, "Antoine with no stated source, 11.5 K from Tb: to be replaced"),
    "adipicAcid": (0.06, "Ambrose-Walton estimate from Tc, Pc and omega, no measured curve; 2.2 K from Tb"),
    "compA": (0.99, "teaching compound with invented constants"),
    "compB": (0.95, "teaching compound with invented constants"),
    "compC": (4.6, "teaching compound with invented constants"),
    "diButylCarbonate": (0.1, "curve fitted to measurements, Tb from the ChemSep import; they differ by 3.8 K"),
    "diisopropanolamine": (0.085, "curve fitted to measurements, Tb from the ChemSep import; they differ by 3.7 K"),
    "dimethylTerephthalate": (0.105, "Ambrose-Walton estimate from Tc, Pc and omega, no measured curve; 4.6 K from Tb"),
    "ethylLactate": (0.065, "curve and Tb both measured, by different laboratories; they differ by 2.1 K"),
    "furfural": (0.075, "curve fitted to measurements, Tb from the ChemSep import; they differ by 2.6 K"),
    "glycerol": (0.095, "curve fitted to measurements, Tb from the ChemSep import; they differ by 3.3 K"),
    "isopropylButylEther": (0.11, "Ambrose-Walton estimate from Tc, Pc and omega, no measured curve; 3.8 K from Tb"),
    "maleicAnhydride": (0.125, "Ambrose-Walton estimate from Tc, Pc and omega, no measured curve; 4.5 K from Tb"),
    "methylDiEthanolAmine": (0.115, "curve fitted to measurements, Tb from the ChemSep import; they differ by 4.6 K"),
    "nAminoethylEthanolamine": (0.055, "curve fitted to measurements, Tb from the ChemSep import; they differ by 1.9 K"),
    "phenanthrene": (0.085, "curve fitted to measurements, Tb from the ChemSep import; they differ by 4.6 K"),
    "squalane": (0.095, "curve and Tb both measured, by different laboratories; they differ by 4.2 K"),
    "triethanolamine": (0.13, "curve fitted to measurements, Tb from the ChemSep import; they differ by 4.7 K"),
}


def number(text, key):
    m = re.search(r"(?m)^%s\s+([-+0-9.eE]+)\s*;" % key, text)
    return float(m.group(1)) if m else None


def ambrose_walton(T, Tc, Pc_bar, omega):
    """Ambrose and Walton, Pure Appl. Chem. 61 (1989) 1395; Pa."""
    t, r = 1.0 - T / Tc, T / Tc
    f = [(a * t + b * t ** 1.5 + c * t ** 2.5 + d * t ** 5) / r for a, b, c, d in (
        (-5.97616, 1.29874, -0.60394, -1.06841),
        (-5.03365, 1.11505, -5.41217, -7.46628),
        (-0.64771, 2.41539, -4.26979, 3.25259))]
    return Pc_bar * 1.0e5 * math.exp(f[0] + omega * f[1] + omega ** 2 * f[2])


def psat_at_tb(text):
    """Psat(Tb)/atm - 1, or None when the record has no curve or no Tb."""
    Tb = number(text, "Tb")
    if Tb is None or not re.search(r"(?m)^vaporPressure\s*\{", text):
        return None
    if re.search(r"(?m)^\s*model\s+AmbroseWalton\s*;", text):
        return ambrose_walton(Tb, number(text, "Tc"), number(text, "Pc"), number(text, "omega")) / ATM - 1.0
    return record_psat.psat_pa(text, Tb) / ATM - 1.0


def judge(records, known):
    """records: {name: text} -> (failures, checked, nominal, used)"""
    fails, checked, nominal, used = [], 0, 0, set()
    for name, text in sorted(records.items()):
        miss = psat_at_tb(text)
        if miss is None:
            continue
        if re.search(r"(?m)^Tb\s.*nominal: not a boiling point", text):
            nominal += 1
            continue
        checked += 1
        if name in known:
            used.add(name)
            limit, _ = known[name]
            if abs(miss) > limit:
                fails.append("%s: Psat(Tb) is %+.1f %% off 1 atm; KNOWN allows %.1f %%" % (name, 100 * miss, 100 * limit))
            elif abs(miss) <= TOL:
                fails.append("%s: now within %.0f %% (%+.1f %%); remove it from KNOWN" % (name, 100 * TOL, 100 * miss))
        elif abs(miss) > TOL:
            fails.append("%s: Psat(Tb) is %+.1f %% off 1 atm: the curve or Tb is wrong" % (name, 100 * miss))
    for name in sorted(set(known) - used):
        fails.append("%s: named in KNOWN but not checked; remove it" % name)
    return fails, checked, nominal


def self_test(records):
    """The gate must go red on a wrong curve, a wrong Tb and a stale exception."""
    out, w = [], records["water"]
    Tb = number(w, "Tb")
    bad = re.sub(r"(?m)^Tb\s+[-+0-9.eE]+", "Tb %.6g" % (Tb + 5.0), w, count=1)
    if not judge({"water": bad}, {})[0]:
        out.append("self-test: a Tb 5 K too high passed")
    if judge({"water": w}, {})[0]:
        out.append("self-test: water failed")
    if not judge({"water": w}, {"water": (0.2, "x")})[0]:
        out.append("self-test: a stale KNOWN entry passed")
    aw = "Tc 850;\nPc 66.6;\nomega 1.544133;\nTb 563.15;\nvaporPressure\n{\n    model AmbroseWalton;\n}\n"
    if not judge({"glycerolOld": aw}, {})[0]:
        out.append("self-test: glycerol's old estimate (0.052 atm) passed")
    return out


def main():
    records = {p.stem: p.read_text(encoding="utf-8") for p in (ROOT / "data/standards/components").glob("*.dat")}
    if "--list" in sys.argv[1:]:
        for name, text in sorted(records.items()):
            miss = psat_at_tb(text)
            if miss is not None and abs(miss) > TOL:
                print("%-28s %+8.1f %%" % (name, 100 * miss))
        return 0
    fails, checked, nominal = judge(records, KNOWN)
    fails += self_test(records)
    if fails:
        print("check_psat_at_boiling_point: FAILED")
        for f in fails:
            print("  " + f)
        return 1
    print("check_psat_at_boiling_point: OK -- %d records give 1 atm at their own Tb within %.0f %%, "
          "%d named exceptions, %d with a Tb that says it is nominal" % (checked - len(KNOWN), 100 * TOL, len(KNOWN), nominal))
    return 0


if __name__ == "__main__":
    sys.exit(main())
