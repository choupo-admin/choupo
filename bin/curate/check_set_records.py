#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the records of every eNRTL parameter SET directory carry their own
schema, their convention and their source page (C715 E4-0b, design note S2-5).

    bin/curate/check_set_records.py

A Pitzer set directory (parameters/Pitzer/<Name>/ with set.dat: closed, admits,
aPhi, member convention) is judged by check_pitzer_set; a built-in negative covers it.

An eNRTL set directory is any SUBDIRECTORY of data/standards/parameters/eNRTL/ (the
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
PITZER = ROOT / "data" / "standards" / "parameters" / "Pitzer"
FIXTURE = ROOT / "test" / "fixtures" / "pitzerSet" / "constant" / "parameters" / "Pitzer" / "Synth2"
SCAN_ROOTS = ("data/standards/parameters/eNRTL/*/*.dat", "data/standards/parameters/Pitzer/*/set.dat",
              "data/standards/parameters/Pitzer/*/*/*.dat")
PITZER_MEMBERS = ("pairs", "theta", "psi", "lambda", "zeta")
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


def check_pitzer_set(d):
    """A Pitzer set (low-T L1a): set.dat closed/admits/aPhi, and every member
    record under pairs/ theta/ psi/ lambda/ zeta/ carrying the set's convention."""
    errs = []
    sp = d / "set.dat"
    if not sp.exists():
        return [f"Pitzer/{d.name}: no set.dat (R-P4)"]
    st = strip_comments(sp.read_text())
    where = f"Pitzer/{d.name}/set.dat"
    if key(st, "recordType") != "pitzerSet":
        errs.append(f"{where}: recordType is not pitzerSet")
    if key(st, "name") != d.name:
        errs.append(f"{where}: name is not the directory's")
    conv = key(st, "convention")
    if not conv:
        errs.append(f"{where}: no convention")
    closed = key(st, "closed")
    if closed not in ("yes", "no"):
        errs.append(f"{where}: `closed yes|no;` is required")
    if closed == "no" and re.search(r"(?m)^\s*admits\b", st):
        errs.append(f"{where}: `admits` belongs to a closed set only")
    if closed == "yes" and not re.search(r"(?m)^\s*admits\s*\(", st):
        errs.append(f"{where}: a closed set declares `admits ( ... );` (possibly empty)")
    if not re.search(r"aPhi\s*\{[^}]*?value\s+" + NUM + r"\s*;", st, flags=re.S):
        errs.append(f"{where}: no aPhi {{ value <A_phi at 298.15 K>; }}")
    members = 0
    for sub in PITZER_MEMBERS:
        for f in sorted((d / sub).glob("*.dat")) if (d / sub).is_dir() else []:
            members += 1
            t = strip_comments(f.read_text())
            w = f"Pitzer/{d.name}/{sub}/{f.name}"
            c = key(t, "convention")
            if c is None:
                errs.append(f"{w}: NO `convention` (R-P2: the set loader requires it on every member)")
            elif conv and c != conv:
                errs.append(f"{w}: convention {c} is not the set's {conv} (R-P2)")
    if members == 0:
        errs.append(f"Pitzer/{d.name}: no member record under pairs/ theta/ psi/ lambda/ zeta/")
    return errs


def main():
    sets = [d for d in sorted(ENRTL.iterdir()) if d.is_dir()]
    if not sets:
        print("check_set_records: REFUSED -- no set directory found; a scan of nothing proves nothing")
        return 2
    errs = []
    for d in sets:
        errs += check_set(d)
    psets = [d for d in sorted(PITZER.iterdir()) if d.is_dir() and (d / "set.dat").exists()] if PITZER.is_dir() else []
    for d in psets:
        errs += check_pitzer_set(d)
    # Pitzer sets: the synthetic fixture must itself pass, and a copy without
    # `convention` on one member must FAIL.
    if FIXTURE.is_dir():
        errs += check_pitzer_set(FIXTURE)
        with tempfile.TemporaryDirectory() as tmp:
            dd = Path(tmp) / FIXTURE.name
            # C421 exception: a parameter-set directory fixture, not a case; the negative edits one record.
            shutil.copytree(FIXTURE, dd)
            victim = sorted((dd / "pairs").glob("*.dat"))[0]
            victim.write_text(re.sub(r"(?m)^convention\s+[^;]+;\n", "", victim.read_text()))
            if not any("NO `convention`" in e for e in check_pitzer_set(dd)):
                errs.append("SELF-TEST: a Pitzer member missing `convention` was NOT caught")
    else:
        errs.append("SELF-TEST: the Pitzer fixture test/fixtures/pitzerSet/.../Synth2 is missing")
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
    print(f"check_set_records: OK -- ({len(sets)} eNRTL set(s), {n} records; {len(psets)} Pitzer set(s) shipped; the missing-convention negatives, eNRTL and Pitzer, fail as they must).  NOT CHECKED: that any value is right (the second reader holds that), the engine loader, the 1a-7a stoichiometry")
    return 0


if __name__ == "__main__":
    sys.exit(main())
