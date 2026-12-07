#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""column_freeze_compare.py -- compare two CHOUPO_COLUMN_FREEZE dump trees.

Usage: column_freeze_compare.py <treeA> <treeB>

Each tree is <dir>/<unit>/solve<ordinal>_<rung>.txt, one file per Newton solve
(src/unitOperations/distillation/ColumnWork.H).  Values are hexadecimal doubles,
so equal text is equal bits.  Exit 0 and "FROZEN" when the two trees hold the
same files with byte-identical content; otherwise every difference is listed
(file missing on one side, or the first differing line with its number) and
the exit code is 1.  Same machine, old binary against new: a different
machine may differ in the last bit of a libm call and is not a refactor.
"""
import os
import sys


def walk(root):
    out = {}
    for d, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(d, f)
            out[os.path.relpath(p, root)] = p
    return out


def first_diff(a, b):
    with open(a) as fa, open(b) as fb:
        la, lb = fa.read().split("\n"), fb.read().split("\n")
    for i in range(max(len(la), len(lb))):
        x = la[i] if i < len(la) else "<absent>"
        y = lb[i] if i < len(lb) else "<absent>"
        if x != y:
            return i + 1, x.split(" ")[:2], y.split(" ")[:2]
    return None


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    A, B = walk(argv[1]), walk(argv[2])
    diffs = []
    for k in sorted(set(A) | set(B)):
        if k not in A:
            diffs.append("only in B: " + k)
        elif k not in B:
            diffs.append("only in A: " + k)
        else:
            d = first_diff(A[k], B[k])
            if d:
                diffs.append("DIFFERS %s at line %d (A %s, B %s)" % ((k,) + d))
    units = {k.split(os.sep)[0] for k in set(A) | set(B)}
    if diffs:
        print("NOT FROZEN: %d difference(s) over %d file(s)" % (len(diffs), len(set(A) | set(B))))
        for d in diffs:
            print("  " + d)
        return 1
    print("FROZEN: %d solve file(s), %d unit(s), 0 differences" % (len(A), len(units)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
