#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""component_index -- the light index of data/standards/components (about 42 000 records, one per compound).

    bin/curate/component_index.py            write data/standards/componentIndex.tsv
    bin/curate/component_index.py --check    exit 1 when it is stale, or when two records are one compound

Nothing that needs to FIND a compound opens every record: the engine, the searches and the browser read this
file, one line per record:

    name  formula  CAS  InChIKey  has  title  aliases

has      which of solidPhases, hansen the record carries, joined by `|` (what a run has to look for by content)
aliases  the record's other names, joined by `|`

ONE COMPOUND, ONE RECORD.  Two records with the same InChIKey or the same CAS number are refused, except the
pairs in TWINS, each with its reason; so is a record with no InChIKey that has the formula of another, and so are two names that differ only in case or punctuation.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMP = ROOT / "data/standards/components"
OUT = ROOT / "data/standards/componentIndex.tsv"
SCAN_ROOTS = ("data/standards/components/*.dat",)
BLOCKS = ("solidPhases", "hansen")
#  Two records of one structure that are two substances in a process.
TWINS = {}


def first(pattern, text):
    m = re.search(pattern, text, re.M)
    return m.group(1).strip() if m else ""


def row(path):
    t = path.read_text(encoding="utf-8", errors="replace")
    title = first(r"^\s*Component:\s*(.*?)\s*\(", t)
    al = re.search(r"^\s*aliases\s*\(\s*([^;]*)\)\s*;", t, re.M)
    names = [a or b for a, b in re.findall(r'"([^"]*)"|([^\s"]+)', al.group(1))] if al else []
    has = [b for b in BLOCKS if re.search(r"^%s\b" % b, t, re.M)]
    return [path.stem, first(r"^formula\s+([^;]+);", t), first(r'^CAS\s+"?([^";]+)', t),
            first(r'^InChIKey\s+"?([^";]+)', t), "|".join(has), "" if title == path.stem else title,
            "|".join(n.replace("\t", " ").replace("|", "/") for n in names)]


def composition(formula):
    """the atoms of a formula, whatever the order or the brackets: Ca(OH)2 = CaH2O2"""
    while "(" in formula:
        new = re.sub(r"\(([^()]*)\)(\d*)", lambda m: "".join(a + str(int(n or 1) * int(m.group(2) or 1))
                     for a, n in re.findall(r"([A-Z][a-z]?)(\d*)", m.group(1))), formula)
        if new == formula:
            break
        formula = new
    atoms = {}
    for a, n in re.findall(r"([A-Z][a-z]?)(\d*)", formula):
        atoms[a] = atoms.get(a, 0) + int(n or 1)
    return tuple(sorted(atoms.items()))


def build():
    return [row(p) for p in sorted(COMP.glob("*.dat"))]


def repeats(rows):
    out = []
    for col, what in ((3, "InChIKey"), (2, "CAS")):
        seen = {}
        for r in rows:
            if r[col] and re.search(r"[A-Z]{14}-|[1-9]\d*-\d\d-\d", r[col]):     # a teaching record states no real number
                seen.setdefault(r[col], []).append(r[0])
        out += ["%s %s: %s" % (what, k, ", ".join(v)) for k, v in seen.items()
                if len(v) > 1 and tuple(sorted(v)) not in TWINS]
    #  a record with no InChIKey cannot be recognised as a repeat: refused where another record has its formula
    atoms = {}
    for r in rows:
        if r[3]:
            atoms.setdefault(composition(r[1]), []).append(r[0])
    out += ["NO InChIKey: %s (%s) has the formula of %s: give it its key" % (r[0], r[1], ", ".join(atoms[composition(r[1])][:3]))
            for r in rows if not r[3] and "(-[" not in r[1] and composition(r[1]) in atoms]
    #  two names that differ in case or punctuation are one file on Windows and macOS, and one word to a reader
    folded = {}
    for r in rows:
        folded.setdefault("".join(c for c in r[0].lower() if c.isalnum()), []).append(r[0])
    return out + ["name: " + ", ".join(v) for v in folded.values() if len(v) > 1]


def main():
    rows = build()
    text = "name\tformula\tCAS\tInChIKey\thas\ttitle\taliases\n" + "".join("\t".join(r) + "\n" for r in rows)
    bad = repeats(rows)
    for b in bad[:60]:
        print("component_index: ONE COMPOUND (OR ONE NAME), TWO RECORDS: " + b)
    if "--check" in sys.argv[1:]:
        stale = not OUT.exists() or OUT.read_text(encoding="utf-8") != text
        if stale:
            print("component_index: data/standards/componentIndex.tsv is stale -- run bin/curate/component_index.py")
        if stale or bad:
            return 1
        print("component_index: OK -- %d records, one per compound" % len(rows))
        return 0
    OUT.write_text(text, encoding="utf-8")
    print("component_index: %d records, %d repeated identities" % (len(rows), len(bad)))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
