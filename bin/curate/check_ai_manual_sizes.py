#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_ai_manual_sizes: every file a student's assistant reads fits a FREE assistant (C621).

REAL DEFECT (measured 2026-12-05 on a free assistant): a fetched page is cut at about 13 KB and a pasted
message at about 32 KB; the student path held files of 37 KB (capabilities/properties.md, packs/batch-plant.md)
and 64 KB (catalogue.md), so the Copy button could not carry them whole.

RULE.  Sizes are of the file AS SERVED (what the Copy button fetches).  start-here.md <= START_MAX (12 000),
every other file of the student path <= FILE_MAX (30 000).  The list is bin/curate/ai_manual_files.py's, the
same one the page /llm/ is built from.  A list that finds no start-here is an ERROR, not a pass.

    bin/curate/check_ai_manual_sizes.py            exit 0 = within the rule, 1 = a file over it
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ai_manual_files as amf

#  The walk reads the AI manual tree (docs/ai/capabilities/ and the files it
#  names under docs/ai/); declared so bin/integrate --plan reaches this gate.
SCAN_ROOTS = ("docs/ai/**",)


def unlinked():
    """C663: an index document that names a docs/ai file in backticks WITHOUT its full link (an assistant that
    opens only addresses it has read cannot follow a name).  bin/curate/ai_links.py rewrites them."""
    import ai_links
    names = ["start-here.md", "brief.md", "capabilities.md", "prompts.md"]
    names += ["capabilities/" + n for n in sorted(os.listdir(os.path.join(ai_links.AI, "capabilities")))]
    bad = []
    for n in names:
        p = os.path.join(ai_links.AI, n)
        t = open(p, encoding="utf-8").read()
        #  a file may be named again by its bare name once its full address stands in the same document
        lost = sorted({m.group(1) for m in ai_links.TOKEN.finditer(t)
                       if os.path.isfile(os.path.join(ai_links.AI, m.group(1).replace("docs/ai/", "")))
                       and ai_links.url(m.group(1).replace("docs/ai/", "")) not in t})
        if lost:
            bad.append("docs/ai/%s names %s without its full address in the document (run bin/curate/ai_links.py)"
                       % (n, ", ".join(lost)))
    return bad


def main():
    bad_links = unlinked()
    if bad_links:
        print("check_ai_manual_sizes: FAIL: " + "; ".join(bad_links))
        return 1
    rows = amf.sizes()
    if not any(rel == amf.START_HERE for _g, rel, _r, _s in rows):
        print("check_ai_manual_sizes: FAIL: no start-here.md in the student-path list")
        return 1
    bad = []
    for _g, rel, _r, size in rows:
        cap = amf.START_MAX if rel == amf.START_HERE else amf.FILE_MAX
        if size > cap:
            bad.append("docs/ai/%s: %d bytes served, over %d" % (rel, size, cap))
    if bad:
        print("check_ai_manual_sizes: FAIL: %d file(s) over the free-assistant size rule:" % len(bad))
        for b in bad:
            print("  " + b)
        return 1
    big = max(rows, key=lambda r: r[3])
    print("check_ai_manual_sizes: OK: %d student-path file(s); start-here %d B (<= %d); largest %s %d B (<= %d)"
          % (len(rows), next(s for _g, r, _x, s in rows if r == amf.START_HERE), amf.START_MAX,
             big[1], big[3], amf.FILE_MAX))
    return 0


if __name__ == "__main__":
    sys.exit(main())
