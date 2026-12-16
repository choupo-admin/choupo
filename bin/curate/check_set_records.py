#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the records of every eNRTL parameter SET directory carry their own
schema, their convention and their source page (C715 E4-0b, design note S2-5).

    bin/curate/check_set_records.py

A set directory is any SUBDIRECTORY of data/standards/parameters/eNRTL/ (the
flat <cation>-<anion>.dat files are single-salt pair records, judged by
check_electrolyte_records and are not touched here).  Its records are read
together; mixing a record of another convention into the set is the hybrid the
design refuses.  The gate catches, by name:

  * a set with no set.dat, or a set.dat that is not `recordType eNRTLSet` or
    whose `name` is not the directory's;
  * a record with NO `convention`, or a convention other than the set's one
    (the loader requires it on every record, including a case-local shadow;
    a missing key re-opens the hybrid);
  * a record that cites no page, or (reaction, Henry and pair records) no table;
  * an `aqueousSpeciation` record without four numbers in `lnK` or without a
    `Trange` window; a Henry record without `lnH` and `Trange`;
  * a MEA vapour entry that carries coefficients: its psat is the component's
    own law, never a second home (design S3-6);
  * a pair row without a, b and a sigma word.

It reads data/ only and writes nothing outside a private temp dir.  A built-in
negative runs every time: a copy of the set with `convention` removed from one
record must FAIL (a gate that cannot fail is not a gate).
"""
import re
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENRTL = ROOT / "data" / "standards" / "parameters" / "eNRTL"
SCAN_ROOTS = ("data/standards/parameters/eNRTL/*/*.dat",)
NUM = r"[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"


def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", "", t, flags=re.S)
    return re.sub(r"//[^\n]*", "", t)


def key(t, k):
    m = re.search(r"(?m)^\s*" + k + r"\s+([^;{]+?)\s*;", t)
    return m.group(1).strip().strip('"') if m else None


def check_set(d):
    errs = []
    sp = d / "set.dat"
    if not sp.exists():
        return [f"{d.name}: no set.dat"]
    st = strip_comments(sp.read_text())
    if key(st, "recordType") != "eNRTLSet":
        errs.append(f"{d.name}/set.dat: recordType is not eNRTLSet")
    if key(st, "name") != d.name:
        errs.append(f"{d.name}/set.dat: name is not the directory's")
    conv = key(st, "convention")
    if not conv:
        errs.append(f"{d.name}/set.dat: no convention")
    for f in sorted(d.glob("*.dat")):
        t = strip_comments(f.read_text())
        where = f"{d.name}/{f.name}"
        c = key(t, "convention")
        if c is None:
            errs.append(f"{where}: NO `convention` (the set loader requires it on every record)")
        elif conv and c != conv:
            errs.append(f"{where}: convention {c} is not the set's {conv}")
        if not re.search(r"(?m)^\s*page\s+\d+\s*;", t):
            errs.append(f"{where}: cites no page")
        if f.name == "set.dat":
            continue
        rt = key(t, "recordType")
        if rt == "aqueousSpeciation":
            m = re.search(r"lnK\s*\(([^)]*)\)", t)
            if not m or len(re.findall(NUM, m.group(1))) != 4:
                errs.append(f"{where}: lnK is not four numbers (C1 C2 C3 C4)")
            if not re.search(r"Trange\s*\(\s*" + NUM + r"\s+" + NUM + r"\s*\)", t):
                errs.append(f"{where}: no Trange window")
            if key(t, "basis") != "moleFraction":
                errs.append(f"{where}: basis is not moleFraction")
        elif rt == "eNRTLSetPairs":
            rows = re.findall(r"\ba\s+" + NUM + r"\s*;\s*sigma_a\s+\S+\s*;\s*b\s+" + NUM + r"\s*;\s*sigma_b\s+\S+\s*;", t)
            if not rows:
                errs.append(f"{where}: no pair row with a, sigma_a, b, sigma_b")
        elif rt == "gasLiquidEquilibrium":
            if "fromComponent" in t:
                if re.search(r"(?m)^\s*(lnH|lnK|coefficients|logK25)\s", t):
                    errs.append(f"{where}: carries coefficients beside fromComponent (psat has ONE home)")
            else:
                m = re.search(r"lnH\s*\(([^)]*)\)", t)
                if not m or len(re.findall(NUM, m.group(1))) != 4:
                    errs.append(f"{where}: lnH is not four numbers")
                if not re.search(r"Trange\s*\(", t):
                    errs.append(f"{where}: no Trange window")
        else:
            errs.append(f"{where}: recordType {rt} is not one the set directory holds")
        if rt in ("aqueousSpeciation", "eNRTLSetPairs") or "lnH" in t:
            if not re.search(r"(?m)^\s*table\s+\S+\s*;", t):
                errs.append(f"{where}: cites no table")
    return errs


def main():
    sets = [d for d in sorted(ENRTL.iterdir()) if d.is_dir()]
    if not sets:
        print("check_set_records: REFUSED -- no set directory found; a scan of nothing proves nothing")
        return 2
    errs = []
    for d in sets:
        errs += check_set(d)
    # built-in negative: remove `convention` from one record of a copy, must FAIL
    with tempfile.TemporaryDirectory() as tmp:
        dd = Path(tmp) / sets[0].name
        # C421 exception: a parameter-set directory (data/standards), not a case; the negative edits one record.
        shutil.copytree(sets[0], dd)
        victim = sorted(p for p in dd.glob("*.dat") if p.name != "set.dat")[0]
        victim.write_text(re.sub(r"(?m)^convention\s+[^;]+;\n", "", victim.read_text()))
        if not any("NO `convention`" in e for e in check_set(dd)):
            errs.append("SELF-TEST: a record missing `convention` was NOT caught")
    if errs:
        print("check_set_records: FAIL")
        for e in errs:
            print("  - " + e)
        return 1
    n = sum(len(list(d.glob("*.dat"))) for d in sets)
    print(f"check_set_records: OK -- ({len(sets)} set(s), {n} records; the missing-convention negative fails as it must).  NOT CHECKED: that any value is right (the second reader holds that), the engine loader, the 1a-7a stoichiometry")
    return 0


if __name__ == "__main__":
    sys.exit(main())
