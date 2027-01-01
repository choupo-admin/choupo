#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""catalogue -- the ONE place that knows where the component records are and how to find one.

Every gate and tool that reads the component catalogue asks here; none of them holds the folder's path, its file
extension or a walk of its own.  One compound is one record (about 42 000), so:

  index()            the rows of data/standards/componentIndex.tsv, as dictionaries: name, formula, CAS, InChIKey,
                     has (a list), title, aliases (a list).  Use it to FIND a compound; it opens no record.
  path(name)         the record of a compound.
  names()            every name, sorted.
  paths(having=...)  every record, sorted by name; with `having`, only those whose text holds that string (a key
                     such as "solidPhases", "fittedInCase"), for a gate about one kind of data.
  reviewed()         only the records that were reviewed, not made by the prediction methods.
  predicted(text)    True for a record made by the prediction methods.
  entries(text)      property -> {origin, method, source, confidence, ...} of the record's provenance{}.
  is_prediction(e)   True when an entry says the number was predicted, not measured or fitted to measurements.

`root` lets a self-test point at a copy of the tree.
"""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import record_reader  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SCAN_ROOTS = ("data/standards/components/*.dat", "data/standards/componentIndex.tsv")   # what every reader of this module reads
PREDICTIONS = {"predictive", "predicted", "estimated", "estimate"}


def folder(root=ROOT):
    return Path(root) / "data/standards/components"


def predicted(text):
    """True for a record made by the prediction methods: its molar mass is the sum of its formula."""
    return "formula-sum" in text


def reviewed(root=ROOT):
    """The records of the reviewed compounds, sorted by name."""
    made = set(paths("formula-sum", root))
    return [p for p in paths(None, root) if p not in made]


def index(root=ROOT):
    lines = (Path(root) / "data/standards/componentIndex.tsv").read_text(encoding="utf-8").split("\n")
    head = lines[0].split("\t")
    rows = [dict(zip(head, l.split("\t"))) for l in lines[1:] if l]
    for r in rows:
        r["has"] = [x for x in r["has"].split("|") if x]
        r["aliases"] = [x for x in r["aliases"].split("|") if x]
    return rows


def path(name, root=ROOT):
    return folder(root) / (name + ".dat")


def names(root=ROOT):
    return sorted(p.stem for p in folder(root).glob("*.dat"))


def paths(having=None, root=ROOT):
    d = folder(root)
    if having is None:
        return sorted(d.glob("*.dat"))
    #  grep reads the folder in about a quarter of a second; opening each record in Python takes ten times that
    out = subprocess.run(["grep", "-rlF", "--include=*.dat", "-e", having, str(d)], capture_output=True, text=True)
    return sorted(Path(x) for x in out.stdout.split("\n") if x)


def entries(text):
    prov = record_reader.parse(text).get("provenance")
    if not isinstance(prov, record_reader.Block):
        return {}
    return {k: {a: " ".join(v).strip('"') for a, v, _ in b.entries if not isinstance(v, record_reader.Block)}
            for k, b, _ in prov.blocks()}


def is_prediction(entry):
    return entry.get("origin") in PREDICTIONS or (entry.get("origin") == "derived" and "confidence" in entry)
