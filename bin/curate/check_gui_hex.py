#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_gui_hex: the colour ratchet over gui/src (C579 S3).

    bin/curate/check_gui_hex.py          gate
    bin/curate/check_gui_hex.py --pin    rewrite bin/curate/gui_hex_debt.tsv from the tree

Counts raw colour literals (#rgb, #rrggbb, rgb()/rgba()/hsl()/hsla()) per file in
gui/src (tests, theme/*.generated.* and theme/tokens.json excluded) against the
pinned debt table.  RED when a file holds MORE than its pin (a new hard-coded
colour), when a file absent from the table holds ANY, and when a file holds FEWER
(lower the pin: `--pin`), so the debt can only fall and the table stays true.

Defect it would have caught: a hard-coded colour in a surface or a semantic ink
(error, warning, heat, a phase hue) that stays the same in every other palette
and mode -- unreadable on a new background, found only by looking.  NOT CHECKED:
that a token is the RIGHT token, or that drawings and plot series (classes 5-6 of
the C579 design, left as pinned debt by intent) look right in a theme.
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "gui/src"
TABLE = ROOT / "bin/curate/gui_hex_debt.tsv"
RX = re.compile(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\b(?:rgba?|hsla?)\(")
EXT = {".ts", ".tsx", ".css"}


def counts():
    out = {}
    for p in sorted(SRC.rglob("*")):
        if p.suffix not in EXT or not p.is_file():
            continue
        rel = p.relative_to(ROOT).as_posix()
        if ".test." in p.name or ".generated." in p.name or "__tests__" in rel:
            continue
        n = len(RX.findall(p.read_text(encoding="utf-8", errors="replace")))
        if n:
            out[rel] = n
    return out


def read_table():
    d = {}
    if TABLE.exists():
        for ln in TABLE.read_text().splitlines():
            if ln and not ln.startswith("#"):
                f, n = ln.split("\t")
                d[f] = int(n)
    return d


def main():
    c = counts()
    if "--pin" in sys.argv:
        TABLE.write_text("# file\tpinned raw colour literals (check_gui_hex.py; only falls; --pin rewrites)\n"
                         + "".join("%s\t%d\n" % (f, n) for f, n in sorted(c.items())))
        print("check_gui_hex: pinned %d files, %d literals" % (len(c), sum(c.values())))
        return 0
    pin = read_table()
    bad = []
    for f in sorted(set(c) | set(pin)):
        n, p = c.get(f, 0), pin.get(f, 0)
        if n > p:
            bad.append("%s: %d literals, pinned %d%s" % (f, n, p, " (new file: zero allowed)" if f not in pin else ""))
        elif n < p:
            bad.append("%s: %d literals, pinned %d -- debt fell, lower the pin (bin/curate/check_gui_hex.py --pin)" % (f, n, p))
    if bad:
        print("check_gui_hex: FAILED\n  " + "\n  ".join(bad))
        return 1
    print("check_gui_hex: OK -- %d literals in %d files, all at their pin.  NOT CHECKED: that a token is the right "
          "token; drawings and plot series (C579 classes 5-6) remain pinned debt." % (sum(c.values()), len(c)))
    return 0


sys.exit(main())
