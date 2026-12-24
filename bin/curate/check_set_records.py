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

An extended UNIQUAC set directory (parameters/ExtendedUNIQUAC/<Name>/: set.dat,
species.dat, interactions.dat; X2, authorised 2026-12-23) is judged by
check_euq_set: recordType and name, the set's convention on all three records,
a table with its page on the species and interactions records, r > 0 and q > 0
for water and every ion of `ions`, and for every interaction row u0 AND ut (the
temperature term the heat of mixing is the derivative of), both members species
of the set, and every unordered pair of the set present exactly once.  Two
built-in negatives: a row with its ut removed, and a row naming a species the set
does not have, must each FAIL.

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
EUQ = ROOT / "data" / "standards" / "parameters" / "ExtendedUNIQUAC"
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


def check_euq_set(d):
    """An extended UNIQUAC set (X2): set.dat, species.dat, interactions.dat read
    together, every interaction with its temperature term, every pair present."""
    errs = []
    w0 = f"ExtendedUNIQUAC/{d.name}"
    recs = {}
    for n in ("set.dat", "species.dat", "interactions.dat"):
        f = d / n
        if not f.exists():
            errs.append(f"{w0}: no {n}")
        else:
            recs[n] = strip_comments(f.read_text())
    if errs:
        return errs
    st = recs["set.dat"]
    if key(st, "recordType") != "extendedUNIQUACSet":
        errs.append(f"{w0}/set.dat: recordType is not extendedUNIQUACSet")
    if key(st, "name") != d.name:
        errs.append(f"{w0}/set.dat: name is not the directory's")
    conv = key(st, "convention")
    if not conv:
        errs.append(f"{w0}/set.dat: no convention")
    water = key(st, "solvent")
    m = re.search(r"(?m)^\s*ions\s*\(([^)]*)\)", st)
    ions = m.group(1).split() if m else []
    if not water or not ions:
        errs.append(f"{w0}/set.dat: no `solvent` label or no `ions ( ... );`")
    members = ([water] if water else []) + ions
    for n, rt in (("species.dat", "extendedUNIQUACSpecies"), ("interactions.dat", "extendedUNIQUACInteractions")):
        t = recs[n]
        if key(t, "recordType") != rt:
            errs.append(f"{w0}/{n}: recordType is not {rt}")
        c = key(t, "convention")
        if c is None:
            errs.append(f"{w0}/{n}: NO `convention` (the set loader requires it on every record)")
        elif conv and c != conv:
            errs.append(f"{w0}/{n}: convention {c} is not the set's {conv}")
        tb = key(t, "table")
        if not tb or not re.search(r"p\.\s*\d+", tb):
            errs.append(f"{w0}/{n}: cites no table with its page")
    rq = {}
    for row in re.findall(r"\{([^{}]*)\}", recs["species.dat"]):
        nm = re.search(r"\bname\s+(\S+?)\s*;", row)
        r_ = re.search(r"\br\s+(" + NUM + r")\s*;", row)
        q_ = re.search(r"\bq\s+(" + NUM + r")\s*;", row)
        if nm:
            rq[nm.group(1)] = (float(r_.group(1)) if r_ else None, float(q_.group(1)) if q_ else None)
    for sp in members:
        if sp not in rq:
            errs.append(f"{w0}/species.dat: no r, q for {sp}")
        elif not (rq[sp][0] and rq[sp][0] > 0 and rq[sp][1] and rq[sp][1] > 0):
            errs.append(f"{w0}/species.dat: {sp} has no positive r and q")
    seen = {}
    for row in re.findall(r"\{([^{}]*\bi\s+[^{}]*)\}", recs["interactions.dat"]):
        i = re.search(r"\bi\s+(\S+?)\s*;", row)
        j = re.search(r"\bj\s+(\S+?)\s*;", row)
        if not i or not j:
            continue
        pr = f"{i.group(1)}-{j.group(1)}"
        if not re.search(r"\bu0\s+" + NUM + r"\s*;", row):
            errs.append(f"{w0}/interactions.dat: pair {pr} has no u0")
        if not re.search(r"\but\s+" + NUM + r"\s*;", row):
            errs.append(f"{w0}/interactions.dat: pair {pr} has no ut (the temperature term)")
        for x in (i.group(1), j.group(1)):
            if x not in members:
                errs.append(f"{w0}/interactions.dat: pair {pr} names {x}, which is not a species of the set")
        k = frozenset((i.group(1), j.group(1)))
        if k in seen:
            errs.append(f"{w0}/interactions.dat: pair {pr} listed twice")
        seen[k] = pr
    for a in range(len(members)):
        for b in range(a, len(members)):
            if frozenset((members[a], members[b])) not in seen:
                errs.append(f"{w0}/interactions.dat: no pair {members[a]}-{members[b]}")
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
    esets = [d for d in sorted(EUQ.iterdir()) if d.is_dir()] if EUQ.is_dir() else []
    for d in esets:
        errs += check_euq_set(d)
    # extended UNIQUAC: a copy with ut removed from one row, and a copy with a
    # row naming a species the set does not have, must each FAIL.
    if esets:
        for label, edit, expect in (
                ("ut removed from one pair",
                 lambda t: re.sub(r"(\{ i Na;\s+j H2O;\s+u0\s+\S+;)\s+ut\s+\S+;", r"\1", t, count=1),
                 "has no ut"),
                # the foreign label is one no set can carry (not a chemical
                # name), so the negative holds whichever sets exist.
                ("a pair naming a species outside the set",
                 lambda t: t.replace("pairs\n(\n", "pairs\n(\n    { i __noSuchSpecies__; j H2O; u0 100; ut 1; }\n", 1),
                 "which is not a species of the set")):
            with tempfile.TemporaryDirectory() as tmp:
                dd = Path(tmp) / esets[0].name
                # C421 exception: a parameter-set directory (data/standards), not a case; the negative edits one record.
                shutil.copytree(esets[0], dd)
                v = dd / "interactions.dat"
                before = v.read_text()
                v.write_text(edit(before))
                if v.read_text() == before or not any(expect in e for e in check_euq_set(dd)):
                    errs.append(f"SELF-TEST: an extended UNIQUAC set with {label} was NOT caught")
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
    print(f"check_set_records: OK -- ({len(sets)} eNRTL set(s), {n} records; {len(psets)} Pitzer set(s) shipped; {len(esets)} extended UNIQUAC set(s); the missing-convention negatives, eNRTL and Pitzer, and the extended UNIQUAC missing-ut and foreign-species negatives fail as they must).  NOT CHECKED: that any value is right (the second reader holds that), the engine loader, the 1a-7a stoichiometry")
    return 0


if __name__ == "__main__":
    sys.exit(main())
