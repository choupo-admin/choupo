# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""_column_sources.py -- the distillation column's source SET, for the gates that
read it as text (C566 S3).

`DistillationColumn.cpp` used to hold the whole column.  S3 split it into files
(DESIGN-v2 1.2); a gate that matched a pattern in the one file now reads the
CONCATENATION of the set, so it breaks only when the text its regex matches is
rewritten, not when a body moves between files.  A slice that moves a body adds
the new file to COLUMN_FILES in the same commit.

    COLUMN_SOURCES.read_text()   all files joined (a Path-like for the old call)
    column_paths()               the files that exist, in order
    file_holding(regex)          the first file whose text matches (the
                                 sabotage gate edits THAT file)
This is a helper, not a gate: it checks nothing.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "src" / "unitOperations" / "distillation"

COLUMN_FILES = [
    "DistillationColumn.cpp",
    "ColumnInternal.H",
    "ColumnCommon.cpp",
    "ColumnEnthalpy.cpp",
    "ColumnFeed.cpp",
    "ColumnWangHenke.cpp",
    "ColumnHydraulicsPass.cpp",
    "ColumnTotalReflux.cpp",
    "ColumnTrayEfficiency.cpp",   # C734 S1: the efficiency inputs and loop, out of ColumnTotalReflux.cpp
    # C566 S4a-S10: the bodies that left DistillationColumn.cpp (definitions only;
    # their headers hold declarations a text regex would count twice)
    "ColumnSpec.cpp",
    "ColumnLayout.cpp",
    "ColumnResidual.cpp",
    "ColumnLadder.cpp",
    "ColumnJacobian.cpp",
    "ColumnPublish.cpp",     # C566 S16: the publication half of solveSimultaneous
    "ColumnDiagnosis.cpp",
    "ColumnDecanter.cpp",
    "ColumnStageSplit.cpp",
    "ColumnPhasePolicy.cpp",
    "ColumnLiquidStability.cpp",
]


def column_paths():
    return [DIR / f for f in COLUMN_FILES if (DIR / f).exists()]


class _Sources:
    """Quacks like the old Path: `.read_text()` is the whole column."""

    def read_text(self, *a, **k):
        return "\n".join(p.read_text(*a, **k) for p in column_paths())

    def __str__(self):
        return " + ".join(p.name for p in column_paths())


COLUMN_SOURCES = _Sources()


def file_holding(regex):
    """The first column file whose text matches `regex`, or None."""
    for p in column_paths():
        if re.search(regex, p.read_text()):
            return p
    return None


def full_mesh_rows():
    """The full-MESH residual rows as text (C566 S6c/S15): the body of
    `columnResidual::residualFullWith` plus the two row helpers it calls,
    `componentBalance` (the generation term) and `extentOf` (the kinetic rate
    times the catalyst-mass continuation).  A gate that held the rows by a
    pattern inside the old `auto residualF` lambda reads this instead."""
    p = DIR / "ColumnResidual.cpp"
    if not p.exists():
        return ""
    t = p.read_text()
    a, b = t.find("scalar componentBalance("), t.find("scalar reactionEquilibriumRow(")
    c = t.find("sVector residualFullWith(")
    helpers = t[a:b] if 0 <= a < b else ""
    return helpers + ("\n" + t[c:] if c >= 0 else "")

